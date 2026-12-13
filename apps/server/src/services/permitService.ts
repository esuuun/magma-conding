import { db } from '../db/database.js';

export interface PostRow {
  id: string;
  route_id: string;
  seq: number;
  name: string;
}

export function getPost(postId: string | null | undefined): PostRow | undefined {
  if (!postId) return undefined;
  return db.prepare('SELECT id, route_id, seq, name FROM posts WHERE id = ?').get(postId) as PostRow | undefined;
}

export function currentVersion(volcanoCode: string): Record<string, any> | undefined {
  return db
    .prepare('SELECT * FROM rec_versions WHERE volcano_code = ? AND is_archive = 0 ORDER BY rowid DESC LIMIT 1')
    .get(volcanoCode) as Record<string, any> | undefined;
}

export function currentLimit(routeId: string, versionId: string): Record<string, any> | undefined {
  return db
    .prepare('SELECT * FROM route_limits WHERE route_id = ? AND version_id = ? AND is_archive = 0 ORDER BY rowid DESC LIMIT 1')
    .get(routeId, versionId) as Record<string, any> | undefined;
}

export function currentAck(routeId: string, versionId: string): Record<string, any> | undefined {
  return db
    .prepare('SELECT * FROM manager_acks WHERE route_id = ? AND version_id = ? AND is_archive = 0 ORDER BY rowid DESC LIMIT 1')
    .get(routeId, versionId) as Record<string, any> | undefined;
}

/**
 * The permit a booking on this route may hold right now: the manager's signed decision,
 * else the computed limit. Null means closed or not yet determinable.
 */
export function effectivePermit(routeId: string): { post: PostRow | null; closed: boolean; versionId: string | null } {
  const route = db.prepare('SELECT volcano_code FROM routes WHERE id = ?').get(routeId) as
    | { volcano_code: string }
    | undefined;
  const ver = route ? currentVersion(route.volcano_code) : undefined;
  if (!ver) return { post: null, closed: false, versionId: null };

  const ack = currentAck(routeId, ver.id);
  if (ack?.decision === 'close') return { post: null, closed: true, versionId: ver.id };

  const postId = ack?.permit_post_id ?? currentLimit(routeId, ver.id)?.limit_post_id ?? null;
  return { post: getPost(postId) ?? null, closed: false, versionId: ver.id };
}

export function latestPermitOfBooking(bookingId: string): Record<string, any> | undefined {
  return db.prepare('SELECT * FROM booking_permits WHERE booking_id = ? ORDER BY rowid DESC LIMIT 1').get(bookingId) as
    | Record<string, any>
    | undefined;
}
