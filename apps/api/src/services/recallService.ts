import crypto from 'node:crypto';
import { config } from '../config.js';
import { db } from '../db/database.js';
import { HERO_TRAILS } from '../data/heroTrails.js';
import { haversineKm } from './hazardAnalyzer.js';

export function signWebhookPayload(payloadString: string): string {
  return crypto.createHmac('sha256', config.WEBHOOK_SECRET).update(payloadString).digest('hex');
}

export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function evaluateRecall(params: {
  volcanoCode: string;
  craterLat: number;
  craterLng: number;
  newRadiusKm: number;
  newRecommendationText: string;
  newNoticenumber: string;
  sourceLabel: string;
}) {
  const trail = HERO_TRAILS.find((t) => t.volcanoCode === params.volcanoCode);
  const bookings = db
    .prepare("SELECT * FROM bookings WHERE volcano_code = ? AND status IN ('ACTIVE', 'RECALL_REQUIRED')")
    .all(params.volcanoCode) as Array<Record<string, any>>;

  const affected: Array<Record<string, any>> = [];
  const now = new Date().toISOString();

  for (const b of bookings) {
    const cp = trail?.checkpoints.find((c) => c.order === b.approved_pos_order);
    const distKm = cp ? haversineKm(params.craterLat, params.craterLng, cp.lat, cp.lng) : 0;
    if (distKm <= params.newRadiusKm) {
      db.prepare("UPDATE bookings SET status = 'RECALL_REQUIRED', updated_at = ? WHERE id = ?").run(now, b.id);
      affected.push({ ...b, status: 'RECALL_REQUIRED', distanceToCraterKm: distKm });
    }
  }

  const webhookBody = JSON.stringify({
    event: 'RECOMMENDATION_RECALL_TRIGGERED',
    volcanoCode: params.volcanoCode,
    varNoticenumber: params.newNoticenumber,
    newRadiusKm: params.newRadiusKm,
    sourceLabel: params.sourceLabel,
    affectedBookingIds: affected.map((a) => a.id),
    triggeredAt: now,
  });

  const signature = signWebhookPayload(webhookBody);
  db.prepare(
    `INSERT INTO webhook_deliveries (event_type, target_url, volcano_code, payload, signature_hmac, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'RECOMMENDATION_RECALL_TRIGGERED',
    'https://booking-mitra.example.id/webhooks/garis',
    params.volcanoCode,
    webhookBody,
    signature,
    'DELIVERED_SIMULATED',
    now
  );

  return {
    affectedCount: affected.length,
    affectedBookings: affected,
    webhookSignature: signature,
  };
}

export function exportManifestCsv(volcanoCode: string): string {
  const rows = db
    .prepare('SELECT * FROM bookings WHERE volcano_code = ? ORDER BY created_at DESC')
    .all(volcanoCode) as Array<Record<string, any>>;

  const headers = [
    'ID_Booking',
    'Nama_Pendaki',
    'Jumlah_Anggota',
    'Kanal',
    'Pos_Disetujui',
    'Status',
    'Notice_VAR',
    'Simulasi_Demo',
  ];

  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.hiker_name,
        r.group_size,
        r.channel,
        r.approved_pos_name,
        r.status,
        r.var_noticenumber_at_booking,
        r.is_simulated_demo ? 'YA' : 'TIDAK',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}
