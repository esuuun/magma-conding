import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/database.js';
import { HERO_TRAILS } from '../data/heroTrails.js';

export const cekIzinRouter = Router();

const bookingSchema = z.object({
  volcanoCode: z.string().min(2).max(6),
  trailId: z.string().min(2).max(64),
  hikerName: z.string().min(2).max(80),
  groupSize: z.number().int().min(1).max(20),
  requestedPosOrder: z.number().int().min(1).max(10),
  acknowledgedVerbatim: z.literal(true),
  varNoticenumber: z.string().min(1).max(64),
  channel: z.enum(['ONLINE_BOOKING', 'QR_BASECAMP']).default('ONLINE_BOOKING'),
});

cekIzinRouter.post('/bookings', (req, res) => {
  const parsed = bookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Data pemesanan tidak valid.', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const trail = HERO_TRAILS.find((t) => t.id === d.trailId && t.volcanoCode === d.volcanoCode);
  if (!trail) {
    res.status(404).json({ error: 'Jalur pendakian tidak ditemukan.' });
    return;
  }

  const gov = db
    .prepare('SELECT * FROM bukti_baca_log WHERE volcano_code = ? ORDER BY id DESC LIMIT 1')
    .get(d.volcanoCode) as Record<string, any> | undefined;

  const maxOrder = gov ? Number(gov.max_allowed_pos_order) : 3;
  if (gov?.decision === 'CLOSED' || maxOrder === 0) {
    res.status(409).json({ error: 'Jalur sedang DITUTUP oleh pengelola berdasarkan rekomendasi PVMBG.' });
    return;
  }

  const approvedOrder = Math.min(d.requestedPosOrder, maxOrder);
  const cp = trail.checkpoints.find((c) => c.order === approvedOrder) ?? trail.checkpoints[0];
  const id = `GRS-${d.volcanoCode}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO bookings (
      id, volcano_code, trail_id, hiker_name, group_size, channel,
      requested_pos_order, approved_pos_order, approved_pos_name, status,
      bukti_baca_id, var_noticenumber_at_booking, acknowledged_verbatim,
      created_at, updated_at, is_simulated_demo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, 1, ?, ?, 1)`
  ).run(
    id,
    d.volcanoCode,
    d.trailId,
    d.hikerName.trim(),
    d.groupSize,
    d.channel,
    d.requestedPosOrder,
    approvedOrder,
    cp.name,
    gov?.id ?? null,
    d.varNoticenumber,
    now,
    now
  );

  res.status(201).json({
    booking: {
      id,
      volcanoCode: d.volcanoCode,
      hikerName: d.hikerName.trim(),
      groupSize: d.groupSize,
      approvedPosOrder: approvedOrder,
      approvedPosName: cp.name,
      wasCappedByCutoff: approvedOrder < d.requestedPosOrder,
      isOverrideRedZone: Boolean(gov?.is_override_red_zone),
      overrideReason: gov?.is_override_red_zone ? gov.reason : null,
      status: 'ACTIVE',
      isSimulatedDemo: true,
      createdAt: now,
    },
  });
});

cekIzinRouter.post('/cek-izin', (req, res) => {
  const code = String(req.body?.volcanoCode ?? '').toUpperCase().trim();
  const requestedPosOrder = Number(req.body?.requestedPosOrder ?? 1);
  const gov = db
    .prepare('SELECT * FROM bukti_baca_log WHERE volcano_code = ? ORDER BY id DESC LIMIT 1')
    .get(code) as Record<string, any> | undefined;

  const maxOrder = gov ? Number(gov.max_allowed_pos_order) : 3;
  const allowed = gov?.decision !== 'CLOSED' && requestedPosOrder <= maxOrder;

  res.json({
    volcanoCode: code,
    requestedPosOrder,
    allowed,
    maxAllowedPosOrder: maxOrder,
    maxAllowedPosName: gov?.max_allowed_pos_name ?? 'Batas Default Aman',
    isOverrideRedZone: Boolean(gov?.is_override_red_zone),
    source: 'MAGMA Indonesia, PVMBG',
    disclaimer: 'Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG.',
  });
});
