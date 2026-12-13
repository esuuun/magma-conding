import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, Maximize2, X } from 'lucide-react';
import { COPY, formatWib } from '@garis/core';
import { SPRING_SNAPPY } from './MotionPrimitives';

export function CctvCard({
  cctv,
}: {
  cctv: { station?: string; sensor?: string; url?: string; captured_at?: string | null } | null;
}) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false); // the camera host may be unreachable from the viewer

  const ageHours = cctv?.captured_at
    ? Math.floor((Date.now() - Date.parse(cctv.captured_at)) / 3600000)
    : 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const ageLabel =
    ageHours >= 48
      ? `${Math.floor(ageHours / 24)} hari lalu`
      : ageHours >= 1
        ? `${ageHours} jam lalu`
        : null;

  return (
    <>
      <motion.div
        whileHover={cctv?.url ? { y: -3, boxShadow: '0 14px 30px rgba(17,28,36,0.18)' } : undefined}
        whileTap={cctv?.url ? { scale: 0.985 } : undefined}
        transition={SPRING_SNAPPY}
        onClick={() => cctv?.url && setOpen(true)}
        role={cctv?.url ? 'button' : undefined}
        tabIndex={cctv?.url ? 0 : undefined}
        onKeyDown={(e) => cctv?.url && e.key === 'Enter' && setOpen(true)}
        style={{
          background: '#1E2B36',
          color: '#fff',
          borderRadius: 22,
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          minHeight: 168,
          position: 'relative',
          overflow: 'hidden',
          cursor: cctv?.url ? 'pointer' : 'default',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 2, gap: 6 }}>
          <span className="pill pill-white" style={{ fontSize: 12 }}>
            <Camera size={13} /> CCTV kawah
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {ageLabel && (
              <span className="pill pill-orange" style={{ fontSize: 11 }}>{ageLabel}</span>
            )}
            {cctv?.url && (
              <span
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 9999,
                  background: 'rgba(17,28,36,0.55)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Maximize2 size={13} />
              </span>
            )}
          </div>
        </div>

        {cctv?.url && !broken ? (
          <motion.img
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.7 }}
            transition={{ duration: 0.4 }}
            src={cctv.url}
            onError={() => setBroken(true)}
            alt={`CCTV ${cctv.station ?? 'Kawah'}`}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <svg viewBox="0 0 220 110" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.35 }} preserveAspectRatio="xMidYMax slice">
            <motion.g
              animate={{ y: [0, -4, 0], opacity: [0.55, 0.85, 0.55] }}
              transition={{ repeat: Infinity, duration: 4, ease: 'easeInOut' }}
              fill="#FAF4F0"
            >
              <circle cx="106" cy="34" r="10" />
              <circle cx="118" cy="24" r="13" />
              <circle cx="110" cy="14" r="9" />
            </motion.g>
            <path d="M20 110 L92 48 L128 48 L200 110 Z" fill="#111C24" />
          </svg>
        )}

        <div style={{ zIndex: 2, fontSize: 12.5, color: 'rgba(255,255,255,0.92)', marginTop: 'auto' }}>
          {broken
            ? 'Gambar CCTV tidak bisa dimuat dari MAGMA.'
            : cctv?.captured_at
              ? `MAGMA · ${formatWib(cctv.captured_at)}`
              : COPY.cctv.empty}
        </div>
      </motion.div>

      <AnimatePresence>
        {open && cctv?.url && !broken && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(17, 28, 36, 0.72)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
              zIndex: 70,
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={SPRING_SNAPPY}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: 'var(--permukaan)',
                borderRadius: 24,
                padding: 20,
                maxWidth: 780,
                width: '100%',
                boxShadow: '0 24px 60px rgba(17,28,36,0.4)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div>
                  <div className="t-label">CCTV Kawah · {cctv.station || 'Stasiun Pengamatan'} ({cctv.sensor || 'CCTV'})</div>
                  <div className="t-cap">
                    {cctv.captured_at ? `Diambil ${formatWib(cctv.captured_at)}` : ''} {ageLabel ? `· ${ageLabel}` : ''}
                  </div>
                </div>
                <button type="button" className="icon-circle" style={{ background: 'var(--kanvas)' }} onClick={() => setOpen(false)} aria-label="Tutup">
                  <X size={18} />
                </button>
              </div>

              <img
                src={cctv.url}
                alt={`CCTV ${cctv.station ?? 'Kawah'}`}
                style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: 16, background: '#111C24' }}
              />

              <div className="t-cap" style={{ marginTop: 10 }}>
                {COPY.sourceLine(cctv.captured_at ? `Diambil ${formatWib(cctv.captured_at)}` : 'Waktu tidak tersedia')}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
