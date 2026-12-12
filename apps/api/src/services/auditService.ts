import crypto from 'node:crypto';
import { db } from '../db/database.js';

export interface BuktiBacaInput {
  volcanoCode: string;
  varNoticenumber: string;
  varDate: string;
  varRecommendationVerbatim: string;
  decision: 'OPEN_ALL' | 'OPEN_UNTIL_POS' | 'CLOSED';
  maxAllowedPosOrder: number;
  maxAllowedPosName: string;
  isOverrideRedZone: boolean;
  reason: string;
  managerUsername: string;
  managerOrg: string;
}

export function computeEntryHash(prevHash: string, payload: Record<string, unknown>): string {
  const canonical = JSON.stringify(payload, Object.keys(payload).sort());
  return crypto.createHash('sha256').update(`${prevHash}|${canonical}`).digest('hex');
}

export function createBuktiBaca(input: BuktiBacaInput) {
  if (input.isOverrideRedZone && input.reason.trim().length < 15) {
    throw new Error('Membuka pos di zona merah wajib disertai alasan tertulis minimal 15 karakter.');
  }

  const last = db
    .prepare('SELECT entry_hash FROM bukti_baca_log WHERE volcano_code = ? ORDER BY id DESC LIMIT 1')
    .get(input.volcanoCode) as { entry_hash: string } | undefined;

  const prevHash = last?.entry_hash ?? 'GENESIS_GARIS_V2';
  const signedAt = new Date().toISOString();

  const payloadForHash = {
    volcanoCode: input.volcanoCode,
    varNoticenumber: input.varNoticenumber,
    varDate: input.varDate,
    varRecommendationVerbatim: input.varRecommendationVerbatim,
    decision: input.decision,
    maxAllowedPosOrder: input.maxAllowedPosOrder,
    maxAllowedPosName: input.maxAllowedPosName,
    isOverrideRedZone: input.isOverrideRedZone ? 1 : 0,
    reason: input.reason.trim(),
    managerUsername: input.managerUsername,
    managerOrg: input.managerOrg,
    signedAt,
  };

  const entryHash = computeEntryHash(prevHash, payloadForHash);

  const info = db
    .prepare(
      `INSERT INTO bukti_baca_log (
        volcano_code, var_noticenumber, var_date, var_recommendation_verbatim,
        decision, max_allowed_pos_order, max_allowed_pos_name, is_override_red_zone,
        reason, manager_username, manager_org, signed_at, prev_hash, entry_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.volcanoCode,
      input.varNoticenumber,
      input.varDate,
      input.varRecommendationVerbatim,
      input.decision,
      input.maxAllowedPosOrder,
      input.maxAllowedPosName,
      input.isOverrideRedZone ? 1 : 0,
      input.reason.trim(),
      input.managerUsername,
      input.managerOrg,
      signedAt,
      prevHash,
      entryHash
    );

  return {
    id: Number(info.lastInsertRowid),
    ...payloadForHash,
    prevHash,
    entryHash,
  };
}

export function verifyAuditChain(volcanoCode: string) {
  const rows = db
    .prepare('SELECT * FROM bukti_baca_log WHERE volcano_code = ? ORDER BY id ASC')
    .all(volcanoCode) as Array<Record<string, any>>;

  let expectedPrev = 'GENESIS_GARIS_V2';
  let valid = true;

  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) {
      valid = false;
      break;
    }
    const recomputed = computeEntryHash(row.prev_hash, {
      volcanoCode: row.volcano_code,
      varNoticenumber: row.var_noticenumber,
      varDate: row.var_date,
      varRecommendationVerbatim: row.var_recommendation_verbatim,
      decision: row.decision,
      maxAllowedPosOrder: row.max_allowed_pos_order,
      maxAllowedPosName: row.max_allowed_pos_name,
      isOverrideRedZone: row.is_override_red_zone,
      reason: row.reason,
      managerUsername: row.manager_username,
      managerOrg: row.manager_org,
      signedAt: row.signed_at,
    });
    if (recomputed !== row.entry_hash) {
      valid = false;
      break;
    }
    expectedPrev = row.entry_hash;
  }

  return {
    valid,
    count: rows.length,
    entries: [...rows].reverse(),
  };
}
