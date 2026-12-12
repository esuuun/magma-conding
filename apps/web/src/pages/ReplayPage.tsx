import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { COPY } from '@garis/core';
import { DesktopShell } from '../components/DesktopShell';
import { Banner } from '../components/Feedback';
import { PageTransition } from '../components/MotionPrimitives';

export function ReplayPage() {
  const nav = useNavigate();
  const [res, setRes] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);

  async function triggerReplay() {
    setLoading(true);
    const csrf = localStorage.getItem('garis_csrf') ?? '';
    const r = await fetch('/api/manager/replay', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrf },
      credentials: 'include',
    });
    if (r.status === 401) {
      nav('/konsol/masuk');
      return;
    }
    setRes(await r.json());
    setLoading(false);
  }

  return (
    <DesktopShell>
      <PageTransition>
        <h1 className="t-h1" style={{ marginBottom: 6 }}>Replay Arsip Marapi Jan 2024</h1>
        <p className="t-body" style={{ color: 'var(--muted)', marginBottom: 18 }}>
          Memutar ulang perubahan rekomendasi resmi Marapi dari 3 km menjadi 4,5 km (Januari 2024) terhadap pemesanan contoh.
        </p>

        {res && <Banner tone="dark" title="ARSIP" subtitle={COPY.archiveBanner('9 Jan 2024')} />}

        <div className="card" style={{ maxWidth: 640 }}>
          <button className="btn-pill btn-primary" onClick={triggerReplay} disabled={loading}>
            <RotateCcw size={16} />
            {loading ? 'Memutar ulang...' : 'Jalankan Replay Marapi (3 km -> 4,5 km)'}
          </button>

          {res && (
            <div style={{ marginTop: 18, fontSize: 14, display: 'grid', gap: 10 }}>
              <div><strong>{res.bookingsFlagged}</strong> pemesanan contoh berubah menjadi <span className="pill pill-peach">Perlu baca ulang</span>.</div>
              {(res.rereadTokens ?? []).length > 0 && (
                <div>
                  <div className="t-cap" style={{ marginBottom: 6 }}>Tautan baca ulang pendaki (demo):</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {res.rereadTokens.map((t: any) => (
                      <Link key={t.booking_id} to={`/baca-ulang/${t.raw_token}`} className="pill pill-blue" style={{ textDecoration: 'none' }}>
                        {t.external_id} →
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </PageTransition>
    </DesktopShell>
  );
}
