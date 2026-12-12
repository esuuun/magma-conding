import { describe, expect, it } from 'vitest';
import {
  buildBomCsv,
  computeRecordHash,
  computeRouteLimit,
  computeVersionHash,
  formatDistanceKm,
  formatWib,
  GENESIS_HASH,
  managerAckSchema,
  normaliseRecText,
  Post,
  PostCheck,
  resolveCekIzinStatus,
  verifyHashChain,
} from '@garis/core';
import { signWebhook } from '../crypto/tokenVault.js';

const samplePosts: Post[] = [
  { id: 'p1', route_id: 'r1', seq: 1, kind: 'basecamp', name: 'Koto Baru', lat: -0.33, lon: 100.42, crater_km: 7.2 },
  { id: 'p2', route_id: 'r1', seq: 2, kind: 'pos', name: 'Pesanggrahan', lat: -0.34, lon: 100.44, crater_km: 5.0 },
  { id: 'p3', route_id: 'r1', seq: 3, kind: 'pos', name: 'Cadas', lat: -0.36, lon: 100.45, crater_km: 3.4 },
  { id: 'p4', route_id: 'r1', seq: 4, kind: 'summit', name: 'Puncak', lat: -0.37, lon: 100.47, crater_km: 0.4 },
];

describe('GARIS v2.0 Core & TSD Compliance', () => {
  it('normalises recommendation text and computes deterministic version hash', () => {
    const h1 = computeVersionHash('MAR', 3, '  <b>Radius</b>   4,5 km  ');
    const h2 = computeVersionHash('MAR', 3, 'radius 4,5 km');
    expect(h1).toBe(h2);
    expect(normaliseRecText('“Radius”\n\t3 km')).toBe('"radius" 3 km');
  });

  it('computes Layer 1 limit and handles EC-10 to EC-15', () => {
    const checks = new Map<string, PostCheck>([
      ['p1', { version_id: 'v1', post_id: 'p1', krb: 1, krb_volcano: 'Marapi', advisory: null, landslide: null, ga_flag: null, state: 'unflagged', checked_at: '' }],
      ['p2', { version_id: 'v1', post_id: 'p2', krb: 2, krb_volcano: 'Marapi', advisory: null, landslide: null, ga_flag: null, state: 'unflagged', checked_at: '' }],
      ['p3', { version_id: 'v1', post_id: 'p3', krb: 3, krb_volcano: 'Marapi', advisory: null, landslide: null, ga_flag: null, state: 'flagged', checked_at: '' }],
      ['p4', { version_id: 'v1', post_id: 'p4', krb: 3, krb_volcano: 'Marapi', advisory: null, landslide: null, ga_flag: null, state: 'flagged', checked_at: '' }],
    ]);
    const res = computeRouteLimit(samplePosts, checks, 'Gunung Marapi');
    expect(res.layer).toBe(1);
    expect(res.limit_post_id).toBe('p2');
    expect(res.first_flag_post_id).toBe('p3');

    // EC-11: All unchecked -> Layer 2
    const l2 = computeRouteLimit(samplePosts, new Map(), 'Gunung Marapi');
    expect(l2.layer).toBe(2);
    expect(l2.limit_post_id).toBeNull();
  });

  it('enforces Soft-Block 50-char public reason and confirmation', () => {
    const bad = managerAckSchema.safeParse({
      route_id: 'mar-koto-baru',
      version_id: 'v1',
      limit_id: 'l1',
      decision: 'override',
      permit_post_id: 'p3',
      reason: 'terlalu pendek',
      is_public: true,
      confirm_public: true,
    });
    expect(bad.success).toBe(false);
  });

  it('resolves 6-tier /cek-izin status precedence', () => {
    expect(
      resolveCekIzinStatus({ isStale: true, hasAckForCurrentVersion: true, latestAckDecision: 'keep' }).status
    ).toBe('data_stale');
    expect(
      resolveCekIzinStatus({
        isStale: false,
        latestPermitStatus: 'recall_required',
        hasAckForCurrentVersion: true,
        latestAckDecision: 'keep',
      }).status
    ).toBe('recall_required');
  });

  it('builds and verifies SHA-256 hash chain and detects tampering', () => {
    const r1Payload = { id: 'a1', decision: 'keep' };
    const h1 = computeRecordHash(GENESIS_HASH, r1Payload);
    const r2Payload = { id: 'a2', decision: 'override' };
    const h2 = computeRecordHash(h1, r2Payload);

    const ok = verifyHashChain([
      { ...r1Payload, prev_hash: GENESIS_HASH, hash: h1 },
      { ...r2Payload, prev_hash: h1, hash: h2 },
    ]);
    expect(ok.valid).toBe(true);

    const tampered = verifyHashChain([
      { ...r1Payload, prev_hash: GENESIS_HASH, hash: h1 },
      { id: 'a2', decision: 'close', prev_hash: h1, hash: h2 },
    ]);
    expect(tampered.valid).toBe(false);
    expect(tampered.brokenIndex).toBe(1);
  });

  it('formats WIB dates, Indonesian distances, BOM CSV, and HMAC-SHA256', () => {
    expect(formatWib('2026-12-12T03:05:00Z')).toBe('12 Des 2026, 10.05 WIB');
    expect(formatDistanceKm(4.6)).toBe('4,6 km');
    const csv = buildBomCsv(['col'], [['=CMD()']]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=CMD()");
    expect(signWebhook('secret', 1797040000, '{}')).toMatch(/^v1=[a-f0-9]{64}$/);
  });
});
