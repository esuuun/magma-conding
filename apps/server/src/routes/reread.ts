import crypto from 'node:crypto';
import { Router } from 'express';
import { computeRecordHash, COPY, formatIssued, rereadResponseSchema } from '@garis/core';
import { generateTicketCode, sha256Hex } from '../crypto/tokenVault.js';
import { db, lastHash, logEvent } from '../db/database.js';
import { effectivePermit, getPost, latestPermitOfBooking } from '../services/permitService.js';
import { insertPermit } from '../services/recallService.js';

export const rereadRouter = Router();

function findRequest(rawToken: string) {
  const tokenHash = sha256Hex(rawToken);
  const request = db.prepare('SELECT * FROM reread_responses WHERE token_hash = ?').get(tokenHash) as
    | Record<string, any>
    | undefined;
  // Records are append-only, so an answer is a second row
  const answer = db.prepare('SELECT * FROM reread_responses WHERE token_hash = ?').get(`${tokenHash}:done`) as
    | Record<string, any>
    | undefined;
  return { tokenHash, request, answer };
}

/** A replayed recall keeps its simulated limit; a real one follows the current decision. */
function permitFor(bookingId: string, routeId: string, isArchive: boolean) {
  if (!isArchive) return effectivePermit(routeId);
  const simulated = db
    .prepare("SELECT permit_post_id, version_id FROM booking_permits WHERE booking_id = ? AND status = 'recall_required' AND is_archive = 1 ORDER BY rowid DESC LIMIT 1")
    .get(bookingId) as { permit_post_id: string | null; version_id: string } | undefined;
  return { post: getPost(simulated?.permit_post_id) ?? null, closed: false, versionId: simulated?.version_id ?? null };
}

const versionById = (id: string | null) =>
  id ? (db.prepare('SELECT * FROM rec_versions WHERE id = ?').get(id) as Record<string, any>) : null;

rereadRouter.get('/:token', (req, res) => {
  const { request, answer } = findRequest(String(req.params.token || ''));
  if (!request) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Tautan baca ulang tidak ditemukan.' } });
    return;
  }

  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(request.booking_id) as Record<string, any>;
  const recall = db.prepare('SELECT * FROM recalls WHERE id = ?').get(request.recall_id) as Record<string, any>;
  const newVersion = versionById(recall.new_version_id)!;
  const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(booking.route_id) as Record<string, any>;
  const permit = permitFor(booking.id, booking.route_id, Boolean(recall.is_archive));
  const history = db
    .prepare('SELECT permit_post_id, version_id, status FROM booking_permits WHERE booking_id = ? ORDER BY rowid DESC')
    .all(booking.id) as Array<{ permit_post_id: string | null; version_id: string | null; status: string }>;
  // Compare with the permit the hiker last held, not only the previous recall (EC-44)
  const previousIdx = history.findIndex((h) => h.status === 'valid');
  const previous = previousIdx >= 0 ? history[previousIdx] : undefined;
  const changesSinceAccepted = (previousIdx >= 0 ? history.slice(0, previousIdx) : history).filter(
    (h) => h.status === 'recall_required'
  ).length;
  const oldVersion = versionById(previous?.version_id ?? null) ?? versionById(recall.old_version_id);
  const posts = db
    .prepare('SELECT id, name, seq FROM posts WHERE route_id = ? ORDER BY seq ASC')
    .all(booking.route_id) as Array<{ id: string; name: string; seq: number }>;
  const oldPost = getPost(previous?.permit_post_id);

  res.json({
    expired: Date.now() > Date.parse(request.expires_at),
    responded: Boolean(answer),
    response: answer?.response ?? null,
    responded_at: answer?.responded_at ?? null,
    is_archive: Boolean(recall.is_archive),
    booking: { external_id: booking.external_id, climb_date: booking.climb_date, route_name: route.name },
    old_version: oldVersion,
    new_version: newVersion,
    old_limit_post_name: oldPost?.name ?? null,
    old_limit_post: oldPost ? { id: oldPost.id, name: oldPost.name } : null,
    posts,
    changes_since_accepted: changesSinceAccepted,
    new_limit_post: permit.post ? { id: permit.post.id, name: permit.post.name } : null,
    route_closed: permit.closed,
    source_line: COPY.sourceLine(`Diterbitkan ${formatIssued(newVersion.issued_at)}`),
  });
});

rereadRouter.post('/:token', (req, res) => {
  const parsed = rereadResponseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION', message: 'Pilihan tidak valid.' } });
    return;
  }

  const { tokenHash, request, answer } = findRequest(String(req.params.token || ''));
  if (!request) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Tautan tidak ditemukan.' } });
    return;
  }
  if (answer) {
    res.status(409).json({ error: { code: 'ALREADY_SIGNED', message: 'Kamu sudah memberikan jawaban.' } });
    return;
  }
  if (Date.now() > Date.parse(request.expires_at)) {
    res.status(410).json({ error: { code: 'EXPIRED', message: 'Tautan baca ulang sudah kedaluwarsa.' } });
    return;
  }

  const booking = db.prepare('SELECT route_id FROM bookings WHERE id = ?').get(request.booking_id) as { route_id: string };
  const recall = db.prepare('SELECT * FROM recalls WHERE id = ?').get(request.recall_id) as Record<string, any>;
  const permit = permitFor(request.booking_id, booking.route_id, Boolean(recall.is_archive));
  const accepting = parsed.data.response === 'accept';
  if (accepting && !permit.post) {
    res.status(409).json({ error: { code: 'ROUTE_CLOSED', message: 'Jalur ditutup. Hanya pembatalan yang bisa diajukan.' } });
    return;
  }

  const status = accepting ? 'valid' : 'cancel_requested';
  const ticketCode = generateTicketCode();
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    insertPermit({
      id: `perm-${crypto.randomBytes(5).toString('hex')}`,
      booking_id: request.booking_id,
      version_id: permit.versionId ?? recall.new_version_id,
      ack_id: null,
      permit_post_id: permit.post?.id ?? latestPermitOfBooking(request.booking_id)?.permit_post_id ?? null,
      override: 0,
      ticket_code: ticketCode,
      status,
      is_archive: recall.is_archive ? 1 : 0,
      issued_at: now,
    });

    const payload = {
      id: `rr-${crypto.randomBytes(5).toString('hex')}`,
      booking_id: request.booking_id,
      recall_id: request.recall_id,
      token_hash: `${tokenHash}:done`,
      expires_at: request.expires_at,
      response: parsed.data.response,
      responded_at: now,
    };
    const prevHash = lastHash('reread_responses');
    db.prepare(
      `INSERT INTO reread_responses (id, booking_id, recall_id, token_hash, expires_at, response, responded_at, prev_hash, hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      payload.id,
      payload.booking_id,
      payload.recall_id,
      payload.token_hash,
      payload.expires_at,
      payload.response,
      payload.responded_at,
      prevHash,
      computeRecordHash(prevHash, payload)
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  logEvent('EVT-08', 'reread_responded', {
    booking_id: request.booking_id,
    response: parsed.data.response,
    minutes_since_recall: Math.round((Date.now() - Date.parse(recall.triggered_at)) / 60000),
  });

  res.json({ response: parsed.data.response, ticket_code: ticketCode, status });
});
