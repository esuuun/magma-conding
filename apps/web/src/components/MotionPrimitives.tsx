import { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export const SPRING_SNAPPY = { type: 'spring' as const, stiffness: 360, damping: 26, mass: 0.85 };
export const SPRING_SMOOTH = { type: 'spring' as const, stiffness: 280, damping: 26, mass: 0.9 };
export const SPRING_GENTLE = { type: 'spring' as const, stiffness: 200, damping: 24 };

export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10 }}
      transition={SPRING_SMOOTH}
    >
      {children}
    </motion.div>
  );
}

export function StaggerGrid({
  children,
  style,
  className,
}: {
  children: ReactNode;
  style?: React.CSSProperties;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
      }}
      style={style}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  style,
}: {
  children: ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 24, scale: 0.96 },
        visible: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 300, damping: 24 } },
      }}
      style={style}
    >
      {children}
    </motion.div>
  );
}

export function TactileCard({
  children,
  onClick,
  style,
}: {
  children: ReactNode;
  onClick?: () => void;
  style?: React.CSSProperties;
}) {
  return (
    <motion.div
      onClick={onClick}
      whileHover={{ y: -6, scale: 1.015, boxShadow: '0 18px 36px rgba(17, 28, 36, 0.12)' }}
      whileTap={{ scale: 0.97 }}
      transition={SPRING_SNAPPY}
      style={style}
    >
      {children}
    </motion.div>
  );
}

export function ExpandablePanel({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={SPRING_SMOOTH}
          style={{ overflow: 'hidden' }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function CoachmarkPopover({
  step,
  total,
  title,
  body,
  onNext,
  onSkip,
}: {
  step: number;
  total: number;
  title: string;
  body: string;
  onNext: () => void;
  onSkip: () => void;
}) {
  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onSkip}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(17, 28, 36, 0.52)',
          zIndex: 52,
        }}
      />
      <motion.div
        key={step}
        className="coachmark"
        initial={{ opacity: 0, y: 14, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.95 }}
        transition={SPRING_SNAPPY}
        style={{
          position: 'fixed',
          bottom: 24,
          right: 24,
          zIndex: 65,
          background: 'var(--gelap)',
          color: '#fff',
          borderRadius: 20,
          padding: 20,
          maxWidth: 330,
          boxShadow: '0 20px 48px rgba(17, 28, 36, 0.42)',
        }}
      >
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)', marginBottom: 4 }}>
          {step} dari {total}
        </div>
        <div className="t-label" style={{ marginBottom: 6 }}>{title}</div>
        <p style={{ fontSize: 13.5, opacity: 0.9, marginBottom: 16, lineHeight: 1.5 }}>{body}</p>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            type="button"
            onClick={onSkip}
            style={{ background: 'none', border: 0, color: 'rgba(255,255,255,0.72)', cursor: 'pointer', fontSize: 13.5, fontWeight: 500 }}
          >
            Lewati
          </button>
          <button
            type="button"
            onClick={onNext}
            className="btn-pill"
            style={{ height: 36, padding: '0 18px', background: 'var(--oranye-utama)', color: '#fff', fontSize: 13.5 }}
          >
            {step === total ? 'Mengerti' : 'Lanjut'}
          </button>
        </div>
      </motion.div>
    </>
  );
}
