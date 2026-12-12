import crypto from 'node:crypto';
import { Router } from 'express';
import {
  cekIzinRequestSchema,
  computeRecordHash,
  confirmBookingSchema,
  COPY,
  formatWib,
  GENESIS_HASH,
  resolveCekIzinStatus,
} from '@garis/core';
import { config } from '../config.js';
import { generateTicketCode } from '../crypto/tokenVault.js';
import { db, logEvent } from '../db/database.js';
import { PartnerRequest, partnerRateLimiter, requirePartnerApiKey } from '../middleware/partnerAuth.js';

export const cekIzinRouter = Router();

export function buildCekIzinPayload(routeId: string, bookingId?: string) {
  const route = db.prepare('SELECT * FROM routes WHERE id = ? AND is_archive_only = 0').get(routeId) as
    | Record<string, any>
    | undefined;
  if (!route) return null;

  const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(route.volcano_code) as Record<string, any>;
  const ver = db
    .prepare('SELECT * FROM rec_versions WHERE volcano_code = ? AND is_archive = 0 ORDER BY created_at DESC LIMIT 1')
    .get(route.volcano_code) as Record<string, any> | undefined;

  const lastFetchAt = volcano?.last_var_at ?? ver?.created_at ?? new Date().toISOString();
  const isStale = (Date.now() - Date.parse(lastFetchAt)) / 1000 > config.STALE_AFTER_S;

  const posts = db.prepare('SELECT * FROM posts WHERE route_id = ? ORDER BY seq ASC').all(routeId) as Array<Record<string, any>>;
  const checks = ver
    ? (db.prepare('SELECT * FROM post_checks WHERE version_id = ?').all(ver.id) as Array<Record<string, any>>)
    : [];
  const checkMap = new Map(checks.map((c) => [c.post_id, c]));

  const limitRow = ver
    ? (db.prepare('SELECT * FROM route_limits WHERE route_id = ? AND version_id = ? AND is_archive = 0 ORDER BY computed_at DESC LIMIT 1').get(routeId, ver.id) as Record<string, any> | undefined)
    : undefined;

  const ack = ver
    ? (db.prepare('SELECT * FROM manager_acks WHERE route_id = ? AND version_id = ? AND is_archive = 0 ORDER BY rowid DESC LIMIT 1').get(routeId, ver.id) as Record<string, any> | undefined)
    : undefined;

  let latestPermit: Record<string, any> | undefined;
  if (bookingId) {
    latestPermit = db
      .prepare(
        `SELECT bp.* FROM booking_permits bp
         JOIN bookings b ON b.id = bp.booking_id
         WHERE (b.external_id = ? OR b.id = ?) AND bp.is_archive = 0
         ORDER BY bp.rowid DESC LIMIT 1`
      )
      .get(bookingId, bookingId) as Record<string, any> | undefined;
  }

  const permitPostId = ack?.permit_post_id ?? limitRow?.limit_post_id ?? null;
  const permitPost = posts.find((p) => p.id === permitPostId) ?? null;

  const { status, status_label } = resolveCekIzinStatus({
    isStale,
    latestPermitStatus: latestPermit?.status ?? null,
    hasAckForCurrentVersion: Boolean(ack),
    latestAckDecision: ack?.decision ?? null,
    permitPostName: permitPost?.name ?? null,
  });

  const permitSeq = permitPost ? Number(permitPost.seq) : 0;
  const enrichedPosts = posts.map((p) => {
    const c = checkMap.get(p.id);
    return {
      ...p,
      state: c?.state ?? 'unchecked',
      krb: c?.krb ?? null,
      krb_volcano: c?.krb_volcano ?? null,
      advisory: c?.advisory ?? null,
      landslide: c?.landslide ?? null,
      ga_flag: c?.ga_flag === 1 ? true : c?.ga_flag === 0 ? false : null,
      permitted: status === 'ok' || status === 'override_open' ? Number(p.seq) <= permitSeq : false,
    };
  });

  return {
    status,
    status_label,
    permit_until_post: permitPost ? { id: permitPost.id, name: permitPost.name } : null,
    layer: (limitRow?.layer ?? 2) as 1 | 2,
    posts: enrichedPosts,
    recommendation: ver
      ? {
          version_id: ver.id,
          level_label: ver.level_label,
          text: ver.rec_text,
          notice_number: ver.notice_number,
          issued_at: ver.issued_at,
          fetched_at: lastFetchAt,
          source_line: COPY.sourceLine(formatWib(ver.issued_at)),
          disclaimer: COPY.disclaimer,
        }
      : null,
    override:
      ack?.decision === 'override' && permitPost
        ? {
            manager_name: ack.manager_name,
            signed_at: ack.signed_at,
            reason: ack.reason,
            permit_until_post: { id: permitPost.id, name: permitPost.name },
            hash: ack.hash,
          }
        : null,
    ticket_url: latestPermit?.ticket_code ? `${config.PUBLIC_BASE_URL}/tiket/${latestPermit.ticket_code}` : null,
    freshness: {
      state: isStale ? 'stale' : 'fresh',
      last_fetch_at: lastFetchAt,
    },
  };
}

cekIzinRouter.post('/cek-izin', partnerRateLimiter, requirePartnerApiKey, (req: PartnerRequest, res) => {
  const parsed = cekIzinRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION', message: 'Permintaan tidak valid.' } });
    return;
  }

  const data = buildCekIzinPayload(parsed.data.route_id, parsed.data.booking_id);
  if (!data) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Jalur ini belum terdaftar di GARIS.' } });
    return;
  }

  logEvent('EVT-05', 'cek_izin_called', {
    booking_id: parsed.data.booking_id ?? null,
    status: data.status,
  });

  res.json(data);
});

cekIzinRouter.post(
  '/bookings/:external_id/confirm',
  partnerRateLimiter,
  requirePartnerApiKey,
  (req: PartnerRequest, res) => {
    const parsed = confirmBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION', message: 'Data konfirmasi pemesanan tidak valid.' } });
      return;
    }

    const current = buildCekIzinPayload(parsed.data.route_id);
    if (!current || !current.recommendation) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Jalur tidak ditemukan.' } });
      return;
    }

    if (
      current.recommendation.version_id !== parsed.data.version_id ||
      current.permit_until_post?.id !== parsed.data.permit_post_id ||
      (current.status !== 'ok' && current.status !== 'override_open')
    ) {
      res.status(409).json({
        error: {
          code: 'VERSION_MISMATCH',
          message: `Rekomendasi PVMBG baru saja berubah. Batas izin sekarang sampai ${current.permit_until_post?.name ?? '-'}.`,
        },
      });
      return;
    }

    const now = new Date().toISOString();
    const bookingId = `bk-${crypto.randomBytes(5).toString('hex')}`;
    const permitId = `perm-${crypto.randomBytes(5).toString('hex')}`;
    const ticketCode = generateTicketCode();
    const extId = String(req.params.external_id);

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO bookings (id, platform_id, external_id, route_id, climb_date, party_size, is_sample, is_archive, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
      ).run(
        bookingId,
        req.platform!.id,
        extId,
        parsed.data.route_id,
        parsed.data.climb_date,
        parsed.data.party_size,
        parsed.data.is_sample ? 1 : 0,
        now
      );

      const prev = db.prepare('SELECT hash FROM booking_permits ORDER BY rowid DESC LIMIT 1').get() as
        | { hash: string }
        | undefined;
      const prevHash = prev?.hash ?? GENESIS_HASH;
      const isOverride = current.status === 'override_open' ? 1 : 0;
      const payload = {
        id: permitId,
        booking_id: bookingId,
        version_id: current.recommendation.version_id,
        ack_id: null,
        permit_post_id: parsed.data.permit_post_id,
        override: isOverride,
        ticket_code: ticketCode,
        status: 'valid',
        is_archive: 0,
        issued_at: now,
      };
      const hash = computeRecordHash(prevHash, payload);

      db.prepare(
        `INSERT INTO booking_permits (id, booking_id, version_id, ack_id, permit_post_id, override, ticket_code, status, is_archive, issued_at, prev_hash, hash)
         VALUES (?, ?, ?, NULL, ?, ?, ?, 'valid', 0, ?, ?, ?)`
      ).run(
        permitId,
        bookingId,
        current.recommendation.version_id,
        parsed.data.permit_post_id,
        isOverride,
        ticketCode,
        now,
        prevHash,
        hash
      );
      db.exec('COMMIT');

      res.status(201).json({
        booking_id: bookingId,
        external_id: extId,
        ticket_code: ticketCode,
        ticket_url: `${config.PUBLIC_BASE_URL}/tiket/${ticketCode}`,
        permit_until_post: current.permit_until_post,
      });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
);
