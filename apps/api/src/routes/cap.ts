import { Router } from 'express';
import { config } from '../config.js';
import { isAllowedWmsLayer, magmaClient } from '../services/magmaClient.js';

export const capWmsRouter = Router();

capWmsRouter.get('/cap/feed', async (_req, res) => {
  try {
    const feed = await magmaClient.getCapFeed();
    res.json({
      entries: feed.data.entries,
      compliance: {
        source: 'MAGMA Indonesia, PVMBG (OASIS CAP v1.2)',
        fetched_at: feed.fetched_at,
        stale: feed.stale,
        disclaimer: 'Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG.',
      },
    });
  } catch (err: any) {
    res.status(502).json({ error: 'Gagal mengambil CAP feed', detail: err?.message });
  }
});

capWmsRouter.get('/wms', async (req, res) => {
  const layers = String(req.query.layers ?? '');
  if (!isAllowedWmsLayer(layers)) {
    res.status(400).json({ error: 'Layer WMS tidak diizinkan.' });
    return;
  }

  const upstream = new URL(`${config.MAGMA_BASE_URL}/api/public/geohazard/map-layer/wms`);
  for (const [k, v] of Object.entries(req.query)) {
    if (typeof v === 'string') upstream.searchParams.set(k, v);
  }

  try {
    const wmsRes = await fetch(upstream.toString());
    if (!wmsRes.ok) {
      res.status(wmsRes.status).send('WMS upstream error');
      return;
    }
    const contentType = wmsRes.headers.get('content-type') ?? 'image/png';
    const buf = Buffer.from(await wmsRes.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  } catch {
    res.status(502).send('WMS proxy error');
  }
});
