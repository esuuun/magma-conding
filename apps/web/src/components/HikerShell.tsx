import { ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ArrowLeft, MoreHorizontal, Mountain, Ticket } from 'lucide-react';
import { PageTransition } from './MotionPrimitives';

/**
 * Frame of the hiker app (Figma page "02 · Pendaki"): a phone-width column with a
 * centred title bar on top and the two hiker destinations at the bottom.
 */
export function HikerShell({
  title,
  onBack,
  backTo,
  children,
  footer,
  hideNav = false,
}: {
  title: string;
  /** Back button action. Without it (and without backTo) the button goes to the previous page. */
  onBack?: () => void;
  backTo?: string;
  children: ReactNode;
  /** Sticky area above the bottom nav, e.g. a total and a pay button. */
  footer?: ReactNode;
  hideNav?: boolean;
}) {
  const nav = useNavigate();
  const back = () => {
    if (onBack) return onBack();
    if (backTo) return nav(backTo);
    if (window.history.length > 1) return nav(-1);
    nav('/pesan');
  };

  return (
    <PageTransition>
      <div className="hiker-app">
        <header className="hiker-header">
          <button type="button" className="icon-circle hiker-icon" onClick={back} aria-label="Kembali">
            <ArrowLeft size={18} />
          </button>
          <span className="hiker-title">{title}</span>
          <Link to="/konsol" className="icon-circle hiker-icon" aria-label="Konsol pengelola">
            <MoreHorizontal size={18} />
          </Link>
        </header>
        <main className="hiker-main">{children}</main>
        {(footer || !hideNav) && (
          <div className="hiker-bottom no-print">
            {footer && <div className="hiker-footer">{footer}</div>}
            {!hideNav && (
              <nav className="hiker-nav" aria-label="Menu pendaki">
                <NavLink to="/pesan" className={({ isActive }) => `hiker-nav-item${isActive ? ' active' : ''}`}>
                  <Mountain size={18} />
                  Pesan
                </NavLink>
                <NavLink to="/pesanan" className={({ isActive }) => `hiker-nav-item${isActive ? ' active' : ''}`}>
                  <Ticket size={18} />
                  Pesanan saya
                </NavLink>
              </nav>
            )}
          </div>
        )}
      </div>
    </PageTransition>
  );
}

/** One line of data under the route on a ticket or order card: "Tanggal / Sab, 20 Des". */
export function TicketFact({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 11.5, opacity: 0.8 }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap' }}>{value}</div>
    </div>
  );
}

/** Small icon + text notice, the tinted bars in the Figma states (offline, bukan hari ini, ...). */
export function Notice({
  icon,
  title,
  body,
  tone = 'peach',
}: {
  icon: ReactNode;
  title: string;
  body?: string;
  tone?: 'peach' | 'blue' | 'kanvas';
}) {
  const bg = { peach: 'var(--oranye-pucat)', blue: 'var(--biru-pendamping)', kanvas: 'var(--kanvas-2)' }[tone];
  const iconBg = { peach: 'var(--oranye-muda)', blue: '#fff', kanvas: '#fff' }[tone];
  return (
    <div role="status" style={{ display: 'flex', gap: 12, alignItems: 'flex-start', background: bg, borderRadius: 16, padding: '12px 14px' }}>
      <span
        style={{
          width: 30,
          height: 30,
          borderRadius: 9999,
          background: iconBg,
          color: 'var(--tombol)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {icon}
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{title}</div>
        {body && <div style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.45 }}>{body}</div>}
      </div>
    </div>
  );
}
