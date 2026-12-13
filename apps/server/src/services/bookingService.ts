import crypto from 'node:crypto';
import { todayWib } from '@garis/core';
import { config } from '../config.js';
import { generateTicketCode } from '../crypto/tokenVault.js';
import { db } from '../db/database.js';
import { buildCekIzinPayload } from '../routes/cekIzin.js';
import { insertPermit } from './recallService.js';

const MAX_DAYS_AHEAD = 90;
const DAY_MS = 86_400_000;

export interface BookingInput {
  platformId: string;
  externalId: string;
  routeId: string;
  climbDate: string;
  partySize: number;
  versionId: string;
  permitPostId: string;
  isSample: boolean;
}

export class BookingError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

function assertBookable(input: BookingInput) {
  if (input.climbDate < todayWib() || input.climbDate > todayWib(Date.now() + MAX_DAYS_AHEAD * DAY_MS)) {
    throw new BookingError(400, 'VALIDATION', `Tanggal harus antara hari ini dan ${MAX_DAYS_AHEAD} hari ke depan.`);
  }

  const current = buildCekIzinPayload(input.routeId);
  if (!current || !current.recommendation) {
    throw new BookingError(404, 'NOT_FOUND', 'Jalur tidak ditemukan atau belum ada rekomendasi MAGMA.');
  }
  if (current.status !== 'ok' && current.status !== 'override_open') {
    throw new BookingError(409, 'NOT_BOOKABLE', `Belum bisa dipesan: ${current.status_label}.`);
  }
  if (current.recommendation.version_id !== input.versionId || current.permit_until_post?.id !== input.permitPostId) {
    throw new BookingError(
      409,
      'VERSION_MISMATCH',
      `Rekomendasi atau batas izin baru saja berubah. Batas sekarang sampai ${current.permit_until_post?.name ?? '-'}.`
    );
  }

  const duplicate = db
    .prepare('SELECT 1 FROM bookings WHERE platform_id = ? AND external_id = ?')
    .get(input.platformId, input.externalId);
  if (duplicate) throw new BookingError(409, 'DUPLICATE', 'Nomor pemesanan ini sudah terdaftar.');

  const { total } = db
    .prepare('SELECT COALESCE(SUM(party_size), 0) as total FROM bookings WHERE route_id = ? AND climb_date = ?')
    .get(input.routeId, input.climbDate) as { total: number };
  const { quota_per_day: quota } = db.prepare('SELECT quota_per_day FROM routes WHERE id = ?').get(input.routeId) as {
    quota_per_day: number;
  };
  if (total + input.partySize > quota) {
    throw new BookingError(409, 'QUOTA_FULL', `Kuota tanggal itu tinggal ${Math.max(0, quota - total)} orang.`);
  }

  return current;
}

export function createBooking(input: BookingInput) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const current = assertBookable(input);
    const now = new Date().toISOString();
    const bookingId = `bk-${crypto.randomBytes(5).toString('hex')}`;
    const ticketCode = generateTicketCode();

    db.prepare(
      `INSERT INTO bookings (id, platform_id, external_id, route_id, climb_date, party_size, is_sample, is_archive, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(bookingId, input.platformId, input.externalId, input.routeId, input.climbDate, input.partySize, input.isSample ? 1 : 0, now);

    insertPermit({
      id: `perm-${crypto.randomBytes(5).toString('hex')}`,
      booking_id: bookingId,
      version_id: input.versionId,
      ack_id: null,
      permit_post_id: input.permitPostId,
      override: current.status === 'override_open' ? 1 : 0,
      ticket_code: ticketCode,
      status: 'valid',
      is_archive: 0,
      issued_at: now,
    });
    db.exec('COMMIT');

    return {
      booking_id: bookingId,
      external_id: input.externalId,
      ticket_code: ticketCode,
      ticket_url: `${config.PUBLIC_BASE_URL}/tiket/${ticketCode}`,
      permit_until_post: current.permit_until_post,
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
