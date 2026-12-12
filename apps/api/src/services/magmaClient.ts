import { config } from '../config.js';
import { db } from '../db/database.js';

export interface CachedResponse<T> {
  data: T;
  fetched_at: string;
  stale: boolean;
  ttl_seconds: number;
}

let lastLoginAttemptMs = 0;
let lastUpstreamCallMs = 0;

const ALLOWED_WMS_EXACT = new Set([
  'pmbgi:KRB_GA_2023_KSP',
  'pmbgi:ga_rek',
  'pmbgi:zkgt_indonesia',
  'pmbgi:krb_gempa_bumi_indonesia',
  'pmbgi:krb_tsunami_indonesia',
  'pmbgi:peta_potensi_tsunami_indonesia',
]);
const ALLOWED_PRAKIRAAN_REGEX = /^pmbgi:prakiraan_\d{4}_(1[0-2]|[1-9])$/;

export function isAllowedWmsLayer(layer: string): boolean {
  return ALLOWED_WMS_EXACT.has(layer) || ALLOWED_PRAKIRAAN_REGEX.test(layer);
}

export async function getBearerToken(): Promise<string> {
  const row = db.prepare('SELECT token, expired_at, obtained_at FROM magma_tokens WHERE id = 1').get() as
    | { token: string; expired_at: string; obtained_at: string }
    | undefined;

  if (row && row.token) {
    const expMs = Date.parse(row.expired_at.replace(' ', 'T') + 'Z');
    if (Number.isNaN(expMs) || expMs > Date.now() + 60_000) {
      return row.token;
    }
  }

  const nowMs = Date.now();
  if (nowMs - lastLoginAttemptMs < 55 * 60 * 1000 && row?.token) {
    return row.token;
  }
  lastLoginAttemptMs = nowMs;

  const loginUrl = new URL(`${config.MAGMA_BASE_URL}/api/login/stakeholder`);
  loginUrl.searchParams.set('app_id', config.MAGMA_APP_ID);
  loginUrl.searchParams.set('secret_key', config.MAGMA_SECRET_KEY);

  const res = await fetch(loginUrl.toString(), { method: 'POST' });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`MAGMA login failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const json = (await res.json()) as { token?: string; expired_at?: string };
  if (!json.token) {
    throw new Error('MAGMA login response missing token');
  }

  const obtainedAt = new Date().toISOString();
  const expiredAt = json.expired_at ?? new Date(Date.now() + 24 * 3600 * 1000).toISOString();

  db.prepare(
    `INSERT INTO magma_tokens (id, token, expired_at, obtained_at)
     VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET token = excluded.token, expired_at = excluded.expired_at, obtained_at = excluded.obtained_at`
  ).run(json.token, expiredAt, obtainedAt);

  return json.token;
}

async function throttleUpstream() {
  const elapsed = Date.now() - lastUpstreamCallMs;
  if (elapsed < 120) {
    await new Promise((r) => setTimeout(r, 120 - elapsed));
  }
  lastUpstreamCallMs = Date.now();
}

export async function cachedFetchJson<T>(
  cacheKey: string,
  url: string,
  ttlSeconds: number,
  authRequired = true
): Promise<CachedResponse<T>> {
  const cached = db
    .prepare('SELECT payload, fetched_at, ttl_seconds FROM api_cache WHERE cache_key = ?')
    .get(cacheKey) as { payload: string; fetched_at: string; ttl_seconds: number } | undefined;

  if (cached) {
    const ageSec = (Date.now() - Date.parse(cached.fetched_at)) / 1000;
    if (ageSec < ttlSeconds) {
      return {
        data: JSON.parse(cached.payload) as T,
        fetched_at: cached.fetched_at,
        stale: false,
        ttl_seconds: ttlSeconds,
      };
    }
  }

  try {
    await throttleUpstream();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (authRequired) {
      headers.Authorization = `Bearer ${await getBearerToken()}`;
    }

    const res = await fetch(url, { headers });
    if (!res.ok) {
      throw new Error(`Upstream ${res.status}`);
    }
    const data = (await res.json()) as T;
    const fetchedAt = new Date().toISOString();

    db.prepare(
      `INSERT INTO api_cache (cache_key, payload, fetched_at, ttl_seconds)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(cache_key) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at, ttl_seconds = excluded.ttl_seconds`
    ).run(cacheKey, JSON.stringify(data), fetchedAt, ttlSeconds);

    return { data, fetched_at: fetchedAt, stale: false, ttl_seconds: ttlSeconds };
  } catch (err) {
    if (cached) {
      return {
        data: JSON.parse(cached.payload) as T,
        fetched_at: cached.fetched_at,
        stale: true,
        ttl_seconds: ttlSeconds,
      };
    }
    throw err;
  }
}

export const magmaClient = {
  getVolcanoList: () =>
    cachedFetchJson<any[]>('volcano_list', `${config.MAGMA_BASE_URL}/api/v2/volcano/list`, 86400, true),

  getVolcanoStatusDate: () =>
    cachedFetchJson<any>('volcano_status_date', `${config.MAGMA_BASE_URL}/api/v2/volcano/list/status-date`, 300, true),

  getAllLatestVar: () =>
    cachedFetchJson<any[]>('volcano_var_all', `${config.MAGMA_BASE_URL}/api/v2/volcano/var`, 300, true),

  getVolcanoVarHistory: (code: string, page = 1) =>
    cachedFetchJson<any>(
      `volcano_var_${code}_p${page}`,
      `${config.MAGMA_BASE_URL}/api/v2/volcano/var/${encodeURIComponent(code)}?page=${page}`,
      1800,
      true
    ),

  filterVolcanoVar: (code: string, startDate: string, endDate: string, page = 1) =>
    cachedFetchJson<any>(
      `volcano_var_filter_${code}_${startDate}_${endDate}_p${page}`,
      `${config.MAGMA_BASE_URL}/api/v2/volcano/var/filter?code=${encodeURIComponent(code)}&start_date=${encodeURIComponent(startDate)}&end_date=${encodeURIComponent(endDate)}&page=${page}`,
      3600,
      true
    ),

  getLatestVen: () =>
    cachedFetchJson<any>('volcano_ven_latest', `${config.MAGMA_BASE_URL}/api/v2/volcano/ven/latest`, 300, true),

  getVolcanoVisual: (volcanoCode: string) =>
    cachedFetchJson<any>(
      `volcano_visual_${volcanoCode}`,
      `${config.MAGMA_BASE_URL}/api/v2/volcano/visual?volcano_code=${encodeURIComponent(volcanoCode)}&size=5`,
      300,
      true
    ),

  getMyLocation: (lat: number, lng: number) => {
    const rLat = lat.toFixed(4);
    const rLng = lng.toFixed(4);
    return cachedFetchJson<any>(
      `my_location_${rLat}_${rLng}`,
      `${config.MAGMA_BASE_URL}/api/public/geohazard/my-location?lat=${rLat}&lng=${rLng}`,
      86400,
      false
    );
  },

  getGroundMovementNearby: (search: string) =>
    cachedFetchJson<any>(
      `ground_movement_${search.toLowerCase()}`,
      `${config.MAGMA_BASE_URL}/api/v2/ground-movement/filter?search=${encodeURIComponent(search)}`,
      1800,
      true
    ),

  async getCapFeed(): Promise<CachedResponse<{ entries: Array<{ title: string; updated: string; id: string; summary: string; link: string }> }>> {
    const cacheKey = 'cap_feed_xml';
    const cached = db
      .prepare('SELECT payload, fetched_at, ttl_seconds FROM api_cache WHERE cache_key = ?')
      .get(cacheKey) as { payload: string; fetched_at: string; ttl_seconds: number } | undefined;

    if (cached && (Date.now() - Date.parse(cached.fetched_at)) / 1000 < 120) {
      return { data: JSON.parse(cached.payload), fetched_at: cached.fetched_at, stale: false, ttl_seconds: 120 };
    }

    try {
      const res = await fetch(`${config.MAGMA_BASE_URL}/api/public/cap/feed`);
      if (!res.ok) throw new Error(`CAP feed ${res.status}`);
      const xml = await res.text();
      const entries: Array<{ title: string; updated: string; id: string; summary: string; link: string }> = [];
      const entryMatches = xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g);
      for (const m of entryMatches) {
        const block = m[1];
        const tag = (name: string) => {
          const r = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`));
          return r ? r[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() : '';
        };
        const linkMatch = block.match(/<link[^>]*href="([^"]+)"/);
        entries.push({
          title: tag('title'),
          updated: tag('updated'),
          id: tag('id'),
          summary: tag('summary'),
          link: linkMatch ? linkMatch[1] : '',
        });
      }
      const payload = { entries: entries.slice(0, 15) };
      const fetchedAt = new Date().toISOString();
      db.prepare(
        `INSERT INTO api_cache (cache_key, payload, fetched_at, ttl_seconds)
         VALUES (?, ?, ?, 120)
         ON CONFLICT(cache_key) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at`
      ).run(cacheKey, JSON.stringify(payload), fetchedAt);
      return { data: payload, fetched_at: fetchedAt, stale: false, ttl_seconds: 120 };
    } catch (err) {
      if (cached) {
        return { data: JSON.parse(cached.payload), fetched_at: cached.fetched_at, stale: true, ttl_seconds: 120 };
      }
      throw err;
    }
  },
};
