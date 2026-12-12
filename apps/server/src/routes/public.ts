import { Router } from 'express';
import { COPY, formatWib } from '@garis/core';
import { db, logEvent } from '../db/database.js';
import { buildCekIzinPayload } from './cekIzin.js';

export const publicRouter = Router();

publicRouter.get('/tiket/:code', (req, res) => {
  const code = String(req.params.code || '').toUpperCase().trim();
  const row = db
    .prepare(
      `SELECT bp.*, b.external_id, b.climb_date, b.party_size, b.route_id, b.is_sample,
              r.name as route_name, v.name as volcano_name, v.code as volcano_code,
              p.name as permit_post_name, rv.level_label, rv.rec_text, rv.issued_at as rec_issued_at
       FROM booking_permits bp
       JOIN bookings b ON b.id = bp.booking_id
       JOIN routes r ON r.id = b.route_id
       JOIN volcanoes v ON v.code = r.volcano_code
       LEFT JOIN posts p ON p.id = bp.permit_post_id
       LEFT JOIN rec_versions rv ON rv.id = bp.version_id
       WHERE bp.ticket_code = ?
       ORDER BY bp.rowid DESC LIMIT 1`
    )
    .get(code) as Record<string, any> | undefined;

  if (!row) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Tiket tidak ditemukan.' } });
    return;
  }

  const ack = db
    .prepare('SELECT manager_name, reason, signed_at, hash FROM manager_acks WHERE route_id = ? AND version_id = ? AND decision = "override" ORDER BY rowid DESC LIMIT 1')
    .get(row.route_id, row.version_id) as Record<string, any> | undefined;

  logEvent('EVT-09', 'ticket_page_viewed', { route_id: row.route_id, source: 'qr', offline: false });

  // Zero personal data returned (UU No. 27/2022)
  res.json({
    ticket_code: row.ticket_code,
    external_id: row.external_id,
    route_id: row.route_id,
    route_name: row.route_name,
    volcano_code: row.volcano_code,
    volcano_name: row.volcano_name,
    climb_date: row.climb_date,
    party_size: row.party_size,
    is_sample: Boolean(row.is_sample),
    permit_post_name: row.permit_post_name ?? 'Belum ditetapkan',
    status: row.status,
    status_label: COPY.ticketStatusLabels[row.status as keyof typeof COPY.ticketStatusLabels] ?? row.status,
    level_label: row.level_label,
    override: ack
      ? {
          manager_name: ack.manager_name,
          reason: ack.reason,
          signed_at: ack.signed_at,
          hash: ack.hash,
        }
      : null,
    source_line: COPY.sourceLine(formatWib(row.rec_issued_at ?? row.issued_at)),
  });
});

publicRouter.get('/status/:route_id', (req, res) => {
  const routeId = String(req.params.route_id || '');
  const data = buildCekIzinPayload(routeId);
  if (!data) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Jalur tidak ditemukan.' } });
    return;
  }

  const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(routeId) as Record<string, any>;
  const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(route.volcano_code) as Record<string, any>;
  const cctv = db
    .prepare('SELECT * FROM cctv_frames WHERE volcano_code = ? ORDER BY captured_at DESC LIMIT 1')
    .get(route.volcano_code) as Record<string, any> | undefined;

  const todayWib = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  const countRow = db
    .prepare('SELECT COALESCE(SUM(party_size), 0) as total FROM bookings WHERE route_id = ? AND climb_date = ? AND is_archive = 0')
    .get(routeId, todayWib) as { total: number };

  const replayActive =
    (db.prepare("SELECT value FROM app_state WHERE key = 'replay_active'").get() as { value: string } | undefined)
      ?.value === 'true';

  logEvent('EVT-09', 'status_page_viewed', { route_id: routeId, source: 'link', offline: false });

  res.json({
    route: { id: route.id, name: route.name, volcano_code: volcano.code, volcano_name: volcano.name },
    ...data,
    cctv: cctv ?? null,
    today_climbers_count: countRow.total,
    replay_active: replayActive,
  });
});

publicRouter.get('/volcanoes/:code/history', (req, res) => {
  const code = String(req.params.code || '').toUpperCase().trim();
  const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(code) as Record<string, any> | undefined;
  if (!volcano) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Gunung api tidak ditemukan.' } });
    return;
  }

  const versions = db
    .prepare('SELECT * FROM rec_versions WHERE volcano_code = ? ORDER BY issued_at DESC, created_at DESC')
    .all(code) as Array<Record<string, any>>;

  res.json({
    volcano,
    versions,
    source_line: COPY.sourceLine(formatWib(volcano.last_var_at ?? new Date().toISOString())),
  });
});

publicRouter.get('/sample-bookings', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT b.*, r.name as route_name, bp.ticket_code, bp.status as permit_status, p.name as permit_post_name,
              (SELECT rr.token_hash FROM reread_responses rr WHERE rr.booking_id = b.id ORDER BY rr.rowid DESC LIMIT 1) as has_reread
       FROM bookings b
       JOIN routes r ON r.id = b.route_id
       LEFT JOIN booking_permits bp ON bp.id = (SELECT id FROM booking_permits WHERE booking_id = b.id ORDER BY rowid DESC LIMIT 1)
       LEFT JOIN posts p ON p.id = bp.permit_post_id
       WHERE b.is_sample = 1
       ORDER BY b.created_at DESC LIMIT 20`
    )
    .all();
  res.json({ bookings: rows });
});

publicRouter.post('/webhook-sink', (_req, res) => {
  res.json({ received: true });
});
