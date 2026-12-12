import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, MoreHorizontal } from 'lucide-react';
import { COPY } from '@garis/core';
import { PageTransition, SPRING_SMOOTH, StaggerGrid, StaggerItem } from '../components/MotionPrimitives';

export function SampleBookingPage() {
  const [step, setStep] = useState<1 | 2>(1);
  const [routeId, setRouteId] = useState('mar-koto-baru');
  const [climbDate, setClimbDate] = useState(() => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10));
  const [partySize, setPartySize] = useState(4);
  const [widgetState, setWidgetState] = useState<{ status: string; permit_until_post: { id: string; name: string } | null; version_id?: string }>({
    status: 'needs_manager_ack',
    permit_until_post: null,
  });
  const [bookings, setBookings] = useState<any[]>([]);
  const [createdTicket, setCreatedTicket] = useState<string | null>(null);

  useEffect(() => {
    function onMsg(ev: MessageEvent) {
      if (ev.data?.type === 'garis:status') {
        setWidgetState(ev.data);
      }
    }
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  async function loadBookings() {
    const r = await fetch('/api/public/sample-bookings');
    if (r.ok) {
      const j = await r.json();
      setBookings(j.bookings ?? []);
    }
  }

  useEffect(() => {
    loadBookings();
  }, []);

  const canPay = widgetState.status === 'ok' || widgetState.status === 'override_open';

  async function handlePay() {
    if (!canPay || !widgetState.permit_until_post) return;
    const extId = `CB-${Math.floor(100000 + Math.random() * 899999)}`;
    const res = await fetch(`/api/bookings/${extId}/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': 'pk_contoh_booking_2026',
      },
      body: JSON.stringify({
        volcano_code: routeId.split('-')[0].toUpperCase(),
        route_id: routeId,
        climb_date: climbDate,
        party_size: partySize,
        version_id: widgetState.version_id ?? 'ver-mar-seed',
        permit_post_id: widgetState.permit_until_post.id,
        is_sample: true,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setCreatedTicket(json.ticket_code);
      loadBookings();
    }
  }

  return (
    <PageTransition>
      <div style={{ maxWidth: 440, margin: '0 auto', padding: '12px 16px 60px', display: 'grid', gap: 16 }}>
        <header className="mobile-header">
          <button type="button" className="icon-circle" onClick={() => setStep(1)} aria-label="Kembali">
            <ArrowLeft size={18} />
          </button>
          <span className="t-label">{step === 1 ? 'Pesan pendakian' : 'Ringkasan'}</span>
          <Link to="/konsol" className="icon-circle" aria-label="Konsol">
            <MoreHorizontal size={18} />
          </Link>
        </header>

        <AnimatePresence mode="wait">
          {step === 1 ? (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={SPRING_SMOOTH}
              style={{ display: 'grid', gap: 14 }}
            >
              <h1 className="t-h2">Mau naik kapan?</h1>

              <div className="card" style={{ display: 'grid', gap: 14 }}>
                <div>
                  <label className="t-cap" style={{ display: 'block', marginBottom: 6 }}>Jalur</label>
                  <select className="input-field" value={routeId} onChange={(e) => setRouteId(e.target.value)}>
                    <option value="mar-koto-baru">Koto Baru, Gunung Marapi</option>
                    <option value="rin-sembalun">Sembalun, Gunung Rinjani</option>
                    <option value="smr-ranu-pani">Ranu Pani, Gunung Semeru</option>
                  </select>
                </div>

                <div>
                  <label className="t-cap" style={{ display: 'block', marginBottom: 6 }}>Tanggal</label>
                  <input className="input-field" type="date" value={climbDate} onChange={(e) => setClimbDate(e.target.value)} />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
                  <span className="t-body">Pendaki</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <button type="button" className="icon-circle" style={{ width: 32, height: 32, background: 'var(--kanvas)' }} onClick={() => setPartySize(Math.max(1, partySize - 1))}>-</button>
                    <strong>{partySize} orang</strong>
                    <button type="button" className="icon-circle" style={{ width: 32, height: 32, background: 'var(--gelap)', color: '#fff' }} onClick={() => setPartySize(partySize + 1)}>+</button>
                  </div>
                </div>
              </div>

              <button type="button" className="btn-pill btn-primary" onClick={() => setStep(2)}>
                Lanjut
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={SPRING_SMOOTH}
              style={{ display: 'grid', gap: 14 }}
            >
              <iframe
                src={`/widget/${routeId}?climb_date=${climbDate}`}
                title="GARIS Widget"
                style={{ width: '100%', minHeight: 380, border: 0, borderRadius: 20 }}
              />

              <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="t-cap">Total (contoh)</div>
                  <div className="t-h2">Rp{(partySize * 20000).toLocaleString('id-ID')}</div>
                </div>
                <button className="btn-pill btn-primary" disabled={!canPay} onClick={handlePay}>
                  {canPay && widgetState.permit_until_post
                    ? COPY.permitPay(widgetState.permit_until_post.name)
                    : 'Menunggu pengelola'}
                </button>
              </div>

              {createdTicket && (
                <div className="card" style={{ background: 'var(--biru-pendamping)' }}>
                  <strong>E-tiket contoh terbit:</strong> <Link to={`/tiket/${createdTicket}`}>{createdTicket}</Link>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="card">
          <h3 className="t-label" style={{ marginBottom: 10 }}>Pesanan contoh</h3>
          <StaggerGrid style={{ display: 'grid', gap: 8 }}>
            {bookings.slice(0, 4).map((b) => (
              <StaggerItem key={b.id}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 12px',
                    borderRadius: 14,
                    background: b.permit_status === 'recall_required' ? 'var(--oranye-utama)' : 'var(--biru-pendamping)',
                    color: b.permit_status === 'recall_required' ? '#fff' : 'var(--gelap)',
                    fontSize: 13,
                  }}
                >
                  <span><strong>{b.external_id}</strong> · {b.permit_post_name ?? '-'}</span>
                  {b.ticket_code && (
                    <Link to={`/tiket/${b.ticket_code}`} style={{ color: 'inherit', fontWeight: 700 }}>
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
