import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { diffWords } from 'diff';
import { formatIssued } from '@garis/core';
import { GarisLogo } from '../components/GarisLogo';
import { PageTransition, SPRING_SNAPPY, StaggerGrid, StaggerItem } from '../components/MotionPrimitives';
import { SourceLine } from '../components/SourceLine';
import { fetchJson } from '../lib';

const VOLCANOES = [
  ['MAR', 'Marapi', 'mar-koto-baru'],
  ['SMR', 'Semeru', 'smr-ranu-pani'],
  ['RIN', 'Rinjani', 'rin-sembalun'],
  ['IJE', 'Ijen', 'ije-paltuding'],
];

export function HistoryPage() {
  const { code = 'MAR' } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    setError(null);
    fetchJson(`/api/public/volcanoes/${code}/history`).then(setData).catch((err: Error) => setError(err.message));
  }, [code]);

  const versions: any[] = data?.versions ?? [];
  const routeId = VOLCANOES.find(([c]) => c === code)?.[2] ?? 'mar-koto-baru';

  return (
    <PageTransition>
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '20px 16px 60px' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 28 }}>
          <GarisLogo variant="light" size={30} />
          <Link to={`/status/${routeId}`} className="pill pill-white" style={{ textDecoration: 'none' }}>Status jalur</Link>
        </header>

        <h1 className="t-h1" style={{ marginBottom: 14 }}>Riwayat rekomendasi</h1>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
          {VOLCANOES.map(([c, label]) => {
            const active = code === c;
            return (
              <button
                key={c}
                onClick={() => nav(`/riwayat/${c}`)}
                style={{ position: 'relative', border: 0, cursor: 'pointer', padding: '7px 16px', borderRadius: 9999, fontSize: 13.5, fontWeight: 600, background: 'var(--permukaan)', color: active ? '#fff' : 'var(--gelap)' }}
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

        {!data && <div className="card t-cap">{error ?? 'Memuat riwayat...'}</div>}
        {data && versions.length === 0 && <div className="card t-cap">Belum ada rekomendasi MAGMA yang tersimpan untuk gunung ini.</div>}

        <StaggerGrid style={{ display: 'grid', gap: 14 }}>
          {versions.map((v, idx) => {
            // Compare only live with live and archive with archive
            const prev = versions[idx + 1]?.is_archive === v.is_archive ? versions[idx + 1] : null;
            const diffs = prev ? diffWords(prev.rec_text, v.rec_text) : null;
            const isCurrent = idx === 0 && !v.is_archive;
            return (
              <StaggerItem key={v.id}>
                <div className="card history-row" style={{ background: isCurrent ? 'var(--oranye-utama)' : 'var(--permukaan)', color: isCurrent ? '#fff' : 'var(--gelap)' }}>
                  <div style={{ fontSize: 13, opacity: 0.9 }}>{formatIssued(v.issued_at)}</div>
                  <div style={{ minWidth: 0 }}>
                    <span className={`pill ${isCurrent ? 'pill-white' : 'pill-peach'}`} style={{ marginBottom: 8 }}>{v.level_label}</span>
                    {Boolean(v.is_archive) && <span className="pill pill-dark" style={{ marginLeft: 6, marginBottom: 8 }}>ARSIP · ringkasan</span>}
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
                  <div className="mono history-ref" style={{ fontSize: 12, opacity: 0.85 }}>{v.notice_number}</div>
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
