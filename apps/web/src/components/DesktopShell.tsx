import { ReactNode, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { FileText, Home, Route as RouteIcon, Settings, Users } from 'lucide-react';
import { GarisLogo } from './GarisLogo';
import { SPRING_SNAPPY } from './MotionPrimitives';

export function DesktopShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems = [
    { to: '/konsol', icon: Home, label: 'Beranda' },
    { to: '/konsol/jalur/mar-koto-baru', icon: RouteIcon, label: 'Bukti Baca' },
    { to: '/konsol/manifest', icon: Users, label: 'Manifest SAR' },
    { to: '/konsol/audit', icon: FileText, label: 'Catatan Audit' },
  ];

  async function handleLogout() {
    await fetch('/api/manager/logout', { method: 'POST', credentials: 'include' });
    localStorage.removeItem('garis_csrf');
    nav('/konsol/masuk');
  }

  return (
    <div className="desktop-shell">
      <aside className="left-rail no-print">
        <Link to="/konsol" aria-label="GARIS Beranda">
          <GarisLogo variant="icon" size={32} showWordmark={false} />
        </Link>

        <nav className="rail-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.to ||
              (item.to !== '/konsol' && pathname.startsWith(item.to.split('/').slice(0, 3).join('/')));
            return (
              <Link key={item.to} to={item.to} title={item.label} className="rail-btn">
                {active && (
                  <motion.span
                    layoutId="rail-active-indicator"
                    transition={SPRING_SNAPPY}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 9999,
                      background: '#FFFFFF',
                    }}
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
          <button
            type="button"
            className="rail-btn"
            aria-label="Menu & Replay"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <Settings size={18} />
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, x: -8, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -8, scale: 0.95 }}
                transition={SPRING_SNAPPY}
                style={{
                  position: 'absolute',
                  left: 64,
                  bottom: 0,
                  background: 'var(--permukaan)',
                  borderRadius: 18,
                  padding: 10,
                  width: 210,
                  boxShadow: '0 14px 36px rgba(17, 28, 36, 0.16)',
                  display: 'grid',
                  gap: 4,
                  zIndex: 50,
                }}
              >
                <Link to="/konsol/replay" onClick={() => setMenuOpen(false)} style={{ padding: '8px 12px', borderRadius: 10, textDecoration: 'none', color: 'var(--gelap)', fontSize: 13.5, fontWeight: 500 }}>Replay Marapi Jan 2024</Link>
                <Link to="/contoh-booking" onClick={() => setMenuOpen(false)} style={{ padding: '8px 12px', borderRadius: 10, textDecoration: 'none', color: 'var(--gelap)', fontSize: 13.5, fontWeight: 500 }}>Contoh Booking</Link>
                <Link to="/status/mar-koto-baru" onClick={() => setMenuOpen(false)} style={{ padding: '8px 12px', borderRadius: 10, textDecoration: 'none', color: 'var(--gelap)', fontSize: 13.5, fontWeight: 500 }}>Status Publik</Link>
                <Link to="/riwayat/MAR" onClick={() => setMenuOpen(false)} style={{ padding: '8px 12px', borderRadius: 10, textDecoration: 'none', color: 'var(--gelap)', fontSize: 13.5, fontWeight: 500 }}>Riwayat Rekomendasi</Link>
                <button type="button" onClick={handleLogout} style={{ padding: '8px 12px', borderRadius: 10, border: 0, background: 'var(--oranye-pucat)', color: 'var(--peringatan)', textAlign: 'left', cursor: 'pointer', fontSize: 13.5, fontWeight: 600 }}>Keluar</button>
              </motion.div>
            )}
          </AnimatePresence>

          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 9999,
              background: '#fff',
              color: 'var(--gelap)',
              fontWeight: 700,
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            RL
          </div>
        </div>
      </aside>

      <main style={{ padding: '20px 24px 48px', minWidth: 0 }}>{children}</main>

      <nav className="mobile-bottom-nav no-print">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              style={{
                width: 40,
                height: 40,
                borderRadius: 9999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: active ? '#fff' : 'transparent',
                color: active ? 'var(--oranye-utama)' : '#fff',
              }}
            >
              <Icon size={18} />
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
