import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronRight, History, RefreshCw } from 'lucide-react';
import { COPY, formatWib } from '@garis/core';
import { CctvCard } from '../components/CctvCard';
import { Banner } from '../components/Feedback';
import { GarisLogo } from '../components/GarisLogo';
import { PageTransition } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';
import { fetchJson, formatClockWib, headline } from '../lib';

const formatDayWib = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' }) : '';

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

  // Opened from a poster QR (?dicetak=...): say when the status changed after printing (EC-40)
  const printedAt = new URLSearchParams(location.search).get('dicetak');
  const printedMs = printedAt ? Date.parse(printedAt) : Number.NaN;
  const changedAt: string | null = data.status_changed_at ?? null;
  const changedSincePrint = !Number.isNaN(printedMs) && changedAt !== null && Date.parse(changedAt) > printedMs;
  const sameDay = changedSincePrint && formatDayWib(changedAt) === formatDayWib(printedAt);
  const fmt = (iso: string) => (sameDay ? formatClockWib(iso) : formatWib(iso));

  return (
    <PageTransition>
      <div className="page-narrow">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <GarisLogo variant="light" size={28} />
          <Link to={`/riwayat/${data.route.volcano_code}`} className="icon-circle" aria-label="Riwayat rekomendasi">
            <History size={17} />
          </Link>
        </div>

        {changedSincePrint && (
          <Banner
            tone="peach"
            title={`Status berubah pukul ${fmt(changedAt!)}`}
            subtitle={`Poster dicetak ${fmt(printedAt!)}. Yang tampil di bawah status terbaru.`}
            icon={<RefreshCw size={16} />}
          />
        )}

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
