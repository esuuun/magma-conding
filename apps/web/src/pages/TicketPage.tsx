import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, Share2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { COPY, formatWib } from '@garis/core';
import { Banner, Snackbar } from '../components/Feedback';
import { PageTransition } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';
import { OFFLINE_CACHE } from '../offline';
import { fetchJson } from '../lib';

export function TicketPage() {
  const { kode = '' } = useParams();
  const [ticket, setTicket] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);

  useEffect(() => {
    const url = `/api/public/tiket/${kode}`;
    fetchJson(url)
      .then((d) => {
        setTicket(d);
        // First visit may happen before the service worker controls the page: keep a copy ourselves
        window.caches?.open(OFFLINE_CACHE).then((cache) => cache.add(url)).catch(() => {});
      })
      .catch((err: Error) => setError(err.message));
  }, [kode]);

  useEffect(() => {
    if (!snack) return;
    const timer = setTimeout(() => setSnack(null), 2500);
    return () => clearTimeout(timer);
  }, [snack]);

  if (!ticket) {
    return (
      <div className="page-narrow" style={{ paddingTop: 40 }}>
        <div className="card" style={{ textAlign: 'center' }}>{error ?? 'Memuat e-tiket...'}</div>
      </div>
    );
  }

  const isOverride = Boolean(ticket.override);
  const invalid = ticket.status !== 'valid' || !ticket.permit_post_name || ticket.is_past;

  return (
    <PageTransition>
      <div className="page-narrow">
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ background: isOverride ? 'var(--peringatan)' : 'var(--oranye-utama)', color: '#fff', padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="pill pill-white">{ticket.is_past ? 'Tanggal sudah lewat' : ticket.status_label}</span>
              <span style={{ fontSize: 12.5 }}>{ticket.level_label}</span>
            </div>
            <h1 className="t-h2" style={{ marginTop: 12 }}>
              {ticket.route_name} → {ticket.permit_post_name ?? 'Belum ada izin'}
            </h1>
            <div style={{ fontSize: 13, opacity: 0.9, marginTop: 4 }}>
              {ticket.volcano_name} · {ticket.climb_date} · {ticket.party_size} orang{ticket.is_sample ? ' · contoh' : ''}
            </div>
          </div>

          <div style={{ padding: 24, textAlign: 'center' }}>
            {ticket.status === 'recall_required' && (
              <Banner tone="peach" title="Perlu dibaca ulang" subtitle="Rekomendasi atau batas izin berubah setelah tiket ini terbit." />
            )}

            <div style={{ opacity: invalid ? 0.35 : 1, display: 'inline-block', padding: 14, background: '#fff', borderRadius: 18, border: '1px solid var(--line)' }}>
              <QRCodeSVG value={`${window.location.origin}/tiket/${ticket.ticket_code}`} size={180} />
            </div>

            <div className="mono" style={{ fontSize: 15, fontWeight: 700, marginTop: 12 }}>{ticket.ticket_code}</div>

            <div className="no-print" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn-pill btn-kanvas" onClick={() => window.print()}>
                <Download size={16} /> Simpan
              </button>
              <button
                type="button"
                className="btn-pill btn-kanvas"
                onClick={() => {
                  navigator.clipboard
                    ?.writeText(window.location.href)
                    .then(() => setSnack('Tautan e-tiket disalin.'))
                    .catch(() => setSnack('Tautan tidak bisa disalin.'));
                }}
              >
                <Share2 size={16} /> Bagikan
              </button>
            </div>

            <p className="t-cap" style={{ marginTop: 12 }}>Tunjukkan QR ke petugas basecamp. Buka sekali saat ada sinyal, setelah itu tersimpan di ponsel.</p>

            {ticket.override && (
              <div style={{ marginTop: 14, textAlign: 'left', background: 'var(--oranye-pucat)', padding: 12, borderRadius: 12, fontSize: 13 }}>
                {COPY.overrideBanner(ticket.permit_post_name ?? '-', ticket.override.reason, ticket.override.manager_name, formatWib(ticket.override.signed_at))}
              </div>
            )}

            <SourceLine text={ticket.source_line} />
          </div>
        </div>
        <Snackbar message={snack} />
      </div>
    </PageTransition>
  );
}
