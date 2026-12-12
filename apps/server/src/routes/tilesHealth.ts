import { Router } from 'express';
import { config } from '../config.js';
import { db } from '../db/database.js';
import { isAllowedWmsTileLayer } from '../services/magmaClient.js';

export const tilesHealthRouter = Router();

tilesHealthRouter.get('/health', (_req, res) => {
  const latestLog = db.prepare('SELECT * FROM magma_fetch_log ORDER BY id DESC LIMIT 1').get() as
    | Record<string, any>
    | undefined;
  const todayCount = (
    db.prepare("SELECT COUNT(*) as cnt FROM magma_fetch_log WHERE date(fetched_at) = date('now')").get() as { cnt: number }
  ).cnt;
  const replayActive =
    (db.prepare("SELECT value FROM app_state WHERE key = 'replay_active'").get() as { value: string } | undefined)
      ?.value === 'true';

  res.json({
    ok: true,
    service: 'garis-v2-server',
    freshness: {
      last_fetch_at: latestLog?.fetched_at ?? null,
      requests_today: todayCount,
      daily_budget: 5000,
    },
    replay_active: replayActive,
    wms_overlay_enabled: config.WMS_OVERLAY,
  });
});

tilesHealthRouter.get('/tiles/wms', async (req, res) => {
  const layers = String(req.query.layers ?? '');
  if (!isAllowedWmsTileLayer(layers)) {
    res.status(400).json({ error: { code: 'VALIDATION', message: 'Layer WMS tidak diizinkan.' } });
    return;
  }

  const upstream = new URL(`${config.MAGMA_BASE_URL}/api/public/geohazard/map-layer/wms`);
  for (const [k, v] of Object.entries(req.query)) {
    if (typeof v === 'string') upstream.searchParams.set(k, v);
  }

  try {
    const wmsRes = await fetch(upstream.toString());
    if (wmsRes.status === 403 || !wmsRes.ok) {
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
