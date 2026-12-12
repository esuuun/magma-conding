import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HERO_TRAILS } from '../data/heroTrails.js';
import { createBuktiBaca, verifyAuditChain } from '../services/auditService.js';
import { assessHeroTrail, parseRecommendationText } from '../services/hazardAnalyzer.js';
import { escapeCsvCell, signWebhookPayload } from '../services/recallService.js';

describe('GARIS v2 Core Logic', () => {
  it('parses plain and decimal radius recommendations', () => {
    const res = parseRecommendationText('Masyarakat agar tidak mendekati radius 4,5 km dari kawah.');
    assert.equal(res.maxRadiusKm, 4.5);
    assert.equal(res.isSectoral, false);
  });

  it('flags sectoral/valley recommendations for manual review', () => {
    const res = parseRecommendationText('Radius 3 km dan sejauh 7 km ke sektor tenggara sepanjang aliran sungai.');
    assert.equal(res.maxRadiusKm, 3);
    assert.equal(res.isSectoral, true);
    assert.equal(res.requiresManualReview, true);
  });

  it('calculates Dynamic Pos Cutoff from KRB III and illustrative radius', async () => {
    const mar = HERO_TRAILS.find((t) => t.volcanoCode === 'MAR')!;
    const mockMyLoc = async (lat: number) => ({
      data: {
        volcano: { indga: lat < -0.37 ? 3 : 2, remark: 'KRB' },
        ground_movement: { unsur: 'Menengah' },
      },
    });
    const out = await assessHeroTrail(-0.381, 100.473, 'Hindari radius 3 km dari kawah', mar, mockMyLoc);
    assert.equal(out.recommendedSafePosOrder, 2);
  });

  it('rejects red-zone override without written reason >= 15 chars', () => {
    assert.throws(() =>
      createBuktiBaca({
        volcanoCode: 'MAR',
        varNoticenumber: 'TEST-1',
        varDate: '2026-12-12',
        varRecommendationVerbatim: 'Radius 3 km',
        decision: 'OPEN_ALL',
        maxAllowedPosOrder: 5,
        maxAllowedPosName: 'Puncak',
        isOverrideRedZone: true,
        reason: 'singkat',
        managerUsername: 'bksda_marapi',
        managerOrg: 'BKSDA',
      })
    );
  });

  it('creates and verifies SHA-256 Bukti Baca hash chain', () => {
    createBuktiBaca({
      volcanoCode: 'SMR',
      varNoticenumber: 'TEST-SMR-1',
      varDate: '2026-12-12',
      varRecommendationVerbatim: 'Radius 3 km',
      decision: 'OPEN_UNTIL_POS',
      maxAllowedPosOrder: 3,
      maxAllowedPosName: 'Ranu Kumbolo',
      isOverrideRedZone: false,
      reason: 'Mengikuti batas aman rekomendasi PVMBG',
      managerUsername: 'tn_semeru',
      managerOrg: 'TNBTS',
    });
    const chain = verifyAuditChain('SMR');
    assert.equal(chain.valid, true);
    assert.ok(chain.count >= 1);
  });

  it('escapes CSV formula injection and signs HMAC-SHA256', () => {
    assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
    const sig = signWebhookPayload('{"test":true}');
    assert.equal(sig.length, 64);
  });
});
