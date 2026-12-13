import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CalendarClock, Download, Lock, RefreshCw, Search, Send, Share2, WifiOff } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { COPY, formatWib } from '@garis/core';
import { Snackbar } from '../components/Feedback';
import { HikerShell, Notice, TicketFact } from '../components/HikerShell';
import { SourceLine } from '../components/SourceLine';
import { OFFLINE_CACHE } from '../offline';
import { fetchJson, formatClockWib, formatLongDate, formatShortDate, recallJson, rememberJson, shortLevel, useLiveRefresh, useOnline } from '../lib';

/** E-ticket M-04 with its states: perlu baca ulang, melewati batas, tidak ditemukan, bukan hari ini, offline, pembatalan. */
export function TicketPage() {
  const { kode = '' } = useParams();
  const online = useOnline();
  const [ticket, setTicket] = useState<any | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);

  useEffect(() => {
    const url = `/api/public/tiket/${kode}`;
    const cacheKey = `tiket:${kode.toUpperCase()}`;
    setNotFound(false);
    setError(null);
    fetchJson(url)
      .then((d) => {
        setTicket(d);
        setSavedAt(null);
        rememberJson(cacheKey, d);
        // First visit may happen before the service worker controls the page: keep a copy ourselves
        window.caches?.open(OFFLINE_CACHE).then((cache) => cache.add(url)).catch(() => {});
      })
      .catch((err: Error) => {
        const saved = recallJson(cacheKey);
        if (/tidak ditemukan/i.test(err.message)) setNotFound(true);
        else if (saved) {
          setTicket(saved.data);
          setSavedAt(saved.at);
        } else setError(err.message);
      });
  }, [kode]);

  // A recall can land while the ticket is open: re-check quietly. A failed re-check keeps what is shown.
  useLiveRefresh(() => {
    if (notFound) return;
    const cacheKey = `tiket:${kode.toUpperCase()}`;
    fetchJson(`/api/public/tiket/${kode}`)
      .then((d) => {
        setTicket(d);
        setSavedAt(null);
        setError(null);
        rememberJson(cacheKey, d);
      })
      .catch(() => {});
  });

  useEffect(() => {
    if (!snack) return;
    const timer = setTimeout(() => setSnack(null), 2500);
    return () => clearTimeout(timer);
  }, [snack]);

  if (notFound) return <TicketNotFound code={kode} />;

  if (!ticket) {
    return (
      <HikerShell title="E-tiket" backTo="/pesanan">
        <div className="card" style={{ textAlign: 'center' }}>{error ?? 'Memuat e-tiket...'}</div>
      </HikerShell>
    );
  }

  const offline = !online || Boolean(savedAt);
  const recall = ticket.status === 'recall_required';
  const cancelled = ticket.status === 'cancel_requested' || ticket.status === 'superseded';
  const override = Boolean(ticket.override);
  const usable = ticket.status === 'valid' && ticket.permit_post_name && !ticket.is_past;
  const pill = ticket.is_past
    ? 'Tanggal sudah lewat'
    : ticket.status === 'cancel_requested'
        ? 'Diajukan'
        : ticket.status_label;

  return (
    <HikerShell title="E-tiket" backTo="/pesanan">
      {offline && (
        <Notice
          tone="blue"
          icon={<WifiOff size={15} />}
          title="Kamu sedang offline"
          body={`Status terakhir pukul ${formatClockWib(savedAt ?? new Date().toISOString())}.`}
        />
      )}
      {recall && (
        <Notice
          icon={<RefreshCw size={15} />}
          title="Tiket belum berlaku"
          body="Batas izin berubah. Baca perubahan sebelum mendaki."
        />
      )}
      {ticket.status === 'cancel_requested' && (
        <Notice
          tone="kanvas"
          icon={<Send size={15} />}
          title="Pembatalan diajukan"
          body={`Dikirim ke platform pemesanan pukul ${formatClockWib(ticket.status_since)}.`}
        />
      )}
      {ticket.is_future && ticket.status === 'valid' && (
        <Notice
          tone="kanvas"
          icon={<CalendarClock size={15} />}
          title="Bukan untuk hari ini"
          body={`Tiket ini untuk ${formatLongDate(ticket.climb_date)}. Hari ini belum berlaku di basecamp.`}
        />
      )}

      <div style={{ borderRadius: 24, overflow: 'hidden', background: 'var(--permukaan)' }}>
        <div style={{ background: override ? 'var(--peringatan)' : 'var(--oranye-utama)', color: '#fff', padding: '18px 18px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, opacity: 0.9 }}>{ticket.volcano_name}{ticket.is_sample ? ' · contoh' : ''}</span>
            <span className={`pill ${cancelled ? 'pill-dark' : 'pill-white'}`} style={{ fontSize: 11.5, padding: '4px 10px' }}>{pill}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)', alignItems: 'end', gap: 8, marginTop: 14 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11.5, opacity: 0.8 }}>Dari</div>
              <div style={{ fontSize: 'clamp(16px, 4.6vw, 20px)', fontWeight: 600, overflowWrap: 'anywhere' }}>{ticket.route_name?.replace(/^Jalur\s+/i, '')}</div>
            </div>
            <ArrowRight size={18} style={{ marginBottom: 6 }} />
            <div style={{ minWidth: 0, textAlign: 'right' }}>
              <div style={{ fontSize: 11.5, opacity: 0.8 }}>Sampai</div>
              <div style={{ fontSize: 'clamp(16px, 4.6vw, 20px)', fontWeight: 600, overflowWrap: 'anywhere' }}>{ticket.permit_post_name ?? 'Belum ada izin'}</div>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 14 }}>
            <TicketFact label="Tanggal" value={formatShortDate(ticket.climb_date)} />
            <TicketFact label="Pendaki" value={`${ticket.party_size} orang`} />
            <TicketFact label="Status" value={shortLevel(ticket.level_label)} />
          </div>
        </div>
        <div style={{ paddingTop: 18 }}>
          <div className="ticket-tear" />
        </div>
        <div style={{ padding: '18px 18px 20px', textAlign: 'center' }}>
          <div style={{ display: 'inline-block', opacity: usable ? 1 : 0.3, filter: usable ? 'none' : 'grayscale(1)' }} aria-label={usable ? 'QR e-tiket' : 'QR belum berlaku'}>
            <QRCodeSVG value={`${window.location.origin}/tiket/${ticket.ticket_code}`} size={170} />
          </div>
          <div className="mono" style={{ fontSize: 14, fontWeight: 700, marginTop: 10, letterSpacing: '0.04em' }}>{ticket.ticket_code}</div>
        </div>
      </div>

      {override && (
        <Notice
          icon={<Lock size={15} />}
          title="Alasan pengelola"
          body={COPY.overrideBanner(ticket.permit_post_name ?? '-', ticket.override.reason, ticket.override.manager_name, formatWib(ticket.override.signed_at))}
        />
      )}

      {recall ? (
        ticket.reread_path ? (
          <Link to={ticket.reread_path} className="btn-pill btn-primary no-print">Baca perubahan</Link>
        ) : (
          <p className="t-cap" style={{ textAlign: 'center' }}>Buka tautan baca ulang dari platform pemesananmu.</p>
        )
      ) : (
        !cancelled && (
          <>
            <div className="no-print" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button type="button" className="btn-pill btn-secondary" onClick={() => window.print()}>
                <Download size={16} /> Simpan
              </button>
              <button
                type="button"
                className="btn-pill btn-secondary"
                onClick={() => {
                  const url = window.location.href;
                  const share = navigator.share
                    ? navigator.share({ title: `E-tiket ${ticket.ticket_code}`, url })
                    : navigator.clipboard?.writeText(url).then(() => setSnack('Tautan e-tiket disalin.'));
                  Promise.resolve(share).catch(() => {});
                }}
              >
                <Share2 size={16} /> Bagikan
              </button>
            </div>
            <p className="t-cap" style={{ textAlign: 'center' }}>Tunjukkan QR ke petugas basecamp. Bisa dibuka tanpa sinyal.</p>
          </>
        )
      )}
      <SourceLine text={ticket.source_line} />
      <Snackbar message={snack} />
    </HikerShell>
  );
}

/** M-04d: unknown code, with a box to type it again. */
function TicketNotFound({ code }: { code: string }) {
  const nav = useNavigate();
  const [value, setValue] = useState('');
  const [asking, setAsking] = useState(false);
  function submit(e: FormEvent) {
    e.preventDefault();
    const next = value.trim().toUpperCase();
    if (next) nav(`/tiket/${encodeURIComponent(next)}`);
  }
  return (
    <HikerShell title="E-tiket" backTo="/pesanan">
      <div className="card" style={{ display: 'grid', justifyItems: 'center', gap: 8, textAlign: 'center', padding: 28 }}>
        <span className="icon-circle" style={{ background: 'var(--kanvas)' }}><Search size={18} /></span>
        <h1 className="t-label">Tiket tidak ditemukan</h1>
        <p className="t-cap">Periksa kode di e-tiket atau buka dari aplikasi pemesanan.</p>
        {code && <p className="mono t-cap">{code.toUpperCase()}</p>}
        {asking ? (
          <form onSubmit={submit} style={{ display: 'grid', gap: 8, width: '100%', marginTop: 6 }}>
            <input className="input-field mono" autoFocus placeholder="GRS-XXXX-XXXXXX" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Kode e-tiket" />
            <button type="submit" className="btn-pill btn-primary">Buka e-tiket</button>
          </form>
        ) : (
          <button type="button" className="btn-pill btn-secondary" onClick={() => setAsking(true)} style={{ marginTop: 6 }}>
            Masukkan kode
          </button>
        )}
      </div>
    </HikerShell>
  );
}
