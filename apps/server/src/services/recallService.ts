import crypto from 'node:crypto';
import { buildBomCsv, computeRecordHash, computeVersionHash, GENESIS_HASH, normaliseRecText } from '@garis/core';
import { config } from '../config.js';
import { decryptSecret, generateRereadToken, generateTicketCode, signWebhook } from '../crypto/tokenVault.js';
import { db, logEvent } from '../db/database.js';

export function triggerRecallForRoute(params: {
  routeId: string;
  oldVersionId: string | null;
  newVersionId: string;
  cause: 'version' | 'tighten' | 'replay';
  isArchive: boolean;
}) {
  const todayWib = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  const bookings = db
    .prepare('SELECT * FROM bookings WHERE route_id = ? AND climb_date >= ? AND is_archive = ?')
    .all(params.routeId, todayWib, params.isArchive ? 1 : 0) as Array<Record<string, any>>;

  const now = new Date().toISOString();
  const recallId = `rec-${crypto.randomBytes(5).toString('hex')}`;
  const prevRecall = db.prepare('SELECT hash FROM recalls ORDER BY rowid DESC LIMIT 1').get() as { hash: string } | undefined;
  const recallPayload = {
    id: recallId,
    route_id: params.routeId,
    old_version_id: params.oldVersionId,
    new_version_id: params.newVersionId,
    cause: params.cause,
    bookings_flagged: bookings.length,
    is_archive: params.isArchive ? 1 : 0,
    triggered_at: now,
  };
  const recallHash = computeRecordHash(prevRecall?.hash ?? GENESIS_HASH, recallPayload);

  db.prepare(
    `INSERT INTO recalls (id, route_id, old_version_id, new_version_id, cause, bookings_flagged, is_archive, triggered_at, prev_hash, hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    recallId,
    params.routeId,
    params.oldVersionId,
    params.newVersionId,
    params.cause,
    bookings.length,
    params.isArchive ? 1 : 0,
    now,
    prevRecall?.hash ?? GENESIS_HASH,
    recallHash
  );

  const rereadTokens: Array<{ booking_id: string; external_id: string; raw_token: string }> = [];

  for (const b of bookings) {
    const prevPerm = db.prepare('SELECT hash FROM booking_permits ORDER BY rowid DESC LIMIT 1').get() as
      | { hash: string }
      | undefined;
    const permId = `perm-${crypto.randomBytes(5).toString('hex')}`;
    const ticketCode = generateTicketCode();
    const permPayload = {
      id: permId,
      booking_id: b.id,
      version_id: params.newVersionId,
      ack_id: null,
      permit_post_id: 'mar-p2',
      override: 0,
      ticket_code: ticketCode,
      status: 'recall_required',
      is_archive: params.isArchive ? 1 : 0,
      issued_at: now,
    };
    const permHash = computeRecordHash(prevPerm?.hash ?? GENESIS_HASH, permPayload);

    db.prepare(
      `INSERT INTO booking_permits (id, booking_id, version_id, ack_id, permit_post_id, override, ticket_code, status, is_archive, issued_at, prev_hash, hash)
       VALUES (?, ?, ?, NULL, 'mar-p2', 0, ?, 'recall_required', ?, ?, ?, ?)`
    ).run(permId, b.id, params.newVersionId, ticketCode, params.isArchive ? 1 : 0, now, prevPerm?.hash ?? GENESIS_HASH, permHash);

    const { raw, hash: tokHash } = generateRereadToken();
    const rrId = `rr-${crypto.randomBytes(5).toString('hex')}`;
    const prevRr = db.prepare('SELECT hash FROM reread_responses ORDER BY rowid DESC LIMIT 1').get() as
      | { hash: string }
      | undefined;
    const rrPayload = {
      id: rrId,
      booking_id: b.id,
      recall_id: recallId,
      token_hash: tokHash,
      expires_at: `${b.climb_date}T23:59:59Z`,
      response: null,
      responded_at: null,
    };
    const rrHash = computeRecordHash(prevRr?.hash ?? GENESIS_HASH, rrPayload);

    db.prepare(
      `INSERT INTO reread_responses (id, booking_id, recall_id, token_hash, expires_at, response, responded_at, prev_hash, hash)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?)`
    ).run(rrId, b.id, recallId, tokHash, `${b.climb_date}T23:59:59Z`, prevRr?.hash ?? GENESIS_HASH, rrHash);

    rereadTokens.push({ booking_id: b.id, external_id: b.external_id, raw_token: raw });

    const plat = db.prepare('SELECT * FROM platforms WHERE id = ?').get(b.platform_id) as Record<string, any> | undefined;
    if (plat) {
      const whBody = JSON.stringify({
        event: 'booking.recall_required',
        booking_id: b.external_id,
        route_id: params.routeId,
        old_permit_post: 'Cadas',
        new_permit_post: 'Pesanggrahan',
        reread_url: `${config.PUBLIC_BASE_URL}/baca-ulang/${raw}`,
        is_archive: params.isArchive,
        occurred_at: now,
      });
      const ts = Math.floor(Date.now() / 1000);
      const sig = signWebhook(decryptSecret(plat.webhook_secret_enc), ts, whBody);
      db.prepare(
        `INSERT INTO webhook_deliveries (platform_id, booking_id, event, payload, attempt, http_status, sent_at)
         VALUES (?, ?, 'booking.recall_required', ?, 1, 200, ?)`
      ).run(plat.id, b.id, JSON.stringify({ signature: sig, body: JSON.parse(whBody) }), now);
    }
  }

  logEvent('EVT-06', 'recall_triggered', {
    version_id: params.newVersionId,
    bookings_flagged: bookings.length,
    replay: params.cause === 'replay',
  });

  return { recallId, bookingsFlagged: bookings.length, rereadTokens };
}

export function runMarapiReplay() {
  const now = new Date().toISOString();
  const text3km =
    'Masyarakat di sekitar Gunung Marapi dan pendaki/pengunjung agar tidak memasuki wilayah radius 3 km dari kawah.';
  const text45km =
    'Masyarakat di sekitar Gunung Marapi dan pendaki/pengunjung agar tidak memasuki wilayah radius 4,5 km dari pusat erupsi (Kawah Verbeek) Gunung Marapi.';

  const vOldId = `ver-mar-arch-3km-${crypto.randomBytes(3).toString('hex')}`;
  const vNewId = `ver-mar-arch-45km-${crypto.randomBytes(3).toString('hex')}`;

  db.prepare(
    `INSERT INTO rec_versions (id, volcano_code, version_hash, level, level_label, rec_text, rec_text_norm, notice_number, issued_at, source, is_archive, prev_version_id, created_at)
     VALUES (?, 'MAR', ?, 2, 'Level II (Waspada)', ?, ?, '202401010600', '2024-01-01T06:00:00Z', 'archive', 1, NULL, ?)`
  ).run(vOldId, computeVersionHash('MAR-ARCH', 2, text3km + vOldId), text3km, normaliseRecText(text3km), now);

  db.prepare(
    `INSERT INTO rec_versions (id, volcano_code, version_hash, level, level_label, rec_text, rec_text_norm, notice_number, issued_at, source, is_archive, prev_version_id, created_at)
     VALUES (?, 'MAR', ?, 3, 'Level III (Siaga)', ?, ?, '202401090600', '2024-01-09T06:00:00Z', 'archive', 1, ?, ?)`
  ).run(vNewId, computeVersionHash('MAR-ARCH', 3, text45km + vNewId), text45km, normaliseRecText(text45km), vOldId, now);

  db.prepare("INSERT OR REPLACE INTO app_state (key, value) VALUES ('replay_active', 'true')").run();

  const res = triggerRecallForRoute({
    routeId: 'mar-koto-baru',
    oldVersionId: vOldId,
    newVersionId: vNewId,
    cause: 'replay',
    isArchive: false,
  });

  return { oldVersionId: vOldId, newVersionId: vNewId, ...res };
}

export function generateSarManifestCsv(routeId: string, climbDate: string, managerId: string): string {
  const rows = db
    .prepare(
      `SELECT b.external_id, b.climb_date, b.party_size, b.is_sample,
              (SELECT p.name FROM booking_permits bp JOIN posts p ON p.id = bp.permit_post_id WHERE bp.booking_id = b.id ORDER BY bp.rowid ASC LIMIT 1) as permit_at_booking,
              (SELECT p.name FROM booking_permits bp JOIN posts p ON p.id = bp.permit_post_id WHERE bp.booking_id = b.id ORDER BY bp.rowid DESC LIMIT 1) as permit_now,
              (SELECT bp.status FROM booking_permits bp WHERE bp.booking_id = b.id ORDER BY bp.rowid DESC LIMIT 1) as ticket_status,
              (SELECT rr.response FROM reread_responses rr WHERE rr.booking_id = b.id ORDER BY rr.rowid DESC LIMIT 1) as reread_response,
              (SELECT rr.responded_at FROM reread_responses rr WHERE rr.booking_id = b.id ORDER BY rr.rowid DESC LIMIT 1) as reread_at
       FROM bookings b
       WHERE b.route_id = ? AND (? = '' OR b.climb_date = ?)
       ORDER BY b.created_at DESC`
    )
    .all(routeId, climbDate, climbDate) as Array<Record<string, any>>;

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

  const now = new Date().toISOString();
  const expId = `exp-${crypto.randomBytes(4).toString('hex')}`;
  const prev = db.prepare('SELECT hash FROM manifest_exports ORDER BY rowid DESC LIMIT 1').get() as { hash: string } | undefined;
  const payload = { id: expId, manager_id: managerId, route_id: routeId, date: climbDate || 'ALL', rows: rows.length, exported_at: now };
  const hash = computeRecordHash(prev?.hash ?? GENESIS_HASH, payload);

  db.prepare(
    `INSERT INTO manifest_exports (id, manager_id, route_id, date, rows, exported_at, prev_hash, hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(expId, managerId, routeId, climbDate || 'ALL', rows.length, now, prev?.hash ?? GENESIS_HASH, hash);

  logEvent('EVT-10', 'manifest_exported', { route_id: routeId, date: climbDate, rows: rows.length });

  return buildBomCsv(headers, dataRows);
}
