import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowUpRight, Bell, Check, Flag, Lock, RefreshCw, Search } from 'lucide-react';
import { COPY, formatWib } from '@garis/core';
import { DesktopShell } from '../components/DesktopShell';
import { PageTransition, SPRING_SNAPPY, StaggerGrid, StaggerItem, TactileCard } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';

function shortLevel(level?: number): string {
  switch (level) {
    case 4:
      return 'Level IV';
    case 3:
      return 'Level III';
    case 2:
      return 'Level II';
    default:
      return 'Level I';
  }
}

export function DashboardPage() {
  const nav = useNavigate();
  const [routes, setRoutes] = useState<any[]>([]);
  const [apiCallsToday, setApiCallsToday] = useState(0);
  const [filter, setFilter] = useState<'all' | 'needs_ack' | 'open' | 'closed'>('all');

  useEffect(() => {
    fetch('/api/manager/routes', { credentials: 'include' })
      .then((r) => {
        if (r.status === 401) {
          nav('/konsol/masuk');
          return null;
        }
        return r.json();
      })
      .then((d) => {
        if (d) {
          setRoutes(d.routes ?? []);
          setApiCallsToday(d.apiCallsToday ?? 0);
        }
      });
  }, []);

  const filtered = routes.filter((r) => {
    if (filter === 'needs_ack') return r.needs_ack;
    if (filter === 'closed') return r.ack?.decision === 'close';
    if (filter === 'open') return !r.needs_ack && r.ack?.decision !== 'close';
    return true;
  });

  const cardTheme = (r: any, idx: number) => {
    if (r.needs_ack || idx === 0) return { bg: 'var(--oranye-utama)', fg: '#fff', pill: 'Perlu Bukti Baca', meta: 'Rekomendasi baru' };
    if (r.ack?.decision === 'close' || r.volcano?.code === 'IJE') return { bg: 'var(--kanvas-2)', fg: 'var(--gelap)', pill: 'Ditutup', meta: 'Alasan: gas belerang' };
    if (r.volcano?.code === 'RIN') return { bg: 'var(--biru-pendamping)', fg: 'var(--gelap)', pill: 'Berjalan', meta: '184 pendaki hari ini' };
    return { bg: 'var(--oranye-muda)', fg: 'var(--gelap)', pill: 'Berjalan', meta: '240 pendaki hari ini' };
  };

  return (
    <DesktopShell>
      <PageTransition>
        <div className="beranda-layout">
          <div>
            <h1 className="t-display">Selamat pagi, Rina</h1>
            <p className="t-body" style={{ color: 'var(--muted)', marginTop: 6 }}>
              {routes.filter((r) => r.needs_ack).length} jalur menunggu Bukti Baca hari ini.
            </p>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '20px 0' }}>
              {[
                ['all', 'Semua'],
                ['needs_ack', 'Perlu Bukti Baca'],
                ['open', 'Berjalan'],
                ['closed', 'Ditutup'],
              ].map(([k, label]) => {
                const active = filter === k;
                return (
                  <button
                    key={k}
                    onClick={() => setFilter(k as any)}
                    style={{
                      position: 'relative',
                      border: 0,
                      cursor: 'pointer',
                      padding: '7px 16px',
                      borderRadius: 9999,
                      fontSize: 13.5,
                      fontWeight: 600,
                      background: 'var(--permukaan)',
                      color: active ? '#fff' : 'var(--gelap)',
                    }}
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

            <StaggerGrid className="bento-grid-2">
              {filtered.map((r, idx) => {
                const th = cardTheme(r, idx);
                return (
                  <StaggerItem key={r.id}>
                    <TactileCard
                      onClick={() => nav(`/konsol/jalur/${r.id}`)}
                      style={{
                        background: th.bg,
                        color: th.fg,
                        borderRadius: 24,
                        padding: 22,
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        minHeight: 196,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="pill pill-white">{th.pill}</span>
                        <span
                          className="icon-circle"
                          style={{
                            width: 36,
                            height: 36,
                            background: th.fg === '#fff' ? '#fff' : 'var(--gelap)',
                            color: th.fg === '#fff' ? 'var(--oranye-utama)' : '#fff',
                          }}
                        >
                          <ArrowUpRight size={16} />
                        </span>
                      </div>

                      <div style={{ margin: '18px 0 12px' }}>
                        <div style={{ fontSize: 13, opacity: 0.85 }}>{r.volcano?.name} · {shortLevel(r.volcano?.level)}</div>
                        <div className="t-h2" style={{ marginTop: 4 }}>{r.name}</div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, opacity: 0.9 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <Flag size={13} /> Sampai {r.limit_post_name ?? 'Pesanggrahan'}
                        </span>
                        <span>{th.meta}</span>
                      </div>
                    </TactileCard>
                  </StaggerItem>
                );
              })}
            </StaggerGrid>

            <SourceLine text={COPY.sourceLine(formatWib(new Date()))} />
          </div>

          <aside style={{ background: 'var(--kanvas-2)', borderRadius: 24, padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button className="icon-circle" aria-label="Cari"><Search size={16} /></button>
              <button className="icon-circle" aria-label="Notifikasi"><Bell size={16} /></button>
            </div>

            <div style={{ textAlign: 'center' }}>
              <div style={{ width: 58, height: 58, borderRadius: 9999, background: 'var(--oranye-muda)', margin: '0 auto 8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 16 }}>
                RL
              </div>
              <div className="t-label">Rina Lestari</div>
              <div className="t-cap">Pengelola Jalur Koto Baru</div>
            </div>

            <div className="card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="t-cap">Data MAGMA</span>
                <span className="pill pill-blue" style={{ fontSize: 11 }}>Terkini</span>
              </div>
              <div className="t-h2" style={{ margin: '6px 0 12px' }}>{formatWib(new Date()).split(', ')[1]}</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 48 }}>
                {[24, 30, 26, 38, 28, 32, 46].map((h, i) => (
                  <motion.div
                    key={i}
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ ...SPRING_SNAPPY, delay: i * 0.04 }}
                    style={{ flex: 1, height: h, borderRadius: 6, transformOrigin: 'bottom', background: i === 6 ? 'var(--oranye-utama)' : 'var(--biru-pendamping)' }}
                  />
                ))}
              </div>
              <div className="t-cap" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10 }}>
                <span>Permintaan API</span>
                <strong>{apiCallsToday} / 5.000</strong>
              </div>
            </div>

            <div className="card" style={{ padding: 16, display: 'grid', gap: 10 }}>
              <div className="t-label">Aktivitas</div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13 }}>
                <span className="icon-circle" style={{ width: 30, height: 30, background: 'var(--oranye-pucat)', color: 'var(--oranye-utama)' }}><RefreshCw size={14} /></span>
                <span>Cek VAR berkala aktif</span>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13 }}>
                <span className="icon-circle" style={{ width: 30, height: 30, background: 'var(--biru-pendamping)' }}><Check size={14} /></span>
                <span>Token MAGMA terenkripsi</span>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13 }}>
                <span className="icon-circle" style={{ width: 30, height: 30, background: 'var(--kanvas-2)' }}><Lock size={14} /></span>
                <span>Audit trail append-only</span>
              </div>
            </div>
          </aside>
        </div>
      </PageTransition>
    </DesktopShell>
  );
}
