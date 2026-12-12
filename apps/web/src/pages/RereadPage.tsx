import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MoreHorizontal } from 'lucide-react';
import { diffWords } from 'diff';
import { COPY, formatWib } from '@garis/core';
import { PageTransition } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';

export function RereadPage() {
  const { token = '' } = useParams();
  const [data, setData] = useState<any | null>(null);
  const [result, setResult] = useState<any | null>(null);

  useEffect(() => {
    fetch(`/api/reread/${token}`).then((r) => r.json()).then(setData);
  }, [token]);

  async function respond(choice: 'accept' | 'cancel') {
    const res = await fetch(`/api/reread/${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ response: choice }),
    });
    if (res.ok) setResult(await res.json());
  }

  if (!data) return <div style={{ maxWidth: 440, margin: '24px auto', padding: 16 }}>Memuat...</div>;
  if (data.error) return <div className="card" style={{ maxWidth: 440, margin: '24px auto' }}>{data.error.message}</div>;

  if (result) {
    return (
      <PageTransition>
        <div style={{ maxWidth: 440, margin: '32px auto', padding: 16 }}>
          <div className="card" style={{ textAlign: 'center', padding: 28 }}>
            <div style={{ width: 48, height: 48, borderRadius: 9999, background: 'var(--biru-pendamping)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
              <CheckCircle2 size={22} />
            </div>
            <h1 className="t-h2">{result.response === 'accept' ? 'Izin baru sudah diterima' : 'Permintaan pembatalan dikirim ke platform pemesanan'}</h1>
            {result.response === 'accept' && (
              <Link to={`/tiket/${result.ticket_code}`} className="btn-pill btn-primary" style={{ marginTop: 18 }}>
                Buka e-tiket
              </Link>
            )}
          </div>
        </div>
      </PageTransition>
    );
  }

  const diffs = data.old_version ? diffWords(data.old_version.rec_text, data.new_version.rec_text) : [];

  return (
    <PageTransition>
      <div style={{ maxWidth: 440, margin: '0 auto', padding: '12px 16px 60px', display: 'grid', gap: 14 }}>
        <header className="mobile-header">
          <Link to="/contoh-booking" className="icon-circle" aria-label="Kembali"><ArrowLeft size={18} /></Link>
          <span className="t-label">Pemberitahuan</span>
          <span className="icon-circle"><MoreHorizontal size={18} /></span>
        </header>

        <h1 className="t-h1">Batas izinmu berubah</h1>
        <div style={{ background: 'var(--oranye-utama)', color: '#fff', borderRadius: 22, padding: 20 }}>
          <div style={{ fontSize: 13, opacity: 0.9 }}>Sebelumnya: Cadas → Sekarang sampai</div>
          <div className="t-h1" style={{ marginTop: 4 }}>{data.new_limit_post.name}</div>
          <div style={{ fontSize: 13, marginTop: 6, opacity: 0.9 }}>{data.booking.route_name} · {data.booking.climb_date}</div>
        </div>

        <div className="card">
          <div className="t-cap" style={{ marginBottom: 8 }}>Yang berubah ({formatWib(data.new_version.issued_at)}):</div>
          <p className="t-body">
            {diffs.length > 0
              ? diffs.map((part, i) => (
                  <span
                    key={i}
                    style={{
                      textDecoration: part.removed ? 'line-through' : 'none',
                      fontWeight: part.added ? 700 : 400,
                      background: part.added ? 'var(--oranye-pucat)' : 'transparent',
                    }}
                  >
                    {part.value}
                  </span>
                ))
              : data.new_version.rec_text}
          </p>
          <SourceLine text={data.source_line} />
        </div>

        <button className="btn-pill btn-primary" onClick={() => respond('accept')}>
          {COPY.reread.accept(data.new_limit_post.name)}
        </button>
        <button className="btn-pill btn-secondary" onClick={() => respond('cancel')}>
          {COPY.reread.cancel}
        </button>
      </div>
    </PageTransition>
  );
}
