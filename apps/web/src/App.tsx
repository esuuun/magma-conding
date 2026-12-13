import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { ArchiveBanner } from './components/ArchiveBanner';
import { AuditPage } from './pages/AuditPage';
import { DashboardPage } from './pages/DashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { LoginPage } from './pages/LoginPage';
import { MyOrdersPage } from './pages/MyOrdersPage';
import { ManifestPage } from './pages/ManifestPage';
import { PosterPage } from './pages/PosterPage';
import { PublicStatusPage } from './pages/PublicStatusPage';
import { ReplayPage } from './pages/ReplayPage';
import { RereadPage } from './pages/RereadPage';
import { RouteDetailPage } from './pages/RouteDetailPage';
import { SampleBookingPage } from './pages/SampleBookingPage';
import { TicketPage } from './pages/TicketPage';
import { WidgetFramePage } from './pages/WidgetFramePage';

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<Navigate to="/konsol" replace />} />
        <Route path="/konsol/masuk" element={<LoginPage />} />
        <Route path="/konsol" element={<DashboardPage />} />
        <Route path="/konsol/jalur/:id" element={<RouteDetailPage />} />
        <Route path="/konsol/manifest" element={<ManifestPage />} />
        <Route path="/konsol/audit" element={<AuditPage />} />
        <Route path="/konsol/replay" element={<ReplayPage />} />
        <Route path="/contoh-booking" element={<SampleBookingPage />} />
        <Route path="/pesan" element={<SampleBookingPage />} />
        <Route path="/pesanan" element={<MyOrdersPage />} />
        <Route path="/widget/:route" element={<WidgetFramePage />} />
        <Route path="/tiket/:kode" element={<TicketPage />} />
        <Route path="/poster/:route" element={<PosterPage />} />
        <Route path="/status/:route" element={<PublicStatusPage />} />
        <Route path="/baca-ulang/:token" element={<RereadPage />} />
        <Route path="/riwayat/:code" element={<HistoryPage />} />
        <Route path="*" element={<Navigate to="/konsol" replace />} />
      </Routes>
    </AnimatePresence>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ArchiveBanner />
        <AnimatedRoutes />
      </BrowserRouter>
    </MotionConfig>
  );
}
