import { Router } from 'express';
import { COPY, formatIssued, formatWib, todayWib } from '@garis/core';
import { db, getState, logEvent } from '../db/database.js';
import { getPost, latestPermitOfBooking } from '../services/permitService.js';
import { buildCekIzinPayload } from './cekIzin.js';

export const publicRouter = Router();

publicRouter.get('/tiket/:code', (req, res) => {
  const code = String(req.params.code || '').toUpperCase().trim();
  const issued = db.prepare('SELECT booking_id FROM booking_permits WHERE ticket_code = ?').get(code) as
    | { booking_id: string }
    | undefined;

  if (!issued) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Tiket tidak ditemukan.' } });
    return;
  }

  // Any QR ever issued shows the booking's CURRENT permit, so a recalled ticket cannot look valid
  const permit = latestPermitOfBooking(issued.booking_id)!;
  const booking = db
    .prepare(
      `SELECT b.*, r.name as route_name, v.name as volcano_name, v.code as volcano_code
       FROM bookings b JOIN routes r ON r.id = b.route_id JOIN volcanoes v ON v.code = r.volcano_code
       WHERE b.id = ?`
    )
    .get(issued.booking_id) as Record<string, any>;
  const version = db.prepare('SELECT * FROM rec_versions WHERE id = ?').get(permit.version_id) as
    | Record<string, any>
    | undefined;
  const ack = db
    .prepare(
      `SELECT manager_name, reason, signed_at, hash, decision FROM manager_acks
       WHERE route_id = ? AND version_id = ? ORDER BY rowid DESC LIMIT 1`
    )
    .get(booking.route_id, permit.version_id) as Record<string, any> | undefined;

  const rereadLink =
    booking.is_sample && permit.status === 'recall_required'
      ? (db
          .prepare('SELECT raw_token FROM sample_reread_links WHERE booking_id = ? ORDER BY rowid DESC LIMIT 1')
          .get(booking.id) as { raw_token: string } | undefined)
      : undefined;

  logEvent('EVT-09', 'ticket_page_viewed', { route_id: booking.route_id, source: 'qr' });

  // Zero personal data returned (UU No. 27/2022)
  res.json({
    ticket_code: permit.ticket_code,
    external_id: booking.external_id,
    route_id: booking.route_id,
    route_name: booking.route_name,
    volcano_code: booking.volcano_code,
    volcano_name: booking.volcano_name,
    climb_date: booking.climb_date,
    party_size: booking.party_size,
    is_sample: Boolean(booking.is_sample),
    is_past: booking.climb_date < todayWib(),
    is_future: booking.climb_date > todayWib(),
    status_since: permit.issued_at,
    reread_path: rereadLink ? `/baca-ulang/${rereadLink.raw_token}` : null,
    permit_post_name: getPost(permit.permit_post_id)?.name ?? null,
    status: permit.status,
    status_label: COPY.ticketStatusLabels[permit.status as keyof typeof COPY.ticketStatusLabels] ?? permit.status,
    level_label: version?.level_label ?? null,
    override:
      permit.override && ack?.decision === 'override'
        ? { manager_name: ack.manager_name, reason: ack.reason, signed_at: ack.signed_at, hash: ack.hash }
        : null,
    source_line: COPY.sourceLine(`Diterbitkan ${formatIssued(version?.issued_at)}`),
  });
});

publicRouter.get('/status/:route_id', (req, res) => {
  const routeId = String(req.params.route_id || '');
  const bookingId = typeof req.query.booking_id === 'string' ? req.query.booking_id.slice(0, 64) : undefined;
  const data = buildCekIzinPayload(routeId, bookingId);
  if (!data) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Jalur tidak ditemukan.' } });
    return;
  }

  const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(routeId) as Record<string, any>;
  const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(route.volcano_code) as Record<string, any>;
  const cctv = db
    .prepare('SELECT * FROM cctv_frames WHERE volcano_code = ? ORDER BY captured_at DESC LIMIT 1')
    .get(route.volcano_code) as Record<string, any> | undefined;
  const countRow = db
    .prepare('SELECT COALESCE(SUM(party_size), 0) as total FROM bookings WHERE route_id = ? AND climb_date = ? AND is_archive = 0')
    .get(routeId, todayWib()) as { total: number };

  logEvent('EVT-09', 'status_page_viewed', { route_id: routeId, source: 'link' });

  res.json({
    route: { id: route.id, name: route.name, volcano_code: volcano.code, volcano_name: volcano.name },
    ...data,
    cctv: cctv ?? null,
    today_climbers_count: countRow.total,
    replay_active: getState('replay_active') === 'true',
  });
});

publicRouter.get('/volcanoes/:code/history', (req, res) => {
  const code = String(req.params.code || '').toUpperCase().trim();
  const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(code) as Record<string, any> | undefined;
  if (!volcano) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Gunung api tidak ditemukan.' } });
    return;
  }

  // Live versions first (newest on top), then the clearly labelled archive
  const versions = db
    .prepare('SELECT * FROM rec_versions WHERE volcano_code = ? ORDER BY is_archive ASC, rowid DESC')
    .all(code) as Array<Record<string, any>>;

  res.json({
    volcano,
    versions,
    source_line: COPY.sourceLine(
      volcano.last_var_at ? `Diperbarui ${formatWib(volcano.last_var_at)}` : 'Data belum tersedia'
    ),
  });
});

publicRouter.get('/sample-bookings', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT b.id, b.external_id, b.route_id, b.climb_date, b.party_size,
              bp.ticket_code, bp.status as permit_status, p.name as permit_post_name
       FROM bookings b
       LEFT JOIN booking_permits bp ON bp.rowid = (SELECT MAX(rowid) FROM booking_permits WHERE booking_id = b.id)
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
