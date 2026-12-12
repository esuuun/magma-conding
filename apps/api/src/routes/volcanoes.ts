import { Router } from 'express';
import { HERO_TRAILS } from '../data/heroTrails.js';
import { db } from '../db/database.js';
import { assessHeroTrail } from '../services/hazardAnalyzer.js';
import { magmaClient } from '../services/magmaClient.js';

export const volcanoesRouter = Router();

volcanoesRouter.get('/', async (_req, res) => {
  try {
    const [listRes, statusRes, varRes] = await Promise.all([
      magmaClient.getVolcanoList(),
      magmaClient.getVolcanoStatusDate(),
      magmaClient.getAllLatestVar(),
    ]);

    const varMap = new Map<string, any>();
    for (const item of varRes.data ?? []) {
      const code = item?.gunung_api?.code;
      if (code) varMap.set(code, item);
    }

    const volcanoes = (listRes.data ?? []).map((v: any) => {
      const hero = HERO_TRAILS.find((h) => h.volcanoCode === v.ga_code);
      const latestVar = varMap.get(v.ga_code);
      const latestAudit = db
        .prepare('SELECT * FROM bukti_baca_log WHERE volcano_code = ? ORDER BY id DESC LIMIT 1')
        .get(v.ga_code) as Record<string, any> | undefined;

      return {
        code: v.ga_code,
        name: v.ga_nama_gapi,
        province: v.ga_prov_gapi,
        regency: v.ga_kab_gapi,
        elevationM: Number(v.ga_elev_gapi ?? 0),
        lat: Number(v.ga_lat_gapi),
        lng: Number(v.ga_lon_gapi),
        statusLevel: Number(v.ga_status ?? 1),
        hasHeroTrail: Boolean(hero),
        heroTrailName: hero?.trailName ?? null,
        latestRecommendation: latestVar?.laporan_terakhir?.rekomendasi ?? null,
        latestVarDate: latestVar?.laporan_terakhir?.tanggal ?? null,
        latestNoticeNumber: latestVar?.laporan_terakhir?.noticenumber ?? null,
        activeGovernance: latestAudit ?? null,
      };
    });

    res.json({
      volcanoes,
      statusSummary: statusRes.data?.latest ?? [],
      compliance: {
        source: 'MAGMA Indonesia, PVMBG',
        fetched_at: varRes.fetched_at,
        stale: varRes.stale || listRes.stale,
        disclaimer: 'Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG.',
      },
    });
  } catch (err: any) {
    res.status(502).json({ error: 'Gagal mengambil data dari MAGMA API', detail: err?.message });
  }
});

volcanoesRouter.get('/:code/assessment', async (req, res) => {
  const code = String(req.params.code || '').toUpperCase().trim();
  if (!/^[A-Z0-9]{2,6}$/.test(code)) {
    res.status(400).json({ error: 'Kode gunung api tidak valid.' });
    return;
  }

  try {
    const [listRes, varRes, visualRes] = await Promise.all([
      magmaClient.getVolcanoList(),
      magmaClient.getAllLatestVar(),
      magmaClient.getVolcanoVisual(code).catch(() => ({ data: { data: [] }, fetched_at: new Date().toISOString(), stale: true })),
    ]);

    const volcano = (listRes.data ?? []).find((v: any) => v.ga_code === code);
    if (!volcano) {
      res.status(404).json({ error: `Gunung api ${code} tidak ditemukan.` });
      return;
    }

    const latestVar = (varRes.data ?? []).find((item: any) => item?.gunung_api?.code === code);
    const recommendationText = latestVar?.laporan_terakhir?.rekomendasi ?? '';
    const craterLat = Number(volcano.ga_lat_gapi);
    const craterLng = Number(volcano.ga_lon_gapi);

    const hero = HERO_TRAILS.find((h) => h.volcanoCode === code);
    let trailAssessment = null;
    if (hero) {
      trailAssessment = await assessHeroTrail(
        craterLat,
        craterLng,
        recommendationText,
        hero,
        (lat, lng) => magmaClient.getMyLocation(lat, lng)
      );
    }

    const latestGovernance = db
      .prepare('SELECT * FROM bukti_baca_log WHERE volcano_code = ? ORDER BY id DESC LIMIT 1')
      .get(code) as Record<string, any> | undefined;

    const cameras = visualRes?.data?.data ?? [];

    res.json({
      volcano: {
        code: volcano.ga_code,
        name: volcano.ga_nama_gapi,
        province: volcano.ga_prov_gapi,
        regency: volcano.ga_kab_gapi,
        elevationM: Number(volcano.ga_elev_gapi ?? 0),
        lat: craterLat,
        lng: craterLng,
        statusLevel: Number(volcano.ga_status ?? 1),
        statusText: latestVar?.gunung_api?.deskripsi ?? `Level ${volcano.ga_status}`,
      },
      latestVar: latestVar?.laporan_terakhir ?? null,
      heroTrail: hero
        ? {
            id: hero.id,
            trailName: hero.trailName,
            region: hero.region,
            sourceAttribution: hero.sourceAttribution,
            ...trailAssessment,
          }
        : null,
      activeGovernance: latestGovernance ?? null,
      cameras,
      compliance: {
        source: 'MAGMA Indonesia, PVMBG',
        fetched_at: varRes.fetched_at,
        stale: varRes.stale,
        disclaimer: 'Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG.',
      },
    });
  } catch (err: any) {
    res.status(502).json({ error: 'Gagal menyusun asesmen gunung api', detail: err?.message });
  }
});

volcanoesRouter.get('/:code/var-history', async (req, res) => {
  const code = String(req.params.code || '').toUpperCase().trim();
  const page = Math.max(1, Number(req.query.page ?? 1));
  try {
    const history = await magmaClient.getVolcanoVarHistory(code, page);
    res.json({
      items: history.data?.data ?? [],
      meta: history.data?.meta ?? null,
      compliance: {
        source: 'MAGMA Indonesia, PVMBG',
        fetched_at: history.fetched_at,
        stale: history.stale,
        disclaimer: 'Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG.',
      },
    });
  } catch (err: any) {
    res.status(502).json({ error: 'Gagal mengambil riwayat VAR', detail: err?.message });
  }
});
