import crypto from 'node:crypto';

export const GENESIS_HASH = '0'.repeat(64);

export function canonicalJson(recordWithoutHash: Record<string, unknown>): string {
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(recordWithoutHash).sort()) {
    sorted[key] = recordWithoutHash[key];
  }
  return JSON.stringify(sorted);
}

export function computeRecordHash(prevHash: string, recordWithoutHash: Record<string, unknown>): string {
  return crypto
    .createHash('sha256')
    .update(`${prevHash}${canonicalJson(recordWithoutHash)}`)
    .digest('hex');
}

export interface ChainRow {
  id: number | string;
  prev_hash: string;
  hash: string;
  [key: string]: unknown;
}

export function verifyHashChain(
  rowsAsc: ChainRow[],
  omitKeys: string[] = ['hash', 'prev_hash']
): { valid: boolean; total: number; brokenIndex: number | null; brokenId: string | number | null } {
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < rowsAsc.length; i++) {
    const row = rowsAsc[i];
    if (row.prev_hash !== expectedPrev) {
      return { valid: false, total: rowsAsc.length, brokenIndex: i, brokenId: row.id };
    }
    const payload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      if (!omitKeys.includes(k)) payload[k] = v;
    }
    const recomputed = computeRecordHash(row.prev_hash, payload);
    if (recomputed !== row.hash) {
      return { valid: false, total: rowsAsc.length, brokenIndex: i, brokenId: row.id };
    }
    expectedPrev = row.hash;
  }
  return { valid: true, total: rowsAsc.length, brokenIndex: null, brokenId: null };
}
