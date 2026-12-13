import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowUpRight, Check, Flag, Lock, RefreshCw } from 'lucide-react';
import { COPY, formatWib } from '@garis/core';
import { DesktopShell } from '../components/DesktopShell';
import { PageTransition, SPRING_SNAPPY, StaggerGrid, StaggerItem, TactileCard } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';
import { initials, levelLabel, useManager } from '../lib';

type Filter = 'all' | 'needs_ack' | 'open' | 'closed';

const FILTERS: Array<[Filter, string]> = [
  ['all', 'Semua'],
  ['needs_ack', 'Perlu Bukti Baca'],
  ['open', 'Berjalan'],
  ['closed', 'Ditutup'],
];

function routeState(r: any): 'no_data' | 'needs_ack' | 'closed' | 'override' | 'open' {
  if (!r.version) return 'no_data';
  if (r.needs_ack) return 'needs_ack';
  if (r.ack?.decision === 'close') return 'closed';
  if (r.ack?.decision === 'override') return 'override';
  return 'open';
}

const THEMES = {
  no_data: { bg: 'var(--permukaan)', fg: 'var(--gelap)', pill: 'Menunggu data MAGMA' },
  needs_ack: { bg: 'var(--oranye-utama)', fg: '#fff', pill: 'Perlu Bukti Baca' },
  closed: { bg: 'var(--kanvas-2)', fg: 'var(--gelap)', pill: 'Ditutup' },
  override: { bg: 'var(--peringatan)', fg: '#fff', pill: 'Dibuka lewat batas' },
  open: { bg: 'var(--biru-pendamping)', fg: 'var(--gelap)', pill: 'Berjalan' },
};

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 19) return 'Selamat sore';
  return 'Selamat malam';
}

export function DashboardPage() {
  const nav = useNavigate();
  const manager = useManager();
  const [routes, setRoutes] = useState<any[] | null>(null);
  const [apiCallsToday, setApiCallsToday] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/manager/routes', { credentials: 'include' })
      .then(async (r) => {
        if (r.status === 401) {
          nav('/konsol/masuk');
          return;
        }
        if (!r.ok) throw new Error();
        const d = await r.json();
        setRoutes(d.routes ?? []);
        setApiCallsToday(d.apiCallsToday ?? 0);
      })
      .catch(() => setError(COPY.errors.generic));
  }, [nav]);

  const list = routes ?? [];
  const filtered = list.filter((r) => {
    const state = routeState(r);
    if (filter === 'needs_ack') return state === 'needs_ack';
    if (filter === 'closed') return state === 'closed';
    if (filter === 'open') return state === 'open' || state === 'override';
    return true;
  });

  const lastFetch: string | null = list
    .map((r) => r.volcano?.last_var_at)
    .filter(Boolean)
    .sort()
    .pop() ?? null;
  const fresh = list.length > 0 && list.every((r) => !r.is_stale);
  const waiting = list.filter((r) => routeState(r) === 'needs_ack').length;

  return (
    <DesktopShell manager={manager}>
      <PageTransition>
        <div className="beranda-layout">
          <div style={{ minWidth: 0 }}>
            <h1 className="t-display">{greeting()}{manager ? `, ${manager.name.split(' ')[0]}` : ''}</h1>
            <p className="t-body" style={{ color: 'var(--muted)', marginTop: 6 }}>
              {error ?? (routes === null ? 'Memuat jalur...' : `${waiting} jalur menunggu Bukti Baca.`)}
            </p>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '20px 0' }}>
              {FILTERS.map(([key, label]) => {
                const active = filter === key;
                return (
                  <button
                    key={key}
                    onClick={() => setFilter(key)}
                    style={{ position: 'relative', border: 0, cursor: 'pointer', padding: '7px 16px', borderRadius: 9999, fontSize: 13.5, fontWeight: 600, background: 'var(--permukaan)', color: active ? '#fff' : 'var(--gelap)' }}
                  >
                    {active && (
                      <motion.span
                        layoutId="beranda-filter"
                        transition={SPRING_SNAPPY}
                        style={{ position: 'absolute', inset: 0, borderRadius: 9999, background: 'var(--gelap)' }}
                      />
                    )}
                    <span style={{ position: 'relative', zIndex: 1 }}>{label}</span>
                  </button>
                );
              })}
            </div>

            {routes !== null && filtered.length === 0 && <div className="card t-cap">Tidak ada jalur untuk filter ini.</div>}

            <StaggerGrid className="bento-grid-2">
              {filtered.map((r) => {
                const th = THEMES[routeState(r)];
                const light = th.fg === '#fff';
                return (
                  <StaggerItem key={r.id}>
                    <TactileCard
                      onClick={() => nav(`/konsol/jalur/${r.id}`)}
                      style={{ background: th.bg, color: th.fg, borderRadius: 24, padding: 22, cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 196 }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className={`pill ${light ? 'pill-white' : 'pill-dark'}`}>{th.pill}</span>
                        <span className="icon-circle" style={{ width: 36, height: 36, background: light ? '#fff' : 'var(--gelap)', color: light ? 'var(--oranye-utama)' : '#fff' }}>
                          <ArrowUpRight size={16} />
                        </span>
                      </div>

                      <div style={{ margin: '18px 0 12px' }}>
                        <div style={{ fontSize: 13, opacity: 0.85 }}>{r.volcano?.name} · {levelLabel(r.volcano?.level)}</div>
                        <div className="t-h2" style={{ marginTop: 4 }}>{r.name}</div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12.5, opacity: 0.9 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <Flag size={13} /> {r.limit_post_name ? `Sampai ${r.limit_post_name}` : 'Belum ada batas'}
                        </span>
                        <span>{r.today_climbers} pendaki hari ini</span>
                      </div>
                    </TactileCard>
                  </StaggerItem>
                );
              })}
            </StaggerGrid>

            <SourceLine text={COPY.sourceLine(lastFetch ? `Diperbarui ${formatWib(lastFetch)}` : 'Data belum tersedia')} />
          </div>

          <aside style={{ background: 'var(--kanvas-2)', borderRadius: 24, padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: 58, height: 58, borderRadius: 9999, background: 'var(--oranye-muda)', margin: '0 auto 8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 16 }}>
                {initials(manager?.name)}
              </div>
              <div className="t-label">{manager?.name}</div>
              <div className="t-cap">{manager?.role}</div>
            </div>

            <div className="card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="t-cap">Data MAGMA</span>
                <span className={`pill ${fresh ? 'pill-blue' : 'pill-peach'}`} style={{ fontSize: 11 }}>
                  {fresh ? 'Terkini' : 'Belum terkini'}
                </span>
              </div>
              <div className="t-label" style={{ margin: '8px 0 10px' }}>{lastFetch ? formatWib(lastFetch) : 'Belum pernah terhubung'}</div>
              <div className="t-cap" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Permintaan API hari ini</span>
                <strong>{apiCallsToday} / 5.000</strong>
              </div>
            </div>

            <div className="card" style={{ padding: 16, display: 'grid', gap: 10 }}>
              <div className="t-label">Pengaman</div>
              {[
                [RefreshCw, 'var(--oranye-pucat)', 'Rekomendasi dicek berkala'],
                [Check, 'var(--biru-pendamping)', 'Token MAGMA terenkripsi'],
                [Lock, 'var(--kanvas-2)', 'Catatan audit tidak bisa diubah'],
              ].map(([Icon, bg, text]: any) => (
                <div key={text} style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13 }}>
                  <span className="icon-circle" style={{ width: 30, height: 30, background: bg }}><Icon size={14} /></span>
                  <span>{text}</span>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </PageTransition>
    </DesktopShell>
  );
}
