import { ReactNode, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { FileText, Home, Menu, Route as RouteIcon, Settings, Users } from 'lucide-react';
import { initials, Manager } from '../lib';
import { GarisLogo } from './GarisLogo';
import { SPRING_SNAPPY } from './MotionPrimitives';

const NAV_ITEMS = [
  { to: '/konsol', icon: Home, label: 'Beranda' },
  { to: '/konsol/jalur/mar-koto-baru', icon: RouteIcon, label: 'Bukti Baca' },
  { to: '/konsol/manifest', icon: Users, label: 'Manifest SAR' },
  { to: '/konsol/audit', icon: FileText, label: 'Catatan Audit' },
];

const MENU_LINKS = [
  { to: '/konsol/replay', label: 'Replay Marapi Jan 2024' },
  { to: '/contoh-booking', label: 'Contoh Booking' },
  { to: '/status/mar-koto-baru', label: 'Status Publik' },
  { to: '/riwayat/MAR', label: 'Riwayat Rekomendasi' },
];

function isActive(pathname: string, to: string) {
  if (to === '/konsol') return pathname === to;
  return pathname.startsWith(to.split('/').slice(0, 3).join('/'));
}

export function DesktopShell({ children, manager }: { children: ReactNode; manager?: Manager | null }) {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [pathname]);

  async function handleLogout() {
    await fetch('/api/manager/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    localStorage.removeItem('garis_csrf');
    nav('/konsol/masuk');
  }

  const menu = (
    <>
      {MENU_LINKS.map((link) => (
        <Link key={link.to} to={link.to} className="menu-item">{link.label}</Link>
      ))}
      <button type="button" className="menu-item danger" onClick={handleLogout}>Keluar</button>
    </>
  );

  return (
    <div className="desktop-shell">
      <aside className="left-rail no-print">
        <Link to="/konsol" aria-label="GARIS Beranda">
          <GarisLogo variant="icon" size={32} showWordmark={false} />
        </Link>

        <nav className="rail-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.to);
            return (
              <Link key={item.to} to={item.to} title={item.label} aria-label={item.label} className="rail-btn">
                {active && (
                  <motion.span
                    layoutId="rail-active-indicator"
                    transition={SPRING_SNAPPY}
                    style={{ position: 'absolute', inset: 0, borderRadius: 9999, background: '#FFFFFF' }}
                  />
                )}
                <span style={{ position: 'relative', zIndex: 1, color: active ? 'var(--oranye-utama)' : '#FFFFFF', display: 'flex' }}>
                  <Icon size={19} />
                </span>
              </Link>
            );
          })}
        </nav>

        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center', position: 'relative' }}>
          <button type="button" className="rail-btn" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
            <Settings size={18} />
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, x: -8, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -8, scale: 0.95 }}
                transition={SPRING_SNAPPY}
                style={{ position: 'absolute', left: 64, bottom: 0, background: 'var(--permukaan)', borderRadius: 18, padding: 10, width: 230, boxShadow: '0 14px 36px rgba(17, 28, 36, 0.16)', display: 'grid', gap: 4, zIndex: 50 }}
              >
                {menu}
              </motion.div>
            )}
          </AnimatePresence>

          <div
            title={manager?.name}
            style={{ width: 40, height: 40, borderRadius: 9999, background: '#fff', color: 'var(--gelap)', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            {initials(manager?.name)}
          </div>
        </div>
      </aside>

      <main style={{ padding: '20px 24px 48px', minWidth: 0 }}>{children}</main>

      {menuOpen && <div className="more-sheet no-print">{menu}</div>}

      <nav className="mobile-bottom-nav no-print">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(pathname, item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-label={item.label}
              style={{ width: 44, height: 44, borderRadius: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: active ? '#fff' : 'transparent', color: active ? 'var(--oranye-utama)' : '#fff' }}
            >
              <Icon size={18} />
            </Link>
          );
        })}
        <button
          type="button"
          aria-label="Menu lainnya"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
          style={{ width: 44, height: 44, borderRadius: 9999, border: 0, background: menuOpen ? 'rgba(17,28,36,0.22)' : 'transparent', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
        >
          <Menu size={18} />
        </button>
      </nav>
    </div>
  );
}
