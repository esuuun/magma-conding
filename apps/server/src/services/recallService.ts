import crypto from 'node:crypto';
import { buildBomCsv, computeRecordHash, computeVersionHash, GENESIS_HASH, normaliseRecText, todayWib } from '@garis/core';
import { config } from '../config.js';
import { decryptSecret, generateRereadToken, generateTicketCode } from '../crypto/tokenVault.js';
import { db, lastHash, logEvent } from '../db/database.js';
import { effectivePermit, getPost, latestPermitOfBooking } from './permitService.js';
import { deliverWebhooks, WebhookJob } from './webhookService.js';

export type RecallCause = 'version' | 'tighten' | 'replay';

interface RecallParams {
  routeId: string;
  oldVersionId: string | null;
  newVersionId: string;
  cause: RecallCause;
  /** Replay only: the limit of the simulated archive version, never a live one. */
  simulatedPermitPostId?: string | null;
}

function insertPermit(payload: Record<string, unknown> & { [key: string]: any }) {
  const prevHash = lastHash('booking_permits');
  db.prepare(
    `INSERT INTO booking_permits (id, booking_id, version_id, ack_id, permit_post_id, override, ticket_code, status, is_archive, issued_at, prev_hash, hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    payload.id,
    payload.booking_id,
    payload.version_id,
    payload.ack_id,
    payload.permit_post_id,
    payload.override,
    payload.ticket_code,
    payload.status,
    payload.is_archive,
    payload.issued_at,
    prevHash,
    computeRecordHash(prevHash, payload)
  );
}

export { insertPermit };

function insertRecall(params: RecallParams, flagged: number): string {
  const id = `rec-${crypto.randomBytes(5).toString('hex')}`;
  const payload = {
    id,
    route_id: params.routeId,
    old_version_id: params.oldVersionId,
    new_version_id: params.newVersionId,
    cause: params.cause,
    bookings_flagged: flagged,
    is_archive: params.cause === 'replay' ? 1 : 0,
    triggered_at: new Date().toISOString(),
  };
  const prevHash = lastHash('recalls');
  db.prepare(
    `INSERT INTO recalls (id, route_id, old_version_id, new_version_id, cause, bookings_flagged, is_archive, triggered_at, prev_hash, hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    payload.route_id,
    payload.old_version_id,
    payload.new_version_id,
    payload.cause,
    payload.bookings_flagged,
    payload.is_archive,
    payload.triggered_at,
    prevHash,
    computeRecordHash(prevHash, payload)
  );
  return id;
}

function insertRereadRequest(bookingId: string, recallId: string, climbDate: string): string {
  const { raw, hash: tokenHash } = generateRereadToken();
  const payload = {
    id: `rr-${crypto.randomBytes(5).toString('hex')}`,
    booking_id: bookingId,
    recall_id: recallId,
    token_hash: tokenHash,
    expires_at: `${climbDate}T23:59:59+07:00`,
    response: null,
    responded_at: null,
  };
  const prevHash = lastHash('reread_responses');
  db.prepare(
    `INSERT INTO reread_responses (id, booking_id, recall_id, token_hash, expires_at, response, responded_at, prev_hash, hash)
     VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?)`
  ).run(payload.id, bookingId, recallId, tokenHash, payload.expires_at, prevHash, computeRecordHash(prevHash, payload));
  return raw;
}

/** Bookings that the change actually affects. */
function affectedBookings(params: RecallParams) {
  const rows = db
    .prepare(
      // A replay is a rehearsal: it must never recall a real booking
      `SELECT * FROM bookings WHERE route_id = ? AND climb_date >= ? AND is_archive = 0 AND (? = 0 OR is_sample = 1)`
    )
    .all(params.routeId, todayWib(), params.cause === 'replay' ? 1 : 0) as Array<Record<string, any>>;

  const now = effectivePermit(params.routeId);
  return rows.filter((booking) => {
    const permit = latestPermitOfBooking(booking.id);
    if (permit?.status === 'cancel_requested') return false;
    if (params.cause !== 'tighten') return true;
    const held = getPost(permit?.permit_post_id);
    return now.closed || !held || !now.post || held.seq > now.post.seq;
  });
}

export async function triggerRecallForRoute(params: RecallParams) {
  const bookings = affectedBookings(params);
  const recallId = insertRecall(params, bookings.length);
  const next =
    params.cause === 'replay'
      ? { post: getPost(params.simulatedPermitPostId) ?? null, closed: false }
      : effectivePermit(params.routeId);
  const rereadTokens: Array<{ booking_id: string; external_id: string; raw_token: string }> = [];
  const jobs: WebhookJob[] = [];
  const now = new Date().toISOString();

  for (const b of bookings) {
    const previous = latestPermitOfBooking(b.id);
    insertPermit({
      id: `perm-${crypto.randomBytes(5).toString('hex')}`,
      booking_id: b.id,
      version_id: params.newVersionId,
      ack_id: null,
      permit_post_id: next.post?.id ?? null,
      override: 0,
      ticket_code: generateTicketCode(),
      status: 'recall_required',
      is_archive: params.cause === 'replay' ? 1 : 0,
      issued_at: now,
    });

    const raw = insertRereadRequest(b.id, recallId, b.climb_date);
    rereadTokens.push({ booking_id: b.id, external_id: b.external_id, raw_token: raw });
    // The sample platform is GARIS's own demo app, so it keeps the link like a partner would
    if (b.is_sample) {
      db.prepare('INSERT INTO sample_reread_links (booking_id, raw_token, created_at) VALUES (?, ?, ?)').run(b.id, raw, now);
    }

    const plat = db.prepare('SELECT * FROM platforms WHERE id = ?').get(b.platform_id) as Record<string, any> | undefined;
    if (plat) {
      jobs.push({
        platformId: plat.id,
        bookingId: b.id,
        url: plat.webhook_url,
        secret: decryptSecret(plat.webhook_secret_enc),
        event: 'booking.recall_required',
        body: {
          event: 'booking.recall_required',
          booking_id: b.external_id,
          route_id: params.routeId,
          old_permit_post: getPost(previous?.permit_post_id)?.name ?? null,
          new_permit_post: next.post?.name ?? null,
          route_closed: next.closed,
          reread_url: `${config.PUBLIC_BASE_URL}/baca-ulang/${raw}`,
          is_archive: params.cause === 'replay',
          occurred_at: now,
        },
      });
    }
  }

  logEvent('EVT-06', 'recall_triggered', {
    version_id: params.newVersionId,
    bookings_flagged: bookings.length,
    replay: params.cause === 'replay',
  });

  await deliverWebhooks(jobs);
  return { recallId, bookingsFlagged: bookings.length, rereadTokens };
}

/** Short summaries of the January 2024 change. Labelled as summaries, never as verbatim MAGMA text. */
const ARCHIVE_VERSIONS = [
  {
    id: 'ver-mar-arch-3km',
    level: 2,
    levelLabel: 'Level II (Waspada)',
    text: 'Masyarakat di sekitar Gunung Marapi dan pendaki/pengunjung agar tidak memasuki wilayah radius 3 km dari kawah.',
    issuedAt: '2024-01-01',
    prevId: null,
    radiusKm: 3,
  },
  {
    id: 'ver-mar-arch-45km',
    level: 3,
    levelLabel: 'Level III (Siaga)',
    text: 'Masyarakat di sekitar Gunung Marapi dan pendaki/pengunjung agar tidak memasuki wilayah radius 4,5 km dari pusat erupsi (Kawah Verbeek) Gunung Marapi.',
    issuedAt: '2024-01-09',
    prevId: 'ver-mar-arch-3km',
    radiusKm: 4.5,
  },
] as const;

export async function runMarapiReplay() {
  const now = new Date().toISOString();
  for (const v of ARCHIVE_VERSIONS) {
    db.prepare(
      `INSERT OR IGNORE INTO rec_versions (id, volcano_code, version_hash, level, level_label, rec_text, rec_text_norm, notice_number, issued_at, source, is_archive, prev_version_id, created_at)
       VALUES (?, 'MAR', ?, ?, ?, ?, ?, 'ARSIP', ?, 'archive', 1, ?, ?)`
    ).run(v.id, computeVersionHash('MAR-ARCH', v.level, v.text), v.level, v.levelLabel, v.text, normaliseRecText(v.text), v.issuedAt, v.prevId, now);
  }

  const [before, after] = ARCHIVE_VERSIONS;
  // Simulation only: the furthest post still outside the archived radius
  const outside = db
    .prepare("SELECT id FROM posts WHERE route_id = 'mar-koto-baru' AND crater_km > ? ORDER BY seq DESC LIMIT 1")
    .get(after.radiusKm) as { id: string } | undefined;
  const res = await triggerRecallForRoute({
    routeId: 'mar-koto-baru',
    oldVersionId: before.id,
    newVersionId: after.id,
    cause: 'replay',
    simulatedPermitPostId: outside?.id ?? null,
  });

  return { oldVersionId: before.id, newVersionId: after.id, ...res };
}

export function manifestRows(routeId: string, climbDate: string) {
  return db
    .prepare(
      `SELECT b.id, b.external_id, b.climb_date, b.party_size, b.is_sample,
              (SELECT p.name FROM booking_permits bp JOIN posts p ON p.id = bp.permit_post_id WHERE bp.booking_id = b.id ORDER BY bp.rowid ASC LIMIT 1) as permit_at_booking,
              (SELECT p.name FROM booking_permits bp LEFT JOIN posts p ON p.id = bp.permit_post_id WHERE bp.booking_id = b.id ORDER BY bp.rowid DESC LIMIT 1) as permit_now,
              (SELECT bp.status FROM booking_permits bp WHERE bp.booking_id = b.id ORDER BY bp.rowid DESC LIMIT 1) as ticket_status,
              (SELECT rr.response FROM reread_responses rr WHERE rr.booking_id = b.id ORDER BY rr.rowid DESC LIMIT 1) as reread_response,
              (SELECT rr.responded_at FROM reread_responses rr WHERE rr.booking_id = b.id ORDER BY rr.rowid DESC LIMIT 1) as reread_at
       FROM bookings b
       WHERE b.route_id = ? AND (? = '' OR b.climb_date = ?)
       ORDER BY b.created_at DESC`
    )
    .all(routeId, climbDate, climbDate) as Array<Record<string, any>>;
}

export function generateSarManifestCsv(routeId: string, climbDate: string, managerId: string): string {
  const rows = manifestRows(routeId, climbDate);
  const headers = [
    'booking_id',
    'climb_date',
    'party_size',
    'permit_post_at_booking',
    'permit_post_now',
    'ticket_status',
    'reread_response',
    'reread_at',
    'is_sample',
  ];
  const dataRows = rows.map((r) => [
    r.external_id,
    r.climb_date,
    r.party_size,
    r.permit_at_booking ?? '-',
    r.permit_now ?? '-',
    r.ticket_status ?? 'valid',
    r.reread_response ?? '-',
    r.reread_at ?? '-',
    r.is_sample ? 'contoh' : 'asli',
  ]);

  const payload = {
    id: `exp-${crypto.randomBytes(4).toString('hex')}`,
    manager_id: managerId,
    route_id: routeId,
    date: climbDate || 'ALL',
    rows: rows.length,
    exported_at: new Date().toISOString(),
  };
  const prevHash = lastHash('manifest_exports');
  db.prepare(
    `INSERT INTO manifest_exports (id, manager_id, route_id, date, rows, exported_at, prev_hash, hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(payload.id, managerId, routeId, payload.date, payload.rows, payload.exported_at, prevHash, computeRecordHash(prevHash, payload));

  logEvent('EVT-10', 'manifest_exported', { route_id: routeId, date: climbDate, rows: rows.length });
  return buildBomCsv(headers, dataRows);
}
