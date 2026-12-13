import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, MoreHorizontal } from 'lucide-react';
import { COPY, todayWib } from '@garis/core';
import { PageTransition, SPRING_SMOOTH, StaggerGrid, StaggerItem } from '../components/MotionPrimitives';
import { fetchJson, ROUTE_OPTIONS } from '../lib';

interface WidgetState {
  status: string;
  permit_until_post: { id: string; name: string } | null;
  version_id?: string;
}

const EMPTY_WIDGET: WidgetState = { status: 'loading', permit_until_post: null };
const MAX_PARTY = 10;

const WAITING_LABEL: Record<string, string> = {
  loading: 'Memeriksa izin...',
  data_stale: 'Data belum terkini',
  closed_by_manager: 'Jalur ditutup',
  needs_manager_ack: 'Menunggu pengelola',
};

export function SampleBookingPage() {
  const [step, setStep] = useState<1 | 2>(1);
  const [routeId, setRouteId] = useState('mar-koto-baru');
  const [climbDate, setClimbDate] = useState(() => todayWib());
  const [partySize, setPartySize] = useState(4);
  const [widget, setWidget] = useState<WidgetState>(EMPTY_WIDGET);
  const [frameHeight, setFrameHeight] = useState(420);
  const [bookings, setBookings] = useState<any[]>([]);
  const [createdTicket, setCreatedTicket] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    function onMessage(ev: MessageEvent) {
      if (ev.origin !== window.location.origin) return;
      if (ev.data?.type === 'garis:status') setWidget(ev.data);
      if (ev.data?.type === 'garis:height') setFrameHeight(Math.ceil(Number(ev.data.height)) || 420);
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  function loadBookings() {
    fetchJson('/api/public/sample-bookings')
      .then((j) => setBookings(j.bookings ?? []))
      .catch(() => {});
  }

  useEffect(loadBookings, []);

  useEffect(() => {
    setWidget(EMPTY_WIDGET);
    setCreatedTicket(null);
    setError(null);
  }, [routeId, climbDate]);

  const canPay = (widget.status === 'ok' || widget.status === 'override_open') && Boolean(widget.permit_until_post);
  const dateValid = Boolean(climbDate) && climbDate >= todayWib();

  async function handlePay() {
    if (!canPay || !widget.permit_until_post) return;
    setPaying(true);
    setError(null);
    try {
      const json = await fetchJson('/api/demo/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          route_id: routeId,
          climb_date: climbDate,
          party_size: partySize,
          version_id: widget.version_id,
          permit_post_id: widget.permit_until_post.id,
        }),
      });
      setCreatedTicket(json.ticket_code);
      loadBookings();
    } catch (err) {
      setError((err as Error).message);
      setReload((n) => n + 1);
    } finally {
      setPaying(false);
    }
  }

  return (
    <PageTransition>
      <div className="page-narrow">
        <header className="mobile-header">
          <button type="button" className="icon-circle" onClick={() => setStep(1)} aria-label="Kembali" style={{ visibility: step === 2 ? 'visible' : 'hidden' }}>
            <ArrowLeft size={18} />
          </button>
          <span className="t-label">{step === 1 ? 'Pesan pendakian' : 'Ringkasan'}</span>
          <Link to="/konsol" className="icon-circle" aria-label="Konsol pengelola">
            <MoreHorizontal size={18} />
          </Link>
        </header>

        <AnimatePresence mode="wait">
          {step === 1 ? (
            <motion.div key="step1" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={SPRING_SMOOTH} style={{ display: 'grid', gap: 14 }}>
              <h1 className="t-h2">Mau naik kapan?</h1>

              <div className="card" style={{ display: 'grid', gap: 14 }}>
                <label className="t-cap" style={{ display: 'grid', gap: 6 }}>
                  Jalur
                  <select className="input-field" value={routeId} onChange={(e) => setRouteId(e.target.value)}>
                    {ROUTE_OPTIONS.map((r) => (
                      <option key={r.id} value={r.id}>{r.label}</option>
                    ))}
                  </select>
                </label>

                <label className="t-cap" style={{ display: 'grid', gap: 6 }}>
                  Tanggal
                  <input className="input-field" type="date" min={todayWib()} value={climbDate} onChange={(e) => setClimbDate(e.target.value)} />
                </label>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
                  <span className="t-body">Pendaki</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <button type="button" aria-label="Kurangi pendaki" className="icon-circle" style={{ width: 36, height: 36, background: 'var(--kanvas)' }} onClick={() => setPartySize(Math.max(1, partySize - 1))}>-</button>
                    <strong>{partySize} orang</strong>
                    <button type="button" aria-label="Tambah pendaki" className="icon-circle" style={{ width: 36, height: 36, background: 'var(--gelap)', color: '#fff' }} onClick={() => setPartySize(Math.min(MAX_PARTY, partySize + 1))}>+</button>
                  </div>
                </div>
              </div>

              <button type="button" className="btn-pill btn-primary" disabled={!dateValid} onClick={() => setStep(2)}>
                Lanjut
              </button>
            </motion.div>
          ) : (
            <motion.div key="step2" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={SPRING_SMOOTH} style={{ display: 'grid', gap: 14 }}>
              <iframe
                key={reload}
                src={`/widget/${routeId}`}
                title="Status izin dari GARIS"
                style={{ width: '100%', height: frameHeight, border: 0, borderRadius: 20 }}
              />

              {error && <div className="card" role="alert" style={{ background: 'var(--oranye-pucat)' }}>{error}</div>}

              <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div className="t-cap">Total (contoh)</div>
                  <div className="t-h2">Rp{(partySize * 20000).toLocaleString('id-ID')}</div>
                </div>
                <button className="btn-pill btn-primary" style={{ flex: '1 1 160px' }} disabled={!canPay || paying} onClick={handlePay}>
                  {canPay && widget.permit_until_post
                    ? paying ? 'Memproses...' : COPY.permitPay(widget.permit_until_post.name)
                    : WAITING_LABEL[widget.status] ?? 'Belum bisa dipesan'}
                </button>
              </div>

              {createdTicket && (
                <div className="card" role="status" style={{ background: 'var(--biru-pendamping)' }}>
                  <strong>E-tiket contoh terbit:</strong> <Link to={`/tiket/${createdTicket}`}>{createdTicket}</Link>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="card">
          <h3 className="t-label" style={{ marginBottom: 10 }}>Pesanan contoh</h3>
          {bookings.length === 0 && <p className="t-cap">Belum ada. Pesanan contoh muncul setelah data MAGMA masuk.</p>}
          <StaggerGrid style={{ display: 'grid', gap: 8 }}>
            {bookings.slice(0, 4).map((b) => (
              <StaggerItem key={b.id}>
                <div
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 14, fontSize: 13, background: b.permit_status === 'recall_required' ? 'var(--oranye-utama)' : 'var(--biru-pendamping)', color: b.permit_status === 'recall_required' ? '#fff' : 'var(--gelap)' }}
                >
                  <span><strong>{b.external_id}</strong> · {b.permit_post_name ?? '-'}</span>
                  {b.ticket_code && (
                    <Link to={`/tiket/${b.ticket_code}`} style={{ color: 'inherit', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      Tiket →
                    </Link>
                  )}
                </div>
              </StaggerItem>
            ))}
          </StaggerGrid>
        </div>
      </div>
    </PageTransition>
  );
}
