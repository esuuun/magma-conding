import crypto from 'node:crypto';
import { computeRecordHash, verifyHashChain } from '@garis/core';
import { db, lastHash, logEvent } from '../db/database.js';
import { currentAck, currentLimit, currentVersion, getPost, PostRow } from './permitService.js';
import { triggerRecallForRoute } from './recallService.js';

export interface SignBuktiBacaInput {
  routeId: string;
  versionId: string;
  loadedAckId?: string | null;
  decision: 'keep' | 'earlier' | 'close' | 'override';
  permitPostId?: string | null;
  reason: string;
  managerId: string;
  managerName: string;
}

export class ConflictError extends Error {
  constructor(public code: 'VERSION_MISMATCH' | 'ALREADY_SIGNED', message: string, public extra?: unknown) {
    super(message);
  }
}

export class DecisionError extends Error {}

/** The limit is always read server side; a decision can only move it in the direction it claims. */
function resolvePermitPost(input: SignBuktiBacaInput, limitPost: PostRow | undefined): string | null {
  if (input.decision === 'close') return null;

  if (input.decision === 'keep') {
    if (!limitPost) {
      throw new DecisionError('Batas belum bisa dihitung dari data PVMBG. Pilih "Tutup jalur" atau "Buka melewati batas".');
    }
    return limitPost.id;
  }

  // Without a computed limit, opening any post carries the public override accountability
  if (input.decision === 'earlier' && !limitPost) {
    throw new DecisionError('Batas belum bisa dihitung, jadi "Batasi lebih awal" tidak berlaku. Pakai "Buka melewati batas".');
  }
  const chosen = getPost(input.permitPostId);
  if (!chosen || chosen.route_id !== input.routeId) {
    throw new DecisionError('Pos yang dipilih tidak ada di jalur ini.');
  }
  if (input.decision === 'earlier' && chosen.seq >= limitPost!.seq) {
    throw new DecisionError(`Pos harus sebelum ${limitPost!.name}. Untuk melewatinya pakai "Buka melewati batas".`);
  }
  if (input.decision === 'override' && limitPost && chosen.seq <= limitPost.seq) {
    throw new DecisionError(`Pos harus melewati ${limitPost.name}.`);
  }
  return chosen.id;
}

function insertAck(input: SignBuktiBacaInput) {
  const route = db.prepare('SELECT volcano_code FROM routes WHERE id = ?').get(input.routeId) as
    | { volcano_code: string }
    | undefined;
  const version = route ? currentVersion(route.volcano_code) : undefined;
  if (!version || version.id !== input.versionId) {
    throw new ConflictError('VERSION_MISMATCH', 'Rekomendasi sudah diperbarui. Muat ulang untuk membaca versi terbaru.');
  }

  const latestAck = currentAck(input.routeId, input.versionId);
  if (input.loadedAckId !== undefined && (latestAck?.id ?? null) !== (input.loadedAckId ?? null)) {
    throw new ConflictError('ALREADY_SIGNED', `${latestAck?.manager_name ?? 'Pengelola lain'} sudah menandatangani.`, latestAck);
  }

  const limit = currentLimit(input.routeId, input.versionId);
  if (!limit) {
    throw new DecisionError('Pos jalur belum selesai dicek ke data PVMBG. Coba lagi sebentar.');
  }

  const record = {
    id: `ack-${crypto.randomBytes(6).toString('hex')}`,
    route_id: input.routeId,
    version_id: input.versionId,
    limit_id: limit.id as string,
    manager_id: input.managerId,
    manager_name: input.managerName,
    decision: input.decision,
    permit_post_id: resolvePermitPost(input, getPost(limit.limit_post_id)),
    reason: input.reason.trim(),
    is_public: input.decision === 'override' ? 1 : 0,
    is_archive: 0,
    signed_at: new Date().toISOString(),
  };
  const prevHash = lastHash('manager_acks');
  const hash = computeRecordHash(prevHash, record);

  db.prepare(
    `INSERT INTO manager_acks (id, route_id, version_id, limit_id, manager_id, manager_name, decision, permit_post_id, reason, is_public, is_archive, signed_at, prev_hash, hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    record.id,
    record.route_id,
    record.version_id,
    record.limit_id,
    record.manager_id,
    record.manager_name,
    record.decision,
    record.permit_post_id,
    record.reason,
    record.is_public,
    record.is_archive,
    record.signed_at,
    prevHash,
    hash
  );

  return { ...record, prev_hash: prevHash, hash };
}

export async function signBuktiBaca(input: SignBuktiBacaInput) {
  db.exec('BEGIN IMMEDIATE');
  let ack: ReturnType<typeof insertAck>;
  try {
    ack = insertAck(input);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  logEvent('EVT-03', 'manager_ack_signed', {
    route_id: input.routeId,
    version_id: input.versionId,
    decision: input.decision,
  });
  if (input.decision === 'override') {
    logEvent('EVT-04', 'override_signed', {
      route_id: input.routeId,
      version_id: input.versionId,
      reason_length: ack.reason.length,
      permit_until_post: ack.permit_post_id,
    });
  }

  // A decision can tighten bookings that already hold a further permit
  if (input.decision !== 'override') {
    await triggerRecallForRoute({
      routeId: input.routeId,
      oldVersionId: input.versionId,
      newVersionId: input.versionId,
      cause: 'tighten',
    });
  }

  return ack;
}

const CHAINED_TABLES = ['manager_acks', 'booking_permits', 'recalls', 'reread_responses', 'manifest_exports'] as const;

export function verifyAllAuditChains() {
  return Object.fromEntries(
    CHAINED_TABLES.map((table) => [
      table,
      verifyHashChain(db.prepare(`SELECT * FROM ${table} ORDER BY rowid ASC`).all() as any[]),
    ])
  ) as Record<(typeof CHAINED_TABLES)[number], ReturnType<typeof verifyHashChain>>;
}
