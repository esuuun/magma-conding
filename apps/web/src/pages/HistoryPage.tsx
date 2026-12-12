import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { diffWords } from 'diff';
import { formatWib } from '@garis/core';
import { GarisLogo } from '../components/GarisLogo';
import { PageTransition, SPRING_SNAPPY, StaggerGrid, StaggerItem } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';

export function HistoryPage() {
  const { code = 'MAR' } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState<any | null>(null);

  useEffect(() => {
    fetch(`/api/public/volcanoes/${code}/history`).then((r) => r.json()).then(setData);
  }, [code]);

  const versions = data?.versions ?? [];

  return (
    <PageTransition>
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '20px 16px 60px' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
          <GarisLogo variant="light" size={30} />
          <div style={{ display: 'flex', gap: 8 }}>
            <Link to="/status/mar-koto-baru" className="pill pill-white" style={{ textDecoration: 'none' }}>Status jalur</Link>
            <span className="pill pill-dark">Riwayat rekomendasi</span>
          </div>
        </header>

        <h1 className="t-h1" style={{ marginBottom: 14 }}>Riwayat rekomendasi</h1>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
          {[
            ['MAR', 'Gunung Marapi'],
            ['SMR', 'Semeru'],
            ['RIN', 'Rinjani'],
            ['IJE', 'Ijen'],
          ].map(([c, label]) => {
            const active = code === c;
            return (
              <button
                key={c}
                onClick={() => nav(`/riwayat/${c}`)}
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
                    layoutId="history-volcano"
                    transition={SPRING_SNAPPY}
                    style={{ position: 'absolute', inset: 0, borderRadius: 9999, background: 'var(--oranye-utama)' }}
                  />
                )}
                <span style={{ position: 'relative', zIndex: 1 }}>{label}</span>
              </button>
            );
          })}
        </div>

        <StaggerGrid style={{ display: 'grid', gap: 14 }}>
          {versions.map((v: any, idx: number) => {
            const prev = versions[idx + 1];
            const diffs = prev ? diffWords(prev.rec_text, v.rec_text) : null;
            const isLatest = idx === 0;
            return (
              <StaggerItem key={v.id}>
                <div
                  className="card"
                  style={{
                    background: isLatest ? 'var(--oranye-utama)' : 'var(--permukaan)',
                    color: isLatest ? '#fff' : 'var(--gelap)',
                    display: 'grid',
                    gridTemplateColumns: '140px 1fr 160px',
                    gap: 16,
                    alignItems: 'start',
                  }}
                >
                  <div style={{ fontSize: 13, opacity: 0.9 }}>{formatWib(v.issued_at)}</div>
                  <div>
                    <span className={`pill ${isLatest ? 'pill-white' : 'pill-peach'}`} style={{ marginBottom: 8 }}>
                      {v.level_label}
                    </span>
                    <p className="t-body">
                      {diffs
                        ? diffs.map((part, i) => (
                            <span key={i} style={{ textDecoration: part.removed ? 'line-through' : 'none', fontWeight: part.added ? 700 : 400 }}>
                              {part.value}
                            </span>
                          ))
                        : v.rec_text}
                    </p>
                  </div>
                  <div className="mono" style={{ fontSize: 12, textAlign: 'right', opacity: 0.85 }}>{v.notice_number}</div>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerGrid>

        {data?.source_line && <SourceLine text={data.source_line} />}
      </div>
    </PageTransition>
  );
}
