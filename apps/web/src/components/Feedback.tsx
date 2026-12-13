import { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Lock, RefreshCw } from 'lucide-react';

export function Banner({
  tone,
  title,
  subtitle,
  action,
  icon,
}: {
  tone: 'peach' | 'dark' | 'blue';
  title: string;
  subtitle?: string;
  action?: ReactNode;
  /** Overrides the tone's default icon. */
  icon?: ReactNode;
}) {
  const styles = {
    peach: { bg: 'var(--oranye-pucat)', fg: 'var(--gelap)', iconBg: 'var(--oranye-utama)', iconFg: '#fff' },
    dark: { bg: 'var(--gelap)', fg: '#fff', iconBg: 'var(--oranye-utama)', iconFg: '#fff' },
    blue: { bg: 'var(--biru-pendamping)', fg: 'var(--gelap)', iconBg: 'var(--navy)', iconFg: '#fff' },
  }[tone];

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        background: styles.bg,
        color: styles.fg,
        borderRadius: 14,
        padding: '12px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        marginBottom: 14,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: 9999,
            background: styles.iconBg,
            color: styles.iconFg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {icon ?? (tone === 'peach' ? <Lock size={16} /> : <RefreshCw size={16} />)}
        </div>
        <div>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{title}</div>
          {subtitle && <div style={{ fontSize: 13, opacity: 0.85 }}>{subtitle}</div>}
        </div>
      </div>
      {action}
    </motion.div>
  );
}

export function Dialog({
  open,
  title,
  body,
  primaryLabel,
  secondaryLabel = 'Kembali',
  onPrimary,
  onClose,
  danger = false,
}: {
  open: boolean;
  title: string;
  body: string;
  primaryLabel: string;
  secondaryLabel?: string;
  onPrimary: () => void;
  onClose: () => void;
  danger?: boolean;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(17,28,36,0.48)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 50,
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            style={{
              background: '#fff',
              borderRadius: 24,
              padding: 24,
              maxWidth: 400,
              width: '100%',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 9999,
                background: 'var(--oranye-pucat)',
                color: 'var(--oranye-utama)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
              }}
            >
              <AlertTriangle size={22} />
            </div>
            <h3 className="t-h2" style={{ marginBottom: 8 }}>{title}</h3>
            <p className="t-body" style={{ color: 'var(--muted)', marginBottom: 20 }}>{body}</p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn-pill btn-kanvas" style={{ flex: 1 }} onClick={onClose}>
                {secondaryLabel}
              </button>
              <button
                className={`btn-pill ${danger ? 'btn-peringatan' : 'btn-primary'}`}
                style={{ flex: 1 }}
                onClick={onPrimary}
              >
                {primaryLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Snackbar({
  message,
  actionLabel,
  onAction,
}: {
  message: string | null;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          className="snackbar"
          role="status"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          style={{
            position: 'fixed',
            bottom: 20,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'var(--gelap)',
            color: '#fff',
            padding: '10px 18px',
            borderRadius: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            fontSize: 13.5,
            zIndex: 60,
          }}
        >
          <span>{message}</span>
          {actionLabel && onAction && (
            <button
              onClick={onAction}
              style={{ background: 'none', border: 0, color: '#F5D3C4', fontWeight: 700, cursor: 'pointer' }}
            >
              {actionLabel}
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
