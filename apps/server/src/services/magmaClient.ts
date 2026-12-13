import { config } from '../config.js';
import { decryptSecret, encryptSecret } from '../crypto/tokenVault.js';
import { db, getState, setState } from '../db/database.js';

/** Ketentuan Teknis §3.2: at most one login per hour. One extra minute of margin. */
const LOGIN_COOLDOWN_MS = 61 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;
const BUCKET_SIZE = 50;

let bucketTokens = BUCKET_SIZE;
let lastRefillMs = Date.now();
let inFlightLogin: Promise<string> | null = null;

const ALLOWED_WMS_LAYERS = new Set(['pmbgi:ga_rek', 'pmbgi:KRB_GA_2023_KSP']);

export function isAllowedWmsTileLayer(layer: string): boolean {
  return ALLOWED_WMS_LAYERS.has(layer);
}

async function consumeTokenBucket() {
  const now = Date.now();
  const elapsedSec = (now - lastRefillMs) / 1000;
  bucketTokens = Math.min(BUCKET_SIZE, bucketTokens + elapsedSec * (BUCKET_SIZE / 60));
  lastRefillMs = now;
  if (bucketTokens < 1) {
    await new Promise((r) => setTimeout(r, Math.ceil((1 - bucketTokens) * 1200)));
    bucketTokens = 1;
  }
  bucketTokens -= 1;
}

function logFetch(endpoint: string, status: number, ok: boolean, errorMessage?: string) {
  const cleanEndpoint = endpoint.split('?')[0]; // Strip query strings before logging (§4.1)
  db.prepare(
    'INSERT INTO magma_fetch_log (endpoint, http_status, ok, fetched_at, error_message) VALUES (?, ?, ?, ?, ?)'
  ).run(cleanEndpoint, status, ok ? 1 : 0, new Date().toISOString(), errorMessage ?? null);
}

/** MAGMA sends "YYYY-MM-DD HH:mm:ss" in WIB; our own values are ISO strings. */
export function parseExpiry(value: string | null | undefined): number {
  if (!value) return Number.NaN;
  const iso = value.includes('T') ? value : `${value.replace(' ', 'T')}+07:00`;
  return Date.parse(iso);
}

function isUsable(expiredAt: string | null | undefined): boolean {
  const expMs = parseExpiry(expiredAt);
  return Number.isNaN(expMs) || expMs > Date.now() + 60_000;
}

function storeToken(token: string, expiredAt: string) {
  db.prepare(
    `INSERT INTO magma_tokens (id, token, expired_at, obtained_at)
     VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET token = excluded.token, expired_at = excluded.expired_at, obtained_at = excluded.obtained_at`
  ).run(encryptSecret(token), expiredAt, new Date().toISOString());
}

async function login(): Promise<string> {
  const lastAttempt = Number(getState('magma_last_login_ms') ?? 0);
  if (Date.now() - lastAttempt < LOGIN_COOLDOWN_MS) {
    throw new Error('MAGMA_LOGIN_THROTTLED');
  }
  setState('magma_last_login_ms', String(Date.now()));

  const loginUrl = new URL(`${config.MAGMA_BASE_URL}/api/login/stakeholder`);
  loginUrl.searchParams.set('app_id', config.MAGMA_APP_ID);
  loginUrl.searchParams.set('secret_key', config.MAGMA_SECRET_KEY);

  const res = await fetch(loginUrl.toString(), { method: 'POST', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  logFetch('/api/login/stakeholder', res.status, res.ok, res.ok ? undefined : `HTTP ${res.status}`);
  if (!res.ok) throw new Error(`MAGMA login failed (${res.status})`);

  const json = (await res.json()) as { token?: string; expired_at?: string };
  if (!json.token) throw new Error('MAGMA login missing token');

  storeToken(json.token, tokenExpiry(json.token, json.expired_at));
  return json.token;
}

/**
 * MAGMA's `expired_at` can disagree with the token itself (seen: "2026-12-13 00:00:00"
 * for a token whose JWT exp is 2026-12-14 00:00 UTC), which made a fresh token look expired
 * and every poll hit the login cooldown. Trust the JWT `exp` claim when present.
 */
export function tokenExpiry(token: string, expiredAt?: string | null): string {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
    if (typeof payload.exp === 'number') return new Date(payload.exp * 1000).toISOString();
  } catch {
    // Not a JWT: fall back to the value MAGMA sent
  }
  return expiredAt ?? new Date(Date.now() + 24 * 3600 * 1000).toISOString();
}

export async function getMagmaToken(): Promise<string> {
  const row = db.prepare('SELECT token, expired_at FROM magma_tokens WHERE id = 1').get() as
    | { token: string; expired_at: string }
    | undefined;
  if (row?.token && isUsable(row.expired_at)) return decryptSecret(row.token);

  // Pre-issued token from the environment (needed on serverless, where the disk does not persist)
  if (config.MAGMA_CACHED_TOKEN && getState('magma_env_token_rejected') !== 'true') {
    const plain = decryptSecret(config.MAGMA_CACHED_TOKEN);
    const expiredAt = tokenExpiry(plain, config.MAGMA_CACHED_TOKEN_EXPIRES_AT ?? '2026-12-14 07:00:00');
    if (isUsable(expiredAt)) {
      storeToken(plain, expiredAt);
      return plain;
    }
  }

  if (!config.MAGMA_ALLOW_LOGIN) {
    throw new Error('MAGMA_TOKEN_MISSING: set MAGMA_CACHED_TOKEN (npm run magma:token)');
  }

  // Single flight: parallel pollers must not trigger parallel logins
  inFlightLogin ??= login().finally(() => {
    inFlightLogin = null;
  });
  return inFlightLogin;
}

function discardToken(token: string) {
  db.prepare('DELETE FROM magma_tokens WHERE id = 1').run();
  if (config.MAGMA_CACHED_TOKEN && decryptSecret(config.MAGMA_CACHED_TOKEN) === token) {
    setState('magma_env_token_rejected', 'true');
  }
}

async function fetchUpstreamJson<T>(endpointPath: string, authRequired = true): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  let token: string | null = null;
  if (authRequired) {
    await consumeTokenBucket();
    token = await getMagmaToken();
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${config.MAGMA_BASE_URL}${endpointPath}`, {
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    logFetch(endpointPath, 0, false, 'network error');
    throw err;
  }
  logFetch(endpointPath, res.status, res.ok, res.ok ? undefined : `HTTP ${res.status}`);

  if (res.status === 429) {
    throw new Error(`RATE_LIMITED:${Number(res.headers.get('Retry-After') ?? 60)}`);
  }
  if (res.status === 401 && token) discardToken(token);
  if (!res.ok) throw new Error(`Upstream ${res.status}`);
  return (await res.json()) as T;
}

export const magmaClient = {
  getAllLatestVar: () => fetchUpstreamJson<any[]>('/api/v2/volcano/var', true),
  getVolcanoVisual: (code: string) =>
    fetchUpstreamJson<any>(`/api/v2/volcano/visual?volcano_code=${encodeURIComponent(code)}&size=5`, true),
  getMyLocation: (lat: number, lon: number) =>
    fetchUpstreamJson<any>(`/api/public/geohazard/my-location?lat=${lat.toFixed(4)}&lng=${lon.toFixed(4)}`, false),
};
