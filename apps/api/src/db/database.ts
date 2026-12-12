import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';

fs.mkdirSync(config.dataDir, { recursive: true });
const dbPath = path.join(config.dataDir, 'garis.sqlite');

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS magma_tokens (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    token TEXT NOT NULL,
    expired_at TEXT NOT NULL,
    obtained_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS api_cache (
    cache_key TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    ttl_seconds INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS manager_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    organization TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bukti_baca_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    volcano_code TEXT NOT NULL,
    var_noticenumber TEXT NOT NULL,
    var_date TEXT NOT NULL,
    var_recommendation_verbatim TEXT NOT NULL,
    decision TEXT NOT NULL,
    max_allowed_pos_order INTEGER NOT NULL,
    max_allowed_pos_name TEXT NOT NULL,
    is_override_red_zone INTEGER NOT NULL DEFAULT 0,
    reason TEXT NOT NULL,
    manager_username TEXT NOT NULL,
    manager_org TEXT NOT NULL,
    signed_at TEXT NOT NULL,
    prev_hash TEXT NOT NULL,
    entry_hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    volcano_code TEXT NOT NULL,
    trail_id TEXT NOT NULL,
    hiker_name TEXT NOT NULL,
    group_size INTEGER NOT NULL,
    channel TEXT NOT NULL,
    requested_pos_order INTEGER NOT NULL,
    approved_pos_order INTEGER NOT NULL,
    approved_pos_name TEXT NOT NULL,
    status TEXT NOT NULL,
    bukti_baca_id INTEGER,
    var_noticenumber_at_booking TEXT NOT NULL,
    acknowledged_verbatim INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    is_simulated_demo INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS webhook_deliveries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    target_url TEXT NOT NULL,
    volcano_code TEXT NOT NULL,
    payload TEXT NOT NULL,
    signature_hmac TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

function seedDemoData() {
  const existingUser = db.prepare('SELECT id FROM manager_users WHERE username = ?').get('bksda_marapi');
  if (!existingUser) {
    const hash = bcrypt.hashSync(config.DEMO_MANAGER_PASSWORD, 10);
    const insertUser = db.prepare(
      'INSERT INTO manager_users (username, display_name, organization, password_hash, role) VALUES (?, ?, ?, ?, ?)'
    );
    insertUser.run('bksda_marapi', 'Petugas Pos Batu Palano', 'BKSDA Sumatera Barat (Demo)', hash, 'MANAGER');
    insertUser.run('tn_semeru', 'Petugas Pos Ranu Pani', 'TNBTS Jawa Timur (Demo)', hash, 'MANAGER');
  }

  const bookingCount = db.prepare('SELECT COUNT(*) as cnt FROM bookings').get() as { cnt: number };
  if (bookingCount.cnt === 0) {
    const now = new Date().toISOString();
    const insertBooking = db.prepare(`
      INSERT INTO bookings (
        id, volcano_code, trail_id, hiker_name, group_size, channel,
        requested_pos_order, approved_pos_order, approved_pos_name, status,
        bukti_baca_id, var_noticenumber_at_booking, acknowledged_verbatim,
        created_at, updated_at, is_simulated_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const demoBookings = [
      ['GRS-MAR-1001', 'MAR', 'marapi-batu-palano', 'Rizky Pratama', 4, 'ONLINE_BOOKING', 3, 3, 'Pos 2 Pintu Angin (~3.4 km)', 'ACTIVE', '202312010600'],
      ['GRS-MAR-1002', 'MAR', 'marapi-batu-palano', 'Siti Nurhaliza', 3, 'ONLINE_BOOKING', 3, 3, 'Pos 2 Pintu Angin (~3.4 km)', 'ACTIVE', '202312010600'],
      ['GRS-MAR-1003', 'MAR', 'marapi-batu-palano', 'Budi Santoso', 5, 'QR_BASECAMP', 2, 2, 'Pos 1 Hutan (~4.1 km)', 'ACTIVE', '202312010600'],
      ['GRS-MAR-1004', 'MAR', 'marapi-batu-palano', 'Aulia Rahman', 2, 'ONLINE_BOOKING', 3, 3, 'Pos 2 Pintu Angin (~3.4 km)', 'ACTIVE', '202312010600'],
      ['GRS-MAR-1005', 'MAR', 'marapi-batu-palano', 'Dewi Lestari', 6, 'QR_BASECAMP', 3, 3, 'Pos 2 Pintu Angin (~3.4 km)', 'ACTIVE', '202312010600'],
      ['GRS-MAR-1006', 'MAR', 'marapi-batu-palano', 'Fajar Nugroho', 2, 'ONLINE_BOOKING', 1, 1, 'Gerbang BKSDA Batu Palano (~4.8 km)', 'ACTIVE', '202312010600'],
    ];
    for (const b of demoBookings) {
      insertBooking.run(b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], null, b[10], 1, now, now);
    }
  }
}

seedDemoData();
