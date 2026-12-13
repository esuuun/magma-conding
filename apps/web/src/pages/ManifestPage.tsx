import { useEffect, useState } from 'react';
import { COPY } from '@garis/core';
import { useNavigate } from 'react-router-dom';
import { Download } from 'lucide-react';
import { DesktopShell } from '../components/DesktopShell';
import { PageTransition, StaggerGrid, StaggerItem } from '../components/MotionPrimitives';
import { ROUTE_OPTIONS, useManager } from '../lib';

export function ManifestPage() {
  const nav = useNavigate();
  const manager = useManager();
  const [error, setError] = useState<string | null>(null);
  const [routeId, setRouteId] = useState('mar-koto-baru');
  const [climbDate, setClimbDate] = useState('');
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    setError(null);
    // Typing a year in the date field fires a change per digit (0002, 0020, 0202, 2026...).
    // Wait until the input settles, and drop answers to older requests so they cannot
    // overwrite the newest one.
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/manager/manifest?route_id=${encodeURIComponent(routeId)}&date=${encodeURIComponent(climbDate)}`, {
        credentials: 'include',
        signal: controller.signal,
      })
        .then(async (r) => {
          if (r.status === 401) {
            nav('/konsol/masuk');
            return;
          }
          const d = await r.json();
          if (controller.signal.aborted) return;
          setRows(d.rows ?? []);
          if (!r.ok) setError(d.error?.message ?? 'Manifest tidak bisa dimuat.');
        })
        .catch(() => {
          if (!controller.signal.aborted) setError('Tidak ada koneksi.');
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [routeId, climbDate]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <DesktopShell manager={manager}>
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
                {ROUTE_OPTIONS.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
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
            <div style={{ padding: 32, textAlign: 'center' }} className="t-cap">{error ?? 'Belum ada pemesanan untuk tanggal ini.'}</div>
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
                    <td data-label="ID pemesanan" className="mono">{r.external_id}</td>
                    <td data-label="Pendaki">{r.party_size} org · {r.climb_date}</td>
                    <td data-label="Izin saat pesan">{r.permit_at_booking ?? '-'}</td>
                    <td data-label="Izin sekarang">{r.permit_now ?? '-'}</td>
                    <td data-label="Status">
                      <span className={`pill ${r.ticket_status === 'valid' ? 'pill-blue' : 'pill-peach'}`}>
                        {COPY.ticketStatusLabels[r.ticket_status as keyof typeof COPY.ticketStatusLabels] ?? '-'}
                      </span>
                    </td>
                    <td data-label="Baca ulang" className="t-cap">{r.reread_response === 'accept' ? 'Diterima' : r.reread_response === 'cancel' ? 'Minta batal' : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

      </PageTransition>
    </DesktopShell>
  );
}
