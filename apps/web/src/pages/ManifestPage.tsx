import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download } from 'lucide-react';
import { COPY, formatWib } from '@garis/core';
import { DesktopShell } from '../components/DesktopShell';
import { PageTransition, StaggerGrid, StaggerItem } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';

export function ManifestPage() {
  const nav = useNavigate();
  const [routeId, setRouteId] = useState('mar-koto-baru');
  const [climbDate, setClimbDate] = useState('');
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    fetch(`/api/manager/manifest?route_id=${routeId}&date=${climbDate}`, { credentials: 'include' })
      .then((r) => {
        if (r.status === 401) {
          nav('/konsol/masuk');
          return null;
        }
        return r.json();
      })
      .then((d) => {
        if (d) setRows(d.rows ?? []);
      });
  }, [routeId, climbDate]);

  return (
    <DesktopShell>
      <PageTransition>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="t-h1">Manifest SAR</h1>
            <p className="t-cap" style={{ marginTop: 4 }}>Pemegang izin per jalur dan tanggal (tanpa data pribadi pendaki).</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              <select
                className="pill pill-white"
                style={{ border: '1px solid var(--line)', cursor: 'pointer', padding: '6px 14px' }}
                value={routeId}
                onChange={(e) => setRouteId(e.target.value)}
              >
                <option value="mar-koto-baru">Jalur Koto Baru (Marapi)</option>
                <option value="rin-sembalun">Jalur Sembalun (Rinjani)</option>
                <option value="smr-ranu-pani">Jalur Ranu Pani (Semeru)</option>
                <option value="ije-paltuding">Jalur Paltuding (Ijen)</option>
              </select>
              <input
                type="date"
                className="pill pill-white"
                style={{ border: '1px solid var(--line)', padding: '5px 12px' }}
                value={climbDate}
                onChange={(e) => setClimbDate(e.target.value)}
              />
            </div>
          </div>
          <a className="btn-pill btn-primary" href={`/api/manager/manifest.csv?route_id=${routeId}&date=${climbDate}`}>
            <Download size={16} /> Unduh CSV
          </a>
        </div>

        <StaggerGrid style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 18 }}>
          <StaggerItem>
            <div className="card" style={{ background: 'var(--oranye-utama)', color: '#fff' }}>
              <div style={{ fontSize: 13, opacity: 0.9 }}>Pemesanan</div>
              <div className="t-h1" style={{ marginTop: 6 }}>{rows.length}</div>
            </div>
          </StaggerItem>
          <StaggerItem>
            <div className="card" style={{ background: 'var(--biru-pendamping)' }}>
              <div className="t-cap">Pendaki</div>
              <div className="t-h1" style={{ marginTop: 6 }}>{rows.reduce((s, r) => s + Number(r.party_size ?? 0), 0)}</div>
            </div>
          </StaggerItem>
          <StaggerItem>
            <div className="card" style={{ background: 'var(--oranye-muda)' }}>
              <div className="t-cap">Perlu baca ulang</div>
              <div className="t-h1" style={{ marginTop: 6 }}>{rows.filter((r) => r.ticket_status === 'recall_required').length}</div>
            </div>
          </StaggerItem>
        </StaggerGrid>

        <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
          {rows.length === 0 ? (
            <div style={{ padding: 32, textAlign: 'center' }} className="t-cap">Belum ada pemesanan untuk tanggal ini.</div>
          ) : (
            <table className="garis-table">
              <thead>
                <tr>
                  <th>ID pemesanan</th>
                  <th>Pendaki</th>
                  <th>Izin saat pesan</th>
                  <th>Izin sekarang</th>
                  <th>Status</th>
                  <th>Baca ulang</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{r.external_id}</td>
                    <td>{r.party_size} org · {r.climb_date}</td>
                    <td>{r.permit_at_booking ?? '-'}</td>
                    <td>{r.permit_now ?? '-'}</td>
                    <td>
                      <span className={`pill ${r.ticket_status === 'recall_required' ? 'pill-peach' : 'pill-blue'}`}>
                        {r.ticket_status === 'recall_required' ? 'Perlu baca ulang' : 'Berlaku'}
                      </span>
                    </td>
                    <td className="t-cap">{r.reread_response ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <SourceLine text={COPY.sourceLine(formatWib(new Date()))} />
      </PageTransition>
    </DesktopShell>
  );
}
