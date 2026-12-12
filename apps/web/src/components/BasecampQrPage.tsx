import { QRCodeSVG } from 'qrcode.react';
import { VolcanoAssessment } from '../types';

export function BasecampQrPage({ assessment }: { assessment: VolcanoAssessment }) {
  const gov = assessment.activeGovernance;
  const posLimit = gov ? gov.max_allowed_pos_name : assessment.heroTrail?.recommendedSafePosName ?? 'Cek petugas';
  const qrUrl = `${window.location.origin}/?volcano=${assessment.volcano.code}&tab=booking`;

  return (
    <div className="card" style={{ maxWidth: 720, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div>
          <span className="badge or">Zero-IT Basecamp Mode</span>
          <h2 style={{ marginTop: 6 }}>Papan Status Harian Basecamp: {assessment.volcano.name}</h2>
        </div>
        <button className="btn outline" onClick={() => window.print()}>Cetak Poster</button>
      </div>

      <div className="grid-2" style={{ alignItems: 'center' }}>
        <div style={{ textAlign: 'center', padding: 16, background: '#fff', borderRadius: 12, border: '1px solid var(--line)' }}>
          <QRCodeSVG value={qrUrl} size={180} />
          <div style={{ fontSize: 12, marginTop: 8, color: 'var(--soft)' }}>Scan untuk cek batas pos &amp; daftar manifest</div>
        </div>
        <div>
          <div style={{ marginBottom: 10 }}>
            <strong>Status Resmi PVMBG:</strong><br />
            <span className={`badge ${assessment.volcano.statusLevel >= 3 ? 'danger' : 'caution'}`}>{assessment.volcano.statusText}</span>
          </div>
          <div style={{ marginBottom: 10 }}>
            <strong>Batas Pos Aman Hari Ini:</strong><br />
            <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--or)' }}>{posLimit}</span>
          </div>
          <div style={{ fontSize: 13, background: '#f4ecdc', padding: 10, borderRadius: 8 }}>
            {assessment.latestVar?.rekomendasi ?? '-'}
          </div>
        </div>
      </div>
    </div>
  );
}
