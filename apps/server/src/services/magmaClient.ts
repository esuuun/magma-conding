import { config } from '../config.js';
import { decryptSecret, encryptSecret } from '../crypto/tokenVault.js';
import { db } from '../db/database.js';

let lastLoginAttemptMs = 0;
let bucketTokens = 50;
let lastRefillMs = Date.now();

const ALLOWED_WMS_LAYERS = new Set(['pmbgi:ga_rek', 'pmbgi:KRB_GA_2023_KSP']);

export function isAllowedWmsTileLayer(layer: string): boolean {
  return ALLOWED_WMS_LAYERS.has(layer);
}

async function consumeTokenBucket() {
  const now = Date.now();
  const elapsedSec = (now - lastRefillMs) / 1000;
  bucketTokens = Math.min(50, bucketTokens + elapsedSec * (50 / 60));
  lastRefillMs = now;
  if (bucketTokens < 1) {
    const waitMs = Math.ceil((1 - bucketTokens) * 1200);
    await new Promise((r) => setTimeout(r, waitMs));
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

export async function getMagmaToken(): Promise<string> {
  const row = db.prepare('SELECT token, expired_at, obtained_at FROM magma_tokens WHERE id = 1').get() as
    | { token: string; expired_at: string; obtained_at: string }
    | undefined;

  if (row && row.token) {
    const plain = decryptSecret(row.token);
    if (!row.token.startsWith('enc:v1:')) {
      // Migrate plaintext token to AES-256-GCM in-place
      db.prepare('UPDATE magma_tokens SET token = ? WHERE id = 1').run(encryptSecret(plain));
    }
    const expMs = Date.parse(row.expired_at.replace(' ', 'T') + 'Z');
    if (Number.isNaN(expMs) || expMs > Date.now() + 60_000) {
      return plain;
    }
  }

  // Reuse pre-cached MAGMA Bearer token from env (e.g. Vercel cold start) before hitting /api/login/stakeholder
  if (config.MAGMA_CACHED_TOKEN) {
    const plain = config.MAGMA_CACHED_TOKEN.startsWith('enc:v1:')
      ? decryptSecret(config.MAGMA_CACHED_TOKEN)
      : config.MAGMA_CACHED_TOKEN;
    const expiredAt = config.MAGMA_CACHED_TOKEN_EXPIRES_AT ?? '2026-12-14T00:00:00Z';
    const expMs = Date.parse(expiredAt.replace(' ', 'T') + (expiredAt.endsWith('Z') ? '' : 'Z'));
    if (Number.isNaN(expMs) || expMs > Date.now() + 60_000) {
      db.prepare(
        `INSERT INTO magma_tokens (id, token, expired_at, obtained_at)
         VALUES (1, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET token = excluded.token, expired_at = excluded.expired_at, obtained_at = excluded.obtained_at`
      ).run(encryptSecret(plain), expiredAt, new Date().toISOString());
      return plain;
    }
  }

  const nowMs = Date.now();
  if (nowMs - lastLoginAttemptMs < 60 * 60 * 1000 && row?.token) {
    return decryptSecret(row.token);
  }
  lastLoginAttemptMs = nowMs;

  const loginUrl = new URL(`${config.MAGMA_BASE_URL}/api/login/stakeholder`);
  loginUrl.searchParams.set('app_id', config.MAGMA_APP_ID);
  loginUrl.searchParams.set('secret_key', config.MAGMA_SECRET_KEY);

  const res = await fetch(loginUrl.toString(), { method: 'POST' });
  logFetch('/api/login/stakeholder', res.status, res.ok, res.ok ? undefined : `HTTP ${res.status}`);

  if (!res.ok) {
    throw new Error(`MAGMA login failed (${res.status})`);
  }

  const json = (await res.json()) as { token?: string; expired_at?: string };
  if (!json.token) throw new Error('MAGMA login missing token');

  const obtainedAt = new Date().toISOString();
  const expiredAt = json.expired_at ?? new Date(Date.now() + 24 * 3600 * 1000).toISOString();

  db.prepare(
    `INSERT INTO magma_tokens (id, token, expired_at, obtained_at)
     VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET token = excluded.token, expired_at = excluded.expired_at, obtained_at = excluded.obtained_at`
  ).run(encryptSecret(json.token), expiredAt, obtainedAt);

  return json.token;
}

async function fetchUpstreamJson<T>(endpointPath: string, authRequired = true): Promise<T> {
  if (authRequired) await consumeTokenBucket();
  const url = `${config.MAGMA_BASE_URL}${endpointPath}`;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (authRequired) {
    headers.Authorization = `Bearer ${await getMagmaToken()}`;
  }

  const res = await fetch(url, { headers });
  logFetch(endpointPath, res.status, res.ok, res.ok ? undefined : `HTTP ${res.status}`);

  if (res.status === 429) {
    const retryAfter = Number(res.headers.get('Retry-After') ?? 60);
    throw new Error(`RATE_LIMITED:${retryAfter}`);
  }
  if (!res.ok) {
    throw new Error(`Upstream ${res.status}`);
  }
  return (await res.json()) as T;
}

export const magmaClient = {
  getVolcanoList: () => fetchUpstreamJson<any[]>('/api/v2/volcano/list', true),
  getVolcanoStatusDate: () => fetchUpstreamJson<any>('/api/v2/volcano/list/status-date', true),
  getAllLatestVar: () => fetchUpstreamJson<any[]>('/api/v2/volcano/var', true),
  filterVolcanoVar: (code: string, startDate: string, endDate: string, page = 1) =>
    fetchUpstreamJson<any>(
      `/api/v2/volcano/var/filter?code=${encodeURIComponent(code)}&start_date=${encodeURIComponent(startDate)}&end_date=${encodeURIComponent(endDate)}&page=${page}`,
      true
    ),
  getLatestVenPage1: () => fetchUpstreamJson<any>('/api/v2/volcano/ven?page=1', true),
  getVolcanoVisual: (code: string) =>
    fetchUpstreamJson<any>(`/api/v2/volcano/visual?volcano_code=${encodeURIComponent(code)}&size=5`, true),
  getGroundMovementPage1: () => fetchUpstreamJson<any>('/api/v2/ground-movement?page=1', true),
  getMyLocation: (lat: number, lon: number) =>
    fetchUpstreamJson<any>(`/api/public/geohazard/my-location?lat=${lat.toFixed(4)}&lng=${lon.toFixed(4)}`, false),
  async getCapFeedXml(): Promise<string> {
    const url = `${config.MAGMA_BASE_URL}/api/public/cap/feed`;
    const res = await fetch(url);
    logFetch('/api/public/cap/feed', res.status, res.ok);
    if (!res.ok) throw new Error(`CAP ${res.status}`);
    return res.text();
  },
};
