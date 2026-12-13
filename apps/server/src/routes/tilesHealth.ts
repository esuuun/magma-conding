import { Router } from 'express';
import { config } from '../config.js';
import { db, getState } from '../db/database.js';
import { isAllowedWmsTileLayer } from '../services/magmaClient.js';

export const tilesHealthRouter = Router();

tilesHealthRouter.get('/health', (_req, res) => {
  const latestOk = db.prepare('SELECT fetched_at FROM magma_fetch_log WHERE ok = 1 ORDER BY id DESC LIMIT 1').get() as
    | { fetched_at: string }
    | undefined;
  // Endpoint path and status code only: enough to diagnose, nothing secret
  const lastError = db
    .prepare('SELECT endpoint, http_status, fetched_at FROM magma_fetch_log WHERE ok = 0 ORDER BY id DESC LIMIT 1')
    .get() as Record<string, any> | undefined;
  const { cnt } = db
    .prepare("SELECT COUNT(*) as cnt FROM magma_fetch_log WHERE date(fetched_at) = date('now') AND endpoint LIKE '/api/v2/%'")
    .get() as { cnt: number };
  const { versions } = db.prepare('SELECT COUNT(*) as versions FROM rec_versions WHERE is_archive = 0').get() as {
    versions: number;
  };

  res.json({
    ok: true,
    service: 'garis-v2-server',
    freshness: {
      last_fetch_at: latestOk?.fetched_at ?? null,
      requests_today: cnt,
      daily_budget: 5000,
    },
    has_magma_data: versions > 0,
    data_mode: getState('data_mode') === 'archive' ? 'archive' : 'live',
    data_at: (db.prepare('SELECT MAX(last_var_at) as at FROM volcanoes').get() as { at: string | null }).at,
    last_upstream_error: lastError ?? null,
    replay_active: getState('replay_active') === 'true',
    wms_overlay_enabled: config.WMS_OVERLAY,
  });
});

const TILE_PARAMS = ['layers', 'bbox', 'width', 'height', 'srs'] as const;

tilesHealthRouter.get('/tiles/wms', async (req, res) => {
  const layers = String(req.query.layers ?? '');
  if (!isAllowedWmsTileLayer(layers)) {
    res.status(400).json({ error: { code: 'VALIDATION', message: 'Layer WMS tidak diizinkan.' } });
    return;
  }

  // Build the upstream query from scratch so no extra WMS parameter can be smuggled through
  const upstream = new URL(`${config.MAGMA_BASE_URL}/api/public/geohazard/map-layer/wms`);
  const fixed = { service: 'WMS', request: 'GetMap', version: '1.1.1', format: 'image/png', transparent: 'true', styles: '' };
  for (const [k, v] of Object.entries(fixed)) upstream.searchParams.set(k, v);
  for (const key of TILE_PARAMS) {
    const value = req.query[key];
    if (typeof value === 'string' && /^[A-Za-z0-9_:.,-]{1,200}$/.test(value)) upstream.searchParams.set(key, value);
  }

  try {
    const wmsRes = await fetch(upstream.toString(), { signal: AbortSignal.timeout(8000) });
    if (!wmsRes.ok) {
      res.status(204).end(); // TSD §4.4: return 204 when MAGMA answers 403
      return;
    }
    res.setHeader('Content-Type', wmsRes.headers.get('content-type') ?? 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(Buffer.from(await wmsRes.arrayBuffer()));
  } catch {
    res.status(204).end();
  }
});
