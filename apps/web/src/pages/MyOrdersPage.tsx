import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag, Plus, WifiOff } from 'lucide-react';
import { HikerShell, Notice } from '../components/HikerShell';
import { StaggerGrid, StaggerItem } from '../components/MotionPrimitives';
import { fetchJson, formatClockWib, formatShortDate, myTicketCodes, recallJson, rememberJson, useLiveRefresh } from '../lib';

interface Order {
  code: string;
  ticket: any | null;
  savedAt?: string;
}

/** M-07 Pesanan saya: the tickets bought on this phone, newest first, with recall on top. */
export function MyOrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [isSample, setIsSample] = useState(false);

  const [tick, setTick] = useState(0);
  // Re-check while the list stays open, so a recall moves its order to the top without a reload
  useLiveRefresh(() => setTick((t) => t + 1));

  useEffect(() => {
    let cancelled = false;
    async function load() {
      let codes = myTicketCodes();
      let sample = false;
      if (codes.length === 0) {
        // Nothing bought on this phone yet: show the demo platform's sample orders instead
        const json = await fetchJson('/api/public/sample-bookings').catch(() => ({ bookings: [] }));
        codes = (json.bookings ?? []).map((b: any) => b.ticket_code).filter(Boolean).slice(0, 4);
        sample = codes.length > 0;
      }
      const list = await Promise.all(
        codes.map(async (code): Promise<Order> => {
          const key = `tiket:${code}`;
          try {
            const ticket = await fetchJson(`/api/public/tiket/${code}`);
            rememberJson(key, ticket);
            return { code, ticket };
          } catch {
            const saved = recallJson(key);
            return { code, ticket: saved?.data ?? null, savedAt: saved?.at };
          }
        })
      );
      const rank = (o: Order) => (o.ticket?.status === 'recall_required' ? 0 : o.ticket?.status === 'valid' ? 1 : 2);
      list.sort((a, b) => rank(a) - rank(b));
      if (!cancelled) {
        setOrders(list);
        setIsSample(sample);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const offlineAt = orders?.find((o) => o.savedAt)?.savedAt;

  return (
    <HikerShell title="Pesanan" backTo="/pesan">
      <h1 className="t-h1" style={{ margin: '6px 0 4px' }}>Pesanan</h1>
      {offlineAt && <Notice tone="blue" icon={<WifiOff size={15} />} title="Kamu sedang offline" body={`Status terakhir pukul ${formatClockWib(offlineAt)}.`} />}
      {isSample && <p className="t-cap">Belum ada pesanan di ponsel ini. Ini pesanan contoh dari demo.</p>}
      {orders === null && <div className="card t-cap">Memuat pesanan...</div>}
      {orders && orders.length === 0 && (
        <div className="card" style={{ display: 'grid', gap: 10, justifyItems: 'center', textAlign: 'center', padding: 28 }}>
          <p className="t-label">Belum ada pesanan</p>
          <p className="t-cap">Pesanan contoh muncul setelah data MAGMA masuk.</p>
          <Link to="/pesan" className="btn-pill btn-primary"><Plus size={16} /> Pesan pendakian</Link>
        </div>
      )}
      <StaggerGrid style={{ display: 'grid', gap: 12 }}>
        {(orders ?? []).map((o) => (
          <StaggerItem key={o.code}>
            <OrderCard order={o} />
          </StaggerItem>
        ))}
      </StaggerGrid>
    </HikerShell>
  );
}

function OrderCard({ order }: { order: Order }) {
  const t = order.ticket;
  if (!t) {
    return (
      <Link to={`/tiket/${order.code}`} className="order-card" style={{ background: 'var(--kanvas-2)' }}>
        <span className="mono t-cap">{order.code}</span>
        <span className="t-cap">Belum bisa dimuat. Buka e-tiket.</span>
      </Link>
    );
  }

  const recall = t.status === 'recall_required';
  const cancelled = t.status === 'cancel_requested' || t.status === 'superseded';
  const look = recall
    ? { bg: 'var(--oranye-utama)', fg: '#fff', pill: 'Perlu baca ulang', note: 'Batas izin berubah' }
    : cancelled
      ? { bg: 'var(--kanvas-2)', fg: 'var(--gelap)', pill: 'Dibatalkan', note: 'Pembatalan diajukan' }
      : t.is_past
        ? { bg: 'var(--kanvas-2)', fg: 'var(--gelap)', pill: 'Selesai', note: `Sampai ${t.permit_post_name ?? '-'}` }
        : { bg: 'var(--biru-pendamping)', fg: 'var(--gelap)', pill: 'Berlaku', note: `Sampai ${t.permit_post_name ?? '-'}` };

  const body = (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span className="pill pill-white" style={{ fontSize: 11.5, padding: '4px 10px' }}>{look.pill}</span>
        <span style={{ fontSize: 12.5, opacity: 0.85 }}>{formatShortDate(t.climb_date)}</span>
      </div>
      <div style={{ fontSize: 20, fontWeight: 500, marginTop: 6 }}>{t.route_name}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
        <Flag size={13} /> {look.note}
      </div>
    </>
  );

  if (recall) {
    return (
      <div className="order-card" style={{ background: look.bg, color: look.fg }}>
        {body}
        <Link
          to={t.reread_path ?? `/tiket/${order.code}`}
          className="btn-pill"
          style={{ background: '#fff', color: 'var(--tombol)', marginTop: 8, height: 40 }}
        >
          Baca perubahan
        </Link>
      </div>
    );
  }

  return (
    <Link to={`/tiket/${order.code}`} className="order-card" style={{ background: look.bg, color: look.fg }}>
      {body}
    </Link>
  );
}
