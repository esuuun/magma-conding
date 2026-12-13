import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { todayWib } from '@garis/core';
import { config } from '../config.js';
import { encryptSecret, sha256Hex } from '../crypto/tokenVault.js';
import { currentLimit, currentVersion } from '../services/permitService.js';
import { insertPermit } from '../services/recallService.js';
import { db } from './database.js';

/** bcrypt hash of the demo password shared with the team. Override with DEMO_MANAGER_PASSWORD. */
const DEFAULT_DEMO_PASSWORD_HASH = '$2b$12$9eBTGay5D54jygxKr53a2./AFiYUBkPcrYJP3trFsS2a.cvTpmyVu';

const SAMPLE_BOOKINGS: Array<[string, string, number]> = [
  ['bk-101', 'CB-000101', 4],
  ['bk-102', 'CB-000102', 3],
  ['bk-103', 'CB-000103', 5],
  ['bk-104', 'CB-000104', 2],
];

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

const HERO_ROUTES = [
  {
    id: 'mar-koto-baru',
    volcano: { code: 'MAR', name: 'Gunung Marapi', crater: [-0.381, 100.473] },
    name: 'Jalur Koto Baru',
    quota: 200,
    posts: [
      ['mar-p1', 'basecamp', 'Koto Baru', -0.332, 100.429],
      ['mar-p2', 'pos', 'Pesanggrahan', -0.348, 100.443],
      ['mar-p3', 'pos', 'Cadas', -0.36, 100.453],
      ['mar-p4', 'pos', 'Tugu Abel', -0.368, 100.46],
      ['mar-p5', 'summit', 'Puncak Merpati', -0.378, 100.471],
    ],
  },
  {
    id: 'rin-sembalun',
    volcano: { code: 'RIN', name: 'Gunung Rinjani', crater: [-8.42, 116.47] },
    name: 'Jalur Sembalun',
    quota: 250,
    posts: [
      ['rin-p1', 'basecamp', 'Gerbang Sembalun', -8.374, 116.519],
      ['rin-p2', 'pos', 'Pos 2 Tengengean', -8.389, 116.492],
      ['rin-p3', 'pos', 'Pos 3 Pada Balong', -8.396, 116.475],
      ['rin-p4', 'pos', 'Plawangan Sembalun', -8.404, 116.462],
      ['rin-p5', 'summit', 'Puncak Rinjani', -8.411, 116.457],
    ],
  },
  {
    id: 'smr-ranu-pani',
    volcano: { code: 'SMR', name: 'Gunung Semeru', crater: [-8.108, 112.922] },
    name: 'Jalur Ranu Pani',
    quota: 250,
    posts: [
      ['smr-p1', 'basecamp', 'Ranu Pani', -8.0155, 112.9482],
      ['smr-p2', 'pos', 'Watu Rejeng', -8.036, 112.936],
      ['smr-p3', 'pos', 'Ranu Kumbolo', -8.0497, 112.9195],
      ['smr-p4', 'pos', 'Kalimati', -8.0815, 112.9188],
      ['smr-p5', 'summit', 'Puncak Mahameru', -8.106, 112.922],
    ],
  },
  {
    id: 'ije-paltuding',
    volcano: { code: 'IJE', name: 'Gunung Ijen', crater: [-8.058, 114.242] },
    name: 'Jalur Paltuding',
    quota: 300,
    posts: [
      ['ije-p1', 'basecamp', 'Basecamp Paltuding', -8.074, 114.228],
      ['ije-p2', 'pos', 'Pos Bunder', -8.066, 114.234],
      ['ije-p3', 'summit', 'Kawah Ijen', -8.059, 114.241],
    ],
  },
] as const;

function seedRoutes() {
  // No level, no recommendation, no timestamp: those only ever come from MAGMA (§8)
  const upsertVolcano = db.prepare(
    `INSERT INTO volcanoes (code, name, lat, lon, level, level_label, level_since, last_var_at)
     VALUES (?, ?, ?, ?, 0, 'Belum ada data MAGMA', NULL, NULL) ON CONFLICT(code) DO NOTHING`
  );
  const upsertRoute = db.prepare(
    `INSERT INTO routes (id, volcano_code, name, geom, source, attribution, quota_per_day, is_archive_only)
     VALUES (?, ?, ?, ?, 'osm', 'OpenStreetMap contributors (ODbL)', ?, 0) ON CONFLICT(id) DO NOTHING`
  );
  const upsertPost = db.prepare(
    `INSERT INTO posts (id, route_id, seq, kind, name, lat, lon, crater_km)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`
  );

  for (const r of HERO_ROUTES) {
    const [craterLat, craterLon] = r.volcano.crater;
    upsertVolcano.run(r.volcano.code, r.volcano.name, craterLat, craterLon);
    const geom = JSON.stringify({ type: 'LineString', coordinates: r.posts.map((p) => [p[4], p[3]]) });
    upsertRoute.run(r.id, r.volcano.code, r.name, geom, r.quota);
    r.posts.forEach(([id, kind, name, lat, lon], i) => {
      upsertPost.run(id, r.id, i + 1, kind, name, lat, lon, haversineKm(craterLat, craterLon, lat, lon));
    });
  }
}

function seedManagers() {
  const hash = config.DEMO_MANAGER_PASSWORD
    ? bcrypt.hashSync(config.DEMO_MANAGER_PASSWORD, 10)
    : DEFAULT_DEMO_PASSWORD_HASH;
  const upsert = db.prepare(
    `INSERT INTO managers (id, name, role, email, password_hash, routes) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET password_hash = excluded.password_hash`
  );
  upsert.run('mgr-rina', 'Rina Lestari', 'Pengelola Jalur (akun contoh)', 'rina.lestari@bksda.example', hash, JSON.stringify(HERO_ROUTES.map((r) => r.id)));
  upsert.run('mgr-budi', 'Budi Santoso', 'Pengelola TNBTS (akun contoh)', 'budi.santoso@tnbts.example', hash, JSON.stringify(['smr-ranu-pani']));
}

function seedPartnerPlatform() {
  const apiKey = config.PARTNER_DEMO_API_KEY ?? crypto.randomBytes(24).toString('hex');
  const webhookSecret = config.PARTNER_WEBHOOK_SECRET ?? crypto.randomBytes(24).toString('hex');
  db.prepare(
    `INSERT INTO platforms (id, name, api_key_hash, webhook_url, webhook_secret_enc, origin) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET api_key_hash = excluded.api_key_hash, webhook_url = excluded.webhook_url,
       webhook_secret_enc = excluded.webhook_secret_enc, origin = excluded.origin`
  ).run(
    'contoh-booking',
    'Contoh Booking',
    sha256Hex(apiKey),
    `${config.PUBLIC_BASE_URL}/api/public/webhook-sink`,
    encryptSecret(webhookSecret),
    config.PUBLIC_BASE_URL
  );
}

/** Stable across serverless instances so a sample e-ticket link keeps working. */
function sampleTicketCode(bookingId: string): string {
  const digest = crypto.createHmac('sha256', config.JWT_SECRET).update(bookingId).digest('hex').toUpperCase();
  return `GRS-${digest.slice(0, 4)}-${digest.slice(4, 10)}`;
}

/** Sample bookings exist only once MAGMA has delivered a real Marapi recommendation and limit. */
export function ensureSampleBookings() {
  const { cnt } = db.prepare('SELECT COUNT(*) as cnt FROM bookings').get() as { cnt: number };
  if (cnt > 0) return;
  const version = currentVersion('MAR');
  const limit = version ? currentLimit('mar-koto-baru', version.id) : undefined;
  if (!version || !limit?.limit_post_id) return;

  const now = new Date().toISOString();
  const insertBooking = db.prepare(
    `INSERT INTO bookings (id, platform_id, external_id, route_id, climb_date, party_size, is_sample, is_archive, created_at)
     VALUES (?, 'contoh-booking', ?, 'mar-koto-baru', ?, ?, 1, 0, ?)`
  );
  for (const [id, externalId, size] of SAMPLE_BOOKINGS) {
    insertBooking.run(id, externalId, todayWib(), size, now);
    insertPermit({
      id: `perm-${id}`,
      booking_id: id,
      version_id: version.id,
      ack_id: null,
      permit_post_id: limit.limit_post_id,
      override: 0,
      ticket_code: sampleTicketCode(id),
      status: 'valid',
      is_archive: 0,
      issued_at: now,
    });
  }
}

export function seedDatabase() {
  seedRoutes();
  seedManagers();
  seedPartnerPlatform();
  ensureSampleBookings();
}
