import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronRight, History } from 'lucide-react';
import { COPY, formatWib } from '@garis/core';
import { CctvCard } from '../components/CctvCard';
import { Banner } from '../components/Feedback';
import { GarisLogo } from '../components/GarisLogo';
import { PageTransition } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';
import { fetchJson, headline } from '../lib';

export function PublicStatusPage() {
  const { route = 'mar-koto-baru' } = useParams();
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const onChange = () => setOffline(!navigator.onLine);
    window.addEventListener('online', onChange);
    window.addEventListener('offline', onChange);
    fetchJson(`/api/public/status/${route}`)
      .then(setData)
      .catch((err: Error) => setError(err.message));
    return () => {
      window.removeEventListener('online', onChange);
      window.removeEventListener('offline', onChange);
    };
  }, [route]);

  if (!data) return <div className="page-narrow">{error ?? 'Memuat status jalur...'}</div>;

  const head = headline(data);

  return (
    <PageTransition>
      <div className="page-narrow">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <GarisLogo variant="light" size={28} />
          <Link to={`/riwayat/${data.route.volcano_code}`} className="icon-circle" aria-label="Riwayat rekomendasi">
            <History size={17} />
          </Link>
        </div>

        {offline && data.freshness.last_fetch_at && (
          <Banner tone="blue" title="Kamu sedang offline" subtitle={`Ini status terakhir, ${formatWib(data.freshness.last_fetch_at)}`} />
        )}

        {data.override && (
          <Banner
            tone="peach"
            title="Dibuka melewati batas oleh pengelola"
            subtitle={COPY.overrideBanner(data.permit_until_post?.name ?? '-', data.override.reason, data.override.manager_name, formatWib(data.override.signed_at))}
          />
        )}

        <div>
          <h1 className="t-h1">{data.route.name}</h1>
          <p className="t-cap">{data.route.volcano_name} · hari ini</p>
        </div>

        <div style={{ background: data.override ? 'var(--peringatan)' : 'var(--oranye-utama)', color: '#fff', borderRadius: 22, padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13 }}>{head.label}</span>
            {data.recommendation && <span className="pill pill-white">{data.recommendation.level_label}</span>}
          </div>
          <div className="t-h1" style={{ marginTop: 6 }}>{head.value}</div>
          <div style={{ fontSize: 13, marginTop: 8, opacity: 0.9 }}>{data.today_climbers_count} pendaki terdaftar hari ini</div>
        </div>

        <CctvCard cctv={data.cctv} />

        {data.recommendation && (
          <div className="card" style={{ background: 'var(--biru-pendamping)' }}>
            <div className="t-cap" style={{ marginBottom: 4 }}>
              {data.freshness.state === 'stale' ? 'Rekomendasi PVMBG terakhir yang tersimpan' : 'Rekomendasi PVMBG'}
            </div>
            <p className="t-body">{data.recommendation.text}</p>
            <SourceLine text={data.recommendation.source_line} />
          </div>
        )}

        <Link
          to={`/riwayat/${data.route.volcano_code}`}
          className="card"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', textDecoration: 'none', color: 'var(--gelap)', padding: '16px 20px' }}
        >
          <span className="t-label">Riwayat rekomendasi</span>
          <ChevronRight size={18} />
        </Link>
      </div>
    </PageTransition>
  );
}
