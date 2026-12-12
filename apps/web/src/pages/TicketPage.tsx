import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, Share2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { COPY, formatWib } from '@garis/core';
import { Banner, Snackbar } from '../components/Feedback';
import { PageTransition } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';

export function TicketPage() {
  const { kode = '' } = useParams();
  const [ticket, setTicket] = useState<any | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/public/tiket/${kode}`)
      .then((r) => {
        if (r.status === 404) {
          setNotFound(true);
          return null;
        }
        return r.json();
      })
      .then((d) => d && setTicket(d));
  }, [kode]);

  if (notFound) {
    return (
      <div style={{ maxWidth: 420, margin: '40px auto', padding: 16 }}>
        <div className="card" style={{ textAlign: 'center' }}>
          <h1 className="t-h2">Tiket tidak ditemukan</h1>
          <p className="t-cap" style={{ marginTop: 6 }}>Periksa kembali kode tiket atau hubungi basecamp.</p>
        </div>
      </div>
    );
  }

  if (!ticket) return <div style={{ maxWidth: 420, margin: '40px auto', padding: 16 }}>Memuat e-tiket...</div>;

  const isOverride = Boolean(ticket.override);
  const isRecall = ticket.status === 'recall_required';

  return (
    <PageTransition>
      <div style={{ maxWidth: 420, margin: '20px auto', padding: 16 }}>
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ background: isOverride ? 'var(--peringatan)' : 'var(--oranye-utama)', color: '#fff', padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="pill pill-white">{ticket.status_label}</span>
              <span style={{ fontSize: 12.5 }}>{ticket.level_label}</span>
            </div>
            <h1 className="t-h2" style={{ marginTop: 12 }}>{ticket.route_name} → {ticket.permit_post_name}</h1>
            <div style={{ fontSize: 13, opacity: 0.9, marginTop: 4 }}>
              {ticket.volcano_name} · {ticket.climb_date} · {ticket.party_size} orang
            </div>
          </div>

          <div style={{ padding: 24, textAlign: 'center' }}>
            {isRecall && (
              <Banner
                tone="peach"
                title="Perlu dibaca ulang"
                subtitle="Rekomendasi PVMBG berubah setelah tiket ini terbit."
              />
            )}

            <div style={{ opacity: isRecall ? 0.35 : 1, display: 'inline-block', padding: 14, background: '#fff', borderRadius: 18, border: '1px solid var(--line)' }}>
              <QRCodeSVG value={`${window.location.origin}/tiket/${ticket.ticket_code}`} size={180} />
            </div>

            <div className="mono" style={{ fontSize: 15, fontWeight: 700, marginTop: 12 }}>{ticket.ticket_code}</div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn-pill btn-kanvas" onClick={() => window.print()}>
                <Download size={16} /> Simpan
              </button>
              <button
                type="button"
                className="btn-pill btn-kanvas"
                onClick={() => {
                  navigator.clipboard?.writeText(window.location.href);
                  setSnack('Tautan e-tiket disalin.');
                }}
              >
                <Share2 size={16} /> Bagikan
              </button>
            </div>

            <p className="t-cap" style={{ marginTop: 12 }}>Tunjukkan QR ke petugas basecamp. Bisa dibuka tanpa sinyal.</p>

            {ticket.override && (
              <div style={{ marginTop: 14, textAlign: 'left', background: 'var(--oranye-pucat)', padding: 12, borderRadius: 12, fontSize: 13 }}>
                {COPY.overrideBanner(ticket.permit_post_name, ticket.override.reason, ticket.override.manager_name, formatWib(ticket.override.signed_at))}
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
