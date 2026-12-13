import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { GENESIS_HASH } from '@garis/core';
import { config } from '../config.js';

if (config.sqliteAbsPath !== ':memory:') fs.mkdirSync(path.dirname(config.sqliteAbsPath), { recursive: true });

export const db = new DatabaseSync(config.sqliteAbsPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

db.exec(`
  CREATE TABLE IF NOT EXISTS magma_tokens (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    token TEXT NOT NULL,
    expired_at TEXT NOT NULL,
    obtained_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS magma_fetch_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    endpoint TEXT NOT NULL,
    http_status INTEGER NOT NULL,
    ok INTEGER NOT NULL,
    fetched_at TEXT NOT NULL,
    error_message TEXT
  );

  CREATE TABLE IF NOT EXISTS api_cache (
    cache_key TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    ttl_seconds INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS volcanoes (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    level INTEGER NOT NULL DEFAULT 1,
    level_label TEXT NOT NULL DEFAULT 'Level I (Normal)',
    level_since TEXT,
    last_var_at TEXT
  );

  CREATE TABLE IF NOT EXISTS rec_versions (
    id TEXT PRIMARY KEY,
    volcano_code TEXT NOT NULL,
    version_hash TEXT UNIQUE NOT NULL,
    level INTEGER NOT NULL,
    level_label TEXT NOT NULL,
    rec_text TEXT NOT NULL,
    rec_text_norm TEXT NOT NULL,
    notice_number TEXT NOT NULL,
    issued_at TEXT NOT NULL,
    source TEXT NOT NULL,
    is_archive INTEGER NOT NULL DEFAULT 0,
    prev_version_id TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS var_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    volcano_code TEXT NOT NULL,
    notice_number TEXT NOT NULL,
    report_at TEXT NOT NULL,
    level INTEGER NOT NULL,
    level_label TEXT NOT NULL,
    rec_text TEXT NOT NULL,
    raw TEXT NOT NULL,
    UNIQUE(volcano_code, notice_number)
  );

  CREATE TABLE IF NOT EXISTS ven_events (
    id TEXT PRIMARY KEY,
    volcano_code TEXT NOT NULL,
    report_at TEXT NOT NULL,
    level_label TEXT NOT NULL,
    rec_text TEXT NOT NULL,
    raw TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS routes (
    id TEXT PRIMARY KEY,
    volcano_code TEXT NOT NULL,
    name TEXT NOT NULL,
    geom TEXT NOT NULL,
    source TEXT NOT NULL,
    attribution TEXT NOT NULL,
    quota_per_day INTEGER NOT NULL DEFAULT 250,
    is_archive_only INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    route_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    crater_km REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS post_checks (
    version_id TEXT NOT NULL,
    post_id TEXT NOT NULL,
    krb INTEGER,
    krb_volcano TEXT,
    advisory TEXT,
    landslide TEXT,
    ga_flag INTEGER,
    state TEXT NOT NULL,
    checked_at TEXT NOT NULL,
    PRIMARY KEY (version_id, post_id)
  );

  CREATE TABLE IF NOT EXISTS route_limits (
    id TEXT PRIMARY KEY,
    route_id TEXT NOT NULL,
    version_id TEXT NOT NULL,
    layer INTEGER NOT NULL,
    limit_post_id TEXT,
    first_flag_post_id TEXT,
    is_archive INTEGER NOT NULL DEFAULT 0,
    computed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS cctv_frames (
    camera_id TEXT PRIMARY KEY,
    volcano_code TEXT NOT NULL,
    station TEXT NOT NULL,
    sensor TEXT NOT NULL,
    url TEXT NOT NULL,
    captured_at TEXT
  );

  CREATE TABLE IF NOT EXISTS ground_events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    occurred_at TEXT NOT NULL,
    url TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS managers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    routes TEXT NOT NULL,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TEXT
  );

  CREATE TABLE IF NOT EXISTS manager_acks (
    id TEXT PRIMARY KEY,
    route_id TEXT NOT NULL,
    version_id TEXT NOT NULL,
    limit_id TEXT NOT NULL,
    manager_id TEXT NOT NULL,
    manager_name TEXT NOT NULL,
    decision TEXT NOT NULL,
    permit_post_id TEXT,
    reason TEXT NOT NULL,
    is_public INTEGER NOT NULL DEFAULT 0,
    is_archive INTEGER NOT NULL DEFAULT 0,
    signed_at TEXT NOT NULL,
    prev_hash TEXT NOT NULL,
    hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS platforms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    api_key_hash TEXT UNIQUE NOT NULL,
    webhook_url TEXT NOT NULL,
    webhook_secret_enc TEXT NOT NULL,
    origin TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    platform_id TEXT NOT NULL,
    external_id TEXT NOT NULL,
    route_id TEXT NOT NULL,
    climb_date TEXT NOT NULL,
    party_size INTEGER NOT NULL,
    is_sample INTEGER NOT NULL DEFAULT 1,
    is_archive INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS booking_permits (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL,
    version_id TEXT NOT NULL,
    ack_id TEXT,
    permit_post_id TEXT,
    override INTEGER NOT NULL DEFAULT 0,
    ticket_code TEXT UNIQUE NOT NULL,
    status TEXT NOT NULL,
    is_archive INTEGER NOT NULL DEFAULT 0,
    issued_at TEXT NOT NULL,
    prev_hash TEXT NOT NULL,
    hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS recalls (
    id TEXT PRIMARY KEY,
    route_id TEXT NOT NULL,
    old_version_id TEXT,
    new_version_id TEXT NOT NULL,
    cause TEXT NOT NULL,
    bookings_flagged INTEGER NOT NULL,
    is_archive INTEGER NOT NULL DEFAULT 0,
    triggered_at TEXT NOT NULL,
    prev_hash TEXT NOT NULL,
    hash TEXT NOT NULL
  );

  -- What the sample booking platform keeps for its own hikers: the reread link it was sent.
  -- Only sample bookings (platform "contoh-booking") are stored; partners keep their own links.
  CREATE TABLE IF NOT EXISTS sample_reread_links (
    booking_id TEXT NOT NULL,
    raw_token TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reread_responses (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL,
    recall_id TEXT NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    response TEXT,
    responded_at TEXT,
    prev_hash TEXT NOT NULL,
    hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS manifest_exports (
    id TEXT PRIMARY KEY,
    manager_id TEXT NOT NULL,
    route_id TEXT NOT NULL,
    date TEXT NOT NULL,
    rows INTEGER NOT NULL,
    exported_at TEXT NOT NULL,
    prev_hash TEXT NOT NULL,
    hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS webhook_deliveries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform_id TEXT NOT NULL,
    booking_id TEXT NOT NULL,
    event TEXT NOT NULL,
    payload TEXT NOT NULL,
    attempt INTEGER NOT NULL DEFAULT 1,
    http_status INTEGER NOT NULL,
    sent_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_code TEXT NOT NULL,
    name TEXT NOT NULL,
    properties TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const appendOnlyTables = [
  'rec_versions',
  'route_limits',
  'manager_acks',
  'booking_permits',
  'recalls',
  'reread_responses',
  'manifest_exports',
] as const;

for (const tbl of appendOnlyTables) {
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS ${tbl}_no_update BEFORE UPDATE ON ${tbl}
    BEGIN SELECT RAISE(ABORT, 'append-only: ${tbl}'); END;
    CREATE TRIGGER IF NOT EXISTS ${tbl}_no_delete BEFORE DELETE ON ${tbl}
    BEGIN SELECT RAISE(ABORT, 'append-only: ${tbl}'); END;
  `);
}

export function logEvent(eventCode: string, name: string, properties: Record<string, unknown>) {
  db.prepare('INSERT INTO events (event_code, name, properties, created_at) VALUES (?, ?, ?, ?)').run(
    eventCode,
    name,
    JSON.stringify(properties),
    new Date().toISOString()
  );
}

export function lastHash(table: (typeof appendOnlyTables)[number]): string {
  const row = db.prepare(`SELECT hash FROM ${table} ORDER BY rowid DESC LIMIT 1`).get() as { hash: string } | undefined;
  return row?.hash ?? GENESIS_HASH;
}

export function getState(key: string): string | null {
  const row = db.prepare('SELECT value FROM app_state WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setState(key: string, value: string) {
  db.prepare('INSERT OR REPLACE INTO app_state (key, value) VALUES (?, ?)').run(key, value);
}
