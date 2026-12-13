import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { COPY } from '@garis/core';
import { DesktopShell } from '../components/DesktopShell';
import { Banner } from '../components/Feedback';
import { PageTransition } from '../components/MotionPrimitives';
import { fetchJson, useManager } from '../lib';

export function ReplayPage() {
  const [res, setRes] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const manager = useManager();

  async function triggerReplay() {
    setLoading(true);
    setError(null);
    try {
      const csrf = localStorage.getItem('garis_csrf') ?? '';
      setRes(await fetchJson('/api/manager/replay', { method: 'POST', headers: { 'X-CSRF-Token': csrf } }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <DesktopShell manager={manager}>
      <PageTransition>
        <h1 className="t-h1" style={{ marginBottom: 6 }}>Replay Arsip Marapi Jan 2024</h1>
        <p className="t-body" style={{ color: 'var(--muted)', marginBottom: 18 }}>
          Simulasi perubahan radius Marapi dari 3 km menjadi 4,5 km (Januari 2024) terhadap pemesanan contoh. Teks arsip di sini ringkasan, bukan kutipan laporan MAGMA.
        </p>

        {res && <Banner tone="dark" title="ARSIP" subtitle={COPY.archiveBanner('9 Jan 2024')} />}

        <div className="card" style={{ maxWidth: 640 }}>
          <button className="btn-pill btn-primary" onClick={triggerReplay} disabled={loading}>
            <RotateCcw size={16} />
            {loading ? 'Memutar ulang...' : 'Jalankan Replay Marapi (3 km -> 4,5 km)'}
          </button>

          {error && <div role="alert" style={{ marginTop: 14, color: 'var(--peringatan)' }}>{error}</div>}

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
