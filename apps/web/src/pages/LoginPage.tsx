import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Eye, EyeOff } from 'lucide-react';
import { GarisLogo } from '../components/GarisLogo';
import { SPRING_SMOOTH } from '../components/MotionPrimitives';

export function LoginPage() {
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/manager/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? 'Email atau kata sandi salah.');
        return;
      }
      localStorage.setItem('garis_csrf', json.csrfToken ?? '');
      nav('/konsol');
    } catch {
      setError('Terjadi kendala. Coba lagi dalam beberapa saat.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-grid">
      <motion.div
        initial={{ opacity: 0, x: -16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={SPRING_SMOOTH}
        style={{
          background: 'var(--oranye-utama)',
          borderRadius: 28,
          padding: 40,
          color: '#fff',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          minHeight: 420,
        }}
      >
        <GarisLogo variant="white" size={34} />
        <div>
          <h1 className="t-display" style={{ color: '#fff', marginBottom: 14 }}>
            Batas izin pendakian, dari data PVMBG.
          </h1>
          <p className="t-body" style={{ opacity: 0.92 }}>Konsol untuk pengelola kawasan.</p>
        </div>
      </motion.div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_SMOOTH}
          onSubmit={handleSubmit}
          style={{ width: '100%', maxWidth: 360, display: 'grid', gap: 16 }}
        >
          <div>
            <h2 className="t-h1">Masuk</h2>
            <p className="t-cap" style={{ marginTop: 4 }}>Gunakan email kantor pengelola.</p>
          </div>

          <div>
            <label className="t-cap" style={{ display: 'block', marginBottom: 6 }}>Email</label>
            <input className={`input-field ${error ? 'error' : ''}`} type="email" autoComplete="username" placeholder="rina.lestari@bksda.example" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>

          <div>
            <label className="t-cap" style={{ display: 'block', marginBottom: 6 }}>Kata sandi</label>
            <div style={{ position: 'relative' }}>
              <input
                className={`input-field ${error ? 'error' : ''}`}
                type={showPw ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ paddingRight: 42 }}
                required
              />
              <button
                type="button"
                onClick={() => setShowPw((s) => !s)}
                aria-label="Lihat kata sandi"
                style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 0, cursor: 'pointer', color: 'var(--muted)' }}
              >
                {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && <div style={{ color: 'var(--peringatan)', fontSize: 13.5, fontWeight: 500 }}>{error}</div>}

          <button className="btn-pill btn-primary" disabled={loading}>
            {loading ? 'Memeriksa...' : 'Masuk'}
          </button>

          <p className="t-cap" style={{ textAlign: 'center', marginTop: 4 }}>
            Akun contoh untuk penilaian: kata sandi ada di catatan pengumpulan. Sumber data MAGMA Indonesia, PVMBG.
          </p>
        </motion.form>
      </div>
    </div>
  );
}
