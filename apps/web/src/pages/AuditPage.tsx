import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, ShieldCheck } from 'lucide-react';
import { COPY, formatWib } from '@garis/core';
import { DesktopShell } from '../components/DesktopShell';
import { Banner } from '../components/Feedback';
import { PageTransition } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';

export function AuditPage() {
  const nav = useNavigate();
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

  const valid = data?.chains?.manager_acks?.valid ?? true;
  const total = data?.chains?.manager_acks?.total ?? 0;

  return (
    <DesktopShell>
      <PageTransition>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h1 className="t-h1">Catatan audit</h1>
            <p className="t-cap" style={{ marginTop: 4 }}>Tidak bisa diubah atau dihapus.</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <a className="btn-pill btn-secondary" href="/api/manager/audit/export.csv"><Download size={16} /> Unduh CSV</a>
            <button className="btn-pill btn-primary" onClick={verify}><ShieldCheck size={16} /> Periksa keutuhan</button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, marginBottom: 18 }}>
          <Banner
            tone={valid ? 'blue' : 'peach'}
            title={valid ? `${total} catatan utuh` : 'Rantai hash terputus'}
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
                  <td>{formatWib(a.signed_at)}</td>
                  <td><span className="pill pill-blue">{a.decision}</span></td>
                  <td>{a.route_id}</td>
                  <td className="t-cap">{a.manager_name}{a.reason ? ` · "${a.reason}"` : ''}</td>
                  <td className="mono t-cap">{a.hash.slice(0, 4)}..{a.hash.slice(-4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <SourceLine text={COPY.sourceLine(formatWib(new Date()))} />
      </PageTransition>
    </DesktopShell>
  );
}
