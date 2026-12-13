import { Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { todayWib } from '@garis/core';
import { fake, startFakeMagma } from './fakeMagma.js';

let magma: Server;
let api: Server;
let base: string;
let db: typeof import('../db/database.js').db;
let worker: typeof import('../services/workerEngine.js');
let magmaClient: typeof import('../services/magmaClient.js');

const PARTNER_KEY = 'test-partner-api-key-0001';

async function call(path: string, init: RequestInit & { json?: unknown } = {}) {
  const headers = new Headers(init.headers);
  if (init.json !== undefined) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers,
    body: init.json === undefined ? init.body : JSON.stringify(init.json),
  });
  const text = await res.text();
  const body = text.startsWith('{') ? JSON.parse(text) : text;
  return { status: res.status, body: body as any, res };
}

async function loginAs(email: string) {
  const r = await call('/api/manager/login', { method: 'POST', json: { email, password: 'test-password-123' } });
  const cookie = r.res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  return { Cookie: cookie, 'X-CSRF-Token': r.body.csrfToken as string };
}

const marStatus = async () => (await call('/api/public/status/mar-koto-baru')).body;

async function sign(headers: Record<string, string>, extra: Record<string, unknown>) {
  const detail = (await call('/api/manager/routes/mar-koto-baru', { headers })).body;
  return call('/api/manager/acks', {
    method: 'POST',
    headers,
    json: {
      route_id: 'mar-koto-baru',
      version_id: detail.version.id,
      limit_id: detail.limit.id,
      loaded_ack_id: detail.ack?.id ?? null,
      reason: 'Alasan pengujian yang cukup panjang.',
      ...extra,
    },
  });
}

beforeAll(async () => {
  const started = await startFakeMagma();
  magma = started.server;
  process.env.MAGMA_BASE_URL = started.url;

  const { app } = await import('../app.js');
  ({ db } = await import('../db/database.js'));
  worker = await import('../services/workerEngine.js');
  magmaClient = await import('../services/magmaClient.js');
  api = app.listen(0, '127.0.0.1');
  await new Promise((r) => api.once('listening', r));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  db.prepare('UPDATE platforms SET webhook_url = ?').run(`${started.url}/webhook`);
});

afterAll(() => {
  api?.close();
  magma?.close();
});

describe('before any MAGMA data', () => {
  it('invents no level, recommendation or booking', async () => {
    const status = await marStatus();
    expect(status.status).toBe('data_stale');
    expect(status.recommendation).toBeNull();
    expect((await call('/api/public/sample-bookings')).body.bookings).toHaveLength(0);
    expect((db.prepare('SELECT MAX(level) as l FROM volcanoes').get() as any).l).toBe(0);
  });
});

describe('after the first MAGMA poll', () => {
  it('logs in once even when pollers run together', async () => {
    await Promise.all([worker.pollVarOnce(), worker.pollVisualForHeroVolcanoes()]);
    expect(fake.loginCount).toBe(1);
  });

  it('computes the limit from hazard zones and waits for the manager', async () => {
    const status = await marStatus();
    expect(status.status).toBe('needs_manager_ack');
    expect(status.recommendation.text).toBe(fake.recommendation);
    expect(status.recommendation.source_line).toContain('13 Des 2026 ·');
    expect(status.recommendation.source_line).not.toContain('07.00');
    expect(status.posts.map((p: any) => p.state)).toEqual(['unflagged', 'unflagged', 'unflagged', 'flagged', 'flagged']);
    expect((await call('/api/public/sample-bookings')).body.bookings).toHaveLength(4);
  });

  it('does not create a version when nothing changed', async () => {
    await worker.pollVarOnce();
    expect((db.prepare('SELECT COUNT(*) as c FROM rec_versions').get() as any).c).toBe(1);
  });

  it('refuses a second login within the hour after a 401', async () => {
    db.prepare('DELETE FROM magma_tokens').run();
    await expect(magmaClient.getMagmaToken()).rejects.toThrow('MAGMA_LOGIN_THROTTLED');
    expect(fake.loginCount).toBe(1);
  });

  it('takes token expiry from the JWT exp claim over MAGMA expired_at', () => {
    const payload = Buffer.from(JSON.stringify({ exp: Date.parse('2026-12-14T00:00:00Z') / 1000 })).toString('base64url');
    expect(magmaClient.tokenExpiry(`h.${payload}.s`, '2026-12-13 00:00:00')).toBe('2026-12-14T00:00:00.000Z');
    expect(magmaClient.tokenExpiry('not-a-jwt', '2026-12-13 00:00:00')).toBe('2026-12-13 00:00:00');
  });
});

describe('manager decision and recall', () => {
  let rina: Record<string, string>;
  let oldTicket: string;

  beforeAll(async () => {
    db.prepare(
      `INSERT OR REPLACE INTO magma_tokens (id, token, expired_at, obtained_at) VALUES (1, 'fake-token', '2099-01-01 00:00:00', 'now')`
    ).run();
    rina = await loginAs('rina.lestari@bksda.example');
  });

  it('keeps a manager out of routes that are not theirs', async () => {
    const budi = await loginAs('budi.santoso@tnbts.example');
    expect((await call('/api/manager/routes/mar-koto-baru', { headers: budi })).status).toBe(403);
    expect((await call('/api/manager/manifest?route_id=mar-koto-baru', { headers: budi })).status).toBe(403);
  });

  it('opens the route after a signed keep', async () => {
    expect((await sign(rina, { decision: 'keep' })).status).toBe(201);
    const status = await marStatus();
    expect(status.status).toBe('ok');
    expect(status.permit_until_post.name).toBe('Cadas');
  });

  it('moves status_changed_at only when the permit changes (EC-40)', async () => {
    const before = (await marStatus()).status_changed_at;
    expect(before).toBeTruthy();
    expect((await sign(rina, { decision: 'keep' })).status).toBe(201);
    expect((await marStatus()).status_changed_at).toBe(before);
  });

  it('rejects a "stricter" or "override" post on the wrong side of the limit', async () => {
    expect((await sign(rina, { decision: 'earlier', permit_post_id: 'mar-p5' })).status).toBe(400);
    expect((await sign(rina, { decision: 'earlier', permit_post_id: 'smr-p1' })).status).toBe(400);
  });

  it('recalls bookings beyond a tighter limit, delivers webhooks, and voids the old QR', async () => {
    oldTicket = (await call('/api/public/sample-bookings')).body.bookings[0].ticket_code;
    expect((await sign(rina, { decision: 'earlier', permit_post_id: 'mar-p2' })).status).toBe(201);
    expect(fake.webhooks).toHaveLength(4);
    expect(fake.webhooks[0].new_permit_post).toBe('Pesanggrahan');
    expect((await call(`/api/public/tiket/${oldTicket}`)).body.status).toBe('recall_required');
    const logged = db.prepare('SELECT payload, http_status FROM webhook_deliveries').all() as any[];
    expect(logged.every((d) => d.http_status === 200 && !d.payload.includes('baca-ulang'))).toBe(true);
  });

  it('accepts one reread answer only', async () => {
    const path = new URL(fake.webhooks[0].reread_url).pathname.replace('/baca-ulang/', '/api/reread/');
    const view = (await call(path)).body;
    expect(view.old_limit_post_name).toBe('Cadas');
    expect(view.old_limit_post.id).toBe('mar-p3');
    expect(view.new_limit_post.name).toBe('Pesanggrahan');
    expect(view.posts.map((p: any) => p.id)).toEqual(['mar-p1', 'mar-p2', 'mar-p3', 'mar-p4', 'mar-p5']);
    expect(view.changes_since_accepted).toBe(1);
    expect((await call(path, { method: 'POST', json: { response: 'accept' } })).status).toBe(200);
    expect((await call(path, { method: 'POST', json: { response: 'accept' } })).status).toBe(409);
    expect((await call(path)).body.responded).toBe(true);
  });

  it('treats a reverted recommendation as a new change', async () => {
    const original = fake.recommendation;
    fake.recommendation = 'Masyarakat agar tidak memasuki wilayah radius 4,5 km dari pusat erupsi.';
    await worker.pollVarOnce();
    fake.recommendation = original;
    await worker.pollVarOnce();
    expect((await marStatus()).recommendation.text).toBe(original);
  });

  it('keeps the audit chains valid', async () => {
    const audit = (await call('/api/manager/audit/verify', { headers: rina })).body;
    expect(Object.values(audit.chains).every((c: any) => c.valid)).toBe(true);
  });

  it('replays the archive without touching real bookings or duplicating versions', async () => {
    db.prepare("UPDATE bookings SET is_sample = 0 WHERE id = 'bk-104'").run();
    const first = await call('/api/manager/replay', { method: 'POST', headers: rina });
    await call('/api/manager/replay', { method: 'POST', headers: rina });
    expect(first.body.rereadTokens.map((t: any) => t.booking_id)).not.toContain('bk-104');
    expect((db.prepare('SELECT COUNT(*) as c FROM rec_versions WHERE is_archive = 1').get() as any).c).toBe(2);
    const view = (await call(`/api/reread/${first.body.rereadTokens[0].raw_token}`)).body;
    expect(view.new_limit_post.name).toBe('Pesanggrahan');
    expect(view.is_archive).toBe(true);
  });
});

describe('booking and public surface', () => {
  const demo = async (over: Record<string, unknown>) => {
    const status = await marStatus();
    return call('/api/demo/bookings', {
      method: 'POST',
      json: {
        route_id: 'mar-koto-baru',
        climb_date: todayWib(),
        party_size: 2,
        version_id: status.recommendation.version_id,
        permit_post_id: status.permit_until_post?.id ?? 'mar-p2',
        ...over,
      },
    });
  };

  it('blocks booking until the current version is signed, and past dates always', async () => {
    expect((await demo({})).status).toBe(409);
    const rina = await loginAs('rina.lestari@bksda.example');
    await sign(rina, { decision: 'keep' });
    db.prepare("DELETE FROM bookings WHERE id NOT LIKE 'bk-1%'").run();
    expect((await demo({ climb_date: '2020-01-01' })).status).toBe(400);
    const ok = await demo({});
    expect(ok.status).toBe(201);
    expect(ok.body.ticket_url).toContain('/tiket/GRS-');
  });

  it('requires the partner key on the partner API', async () => {
    const body = { volcano_code: 'MAR', route_id: 'mar-koto-baru', climb_date: todayWib() };
    expect((await call('/api/cek-izin', { method: 'POST', json: body })).status).toBe(401);
    expect((await call('/api/cek-izin', { method: 'POST', json: body, headers: { 'X-API-Key': PARTNER_KEY } })).status).toBe(200);
  });

  it('cannot smuggle a WMS layer past the allow list', async () => {
    expect((await call('/api/tiles/wms?layers=secret:layer&LAYERS=pmbgi:ga_rek')).status).toBe(400);
  });

  it('returns a clean error for broken JSON', async () => {
    const r = await call('/api/demo/bookings', { method: 'POST', body: '{', headers: { 'Content-Type': 'application/json' } });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).not.toContain('at ');
  });
});
