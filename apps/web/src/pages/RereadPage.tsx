import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { diffWords } from 'diff';
import { COPY, formatIssued, formatWib } from '@garis/core';
import { Banner } from '../components/Feedback';
import { PageTransition } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';
import { RouteStepper } from '../components/RouteStepper';
import { fetchJson, formatShortDate, shortLevel } from '../lib';

export function RereadPage() {
  const { token = '' } = useParams();
  const [data, setData] = useState<any | null>(null);
  const [result, setResult] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetchJson(`/api/reread/${token}`).then(setData).catch((err: Error) => setError(err.message));
  }, [token]);

  async function respond(choice: 'accept' | 'cancel') {
    setSending(true);
    setError(null);
    try {
      setResult(
        await fetchJson(`/api/reread/${token}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ response: choice }),
        })
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  if (!data) return <div className="page-narrow">{error ?? 'Memuat...'}</div>;

  const answered = result?.response ?? (data.responded ? data.response : null);

  if (answered) {
    return (
      <PageTransition>
        <div className="page-narrow" style={{ paddingTop: 32 }}>
          <div className="card" style={{ textAlign: 'center', padding: 28 }}>
            <div style={{ width: 48, height: 48, borderRadius: 9999, background: 'var(--biru-pendamping)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
              <CheckCircle2 size={22} />
            </div>
            <h1 className="t-h2">{answered === 'accept' ? 'Izin baru sudah diterima' : 'Permintaan pembatalan dikirim ke platform pemesanan'}</h1>
            {!result && data.responded_at && <p className="t-cap" style={{ marginTop: 8 }}>Dijawab {formatWib(data.responded_at)}</p>}
            {result?.response === 'accept' && (
              <Link to={`/tiket/${result.ticket_code}`} className="btn-pill btn-primary" style={{ marginTop: 18 }}>
                Buka e-tiket
              </Link>
            )}
          </div>
        </div>
      </PageTransition>
    );
  }

  const textChanged = data.old_version && data.old_version.rec_text !== data.new_version.rec_text;
  const diffs = textChanged ? diffWords(data.old_version.rec_text, data.new_version.rec_text) : [];
  const closed = data.route_closed || !data.new_limit_post;
  const oldLevel = data.old_version ? shortLevel(data.old_version.level_label) : null;
  const newLevel = shortLevel(data.new_version.level_label);
  const levelChanged = Boolean(oldLevel) && oldLevel !== newLevel;
  const posts = data.posts ?? [];

  return (
    <PageTransition>
      <div className="page-narrow">
        <header className="mobile-header">
          <Link to="/pesanan" className="icon-circle" aria-label="Kembali"><ArrowLeft size={18} /></Link>
          <span className="t-label">Pemberitahuan</span>
          <span style={{ width: 40 }} />
        </header>

        {data.is_archive && <Banner tone="dark" title="ARSIP" subtitle={COPY.archiveBanner('9 Jan 2024')} />}

        <h1 className="t-h1">{closed ? 'Jalur ditutup' : 'Batas izinmu berubah'}</h1>

        {data.changes_since_accepted >= 2 && (
          <Banner
            tone="blue"
            title={`Berubah ${data.changes_since_accepted} kali`}
            subtitle="Dibandingkan dengan versi yang terakhir kamu terima."
          />
        )}

        {/* M-05: the previous limit struck through, then the new limit on the route */}
        <div style={{ background: 'var(--oranye-utama)', color: '#fff', borderRadius: 22, padding: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'end', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12.5, opacity: 0.8 }}>Sebelumnya</div>
              <div className="t-h2" style={{ textDecoration: 'line-through', opacity: 0.75, marginTop: 4 }}>
                {data.old_limit_post?.name ?? data.old_limit_post_name ?? '-'}
              </div>
            </div>
            <span className="icon-circle" style={{ width: 36, height: 36, background: 'rgba(255,255,255,0.18)', color: '#fff' }} aria-hidden>
              <ArrowRight size={16} />
            </span>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 12.5, opacity: 0.8 }}>Sekarang</div>
              <div className="t-h2" style={{ marginTop: 4 }}>{closed ? 'Ditutup' : data.new_limit_post.name}</div>
            </div>
          </div>
          {posts.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <RouteStepper posts={posts} limitPostId={closed ? null : data.new_limit_post.id} compact />
            </div>
          )}
          <div style={{ fontSize: 12.5, marginTop: 12, opacity: 0.85 }}>
            {data.booking.route_name} · {formatShortDate(data.booking.climb_date)}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <span className="t-cap">Yang berubah</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {levelChanged && (
                <>
                  <span className="pill pill-blue" style={{ fontSize: 11.5 }}>{oldLevel}</span>
                  <ArrowRight size={13} aria-label="menjadi" />
                </>
              )}
              <span className={`pill ${levelChanged ? 'pill-peach' : 'pill-blue'}`} style={{ fontSize: 11.5 }}>{newLevel}</span>
            </span>
          </div>
          <p className="t-body">
            {diffs.length > 0
              ? diffs.map((part, i) =>
                  part.removed ? (
                    <span key={i} style={{ textDecoration: 'line-through', color: 'var(--muted)' }}>{part.value}</span>
                  ) : part.added ? (
                    <strong key={i} style={{ color: 'var(--oranye-utama)' }}>{part.value}</strong>
                  ) : (
                    <span key={i}>{part.value}</span>
                  )
                )
              : closed
                ? 'Pengelola menutup jalur ini. Rekomendasi PVMBG tidak berubah.'
                : 'Rekomendasi PVMBG tidak berubah. Pengelola membatasi izin lebih awal.'}
          </p>
          <SourceLine text={data.source_line} />
        </div>

        {error && <div className="card" role="alert" style={{ background: 'var(--oranye-pucat)' }}>{error}</div>}
        {data.expired && <div className="card t-cap">Tautan ini sudah kedaluwarsa. Hubungi platform pemesananmu.</div>}

        {!data.expired && !closed && (
          <button className="btn-pill btn-primary" disabled={sending} onClick={() => respond('accept')}>
            Terima izin baru
          </button>
        )}
        {!data.expired && (
          <button
            className={`btn-pill ${closed ? 'btn-primary' : ''}`}
            style={closed ? undefined : { background: 'transparent', border: 0, fontWeight: 600, color: 'var(--gelap)' }}
            disabled={sending}
            onClick={() => respond('cancel')}
          >
            Ajukan pembatalan
          </button>
        )}
      </div>
    </PageTransition>
  );
}
