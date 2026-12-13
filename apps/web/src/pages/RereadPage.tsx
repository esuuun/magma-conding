import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { diffWords } from 'diff';
import { COPY, formatIssued, formatWib } from '@garis/core';
import { Banner } from '../components/Feedback';
import { PageTransition } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';
import { fetchJson } from '../lib';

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

  return (
    <PageTransition>
      <div className="page-narrow">
        <header className="mobile-header">
          <Link to="/contoh-booking" className="icon-circle" aria-label="Kembali"><ArrowLeft size={18} /></Link>
          <span className="t-label">Pemberitahuan</span>
          <span style={{ width: 40 }} />
        </header>

        {data.is_archive && <Banner tone="dark" title="ARSIP" subtitle={COPY.archiveBanner('9 Jan 2024')} />}

        <h1 className="t-h1">{closed ? 'Jalur ditutup' : 'Batas izinmu berubah'}</h1>
        <div style={{ background: 'var(--oranye-utama)', color: '#fff', borderRadius: 22, padding: 20 }}>
          <div style={{ fontSize: 13, opacity: 0.9 }}>
            {data.old_limit_post_name ? `Sebelumnya sampai ${data.old_limit_post_name}. Sekarang:` : 'Sekarang:'}
          </div>
          <div className="t-h1" style={{ marginTop: 4 }}>{closed ? 'Belum ada izin' : `Sampai ${data.new_limit_post.name}`}</div>
          <div style={{ fontSize: 13, marginTop: 6, opacity: 0.9 }}>{data.booking.route_name} · {data.booking.climb_date}</div>
        </div>

        <div className="card">
          <div className="t-cap" style={{ marginBottom: 8 }}>
            {textChanged ? 'Yang berubah' : 'Rekomendasi PVMBG'} ({formatIssued(data.new_version.issued_at)})
          </div>
          <p className="t-body">
            {diffs.length > 0
              ? diffs.map((part, i) => (
                  <span key={i} style={{ textDecoration: part.removed ? 'line-through' : 'none', fontWeight: part.added ? 700 : 400, background: part.added ? 'var(--oranye-pucat)' : 'transparent' }}>
                    {part.value}
                  </span>
                ))
              : data.new_version.rec_text}
          </p>
          <SourceLine text={data.source_line} />
        </div>

        {error && <div className="card" role="alert" style={{ background: 'var(--oranye-pucat)' }}>{error}</div>}
        {data.expired && <div className="card t-cap">Tautan ini sudah kedaluwarsa. Hubungi platform pemesananmu.</div>}

        {!data.expired && !closed && (
          <button className="btn-pill btn-primary" disabled={sending} onClick={() => respond('accept')}>
            {COPY.reread.accept(data.new_limit_post.name)}
          </button>
        )}
        {!data.expired && (
          <button className="btn-pill btn-secondary" disabled={sending} onClick={() => respond('cancel')}>
            {COPY.reread.cancel}
          </button>
        )}
      </div>
    </PageTransition>
  );
}
