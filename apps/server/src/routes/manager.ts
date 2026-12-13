import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { buildBomCsv, COPY, managerAckSchema, managerLoginSchema, todayWib } from '@garis/core';
import { config } from '../config.js';
import { db } from '../db/database.js';
import { issueManagerCookies, ManagerRequest, requireManagerAuth } from '../middleware/managerAuth.js';
import { ConflictError, DecisionError, signBuktiBaca, verifyAllAuditChains } from '../services/governanceService.js';
import { currentAck, currentLimit, currentVersion, getPost } from '../services/permitService.js';
import { generateSarManifestCsv, manifestRows, runMarapiReplay } from '../services/recallService.js';
import { runLayer1ChecksForVersion } from '../services/workerEngine.js';

export const managerRouter = Router();

const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;

const loginLimiter = rateLimit({
  windowMs: LOCK_MS,
  max: 30,
  skipSuccessfulRequests: true,
  handler: (_req, res) => {
    res.status(429).json({ error: { code: 'RATE_LIMITED', message: COPY.errors.loginLocked('15:00') } });
  },
});

function allowedRoutes(managerId: string): string[] {
  const row = db.prepare('SELECT routes FROM managers WHERE id = ?').get(managerId) as { routes: string } | undefined;
  return row ? (JSON.parse(row.routes) as string[]) : [];
}

/** A manager only sees and signs the routes assigned to them. */
function assertRouteAccess(req: ManagerRequest, res: Response, routeId: string): boolean {
  if (allowedRoutes(req.manager!.id).includes(routeId)) return true;
  res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Jalur ini bukan kelolaanmu.' } });
  return false;
}

const manifestQuery = (query: Record<string, unknown>) => ({
  routeId: String(query.route_id ?? 'mar-koto-baru'),
  climbDate: /^\d{4}-\d{2}-\d{2}$/.test(String(query.date ?? '')) ? String(query.date) : '',
});

managerRouter.post('/login', loginLimiter, (req, res) => {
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
      const lockedUntil = fails >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCK_MS).toISOString() : null;
      db.prepare('UPDATE managers SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(
        lockedUntil ? 0 : fails,
        lockedUntil,
        mgr.id
      );
    }
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: COPY.errors.loginInvalid } });
    return;
  }

  db.prepare('UPDATE managers SET failed_attempts = 0, locked_until = NULL WHERE id = ?').run(mgr.id);
  const manager = { id: mgr.id, name: mgr.name, role: mgr.role, email: mgr.email };
  const csrf = issueManagerCookies(res, manager);
  res.json({ manager, csrfToken: csrf });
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

managerRouter.get('/routes', requireManagerAuth, (req: ManagerRequest, res) => {
  const allowed = new Set(allowedRoutes(req.manager!.id));
  const routes = (db.prepare('SELECT * FROM routes WHERE is_archive_only = 0').all() as Array<Record<string, any>>).filter(
    (r) => allowed.has(r.id)
  );

  const enriched = routes.map((r) => {
    const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(r.volcano_code) as Record<string, any>;
    const ver = currentVersion(r.volcano_code);
    const limitRow = ver ? currentLimit(r.id, ver.id) : undefined;
    const ack = ver ? currentAck(r.id, ver.id) : undefined;
    const { total } = db
      .prepare('SELECT COALESCE(SUM(party_size), 0) as total FROM bookings WHERE route_id = ? AND climb_date = ?')
      .get(r.id, todayWib()) as { total: number };
    const isStale =
      !volcano.last_var_at || (Date.now() - Date.parse(volcano.last_var_at)) / 1000 > config.STALE_AFTER_S;

    return {
      ...r,
      volcano,
      version: ver ?? null,
      limit: limitRow ?? null,
      ack: ack ?? null,
      limit_post_name: getPost(ack ? ack.permit_post_id : limitRow?.limit_post_id)?.name ?? null,
      needs_ack: Boolean(ver && !ack),
      today_climbers: total,
      is_stale: isStale,
    };
  });

  const { cnt } = db
    .prepare("SELECT COUNT(*) as cnt FROM magma_fetch_log WHERE date(fetched_at) = date('now') AND endpoint LIKE '/api/v2/%'")
    .get() as { cnt: number };

  res.json({ routes: enriched, apiCallsToday: cnt });
});

managerRouter.get('/routes/:id', requireManagerAuth, (req: ManagerRequest, res) => {
  const routeId = String(req.params.id);
  const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(routeId) as Record<string, any> | undefined;
  if (!route) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Jalur tidak ditemukan.' } });
    return;
  }
  if (!assertRouteAccess(req, res, routeId)) return;

  const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(route.volcano_code) as Record<string, any>;
  const ver = currentVersion(route.volcano_code);
  const posts = db.prepare('SELECT * FROM posts WHERE route_id = ? ORDER BY seq ASC').all(routeId) as Array<Record<string, any>>;
  const checks = ver
    ? (db.prepare('SELECT * FROM post_checks WHERE version_id = ?').all(ver.id) as Array<Record<string, any>>)
    : [];
  const cctv = db
    .prepare('SELECT * FROM cctv_frames WHERE volcano_code = ? ORDER BY captured_at DESC LIMIT 1')
    .get(route.volcano_code) as Record<string, any> | undefined;

  res.json({
    route,
    volcano,
    version: ver ?? null,
    posts,
    checks,
    limit: ver ? currentLimit(routeId, ver.id) ?? null : null,
    ack: ver ? currentAck(routeId, ver.id) ?? null : null,
    cctv: cctv ?? null,
  });
});

managerRouter.post('/acks', requireManagerAuth, async (req: ManagerRequest, res, next) => {
  const parsed = managerAckSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION', message: parsed.error.issues[0]?.message ?? 'Input tidak valid.' } });
    return;
  }
  if (!assertRouteAccess(req, res, parsed.data.route_id)) return;

  try {
    const ack = await signBuktiBaca({
      routeId: parsed.data.route_id,
      versionId: parsed.data.version_id,
      loadedAckId: parsed.data.loaded_ack_id,
      decision: parsed.data.decision,
      permitPostId: parsed.data.permit_post_id,
      reason: parsed.data.reason,
      managerId: req.manager!.id,
      managerName: req.manager!.name,
    });
    res.status(201).json({ ack });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({ error: { code: err.code, message: err.message, detail: err.extra } });
      return;
    }
    if (err instanceof DecisionError) {
      res.status(400).json({ error: { code: 'VALIDATION', message: err.message } });
      return;
    }
    next(err);
  }
});

managerRouter.post('/routes/:id/recheck', requireManagerAuth, async (req: ManagerRequest, res, next) => {
  const routeId = String(req.params.id);
  if (!assertRouteAccess(req, res, routeId)) return;
  try {
    const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(routeId) as Record<string, any>;
    const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(route.volcano_code) as Record<string, any>;
    const ver = currentVersion(route.volcano_code);
    if (ver) await runLayer1ChecksForVersion(ver.id, volcano.code, volcano.name);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

managerRouter.get('/audit/verify', requireManagerAuth, (req: ManagerRequest, res) => {
  const allowed = new Set(allowedRoutes(req.manager!.id));
  const acks = (db.prepare('SELECT * FROM manager_acks ORDER BY rowid DESC LIMIT 100').all() as Array<Record<string, any>>).filter(
    (a) => allowed.has(a.route_id)
  );
  const { cnt } = db
    .prepare('SELECT COUNT(*) as cnt FROM webhook_deliveries WHERE http_status < 200 OR http_status >= 300')
    .get() as { cnt: number };
  res.json({ chains: verifyAllAuditChains(), acks, failedWebhooks: cnt });
});

managerRouter.get('/audit/export.csv', requireManagerAuth, (req: ManagerRequest, res) => {
  const allowed = new Set(allowedRoutes(req.manager!.id));
  const acks = (db.prepare('SELECT * FROM manager_acks ORDER BY rowid DESC').all() as Array<Record<string, any>>).filter((a) =>
    allowed.has(a.route_id)
  );
  const csv = buildBomCsv(
    ['id', 'route_id', 'version_id', 'decision', 'permit_post_id', 'manager_name', 'reason', 'signed_at', 'hash'],
    acks.map((a) => [a.id, a.route_id, a.version_id, a.decision, a.permit_post_id ?? '-', a.manager_name, a.reason, a.signed_at, a.hash])
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="audit-garis.csv"');
  res.send(csv);
});

managerRouter.get('/manifest', requireManagerAuth, (req: ManagerRequest, res) => {
  const { routeId, climbDate } = manifestQuery(req.query);
  if (!assertRouteAccess(req, res, routeId)) return;
  res.json({ rows: manifestRows(routeId, climbDate) });
});

managerRouter.get('/manifest.csv', requireManagerAuth, (req: ManagerRequest, res) => {
  const { routeId, climbDate } = manifestQuery(req.query);
  if (!assertRouteAccess(req, res, routeId)) return;
  const csv = generateSarManifestCsv(routeId, climbDate, req.manager!.id);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="manifest-${routeId}.csv"`);
  res.send(csv);
});

managerRouter.post('/replay', requireManagerAuth, async (req: ManagerRequest, res, next) => {
  if (!assertRouteAccess(req, res, 'mar-koto-baru')) return;
  try {
    res.json(await runMarapiReplay());
  } catch (err) {
    next(err);
  }
});
