import { COPY } from './copy.js';
import { AckDecision, CekIzinStatus, PermitStatus } from './types.js';

export interface StatusResolutionInput {
  isStale: boolean;
  latestPermitStatus?: PermitStatus | null;
  hasAckForCurrentVersion: boolean;
  latestAckDecision?: AckDecision | null;
  permitPostName?: string | null;
}

export function resolveCekIzinStatus(input: StatusResolutionInput): {
  status: CekIzinStatus;
  status_label: string;
} {
  if (input.isStale) {
    return { status: 'data_stale', status_label: COPY.statusLabels.data_stale };
  }
  if (input.latestPermitStatus === 'recall_required') {
    return { status: 'recall_required', status_label: COPY.statusLabels.recall_required };
  }
  if (!input.hasAckForCurrentVersion || !input.latestAckDecision) {
    return { status: 'needs_manager_ack', status_label: COPY.statusLabels.needs_manager_ack };
  }
  if (input.latestAckDecision === 'close') {
    return { status: 'closed_by_manager', status_label: COPY.statusLabels.closed_by_manager };
  }
  if (input.latestAckDecision === 'override') {
    return { status: 'override_open', status_label: COPY.statusLabels.override_open };
  }
  return {
    status: 'ok',
    status_label: COPY.statusLabels.ok(input.permitPostName ?? 'Pos Batas Izin'),
  };
}
