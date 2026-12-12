import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { buildBomCsv, COPY, managerAckSchema, managerLoginSchema } from '@garis/core';
import { db } from '../db/database.js';
import { issueManagerCookies, ManagerRequest, requireManagerAuth } from '../middleware/managerAuth.js';
import { ConflictError, signBuktiBaca, verifyAllAuditChains } from '../services/governanceService.js';
import { generateSarManifestCsv, runMarapiReplay } from '../services/recallService.js';
import { runLayer1ChecksForVersion } from '../services/workerEngine.js';

export const managerRouter = Router();

managerRouter.post('/login', (req, res) => {
  const parsed = managerLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION', message: COPY.errors.loginInvalid } });
    return;
  }

  const mgr = db.prepare('SELECT * FROM managers WHERE email = ?').get(parsed.data.email) as
    | Record<string, any>
    | undefined;

  if (mgr?.locked_until && Date.parse(mgr.locked_until) > Date.now()) {
    const remSec = Math.ceil((Date.parse(mgr.locked_until) - Date.now()) / 1000);
    const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
    const ss = String(remSec % 60).padStart(2, '0');
    res.status(429).json({ error: { code: 'RATE_LIMITED', message: COPY.errors.loginLocked(`${mm}:${ss}`) } });
    return;
  }

  if (!mgr || !bcrypt.compareSync(parsed.data.password, mgr.password_hash)) {
    if (mgr) {
      const fails = Number(mgr.failed_attempts ?? 0) + 1;
      const lockedUntil = fails >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
      db.prepare('UPDATE managers SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(fails, lockedUntil, mgr.id);
    }
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: COPY.errors.loginInvalid } });
    return;
  }

  db.prepare('UPDATE managers SET failed_attempts = 0, locked_until = NULL WHERE id = ?').run(mgr.id);
  const csrf = issueManagerCookies(res, {
    id: mgr.id,
    name: mgr.name,
    role: mgr.role,
    email: mgr.email,
  });

  res.json({
    manager: { id: mgr.id, name: mgr.name, role: mgr.role, email: mgr.email },
    csrfToken: csrf,
  });
});

managerRouter.post('/logout', (_req, res) => {
  res.clearCookie('garis_access');
  res.clearCookie('garis_refresh');
  res.clearCookie('garis_csrf');
  res.json({ ok: true });
});

managerRouter.get('/me', requireManagerAuth, (req: ManagerRequest, res) => {
  res.json({ manager: req.manager, csrfToken: req.cookies?.garis_csrf ?? '' });
});

managerRouter.get('/routes', requireManagerAuth, (_req, res) => {
  const routes = db.prepare('SELECT * FROM routes WHERE is_archive_only = 0').all() as Array<Record<string, any>>;
  const enriched = routes.map((r) => {
    const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(r.volcano_code) as Record<string, any>;
    const ver = db
      .prepare('SELECT * FROM rec_versions WHERE volcano_code = ? AND is_archive = 0 ORDER BY created_at DESC LIMIT 1')
      .get(r.volcano_code) as Record<string, any> | undefined;
    const limitRow = ver
      ? (db.prepare('SELECT * FROM route_limits WHERE route_id = ? AND version_id = ? ORDER BY computed_at DESC LIMIT 1').get(r.id, ver.id) as Record<string, any> | undefined)
      : undefined;
    const ack = ver
      ? (db.prepare('SELECT * FROM manager_acks WHERE route_id = ? AND version_id = ? ORDER BY rowid DESC LIMIT 1').get(r.id, ver.id) as Record<string, any> | undefined)
      : undefined;
    const limitPost = (ack?.permit_post_id ?? limitRow?.limit_post_id)
      ? (db.prepare('SELECT name FROM posts WHERE id = ?').get(ack?.permit_post_id ?? limitRow?.limit_post_id) as { name: string } | undefined)
      : undefined;

    return {
      ...r,
      volcano,
      version: ver ?? null,
      limit: limitRow ?? null,
      ack: ack ?? null,
      limit_post_name: limitPost?.name ?? null,
      needs_ack: Boolean(ver && !ack),
    };
  });

  const apiCallsToday = (
    db.prepare("SELECT COUNT(*) as cnt FROM magma_fetch_log WHERE date(fetched_at) = date('now')").get() as { cnt: number }
  ).cnt;

  res.json({ routes: enriched, apiCallsToday });
});

managerRouter.get('/routes/:id', requireManagerAuth, (req, res) => {
  const routeId = String(req.params.id);
  const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(routeId) as Record<string, any> | undefined;
  if (!route) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Jalur tidak ditemukan.' } });
    return;
  }

  const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(route.volcano_code) as Record<string, any>;
  const ver = db
    .prepare('SELECT * FROM rec_versions WHERE volcano_code = ? AND is_archive = 0 ORDER BY created_at DESC LIMIT 1')
    .get(route.volcano_code) as Record<string, any> | undefined;
  const posts = db.prepare('SELECT * FROM posts WHERE route_id = ? ORDER BY seq ASC').all(routeId) as Array<Record<string, any>>;
  const checks = ver
    ? (db.prepare('SELECT * FROM post_checks WHERE version_id = ?').all(ver.id) as Array<Record<string, any>>)
    : [];
  const limitRow = ver
    ? (db.prepare('SELECT * FROM route_limits WHERE route_id = ? AND version_id = ? ORDER BY computed_at DESC LIMIT 1').get(routeId, ver.id) as Record<string, any> | undefined)
    : undefined;
  const ack = ver
    ? (db.prepare('SELECT * FROM manager_acks WHERE route_id = ? AND version_id = ? ORDER BY rowid DESC LIMIT 1').get(routeId, ver.id) as Record<string, any> | undefined)
    : undefined;
  const cctv = db
    .prepare('SELECT * FROM cctv_frames WHERE volcano_code = ? ORDER BY captured_at DESC LIMIT 1')
    .get(route.volcano_code) as Record<string, any> | undefined;

  res.json({ route, volcano, version: ver ?? null, posts, checks, limit: limitRow ?? null, ack: ack ?? null, cctv: cctv ?? null });
});

managerRouter.post('/acks', requireManagerAuth, (req: ManagerRequest, res) => {
  const parsed = managerAckSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION', message: parsed.error.issues[0]?.message ?? 'Input tidak valid.' } });
    return;
  }

  try {
    const ack = signBuktiBaca({
      routeId: parsed.data.route_id,
      versionId: parsed.data.version_id,
      limitId: parsed.data.limit_id,
      loadedAckId: parsed.data.loaded_ack_id,
      decision: parsed.data.decision,
      permitPostId: parsed.data.permit_post_id,
      reason: parsed.data.reason,
      confirmCount: parsed.data.confirm_count,
      isPublic: parsed.data.is_public,
      managerId: req.manager!.id,
      managerName: req.manager!.name,
    });
    res.status(201).json({ ack });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({ error: { code: err.code, message: err.message, detail: err.extra } });
      return;
    }
    throw err;
  }
});

managerRouter.post('/routes/:id/recheck', requireManagerAuth, async (req, res) => {
  const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(String(req.params.id)) as Record<string, any> | undefined;
  if (!route) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Jalur tidak ditemukan.' } });
    return;
  }
  const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(route.volcano_code) as Record<string, any>;
  const ver = db
    .prepare('SELECT id FROM rec_versions WHERE volcano_code = ? AND is_archive = 0 ORDER BY created_at DESC LIMIT 1')
    .get(route.volcano_code) as { id: string } | undefined;

  if (ver) {
    await runLayer1ChecksForVersion(ver.id, volcano.code, volcano.name);
  }
  res.json({ ok: true });
});

managerRouter.get('/audit/verify', requireManagerAuth, (_req, res) => {
  const chains = verifyAllAuditChains();
  const acks = db.prepare('SELECT * FROM manager_acks ORDER BY rowid DESC LIMIT 100').all();
  const failedWebhooks = (
    db.prepare('SELECT COUNT(*) as cnt FROM webhook_deliveries WHERE http_status >= 400').get() as { cnt: number }
  ).cnt;
  res.json({ chains, acks, failedWebhooks });
});

managerRouter.get('/audit/export.csv', requireManagerAuth, (_req, res) => {
  const acks = db.prepare('SELECT * FROM manager_acks ORDER BY rowid DESC').all() as Array<Record<string, any>>;
  const csv = buildBomCsv(
    ['id', 'route_id', 'version_id', 'decision', 'permit_post_id', 'manager_name', 'reason', 'signed_at', 'hash'],
    acks.map((a) => [a.id, a.route_id, a.version_id, a.decision, a.permit_post_id ?? '-', a.manager_name, a.reason, a.signed_at, a.hash])
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="audit-garis.csv"');
  res.send(csv);
});

managerRouter.get('/manifest', requireManagerAuth, (req, res) => {
  const routeId = String(req.query.route_id ?? 'mar-koto-baru');
  const climbDate = String(req.query.date ?? '');
  const rows = db
    .prepare(
      `SELECT b.id, b.external_id, b.climb_date, b.party_size, b.is_sample,
              (SELECT p.name FROM booking_permits bp JOIN posts p ON p.id = bp.permit_post_id WHERE bp.booking_id = b.id ORDER BY bp.rowid ASC LIMIT 1) as permit_at_booking,
              (SELECT p.name FROM booking_permits bp JOIN posts p ON p.id = bp.permit_post_id WHERE bp.booking_id = b.id ORDER BY bp.rowid DESC LIMIT 1) as permit_now,
              (SELECT bp.status FROM booking_permits bp WHERE bp.booking_id = b.id ORDER BY bp.rowid DESC LIMIT 1) as ticket_status,
              (SELECT rr.response FROM reread_responses rr WHERE rr.booking_id = b.id ORDER BY rr.rowid DESC LIMIT 1) as reread_response
       FROM bookings b
       WHERE b.route_id = ? AND (? = '' OR b.climb_date = ?)
       ORDER BY b.created_at DESC`
    )
    .all(routeId, climbDate, climbDate);
  res.json({ rows });
});

managerRouter.get('/manifest.csv', requireManagerAuth, (req: ManagerRequest, res) => {
  const routeId = String(req.query.route_id ?? 'mar-koto-baru');
  const climbDate = String(req.query.date ?? '');
  const csv = generateSarManifestCsv(routeId, climbDate, req.manager!.id);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="manifest-${routeId}.csv"`);
  res.send(csv);
});

managerRouter.post('/replay', requireManagerAuth, (_req, res) => {
  const result = runMarapiReplay();
  res.json(result);
});
