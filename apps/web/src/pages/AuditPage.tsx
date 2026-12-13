import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, ShieldCheck } from 'lucide-react';
import { formatWib } from '@garis/core';
import { DesktopShell } from '../components/DesktopShell';
import { Banner } from '../components/Feedback';
import { PageTransition } from '../components/MotionPrimitives';
import { useManager } from '../lib';

export function AuditPage() {
  const nav = useNavigate();
  const manager = useManager();
  const [data, setData] = useState<any | null>(null);

  async function verify() {
    const res = await fetch('/api/manager/audit/verify', { credentials: 'include' });
    if (res.status === 401) {
      nav('/konsol/masuk');
      return;
    }
    setData(await res.json());
  }

  useEffect(() => {
    verify();
  }, []);

  const chains: Array<{ valid: boolean; total: number }> = Object.values(data?.chains ?? {});
  const valid = chains.every((c) => c.valid);
  const total = chains.reduce((sum, c) => sum + c.total, 0);

  return (
    <DesktopShell manager={manager}>
      <PageTransition>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h1 className="t-h1">Catatan audit</h1>
            <p className="t-cap" style={{ marginTop: 4 }}>Tidak bisa diubah atau dihapus.</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <a className="btn-pill btn-secondary" href="/api/manager/audit/export.csv"><Download size={16} /> Unduh CSV</a>
            <button className="btn-pill btn-primary" onClick={verify}><ShieldCheck size={16} /> Periksa keutuhan</button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, marginBottom: 18 }}>
          <Banner
            tone={valid ? 'blue' : 'peach'}
            title={!data ? 'Memeriksa...' : valid ? `${total} catatan utuh` : 'Rantai hash terputus'}
            subtitle={`Diperiksa ${formatWib(new Date())}`}
          />
          <Banner
            tone="peach"
            title={`${data?.failedWebhooks ?? 0} notifikasi belum terkirim`}
            subtitle="Log pengiriman webhook platform pemesanan"
            action={<Link to="/konsol/manifest" className="pill pill-white" style={{ textDecoration: 'none' }}>Lihat</Link>}
          />
        </div>

        <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
          {data && (data.acks ?? []).length === 0 && <div style={{ padding: 32, textAlign: 'center' }} className="t-cap">Belum ada keputusan yang ditandatangani.</div>}
          <table className="garis-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Jenis</th>
                <th>Jalur</th>
                <th>Isi</th>
                <th>Hash</th>
              </tr>
            </thead>
            <tbody>
              {(data?.acks ?? []).map((a: any) => (
                <tr key={a.id}>
                  <td data-label="Waktu">{formatWib(a.signed_at)}</td>
                  <td data-label="Jenis"><span className="pill pill-blue">{{ keep: 'Setujui batas', earlier: 'Batasi lebih awal', close: 'Tutup jalur', override: 'Lewati batas' }[a.decision as string] ?? a.decision}</span></td>
                  <td data-label="Jalur">{a.route_id}</td>
                  <td data-label="Isi" className="t-cap">{a.manager_name}{a.reason ? ` · "${a.reason}"` : ''}</td>
                  <td data-label="Hash" className="mono t-cap">{a.hash.slice(0, 4)}..{a.hash.slice(-4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      </PageTransition>
    </DesktopShell>
  );
}
