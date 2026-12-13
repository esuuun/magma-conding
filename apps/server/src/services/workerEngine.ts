import crypto from 'node:crypto';
import { computeRouteLimit, computeVersionHash, evaluatePostState, normaliseRecText, Post, PostCheck } from '@garis/core';
import { config } from '../config.js';
import { db, logEvent, setState } from '../db/database.js';
import { ensureSampleBookings } from '../db/seed.js';
import { magmaClient } from './magmaClient.js';
import { SNAPSHOT_AT, SNAPSHOT_POSTS, SNAPSHOT_VARS } from './magmaSnapshot.js';
import { triggerRecallForRoute } from './recallService.js';

const HERO_VOLCANOES = ['MAR', 'RIN', 'SMR', 'IJE'];

const LEVEL_LABELS: Record<number, string> = {
  1: 'Level I (Normal)',
  2: 'Level II (Waspada)',
  3: 'Level III (Siaga)',
  4: 'Level IV (Awas)',
};

export async function runLayer1ChecksForVersion(versionId: string, volcanoCode: string, volcanoName: string, fromArchive = false) {
  const routes = db
    .prepare('SELECT id FROM routes WHERE volcano_code = ? AND is_archive_only = 0')
    .all(volcanoCode) as Array<{ id: string }>;

  const now = new Date().toISOString();

  for (const r of routes) {
    const posts = db
      .prepare('SELECT * FROM posts WHERE route_id = ? ORDER BY seq ASC')
      .all(r.id) as unknown as Array<Post & { lon: number }>;

    const checksMap = new Map<string, PostCheck>();
    for (const p of posts) {
      let krb: number | null = null;
      let krbVolcano: string | null = null;
      let advisory: string | null = null;
      let landslide: string | null = null;

      const archived = fromArchive ? SNAPSHOT_POSTS[p.id] : undefined;
      if (archived) ({ krb, krbVolcano, advisory, landslide } = archived);

      try {
        if (fromArchive) throw new Error('ARCHIVE_ONLY');
        const res = await magmaClient.getMyLocation(p.lat, p.lon);
        const d = res?.data;
        if (d) {
          // A successful answer without a volcano zone means "outside every KRB", not "unknown"
          krb = d.volcano?.indga != null ? Number(d.volcano.indga) : 0;
          krbVolcano = d.volcano?.namobj ?? null;
          advisory = d.volcano_advisory?.remark ?? d.volcano_advisory?.namobj ?? null;
          landslide = d.ground_movement?.unsur ?? null;
        }
      } catch {
        // Leave unchecked on failure (EC-10)
      }

      const state = evaluatePostState({ krb, krb_volcano: krbVolcano, ga_flag: null }, volcanoName);
      checksMap.set(p.id, {
        version_id: versionId,
        post_id: p.id,
        krb,
        krb_volcano: krbVolcano,
        advisory,
        landslide,
        ga_flag: null,
        state,
        checked_at: now,
      });

      db.prepare(
        `INSERT INTO post_checks (version_id, post_id, krb, krb_volcano, advisory, landslide, ga_flag, state, checked_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)
         ON CONFLICT(version_id, post_id) DO UPDATE SET krb = excluded.krb, krb_volcano = excluded.krb_volcano,
           advisory = excluded.advisory, landslide = excluded.landslide, state = excluded.state, checked_at = excluded.checked_at`
      ).run(versionId, p.id, krb, krbVolcano, advisory, landslide, state, now);
    }

    const limitRes = computeRouteLimit(posts, checksMap, volcanoName);
    db.prepare(
      `INSERT INTO route_limits (id, route_id, version_id, layer, limit_post_id, first_flag_post_id, is_archive, computed_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(
      `lim-${crypto.randomBytes(6).toString('hex')}`,
      r.id,
      versionId,
      limitRes.layer,
      limitRes.limit_post_id,
      limitRes.first_flag_post_id,
      new Date().toISOString()
    );

    logEvent('EVT-02', 'limit_computed', {
      route_id: r.id,
      version_id: versionId,
      layer: limitRes.layer,
      permit_until_post: limitRes.limit_post_id,
    });
  }
}

function hasUncheckedPost(versionId: string): boolean {
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM post_checks WHERE version_id = ? AND state = 'unchecked'")
    .get(versionId) as { cnt: number };
  return row.cnt > 0;
}

export async function pollVarOnce() {
  let vars: any[];
  let fromArchive = false;
  try {
    vars = await magmaClient.getAllLatestVar();
    setState('data_mode', 'live');
  } catch (err) {
    if (!config.ARCHIVE_FALLBACK) throw err;
    const { last } = db.prepare('SELECT MAX(last_var_at) as last FROM volcanoes').get() as { last: string | null };
    // Data fetched moments ago is still current: one failed call does not make it an archive
    if (last && (Date.now() - Date.parse(last)) / 1000 <= config.STALE_AFTER_S) throw err;
    setState('data_mode', 'archive');
    if (last) {
      ensureSampleBookings();
      return;
    }
    vars = SNAPSHOT_VARS;
    fromArchive = true;
  }
  // An archive keeps the time it was really taken, never "now"
  const now = fromArchive ? SNAPSHOT_AT : new Date().toISOString();

  for (const item of vars) {
    const ga = item?.gunung_api;
    const lt = item?.laporan_terakhir;
    const level = Number(ga?.status);
    // Never fill in a level or a recommendation that MAGMA did not send (§8.2, §8.3)
    if (!ga?.code || !lt?.rekomendasi || !LEVEL_LABELS[level]) continue;

    const code = String(ga.code);
    const name = String(ga.nama ?? code);
    const levelLabel = LEVEL_LABELS[level];
    const lat = Number(ga.koordinat?.latitude ?? 0);
    const lon = Number(ga.koordinat?.longitude ?? 0);

    db.prepare(
      `INSERT INTO volcanoes (code, name, lat, lon, level, level_label, last_var_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(code) DO UPDATE SET level = excluded.level, level_label = excluded.level_label, last_var_at = excluded.last_var_at`
    ).run(code, name, lat, lon, level, levelLabel, now);

    const routes = db
      .prepare('SELECT id FROM routes WHERE volcano_code = ? AND is_archive_only = 0')
      .all(code) as Array<{ id: string }>;
    if (routes.length === 0) continue;

    const volcanoName = (db.prepare('SELECT name FROM volcanoes WHERE code = ?').get(code) as { name: string }).name;
    const recText = String(lt.rekomendasi);
    const contentHash = computeVersionHash(code, level, recText);

    const prev = db
      .prepare('SELECT id, level, rec_text FROM rec_versions WHERE volcano_code = ? AND is_archive = 0 ORDER BY rowid DESC LIMIT 1')
      .get(code) as { id: string; level: number; rec_text: string } | undefined;

    // Compare with the CURRENT version only, so a recommendation that reverts is still a change
    if (prev && computeVersionHash(code, prev.level, prev.rec_text) === contentHash) {
      if (hasUncheckedPost(prev.id)) await runLayer1ChecksForVersion(prev.id, code, volcanoName, fromArchive);
      continue;
    }

    const seen = db.prepare('SELECT id FROM rec_versions WHERE version_hash = ?').get(contentHash);
    const versionId = `ver-${code.toLowerCase()}-${crypto.randomBytes(4).toString('hex')}`;
    db.prepare(
      `INSERT INTO rec_versions (id, volcano_code, version_hash, level, level_label, rec_text, rec_text_norm, notice_number, issued_at, source, is_archive, prev_version_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      versionId,
      code,
      seen ? `${contentHash}:${versionId}` : contentHash,
      level,
      levelLabel,
      recText,
      normaliseRecText(recText),
      String(lt.noticenumber ?? '-'),
      String(lt.tanggal ?? now),
      fromArchive ? 'arsip' : 'var',
      prev?.id ?? null,
      now
    );

    logEvent('EVT-01', 'rec_version_created', { volcano_code: code, version_id: versionId, notice_number: lt.noticenumber });

    await runLayer1ChecksForVersion(versionId, code, volcanoName, fromArchive);

    if (prev) {
      for (const rt of routes) {
        await triggerRecallForRoute({
          routeId: rt.id,
          oldVersionId: prev.id,
          newVersionId: versionId,
          cause: 'version',
        });
      }
    }
  }

  ensureSampleBookings();
}

export async function pollVisualForHeroVolcanoes() {
  for (const code of HERO_VOLCANOES) {
    try {
      const res = await magmaClient.getVolcanoVisual(code);
      const cams = res?.data?.data ?? [];
      for (const c of cams) {
        const url = Array.isArray(c.urls) ? c.urls[0] : null;
        if (!url) continue;
        db.prepare(
          `INSERT INTO cctv_frames (camera_id, volcano_code, station, sensor, url, captured_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(camera_id) DO UPDATE SET url = excluded.url, captured_at = excluded.captured_at`
        ).run(String(c.id), code, String(c.station ?? ''), String(c.sensor ?? 'CCTV'), url, c.captured_at ?? null);
      }
    } catch {
      // EC-08: CCTV empty state handled gracefully
    }
  }
}

function safeRun(fn: () => Promise<void>) {
  return fn().catch((err) => {
    console.error('[worker] job error:', err instanceof Error ? err.message : String(err));
  });
}

export function startWorkerLoops() {
  setTimeout(() => safeRun(pollVarOnce), 2000);
  setTimeout(() => safeRun(pollVisualForHeroVolcanoes), 4000);

  setInterval(() => safeRun(pollVarOnce), config.POLL_VAR_S * 1000);
  setInterval(() => safeRun(pollVisualForHeroVolcanoes), config.POLL_VISUAL_S * 1000);
}

let lastAttemptMs = 0;
let inFlightSync: Promise<unknown> | null = null;

/** Serverless replacement for the worker loop: at most one sync per POLL_VAR_S, success or not. */
export async function ensureFreshMagmaData(maxWaitMs = 8000): Promise<void> {
  if (!inFlightSync) {
    if (Date.now() - lastAttemptMs < config.POLL_VAR_S * 1000) return;
    lastAttemptMs = Date.now();
    inFlightSync = safeRun(pollVarOnce)
      .then(() => safeRun(pollVisualForHeroVolcanoes))
      .finally(() => {
        inFlightSync = null;
      });
  }

  await Promise.race([inFlightSync, new Promise<void>((resolve) => setTimeout(resolve, maxWaitMs))]);
}
