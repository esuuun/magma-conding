export type PostKind = 'basecamp' | 'pos' | 'summit';
export type PostState = 'flagged' | 'unchecked' | 'unflagged';
export type AckDecision = 'keep' | 'earlier' | 'close' | 'override';
export type PermitStatus = 'valid' | 'recall_required' | 'cancel_requested' | 'superseded';
export type CekIzinStatus =
  | 'data_stale'
  | 'recall_required'
  | 'needs_manager_ack'
  | 'closed_by_manager'
  | 'override_open'
  | 'ok';

export interface Post {
  id: string;
  route_id: string;
  seq: number;
  kind: PostKind;
  name: string;
  lat: number;
  lng: number;
  crater_km: number;
}

export interface PostCheck {
  version_id: string;
  post_id: string;
  krb: number | null;
  krb_volcano: string | null;
  advisory: string | null;
  landslide: string | null;
  ga_flag: boolean | null;
  state: PostState;
  checked_at: string;
}

export interface PostWithState extends Post {
  state: PostState;
  krb: number | null;
  krb_volcano: string | null;
  advisory: string | null;
  landslide: string | null;
  ga_flag: boolean | null;
  permitted: boolean;
}

export interface RouteLimitResult {
  layer: 1 | 2;
  limit_post_id: string | null;
  first_flag_post_id: string | null;
}

export interface OverrideInfo {
  manager_name: string;
  signed_at: string;
  reason: string;
  permit_until_post: { id: string; name: string };
  hash: string;
}

export interface CekIzinResponse {
  status: CekIzinStatus;
  status_label: string;
  permit_until_post: { id: string; name: string } | null;
  layer: 1 | 2;
  posts: PostWithState[];
  recommendation: {
    version_id: string;
    level_label: string;
    text: string;
    notice_number: string;
    issued_at: string;
    fetched_at: string;
    source_line: string;
    disclaimer: string;
  } | null;
  override: OverrideInfo | null;
  ticket_url: string | null;
  freshness: {
    state: 'fresh' | 'stale';
    last_fetch_at: string;
  };
}
