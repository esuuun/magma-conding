import { ComplianceInfo } from '../types';

export function ComplianceBar({ compliance }: { compliance?: ComplianceInfo | null }) {
  const fetched = compliance?.fetched_at
    ? new Date(compliance.fetched_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB'
    : 'Memuat...';

  return (
    <div className="compliance-bar">
      <div>
        <strong>Sumber: {compliance?.source ?? 'MAGMA Indonesia, PVMBG'}</strong>
        {' · '}
        <span>Diperbarui: {fetched}</span>
        {' · '}
        <span className={`pill ${compliance?.stale ? 'stale' : ''}`}>
          {compliance?.stale ? 'Cache Kedaluwarsa (Mode Cadangan)' : 'Data Terkini'}
        </span>
      </div>
      <div>{compliance?.disclaimer ?? 'Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG.'}</div>
    </div>
  );
}
