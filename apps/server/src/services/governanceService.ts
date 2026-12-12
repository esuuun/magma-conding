import crypto from 'node:crypto';
import { computeRecordHash, GENESIS_HASH, verifyHashChain } from '@garis/core';
import { db, logEvent } from '../db/database.js';
import { triggerRecallForRoute } from './recallService.js';

export interface SignBuktiBacaInput {
  routeId: string;
  versionId: string;
  limitId: string;
  loadedAckId?: string | null;
  decision: 'keep' | 'earlier' | 'close' | 'override';
  permitPostId?: string | null;
  reason: string;
  confirmCount?: number;
  isPublic?: boolean;
  managerId: string;
  managerName: string;
}

export class ConflictError extends Error {
  constructor(public code: 'VERSION_MISMATCH' | 'ALREADY_SIGNED', message: string, public extra?: unknown) {
    super(message);
  }
}

export function signBuktiBaca(input: SignBuktiBacaInput) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const latestVer = db
      .prepare('SELECT id FROM rec_versions WHERE volcano_code = (SELECT volcano_code FROM routes WHERE id = ?) AND is_archive = 0 ORDER BY created_at DESC LIMIT 1')
      .get(input.routeId) as { id: string } | undefined;

    if (!latestVer || latestVer.id !== input.versionId) {
      throw new ConflictError('VERSION_MISMATCH', 'Rekomendasi sudah diperbarui. Muat ulang untuk membaca versi terbaru.');
    }

    const latestAck = db
      .prepare('SELECT id, manager_name, signed_at FROM manager_acks WHERE route_id = ? AND version_id = ? AND is_archive = 0 ORDER BY rowid DESC LIMIT 1')
      .get(input.routeId, input.versionId) as { id: string; manager_name: string; signed_at: string } | undefined;

    if (input.loadedAckId !== undefined && (latestAck?.id ?? null) !== (input.loadedAckId ?? null)) {
      throw new ConflictError('ALREADY_SIGNED', `${latestAck?.manager_name ?? 'Pengelola lain'} sudah menandatangani.`, latestAck);
    }

    const limitRow = db
      .prepare('SELECT limit_post_id FROM route_limits WHERE id = ?')
      .get(input.limitId) as { limit_post_id: string | null } | undefined;

    const finalPermitPostId =
      input.decision === 'keep'
        ? limitRow?.limit_post_id ?? null
        : input.decision === 'close'
          ? null
          : input.permitPostId ?? null;

    const prevRow = db
      .prepare('SELECT hash FROM manager_acks ORDER BY rowid DESC LIMIT 1')
      .get() as { hash: string } | undefined;
    const prevHash = prevRow?.hash ?? GENESIS_HASH;
    const id = `ack-${crypto.randomBytes(6).toString('hex')}`;
    const signedAt = new Date().toISOString();

    const recordWithoutHash = {
      id,
      route_id: input.routeId,
      version_id: input.versionId,
      limit_id: input.limitId,
      manager_id: input.managerId,
      manager_name: input.managerName,
      decision: input.decision,
      permit_post_id: finalPermitPostId,
      reason: input.reason.trim(),
      is_public: input.decision === 'override' ? 1 : 0,
      is_archive: 0,
      signed_at: signedAt,
    };

    const hash = computeRecordHash(prevHash, recordWithoutHash);

    db.prepare(
      `INSERT INTO manager_acks (id, route_id, version_id, limit_id, manager_id, manager_name, decision, permit_post_id, reason, is_public, is_archive, signed_at, prev_hash, hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
    ).run(
      id,
      input.routeId,
      input.versionId,
      input.limitId,
      input.managerId,
      input.managerName,
      input.decision,
      finalPermitPostId,
      input.reason.trim(),
      input.decision === 'override' ? 1 : 0,
      signedAt,
      prevHash,
      hash
    );

    db.exec('COMMIT');

    logEvent('EVT-03', 'manager_ack_signed', {
      route_id: input.routeId,
      version_id: input.versionId,
      decision: input.decision,
    });
    if (input.decision === 'override') {
      logEvent('EVT-04', 'override_signed', {
        route_id: input.routeId,
        version_id: input.versionId,
        reason_length: input.reason.trim().length,
        permit_until_post: finalPermitPostId,
      });
    }

    if (input.decision === 'earlier' || input.decision === 'close') {
      triggerRecallForRoute({
        routeId: input.routeId,
        oldVersionId: input.versionId,
        newVersionId: input.versionId,
        cause: 'tighten',
        isArchive: false,
      });
    }

    return { ...recordWithoutHash, prev_hash: prevHash, hash };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function verifyAllAuditChains() {
  const acks = db.prepare('SELECT * FROM manager_acks ORDER BY rowid ASC').all() as any[];
  const permits = db.prepare('SELECT * FROM booking_permits ORDER BY rowid ASC').all() as any[];
  return {
    manager_acks: verifyHashChain(acks),
    booking_permits: verifyHashChain(permits),
  };
}
