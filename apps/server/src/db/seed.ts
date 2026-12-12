import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { computeRecordHash, computeVersionHash, GENESIS_HASH, normaliseRecText } from '@garis/core';
import { config } from '../config.js';
import { encryptSecret, generateTicketCode, sha256Hex } from '../crypto/tokenVault.js';
import { db } from './database.js';

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

export function seedDatabase() {
  const now = new Date().toISOString();

  // 1. Seed volcanoes (fallback baseline; worker upserts live MAGMA data)
  const upsertVolcano = db.prepare(`
    INSERT INTO volcanoes (code, name, lat, lon, level, level_label, level_since, last_var_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(code) DO NOTHING
  `);
  upsertVolcano.run('MAR', 'Gunung Marapi', -0.381, 100.473, 3, 'Level III (Siaga)', '2024-01-09', now);
  upsertVolcano.run('RIN', 'Gunung Rinjani', -8.42, 116.47, 1, 'Level I (Normal)', '2023-05-01', now);
  upsertVolcano.run('SMR', 'Gunung Semeru', -8.108, 112.922, 3, 'Level III (Siaga)', '2024-02-01', now);
  upsertVolcano.run('IJE', 'Gunung Ijen', -8.058, 114.242, 2, 'Level II (Waspada)', '2024-07-12', now);

  // 2. Seed Hero Routes + Posts (matching Figma K-02 & PRD)
  const upsertRoute = db.prepare(`
    INSERT INTO routes (id, volcano_code, name, geom, source, attribution, quota_per_day, is_archive_only)
    VALUES (?, ?, ?, ?, 'osm', 'OpenStreetMap contributors (ODbL)', ?, ?)
    ON CONFLICT(id) DO NOTHING
  `);
  const upsertPost = db.prepare(`
    INSERT INTO posts (id, route_id, seq, kind, name, lat, lon, crater_km)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `);

  const heroRoutes = [
    {
      id: 'mar-koto-baru',
      volcano: 'MAR',
      name: 'Jalur Koto Baru',
      crater: [-0.381, 100.473],
      quota: 200,
      archiveOnly: 0,
      posts: [
        { id: 'mar-p1', seq: 1, kind: 'basecamp', name: 'Koto Baru', lat: -0.332, lon: 100.429 },
        { id: 'mar-p2', seq: 2, kind: 'pos', name: 'Pesanggrahan', lat: -0.348, lon: 100.443 },
        { id: 'mar-p3', seq: 3, kind: 'pos', name: 'Cadas', lat: -0.360, lon: 100.453 },
        { id: 'mar-p4', seq: 4, kind: 'pos', name: 'Tugu Abel', lat: -0.368, lon: 100.460 },
        { id: 'mar-p5', seq: 5, kind: 'summit', name: 'Puncak Merpati', lat: -0.378, lon: 100.471 },
      ],
    },
    {
      id: 'rin-sembalun',
      volcano: 'RIN',
      name: 'Jalur Sembalun',
      crater: [-8.42, 116.47],
      quota: 250,
      archiveOnly: 0,
      posts: [
        { id: 'rin-p1', seq: 1, kind: 'basecamp', name: 'Gerbang Sembalun', lat: -8.374, lon: 116.519 },
        { id: 'rin-p2', seq: 2, kind: 'pos', name: 'Pos 2 Tengengean', lat: -8.389, lon: 116.492 },
        { id: 'rin-p3', seq: 3, kind: 'pos', name: 'Pos 3 Pada Balong', lat: -8.396, lon: 116.475 },
        { id: 'rin-p4', seq: 4, kind: 'pos', name: 'Plawangan Sembalun', lat: -8.404, lon: 116.462 },
        { id: 'rin-p5', seq: 5, kind: 'summit', name: 'Puncak Rinjani', lat: -8.411, lon: 116.457 },
      ],
    },
    {
      id: 'smr-ranu-pani',
      volcano: 'SMR',
      name: 'Jalur Ranu Pani',
      crater: [-8.108, 112.922],
      quota: 250,
      archiveOnly: 0,
      posts: [
        { id: 'smr-p1', seq: 1, kind: 'basecamp', name: 'Ranu Pani', lat: -8.0155, lon: 112.9482 },
        { id: 'smr-p2', seq: 2, kind: 'pos', name: 'Watu Rejeng', lat: -8.036, lon: 112.936 },
        { id: 'smr-p3', seq: 3, kind: 'pos', name: 'Ranu Kumbolo', lat: -8.0497, lon: 112.9195 },
        { id: 'smr-p4', seq: 4, kind: 'pos', name: 'Kalimati', lat: -8.0815, lon: 112.9188 },
        { id: 'smr-p5', seq: 5, kind: 'summit', name: 'Puncak Mahameru', lat: -8.106, lon: 112.922 },
      ],
    },
    {
      id: 'ije-paltuding',
      volcano: 'IJE',
      name: 'Jalur Paltuding',
      crater: [-8.058, 114.242],
      quota: 300,
      archiveOnly: 0,
      posts: [
        { id: 'ije-p1', seq: 1, kind: 'basecamp', name: 'Basecamp Paltuding', lat: -8.074, lon: 114.228 },
        { id: 'ije-p2', seq: 2, kind: 'pos', name: 'Pos Bunder', lat: -8.066, lon: 114.234 },
        { id: 'ije-p3', seq: 3, kind: 'summit', name: 'Kawah Ijen', lat: -8.059, lon: 114.241 },
      ],
    },
  ];

  for (const r of heroRoutes) {
    const geom = JSON.stringify({
      type: 'LineString',
      coordinates: r.posts.map((p) => [p.lon, p.lat]),
    });
    upsertRoute.run(r.id, r.volcano, r.name, geom, r.quota, r.archiveOnly);
    for (const p of r.posts) {
      const dist = haversineKm(r.crater[0], r.crater[1], p.lat, p.lon);
      upsertPost.run(p.id, r.id, p.seq, p.kind, p.name, p.lat, p.lon, dist);
    }
  }

  // 3. Seed Managers (Figma K-01 / K-02: Rina Lestari)
  const existingMgr = db.prepare('SELECT id FROM managers WHERE email = ?').get('rina.lestari@bksda.example');
  if (!existingMgr) {
    const hash = bcrypt.hashSync(config.DEMO_MANAGER_PASSWORD, 10);
    const insMgr = db.prepare(
      'INSERT INTO managers (id, name, role, email, password_hash, routes) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insMgr.run('mgr-rina', 'Rina Lestari', 'Pengelola Jalur Koto Baru', 'rina.lestari@bksda.example', hash, JSON.stringify(['mar-koto-baru', 'rin-sembalun', 'smr-ranu-pani', 'ije-paltuding']));
    insMgr.run('mgr-budi', 'Budi Santoso', 'Pengelola TNBTS', 'budi.santoso@tnbts.example', hash, JSON.stringify(['smr-ranu-pani']));
  }

  // 4. Seed Partner Platform ("Contoh Booking")
  const existingPlat = db.prepare('SELECT id FROM platforms WHERE id = ?').get('contoh-booking');
  if (!existingPlat) {
    db.prepare(
      'INSERT INTO platforms (id, name, api_key_hash, webhook_url, webhook_secret_enc, origin) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      'contoh-booking',
      'Contoh Booking',
      sha256Hex('pk_contoh_booking_2026'),
      `${config.PUBLIC_BASE_URL}/api/public/webhook-sink`,
      encryptSecret('whsec_contoh_booking_2026'),
      config.PUBLIC_BASE_URL
    );
  }

  // 5. Seed initial recommendation version + checks + limit for Marapi so first boot works offline/immediately
  const existingVer = db.prepare('SELECT id FROM rec_versions WHERE volcano_code = ?').get('MAR');
  if (!existingVer) {
    const recText =
      'Masyarakat di sekitar Gunung Marapi dan pendaki/pengunjung/wisatawan agar tidak memasuki dan tidak melakukan kegiatan di dalam wilayah radius 4,5 km dari pusat erupsi (Kawah Verbeek) Gunung Marapi.';
    const vId = 'ver-mar-seed';
    const vHash = computeVersionHash('MAR', 3, recText);
    db.prepare(
      `INSERT INTO rec_versions (id, volcano_code, version_hash, level, level_label, rec_text, rec_text_norm, notice_number, issued_at, source, is_archive, prev_version_id, created_at)
       VALUES (?, 'MAR', ?, 3, 'Level III (Siaga)', ?, ?, '202401090600', ?, 'var', 0, NULL, ?)`
    ).run(vId, vHash, recText, normaliseRecText(recText), now, now);

    const chkIns = db.prepare(
      `INSERT INTO post_checks (version_id, post_id, krb, krb_volcano, advisory, landslide, ga_flag, state, checked_at)
       VALUES (?, ?, ?, 'Marapi', NULL, 'Menengah', NULL, ?, ?)`
    );
    chkIns.run(vId, 'mar-p1', 1, 'unflagged', now);
    chkIns.run(vId, 'mar-p2', 2, 'unflagged', now);
    chkIns.run(vId, 'mar-p3', 3, 'flagged', now);
    chkIns.run(vId, 'mar-p4', 3, 'flagged', now);
    chkIns.run(vId, 'mar-p5', 3, 'flagged', now);

    db.prepare(
      `INSERT INTO route_limits (id, route_id, version_id, layer, limit_post_id, first_flag_post_id, is_archive, computed_at)
       VALUES ('lim-mar-seed', 'mar-koto-baru', ?, 1, 'mar-p2', 'mar-p3', 0, ?)`
    ).run(vId, now);
  }

  // 6. Seed Sample Bookings (NO personal data, UU No. 27/2022 compliant!)
  const bCount = db.prepare('SELECT COUNT(*) as cnt FROM bookings').get() as { cnt: number };
  if (bCount.cnt === 0) {
    const today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    const insB = db.prepare(
      `INSERT INTO bookings (id, platform_id, external_id, route_id, climb_date, party_size, is_sample, is_archive, created_at)
       VALUES (?, 'contoh-booking', ?, 'mar-koto-baru', ?, ?, 1, 0, ?)`
    );
    const insP = db.prepare(
      `INSERT INTO booking_permits (id, booking_id, version_id, ack_id, permit_post_id, override, ticket_code, status, is_archive, issued_at, prev_hash, hash)
       VALUES (?, ?, 'ver-mar-seed', NULL, 'mar-p3', 0, ?, 'valid', 0, ?, ?, ?)`
    );

    let prev = GENESIS_HASH;
    const samples = [
      ['bk-101', 'CB-000101', 4],
      ['bk-102', 'CB-000102', 3],
      ['bk-103', 'CB-000103', 5],
      ['bk-104', 'CB-000104', 2],
    ];
    for (const [bid, ext, size] of samples) {
      insB.run(bid, ext, today, size, now);
      const pid = `perm-${crypto.randomBytes(4).toString('hex')}`;
      const tCode = generateTicketCode();
      const hash = computeRecordHash(prev, {
        id: pid,
        booking_id: bid,
        version_id: 'ver-mar-seed',
        ack_id: null,
        permit_post_id: 'mar-p3',
        override: 0,
        ticket_code: tCode,
        status: 'valid',
        is_archive: 0,
        issued_at: now,
      });
      insP.run(pid, bid, tCode, now, prev, hash);
      prev = hash;
    }
  }
}
