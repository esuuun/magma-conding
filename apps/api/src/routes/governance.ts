import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/database.js';
import { HERO_TRAILS } from '../data/heroTrails.js';
import { AuthenticatedRequest, requireManagerAuth } from '../middleware/auth.js';
import { createBuktiBaca, verifyAuditChain } from '../services/auditService.js';
import { magmaClient } from '../services/magmaClient.js';
import { evaluateRecall, exportManifestCsv } from '../services/recallService.js';

export const governanceRouter = Router();

const buktiBacaSchema = z.object({
  volcanoCode: z.string().min(2).max(6),
  varNoticenumber: z.string().min(1).max(64),
  varDate: z.string().min(1).max(32),
  varRecommendationVerbatim: z.string().min(1),
  decision: z.enum(['OPEN_ALL', 'OPEN_UNTIL_POS', 'CLOSED']),
  maxAllowedPosOrder: z.number().int().min(0).max(10),
  maxAllowedPosName: z.string().min(1).max(120),
  isOverrideRedZone: z.boolean(),
  reason: z.string().max(1000),
});

governanceRouter.get('/audit-chain/:code', (req, res) => {
  const code = String(req.params.code || '').toUpperCase().trim();
  res.json(verifyAuditChain(code));
});

governanceRouter.post('/bukti-baca', requireManagerAuth, (req: AuthenticatedRequest, res) => {
  const parsed = buktiBacaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Input Bukti Baca tidak valid.', details: parsed.error.flatten() });
    return;
  }

  try {
    const entry = createBuktiBaca({
      ...parsed.data,
      managerUsername: req.manager!.username,
      managerOrg: req.manager!.organization,
    });
    res.status(201).json({ entry });
  } catch (err: any) {
    res.status(400).json({ error: err?.message ?? 'Gagal menyimpan Bukti Baca' });
  }
});

governanceRouter.get('/manifest/:code', (req, res) => {
  const code = String(req.params.code || '').toUpperCase().trim();
  const rows = db.prepare('SELECT * FROM bookings WHERE volcano_code = ? ORDER BY created_at DESC').all(code);
  const webhooks = db
    .prepare('SELECT * FROM webhook_deliveries WHERE volcano_code = ? ORDER BY id DESC LIMIT 10')
    .all(code);
  res.json({ bookings: rows, webhooks });
});

governanceRouter.get('/manifest/:code/export.csv', (req, res) => {
  const code = String(req.params.code || '').toUpperCase().trim();
  const csv = exportManifestCsv(code);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="manifest-${code}.csv"`);
  res.send(csv);
});

governanceRouter.post('/recall/replay-marapi', requireManagerAuth, async (_req: AuthenticatedRequest, res) => {
  try {
    const marTrail = HERO_TRAILS.find((t) => t.volcanoNameMatch === 'Marapi');
    const code = marTrail?.volcanoCode ?? 'MAR';

    let archiveNotice = '202401090600-ARCHIVE';
    let archiveText =
      'Masyarakat di sekitar Gunung Marapi dan pendaki/pengunjung agar tidak memasuki dan tidak melakukan kegiatan di dalam wilayah radius 4.5 km dari pusat erupsi (Kawah Verbeek) Gunung Marapi.';

    try {
      const filterRes = await magmaClient.filterVolcanoVar(code, '2024-01-01', '2024-01-31', 1);
      const items = filterRes?.data?.data ?? [];
      const found = items.find((it: any) =>
        String(it?.laporan_terakhir?.rekomendasi ?? '').includes('4.5') ||
        String(it?.laporan_terakhir?.rekomendasi ?? '').includes('4,5')
      );
      if (found?.laporan_terakhir) {
        archiveNotice = found.laporan_terakhir.noticenumber ?? archiveNotice;
        archiveText = found.laporan_terakhir.rekomendasi ?? archiveText;
      }
    } catch {
      // Fallback to verified Jan 2024 Marapi archive text if upstream filter is unreachable
    }

    const result = evaluateRecall({
      volcanoCode: code,
      craterLat: -0.381,
      craterLng: 100.473,
      newRadiusKm: 4.5,
      newRecommendationText: archiveText,
      newNoticenumber: archiveNotice,
      sourceLabel: 'Replay Arsip Resmi MAGMA Marapi Jan 2024 (3 km -> 4,5 km)',
    });

    res.json({
      archiveNotice,
      archiveText,
      ...result,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Gagal menjalankan replay arsip Marapi', detail: err?.message });
  }
});

governanceRouter.post('/recall/reset', requireManagerAuth, (req: AuthenticatedRequest, res) => {
  const code = String(req.body?.volcanoCode ?? 'MAR').toUpperCase().trim();
  const now = new Date().toISOString();
  db.prepare("UPDATE bookings SET status = 'ACTIVE', updated_at = ? WHERE volcano_code = ? AND is_simulated_demo = 1").run(
    now,
    code
  );
  res.json({ ok: true, volcanoCode: code });
});
