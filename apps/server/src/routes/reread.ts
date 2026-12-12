import crypto from 'node:crypto';
import { Router } from 'express';
import { computeRecordHash, COPY, formatWib, GENESIS_HASH, rereadResponseSchema } from '@garis/core';
import { generateTicketCode, sha256Hex } from '../crypto/tokenVault.js';
import { db, logEvent } from '../db/database.js';

export const rereadRouter = Router();

rereadRouter.get('/:token', (req, res) => {
  const rawToken = String(req.params.token || '');
  const tokHash = sha256Hex(rawToken);
  const rr = db.prepare('SELECT * FROM reread_responses WHERE token_hash = ?').get(tokHash) as
    | Record<string, any>
    | undefined;

  if (!rr) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Tautan baca ulang tidak ditemukan.' } });
    return;
  }

  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(rr.booking_id) as Record<string, any>;
  const recall = db.prepare('SELECT * FROM recalls WHERE id = ?').get(rr.recall_id) as Record<string, any>;
  const oldVer = recall.old_version_id
    ? (db.prepare('SELECT * FROM rec_versions WHERE id = ?').get(recall.old_version_id) as Record<string, any>)
    : null;
  const newVer = db.prepare('SELECT * FROM rec_versions WHERE id = ?').get(recall.new_version_id) as Record<string, any>;
  const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(booking.route_id) as Record<string, any>;
  const limitRow = db
    .prepare('SELECT * FROM route_limits WHERE route_id = ? AND version_id = ? ORDER BY computed_at DESC LIMIT 1')
    .get(booking.route_id, newVer.id) as Record<string, any> | undefined;
  const newPost = limitRow?.limit_post_id
    ? (db.prepare('SELECT * FROM posts WHERE id = ?').get(limitRow.limit_post_id) as Record<string, any>)
    : null;

  const isExpired = Date.now() > Date.parse(rr.expires_at);

  res.json({
    expired: isExpired,
    responded: Boolean(rr.response),
    response: rr.response,
    responded_at: rr.responded_at,
    booking: { external_id: booking.external_id, climb_date: booking.climb_date, route_name: route.name },
    old_version: oldVer,
    new_version: newVer,
    new_limit_post: newPost ? { id: newPost.id, name: newPost.name } : { id: 'mar-p2', name: 'Pesanggrahan' },
    source_line: COPY.sourceLine(formatWib(newVer.issued_at)),
  });
});

rereadRouter.post('/:token', (req, res) => {
  const parsed = rereadResponseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION', message: 'Pilihan tidak valid.' } });
    return;
  }

  const tokHash = sha256Hex(String(req.params.token || ''));
  const rr = db.prepare('SELECT * FROM reread_responses WHERE token_hash = ?').get(tokHash) as
    | Record<string, any>
    | undefined;

  if (!rr) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Tautan tidak ditemukan.' } });
    return;
  }
  if (rr.response) {
    res.status(409).json({ error: { code: 'ALREADY_SIGNED', message: 'Kamu sudah memberikan jawaban.' } });
    return;
  }

  const now = new Date().toISOString();
  const recall = db.prepare('SELECT * FROM recalls WHERE id = ?').get(rr.recall_id) as Record<string, any>;
  const newStatus = parsed.data.response === 'accept' ? 'valid' : 'cancel_requested';
  const ticketCode = generateTicketCode();
  const permId = `perm-${crypto.randomBytes(5).toString('hex')}`;

  db.exec('BEGIN IMMEDIATE');
  try {
    const prevPerm = db.prepare('SELECT hash FROM booking_permits ORDER BY rowid DESC LIMIT 1').get() as
      | { hash: string }
      | undefined;
    const permPayload = {
      id: permId,
      booking_id: rr.booking_id,
      version_id: recall.new_version_id,
      ack_id: null,
      permit_post_id: 'mar-p2',
      override: 0,
      ticket_code: ticketCode,
      status: newStatus,
      is_archive: 0,
      issued_at: now,
    };
    const permHash = computeRecordHash(prevPerm?.hash ?? GENESIS_HASH, permPayload);

    db.prepare(
      `INSERT INTO booking_permits (id, booking_id, version_id, ack_id, permit_post_id, override, ticket_code, status, is_archive, issued_at, prev_hash, hash)
       VALUES (?, ?, ?, NULL, 'mar-p2', 0, ?, ?, 0, ?, ?, ?)`
    ).run(permId, rr.booking_id, recall.new_version_id, ticketCode, newStatus, now, prevPerm?.hash ?? GENESIS_HASH, permHash);

    const rrNewId = `rr-${crypto.randomBytes(5).toString('hex')}`;
    const prevRr = db.prepare('SELECT hash FROM reread_responses ORDER BY rowid DESC LIMIT 1').get() as
      | { hash: string }
      | undefined;
    const rrPayload = {
      id: rrNewId,
      booking_id: rr.booking_id,
      recall_id: rr.recall_id,
      token_hash: `${tokHash}:done`,
      expires_at: rr.expires_at,
      response: parsed.data.response,
      responded_at: now,
    };
    const rrHash = computeRecordHash(prevRr?.hash ?? GENESIS_HASH, rrPayload);

    db.prepare(
      `INSERT INTO reread_responses (id, booking_id, recall_id, token_hash, expires_at, response, responded_at, prev_hash, hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(rrNewId, rr.booking_id, rr.recall_id, `${tokHash}:done`, rr.expires_at, parsed.data.response, now, prevRr?.hash ?? GENESIS_HASH, rrHash);

    db.exec('COMMIT');

    logEvent('EVT-08', 'reread_responded', {
      booking_id: rr.booking_id,
      response: parsed.data.response,
      minutes_since_recall: 1,
    });

    res.json({
      response: parsed.data.response,
      ticket_code: ticketCode,
      status: newStatus,
    });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});
