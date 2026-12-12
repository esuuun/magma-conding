import crypto from 'node:crypto';
import { computeRouteLimit, computeVersionHash, evaluatePostState, normaliseRecText, Post, PostCheck } from '@garis/core';
import { config } from '../config.js';
import { db, logEvent } from '../db/database.js';
import { magmaClient } from './magmaClient.js';
import { triggerRecallForRoute } from './recallService.js';

export async function runLayer1ChecksForVersion(versionId: string, volcanoCode: string, volcanoName: string) {
  const routes = db
    .prepare('SELECT id FROM routes WHERE volcano_code = ? AND is_archive_only = 0')
    .all(volcanoCode) as Array<{ id: string }>;

  const now = new Date().toISOString();

  for (const r of routes) {
    const posts = db
      .prepare('SELECT * FROM posts WHERE route_id = ? ORDER BY seq ASC')
      .all(r.id) as unknown as Post[];

    const checksMap = new Map<string, PostCheck>();
    for (const p of posts) {
      let krb: number | null = null;
      let krbVolcano: string | null = null;
      let advisory: string | null = null;
      let landslide: string | null = null;
      const gaFlag: boolean | null = null; // ga_rek point check gated by GA_REK_POINT_CHECK flag

      try {
        const res = await magmaClient.getMyLocation(p.lat, (p as any).lon ?? p.lng);
        const d = res?.data;
        krb = d?.volcano?.indga != null ? Number(d.volcano.indga) : null;
        krbVolcano = d?.volcano?.namobj ?? null;
        advisory = d?.volcano_advisory?.remark ?? d?.volcano_advisory?.namobj ?? null;
        landslide = d?.ground_movement?.unsur ?? null;
      } catch {
        // Leave unchecked on failure (EC-10)
      }

      const state = evaluatePostState({ krb, krb_volcano: krbVolcano, ga_flag: gaFlag }, volcanoName);
      const chk: PostCheck = {
        version_id: versionId,
        post_id: p.id,
        krb,
        krb_volcano: krbVolcano,
        advisory,
        landslide,
        ga_flag: gaFlag,
        state,
        checked_at: now,
      };
      checksMap.set(p.id, chk);

      db.prepare(
        `INSERT INTO post_checks (version_id, post_id, krb, krb_volcano, advisory, landslide, ga_flag, state, checked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(version_id, post_id) DO UPDATE SET krb = excluded.krb, state = excluded.state, checked_at = excluded.checked_at`
      ).run(versionId, p.id, krb, krbVolcano, advisory, landslide, null, state, now);
    }

    const limitRes = computeRouteLimit(posts, checksMap, volcanoName);
    const limitId = `lim-${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO route_limits (id, route_id, version_id, layer, limit_post_id, first_flag_post_id, is_archive, computed_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(limitId, r.id, versionId, limitRes.layer, limitRes.limit_post_id, limitRes.first_flag_post_id, now);

    logEvent('EVT-02', 'limit_computed', {
      route_id: r.id,
      version_id: versionId,
      layer: limitRes.layer,
      permit_until_post: limitRes.limit_post_id,
    });
  }
}

function statusLevelLabel(level: number): string {
  switch (level) {
    case 4:
      return 'Level IV (Awas)';
    case 3:
      return 'Level III (Siaga)';
    case 2:
      return 'Level II (Waspada)';
    default:
      return 'Level I (Normal)';
  }
}

export async function pollVarOnce() {
  const vars = await magmaClient.getAllLatestVar();
  const now = new Date().toISOString();

  for (const item of vars) {
    const ga = item?.gunung_api;
    const lt = item?.laporan_terakhir;
    if (!ga?.code || !lt?.rekomendasi) continue;

    const code = String(ga.code);
    const name = String(ga.nama ?? code);
    const level = Number(ga.status ?? 1);
    const levelLabel = statusLevelLabel(level);
    const lat = Number(ga.koordinat?.latitude ?? 0);
    const lon = Number(ga.koordinat?.longitude ?? 0);

    db.prepare(
      `INSERT INTO volcanoes (code, name, lat, lon, level, level_label, last_var_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(code) DO UPDATE SET name = excluded.name, level = excluded.level, level_label = excluded.level_label, last_var_at = excluded.last_var_at`
    ).run(code, name, lat, lon, level, levelLabel, now);

    // Only version & check routes we actually manage in GARIS
    const hasRoute = db.prepare('SELECT id FROM routes WHERE volcano_code = ? AND is_archive_only = 0 LIMIT 1').get(code);
    if (!hasRoute) continue;

    const recText = String(lt.rekomendasi);
    const versionHash = computeVersionHash(code, level, recText);
    const existing = db.prepare('SELECT id FROM rec_versions WHERE version_hash = ?').get(versionHash);
    if (existing) continue;

    const prev = db
      .prepare('SELECT id FROM rec_versions WHERE volcano_code = ? AND is_archive = 0 ORDER BY created_at DESC LIMIT 1')
      .get(code) as { id: string } | undefined;

    const versionId = `ver-${code.toLowerCase()}-${crypto.randomBytes(4).toString('hex')}`;
    db.prepare(
      `INSERT INTO rec_versions (id, volcano_code, version_hash, level, level_label, rec_text, rec_text_norm, notice_number, issued_at, source, is_archive, prev_version_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'var', 0, ?, ?)`
    ).run(
      versionId,
      code,
      versionHash,
      level,
      levelLabel,
      recText,
      normaliseRecText(recText),
      String(lt.noticenumber ?? 'LATEST'),
      String(lt.tanggal ?? now),
      prev?.id ?? null,
      now
    );

    logEvent('EVT-01', 'rec_version_created', {
      volcano_code: code,
      version_id: versionId,
      notice_number: lt.noticenumber,
      trigger: 'text',
    });

    await runLayer1ChecksForVersion(versionId, code, name);

    if (prev) {
      const routes = db
        .prepare('SELECT id FROM routes WHERE volcano_code = ? AND is_archive_only = 0')
        .all(code) as Array<{ id: string }>;
      for (const rt of routes) {
        triggerRecallForRoute({
          routeId: rt.id,
          oldVersionId: prev.id,
          newVersionId: versionId,
          cause: 'version',
          isArchive: false,
        });
      }
    }
  }
}

export async function pollVisualForHeroVolcanoes() {
  const codes = ['MAR', 'RIN', 'SMR', 'IJE'];
  for (const code of codes) {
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

export function startWorkerLoops() {
  const safeRun = (fn: () => Promise<void>) => {
    fn().catch((err) => {
      console.error('[worker] job error:', err instanceof Error ? err.message : String(err));
    });
  };

  setTimeout(() => safeRun(pollVarOnce), 2000);
  setTimeout(() => safeRun(pollVisualForHeroVolcanoes), 4000);

  setInterval(() => safeRun(pollVarOnce), config.POLL_VAR_S * 1000);
  setInterval(() => safeRun(pollVisualForHeroVolcanoes), config.POLL_VISUAL_S * 1000);
}

let lastSyncMs = 0;
let inFlightSync: Promise<void> | null = null;

export async function ensureFreshMagmaData(maxWaitMs = 8000): Promise<void> {
  const now = Date.now();
  const cctvCount = (db.prepare('SELECT COUNT(*) as cnt FROM cctv_frames').get() as { cnt: number }).cnt;
  const needsSync = cctvCount === 0 || now - lastSyncMs > config.POLL_VAR_S * 1000;
  if (!needsSync) return;

  if (!inFlightSync) {
    inFlightSync = (async () => {
      try {
        await Promise.allSettled([pollVarOnce(), pollVisualForHeroVolcanoes()]);
        lastSyncMs = Date.now();
      } finally {
        inFlightSync = null;
      }
    })();
  }

  await Promise.race([
    inFlightSync,
    new Promise<void>((resolve) => setTimeout(resolve, maxWaitMs)),
  ]);
}
