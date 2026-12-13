import { ReactNode, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, ChevronDown, Flag, Lock, RefreshCw, WifiOff } from 'lucide-react';
import { COPY, formatWib, todayWib } from '@garis/core';
import { ExpandablePanel, SPRING_SMOOTH, SPRING_SNAPPY } from '../components/MotionPrimitives';
import { HikerShell, Notice } from '../components/HikerShell';
import { RouteStepper } from '../components/RouteStepper';
import { fetchJson, formatDayTimeWib, formatShortDate, headline, rememberTicket, ROUTE_OPTIONS, shortLevel } from '../lib';

const MAX_PARTY = 10;
const PRICE_PER_HIKER = 20000;
const COACH_KEY = 'garis_coach_ringkasan';

const WAITING_LABEL: Record<string, string> = {
  data_stale: 'Data belum terkini',
  closed_by_manager: 'Jalur ditutup',
  needs_manager_ack: 'Menunggu pengelola',
};

type Load = { state: 'loading' } | { state: 'error'; message: string; notFound: boolean } | { state: 'ready'; data: any };

const SOURCE_NOTE = 'Sumber data MAGMA Indonesia, PVMBG. Bukan kanal peringatan resmi.';

/** Booking screens M-01 (Pesan pendakian) and M-02 (Ringkasan), with the M-03 checkout states. */
export function SampleBookingPage() {
  const nav = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [routeId, setRouteId] = useState('mar-koto-baru');
  const [climbDate, setClimbDate] = useState(() => todayWib());
  const [partySize, setPartySize] = useState(4);
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [error, setError] = useState<string | null>(null);
  const [changedWhilePaying, setChangedWhilePaying] = useState(false);
  const [paying, setPaying] = useState(false);
  const [coach, setCoach] = useState(0);

  const datePast = Boolean(climbDate) && climbDate < todayWib();

  const loadStatus = useCallback(() => {
    setLoad({ state: 'loading' });
    fetchJson(`/api/public/status/${encodeURIComponent(routeId)}`)
      .then((data) => setLoad({ state: 'ready', data }))
      .catch((err: Error) => setLoad({ state: 'error', message: err.message, notFound: /tidak ditemukan/i.test(err.message) }));
  }, [routeId]);

  useEffect(() => {
    if (step === 2) loadStatus();
  }, [step, loadStatus]);

  useEffect(() => {
    setError(null);
    setChangedWhilePaying(false);
  }, [routeId, climbDate, partySize]);

  const data = load.state === 'ready' ? load.data : null;
  const open = data && (data.status === 'ok' || data.status === 'override_open') && data.permit_until_post;
  const canPay = Boolean(open);

  // First time a hiker sees a permit limit, explain it (M-02.1, M-02.2)
  useEffect(() => {
    if (open && !localStorage.getItem(COACH_KEY)) setCoach(1);
  }, [open]);

  function finishCoach() {
    localStorage.setItem(COACH_KEY, '1');
    setCoach(0);
  }

  async function handlePay() {
    if (!open) return;
    setPaying(true);
    setError(null);
    setChangedWhilePaying(false);
    try {
      const json = await fetchJson('/api/demo/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          route_id: routeId,
          climb_date: climbDate,
          party_size: partySize,
          version_id: data.recommendation?.version_id,
          permit_post_id: data.permit_until_post.id,
        }),
      });
      rememberTicket(json.ticket_code);
      nav(`/tiket/${json.ticket_code}`);
    } catch (err) {
      const message = (err as Error).message;
      // EC-34: the recommendation or limit moved between showing the summary and paying
      if (/berubah|versi|version|batas/i.test(message)) setChangedWhilePaying(true);
      else setError(message);
      loadStatus();
    } finally {
      setPaying(false);
    }
  }

  const routeLabel = ROUTE_OPTIONS.find((r) => r.id === routeId)?.label ?? routeId;

  if (step === 1) {
    return (
      <HikerShell
        title="Pesan pendakian"
        backTo="/pesanan"
        footer={
          <>
            <button type="button" className="btn-pill btn-primary" disabled={datePast || !climbDate} onClick={() => setStep(2)}>
              Lanjut
            </button>
            <p className="source-line" style={{ marginTop: 0, textAlign: 'center' }}>{SOURCE_NOTE}</p>
          </>
        }
      >
        <h1 className="t-h1" style={{ margin: '6px 0 4px' }}>Mau naik kapan?</h1>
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
            <input
              className={`input-field${datePast ? ' error' : ''}`}
              type="date"
              value={climbDate}
              aria-invalid={datePast}
              onChange={(e) => setClimbDate(e.target.value)}
            />
            {datePast && (
              <span role="alert" style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--peringatan)', fontSize: 12.5 }}>
                <AlertTriangle size={14} /> Tanggal sudah lewat
              </span>
            )}
          </label>
          <div className="t-cap" style={{ display: 'grid', gap: 6 }}>
            Pendaki
            <div className="input-field" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ color: 'var(--gelap)' }}>{partySize} orang</strong>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button type="button" aria-label="Kurangi pendaki" className="icon-circle" style={{ width: 30, height: 30, background: 'var(--kanvas)' }} onClick={() => setPartySize(Math.max(1, partySize - 1))}>−</button>
                <button type="button" aria-label="Tambah pendaki" className="icon-circle" style={{ width: 30, height: 30, background: 'var(--gelap)', color: '#fff' }} onClick={() => setPartySize(Math.min(MAX_PARTY, partySize + 1))}>+</button>
              </div>
            </div>
          </div>
        </div>
      </HikerShell>
    );
  }

  const total = `Rp${(partySize * PRICE_PER_HIKER).toLocaleString('id-ID')}`;
  const payLabel = paying
    ? 'Memproses...'
    : open
      ? `Bayar, sampai ${data.permit_until_post.name}`
      : load.state === 'loading'
        ? 'Memeriksa izin...'
        : data
          ? WAITING_LABEL[data.status] ?? 'Belum bisa dipesan'
          : 'Belum bisa dipesan';

  return (
    <HikerShell
      title="Ringkasan"
      onBack={() => setStep(1)}
      footer={
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span className="t-cap">Total</span>
            <strong style={{ fontSize: 20 }}>{total}</strong>
          </div>
          <button className="btn-pill btn-primary" disabled={!canPay || paying} onClick={handlePay}>
            {payLabel}
          </button>
          <p className="source-line" style={{ marginTop: 0, textAlign: 'center' }}>{SOURCE_NOTE}</p>
        </>
      }
    >
      {load.state === 'loading' && <SkeletonSummary />}

      {load.state === 'error' && (
        <div className="card" style={{ textAlign: 'center', display: 'grid', gap: 10, justifyItems: 'center', padding: 28 }}>
          <span className="icon-circle" style={{ background: 'var(--oranye-pucat)', color: 'var(--tombol)' }}>
            {load.notFound ? <Flag size={18} /> : <WifiOff size={18} />}
          </span>
          <h2 className="t-label">{load.notFound ? 'Jalur belum terdaftar di GARIS' : 'Gagal memuat batas izin'}</h2>
          <p className="t-cap">
            {load.notFound ? 'Pengelola jalur ini belum bergabung. Pesan lewat basecamp.' : load.message}
          </p>
          {!load.notFound && (
            <button type="button" className="btn-pill btn-secondary" onClick={loadStatus}>
              <RefreshCw size={15} /> Coba lagi
            </button>
          )}
        </div>
      )}

      {data && (
        <>
          {changedWhilePaying && (
            <Notice
              icon={<RefreshCw size={15} />}
              title="Rekomendasi berubah saat kamu membayar"
              body="Pembayaran belum diproses. Periksa batas izin terbaru di bawah, lalu bayar lagi."
            />
          )}
          {data.override && (
            <Notice
              icon={<Lock size={15} />}
              title="Dibuka melewati batas"
              body={`Alasan pengelola: "${data.override.reason}" (${data.override.manager_name})`}
            />
          )}
          {data.status === 'data_stale' && (
            <Notice
              icon={<WifiOff size={15} />}
              tone="kanvas"
              title="Data MAGMA tertunda"
              body={data.freshness?.last_fetch_at ? `Data terakhir ${formatWib(data.freshness.last_fetch_at)}. Pemesanan dibuka lagi setelah data baru masuk.` : 'Pemesanan dibuka setelah data MAGMA masuk.'}
            />
          )}

          <Spotlight active={coach === 1}>
            <PermitHero data={data} />
            {coach === 1 && (
              <CoachCard step={1} title="Izinmu berhenti di sini" body="Batas ini tercetak di e-tiket dan dicek di basecamp." onNext={() => setCoach(2)} onSkip={finishCoach} />
            )}
          </Spotlight>

          <div className="card" style={{ display: 'grid', gap: 2, padding: '14px 16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <strong style={{ fontSize: 14.5 }}>{data.route?.name ?? routeLabel}</strong>
              <strong style={{ fontSize: 14.5, whiteSpace: 'nowrap' }}>{formatShortDate(climbDate)}</strong>
            </div>
            <div className="t-cap" style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span>{data.route?.volcano_name}</span>
              <span>{partySize} pendaki</span>
            </div>
          </div>

          {data.recommendation && (
            <Spotlight active={coach === 2}>
              <RecommendationCard rec={data.recommendation} />
              {coach === 2 && (
                <CoachCard step={2} title="Rekomendasi resmi PVMBG" body="Disalin apa adanya dari MAGMA." onNext={finishCoach} onSkip={finishCoach} />
              )}
            </Spotlight>
          )}

          {open && <ExcludedNote posts={data.posts ?? []} limitId={data.permit_until_post.id} />}

          {error && <div className="card" role="alert" style={{ background: 'var(--oranye-pucat)' }}>{error}</div>}
        </>
      )}

      <AnimatePresence>
        {coach > 0 && (
          <motion.div
            key="coach-dim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={finishCoach}
            style={{ position: 'fixed', inset: 0, background: 'rgba(17, 28, 36, 0.55)', zIndex: 50 }}
          />
        )}
      </AnimatePresence>
    </HikerShell>
  );
}

function PermitHero({ data }: { data: any }) {
  const head = headline(data);
  const open = data.status === 'ok' || data.status === 'override_open';
  return (
    <div
      style={{
        background: data.status === 'override_open' ? 'var(--peringatan)' : open ? 'var(--oranye-utama)' : 'var(--gelap)',
        color: '#fff',
        borderRadius: 22,
        padding: 18,
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 13, opacity: 0.9 }}>{open ? 'Izin pendakian sampai' : head.label}</span>
        {data.recommendation && (
          <span className="pill" style={{ background: 'rgba(17,28,36,0.25)', color: '#fff', fontSize: 12 }}>
            {shortLevel(data.recommendation.level_label)}
          </span>
        )}
      </div>
      <div style={{ fontSize: 34, fontWeight: 500, letterSpacing: '-0.02em', lineHeight: 1.15, marginTop: 6 }}>{head.value}</div>
      <RouteStepper compact posts={data.posts ?? []} limitPostId={open ? data.permit_until_post?.id ?? null : null} />
    </div>
  );
}

function RecommendationCard({ rec }: { rec: any }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div style={{ background: 'var(--biru-pendamping)', borderRadius: 20, padding: '14px 16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5, color: 'var(--navy)' }}>
        <span>Rekomendasi PVMBG</span>
        <span>{formatDayTimeWib(rec.issued_at)}</span>
      </div>
      <p
        className="t-body"
        style={{
          marginTop: 4,
          display: expanded ? 'block' : '-webkit-box',
          WebkitLineClamp: 1,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        {rec.text}
      </p>
      <ExpandablePanel open={expanded}>
        <p className="source-line">{rec.source_line}</p>
        <p className="t-cap">Nomor laporan: {rec.notice_number}</p>
      </ExpandablePanel>
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'none', border: 0, padding: 0, marginTop: 6, fontWeight: 600, fontSize: 13, cursor: 'pointer', color: 'var(--teal)' }}
      >
        {expanded ? 'Tutup' : 'Baca lengkap'}
        <motion.span animate={{ rotate: expanded ? 180 : 0 }} transition={SPRING_SNAPPY} style={{ display: 'inline-flex' }}>
          <ChevronDown size={15} />
        </motion.span>
      </button>
    </div>
  );
}

/** "Cadas sampai Puncak tidak termasuk izin." */
function ExcludedNote({ posts, limitId }: { posts: Array<{ id: string; name: string; seq: number }>; limitId: string }) {
  const limitSeq = posts.find((p) => p.id === limitId)?.seq ?? 0;
  const beyond = posts.filter((p) => p.seq > limitSeq);
  if (beyond.length === 0) return null;
  const text =
    beyond.length === 1
      ? `${beyond[0]!.name} tidak termasuk izin.`
      : `${beyond[0]!.name} sampai ${beyond[beyond.length - 1]!.name.toLowerCase()} tidak termasuk izin.`;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--kanvas-2)', borderRadius: 16, padding: '10px 14px', fontSize: 13 }}>
      <span className="icon-circle" style={{ width: 28, height: 28, background: '#fff', flexShrink: 0 }}>
        <Flag size={14} />
      </span>
      <span title={COPY.permitScope(posts.find((p) => p.id === limitId)?.name ?? '-')}>{text}</span>
    </div>
  );
}

/** Lifts a block above the coachmark dim, so the hiker sees what the tip points at. */
function Spotlight({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <div style={{ position: 'relative', zIndex: active ? 60 : 'auto' }}>
      <div style={active ? { borderRadius: 24, boxShadow: '0 0 0 3px #fff' } : undefined}>{children}</div>
    </div>
  );
}

function CoachCard({
  step,
  title,
  body,
  onNext,
  onSkip,
}: {
  step: number;
  title: string;
  body: string;
  onNext: () => void;
  onSkip: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={SPRING_SMOOTH}
      role="dialog"
      aria-label={title}
      style={{
        position: 'absolute',
        left: 12,
        right: 12,
        top: 'calc(100% + 10px)',
        background: 'var(--gelap)',
        color: '#fff',
        borderRadius: 18,
        padding: 16,
        boxShadow: '0 18px 40px rgba(17, 28, 36, 0.4)',
      }}
    >
      <div style={{ fontSize: 12, opacity: 0.65 }}>{step} dari 2</div>
      <div className="t-label" style={{ margin: '2px 0 4px' }}>{title}</div>
      <p style={{ fontSize: 13.5, opacity: 0.88, lineHeight: 1.45 }}>{body}</p>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
        {step < 2 ? (
          <button type="button" onClick={onSkip} style={{ background: 'none', border: 0, color: 'rgba(255,255,255,0.75)', cursor: 'pointer', fontSize: 13.5 }}>
            Lewati
          </button>
        ) : (
          <span />
        )}
        <button type="button" onClick={onNext} className="btn-pill" style={{ height: 34, padding: '0 16px', background: 'var(--oranye-utama)', color: '#fff', fontSize: 13.5 }}>
          {step < 2 ? 'Lanjut' : 'Mengerti'}
        </button>
      </div>
    </motion.div>
  );
}

/** M-03a: shapes of the summary while the permit limit loads. */
function SkeletonSummary() {
  const block = (h: number, bg = 'var(--kanvas-2)') => (
    <motion.div
      animate={{ opacity: [0.55, 1, 0.55] }}
      transition={{ duration: 1.4, repeat: Infinity }}
      style={{ height: h, borderRadius: 20, background: bg }}
    />
  );
  return (
    <div aria-busy="true" aria-label="Memeriksa batas izin" style={{ display: 'grid', gap: 12 }}>
      {block(150, 'var(--oranye-muda)')}
      {block(58)}
      {block(84)}
    </div>
  );
}
