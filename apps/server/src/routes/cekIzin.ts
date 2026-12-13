import { Response, Router } from 'express';
import {
  cekIzinRequestSchema,
  confirmBookingSchema,
  COPY,
  formatIssued,
  resolveCekIzinStatus,
} from '@garis/core';
import { config } from '../config.js';
import { db, getState, logEvent } from '../db/database.js';
import { PartnerRequest, partnerRateLimiter, requirePartnerApiKey } from '../middleware/partnerAuth.js';
import { BookingError, createBooking } from '../services/bookingService.js';
import { currentAck, currentLimit, currentVersion } from '../services/permitService.js';

export const cekIzinRouter = Router();

export const EXTERNAL_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function buildCekIzinPayload(routeId: string, bookingId?: string) {
  const route = db.prepare('SELECT * FROM routes WHERE id = ? AND is_archive_only = 0').get(routeId) as
    | Record<string, any>
    | undefined;
  if (!route) return null;

  const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(route.volcano_code) as Record<string, any>;
  const ver = currentVersion(route.volcano_code);

  // No successful MAGMA fetch = stale. Cached data is never presented as current (§8.4).
  const lastFetchAt: string | null = volcano?.last_var_at ?? null;
  const isStale = !ver || !lastFetchAt || (Date.now() - Date.parse(lastFetchAt)) / 1000 > config.STALE_AFTER_S;

  const posts = db.prepare('SELECT * FROM posts WHERE route_id = ? ORDER BY seq ASC').all(routeId) as Array<Record<string, any>>;
  const checks = ver
    ? (db.prepare('SELECT * FROM post_checks WHERE version_id = ?').all(ver.id) as Array<Record<string, any>>)
    : [];
  const checkMap = new Map(checks.map((c) => [c.post_id, c]));
  const limitRow = ver ? currentLimit(routeId, ver.id) : undefined;
  const ack = ver ? currentAck(routeId, ver.id) : undefined;

  const latestPermit = bookingId
    ? (db
        .prepare(
          `SELECT bp.* FROM booking_permits bp
           JOIN bookings b ON b.id = bp.booking_id
           WHERE (b.external_id = ? OR b.id = ?) AND b.route_id = ? AND bp.is_archive = 0
           ORDER BY bp.rowid DESC LIMIT 1`
        )
        .get(bookingId, bookingId, routeId) as Record<string, any> | undefined)
    : undefined;

  const permitPostId = ack?.decision === 'close' ? null : ack?.permit_post_id ?? limitRow?.limit_post_id ?? null;
  const permitPost = posts.find((p) => p.id === permitPostId) ?? null;

  // A labelled archive keeps the demo usable; freshness still reports it as stale
  const isArchive = Boolean(ver) && getState('data_mode') === 'archive';

  const { status, status_label } = resolveCekIzinStatus({
    isStale: isStale && !isArchive,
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
      ga_flag: null,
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
          source_line: COPY.sourceLine(`Diterbitkan ${formatIssued(ver.issued_at)}`),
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
    status_changed_at: ver ? statusChangedAt(routeId, ver) : null,
    freshness: {
      state: isStale ? 'stale' : 'fresh',
      last_fetch_at: lastFetchAt,
    },
  };
}

/**
 * When the hiker-facing status last changed (EC-40): the newest recommendation version, or a
 * manager decision that changed the permit. Re-signing the same decision is not a change.
 */
export function statusChangedAt(routeId: string, ver: Record<string, any>): string {
  const acks = db
    .prepare(
      'SELECT decision, permit_post_id, signed_at FROM manager_acks WHERE route_id = ? AND version_id = ? AND is_archive = 0 ORDER BY rowid ASC'
    )
    .all(routeId, ver.id) as Array<{ decision: string; permit_post_id: string | null; signed_at: string }>;
  let changedAt: string = ver.created_at;
  let prev: string | null = null;
  for (const a of acks) {
    const state = `${a.decision === 'close' ? 'close' : 'open'}:${a.decision === 'close' ? '' : a.permit_post_id ?? ''}`;
    if (state !== prev) changedAt = a.signed_at;
    prev = state;
  }
  return changedAt;
}

export function sendBookingError(res: Response, err: unknown) {
  if (err instanceof BookingError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  throw err;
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

  logEvent('EVT-05', 'cek_izin_called', { booking_id: parsed.data.booking_id ?? null, status: data.status });
  res.json(data);
});

cekIzinRouter.post(
  '/bookings/:external_id/confirm',
  partnerRateLimiter,
  requirePartnerApiKey,
  (req: PartnerRequest, res) => {
    const parsed = confirmBookingSchema.safeParse(req.body);
    const externalId = String(req.params.external_id);
    if (!parsed.success || !EXTERNAL_ID_PATTERN.test(externalId)) {
      res.status(400).json({ error: { code: 'VALIDATION', message: 'Data konfirmasi pemesanan tidak valid.' } });
      return;
    }

    try {
      res.status(201).json(
        createBooking({
          platformId: req.platform!.id,
          externalId,
          routeId: parsed.data.route_id,
          climbDate: parsed.data.climb_date,
          partySize: parsed.data.party_size,
          versionId: parsed.data.version_id,
          permitPostId: parsed.data.permit_post_id,
          isSample: parsed.data.is_sample,
        })
      );
    } catch (err) {
      sendBookingError(res, err);
    }
  }
);
