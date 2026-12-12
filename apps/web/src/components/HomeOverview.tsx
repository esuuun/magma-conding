import { useState } from 'react';

interface HomeOverviewProps {
  volcanoes: any[];
  capEntries: any[];
  onSelectVolcano: (code: string, tab: 'booking' | 'manager' | 'qr') => void;
}

export function HomeOverview({ volcanoes, capEntries, onSelectVolcano }: HomeOverviewProps) {
  const [search, setSearch] = useState('');
  const heroes = volcanoes.filter((v) => v.hasHeroTrail);
  const filtered = volcanoes
    .filter((v) => `${v.name} ${v.province} ${v.code}`.toLowerCase().includes(search.toLowerCase()))
    .slice(0, 25);

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div className="card" style={{ background: '#fffaf1', borderColor: '#d4561f' }}>
        <span className="badge or">MAGMA API Hackathon 2026 · Tim Conding</span>
        <h1 style={{ marginTop: 8 }}>GARIS v2: Rekomendasi PVMBG Sampai ke Gerbang Izin Pendakian</h1>
        <p style={{ maxWidth: '75ch', margin: '8px 0 0' }}>
          Belajar dari kasus <strong>Gunung Marapi (Des 2023)</strong> dan temuan maladministrasi Ombudsman: rekomendasi PVMBG sudah terbit,
          tetapi sistem tiket &amp; loket basecamp tidak pernah membacanya. GARIS v2 menyambungkan data resmi <strong>MAGMA API v2</strong>
          (KRB, Pemodelan Lahar, Gerakan Tanah, VAR, CCTV, dan CAP v1.2) langsung ke <strong>Dynamic Pos Cutoff</strong>,{' '}
          <strong>Bukti Baca Pengelola</strong>, dan <strong>Recall Manifest SAR</strong>.
        </p>
      </div>

      <div>
        <h2>4 Gunung Hero (Jalur &amp; Pos Terkurasi OSM)</h2>
        <div className="grid-4">
          {heroes.map((v) => (
            <div className="card" key={v.code}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 18 }}>{v.name}</strong>
                <span className={`badge ${v.statusLevel >= 3 ? 'danger' : v.statusLevel === 2 ? 'caution' : 'safe'}`}>
                  Level {v.statusLevel}
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--soft)', marginBottom: 8 }}>{v.province} · {v.heroTrailName}</div>
              <div style={{ fontSize: 12.5, marginBottom: 12 }}>
                <strong>Batas Pos Aktif:</strong>{' '}
                {v.activeGovernance ? v.activeGovernance.max_allowed_pos_name : 'Mengikuti rekomendasi otomatis'}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button className="btn primary" onClick={() => onSelectVolcano(v.code, 'booking')}>Pesan Tiket</button>
                <button className="btn outline" onClick={() => onSelectVolcano(v.code, 'manager')}>Pengelola</button>
                <button className="btn outline" onClick={() => onSelectVolcano(v.code, 'qr')}>QR Basecamp</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Feed Peringatan Standar OASIS CAP v1.2</h3>
          {capEntries.length === 0 ? (
            <p style={{ color: 'var(--soft)' }}>Belum ada entri CAP terbaru.</p>
          ) : (
            <ul style={{ paddingLeft: 18, margin: 0 }}>
              {capEntries.slice(0, 6).map((c, idx) => (
                <li key={idx} style={{ marginBottom: 6, fontSize: 13 }}>
                  <strong>{c.title}</strong>
                  <div style={{ color: 'var(--soft)', fontSize: 12 }}>{c.updated}</div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <h3>Direktori Gunung Api Aktif Indonesia ({volcanoes.length})</h3>
          <input
            className="input"
            placeholder="Cari gunung atau provinsi..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ marginBottom: 10 }}
          />
          <div style={{ maxHeight: 230, overflowY: 'auto' }}>
            <table>
              <thead><tr><th>Gunung</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {filtered.map((v) => (
                  <tr key={v.code}>
                    <td><strong>{v.name}</strong> <small style={{ color: 'var(--soft)' }}>({v.code})</small></td>
                    <td><span className={`badge ${v.statusLevel >= 3 ? 'danger' : v.statusLevel === 2 ? 'caution' : 'safe'}`}>Level {v.statusLevel}</span></td>
                    <td><button className="btn outline" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => onSelectVolcano(v.code, 'booking')}>Lihat</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
