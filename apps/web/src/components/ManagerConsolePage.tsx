import { useEffect, useState } from 'react';
import { VolcanoAssessment } from '../types';

export function ManagerConsolePage({
  assessment,
  onRefresh,
}: {
  assessment: VolcanoAssessment;
  onRefresh: () => void;
}) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('garis_mgr_token'));
  const [username, setUsername] = useState('bksda_marapi');
  const [password, setPassword] = useState('CondingGaris2026!');
  const [loginError, setLoginError] = useState<string | null>(null);

  const trail = assessment.heroTrail;
  const safeOrder = trail?.recommendedSafePosOrder ?? 0;
  const [selectedPosOrder, setSelectedPosOrder] = useState<number>(safeOrder);
  const [reason, setReason] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [auditInfo, setAuditInfo] = useState<{ valid: boolean; count: number; entries: any[] } | null>(null);
  const [manifest, setManifest] = useState<{ bookings: any[]; webhooks: any[] }>({ bookings: [], webhooks: [] });
  const [replayResult, setReplayResult] = useState<any | null>(null);

  const chosenCp = trail?.checkpoints.find((c) => c.order === selectedPosOrder);
  const isOverrideRedZone = Boolean(chosenCp && chosenCp.riskTier === 'danger');

  async function loadGovernanceData() {
    const code = assessment.volcano.code;
    const [aRes, mRes] = await Promise.all([
      fetch(`/api/governance/audit-chain/${code}`),
      fetch(`/api/governance/manifest/${code}`),
    ]);
    if (aRes.ok) setAuditInfo(await aRes.json());
    if (mRes.ok) setManifest(await mRes.json());
  }

  useEffect(() => {
    loadGovernanceData();
  }, [assessment.volcano.code]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const json = await res.json();
    if (!res.ok) {
      setLoginError(json.error ?? 'Login gagal');
      return;
    }
    localStorage.setItem('garis_mgr_token', json.token);
    setToken(json.token);
  }

  async function handleSignBuktiBaca(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const res = await fetch('/api/governance/bukti-baca', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        volcanoCode: assessment.volcano.code,
        varNoticenumber: assessment.latestVar?.noticenumber ?? 'LATEST',
        varDate: assessment.latestVar?.tanggal ?? new Date().toISOString().slice(0, 10),
        varRecommendationVerbatim: assessment.latestVar?.rekomendasi ?? '-',
        decision: selectedPosOrder === 0 ? 'CLOSED' : selectedPosOrder === 5 ? 'OPEN_ALL' : 'OPEN_UNTIL_POS',
        maxAllowedPosOrder: selectedPosOrder,
        maxAllowedPosName: chosenCp ? `Pos ${chosenCp.order}: ${chosenCp.name}` : 'Tutup Total',
        isOverrideRedZone,
        reason: reason || 'Mengikuti batas aman rekomendasi PVMBG',
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setStatusMsg(`Gagal: ${json.error}`);
      return;
    }
    setStatusMsg('Bukti Baca tersimpan & terikat SHA-256 hash chain!');
    setReason('');
    await loadGovernanceData();
    onRefresh();
  }

  async function handleReplayMarapi() {
    setStatusMsg(null);
    const res = await fetch('/api/governance/recall/replay-marapi', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    if (res.ok) {
      setReplayResult(json);
      await loadGovernanceData();
    } else {
      setStatusMsg(`Gagal replay: ${json.error}`);
    }
  }

  if (!token) {
    return (
      <div className="card" style={{ maxWidth: 460, margin: '20px auto' }}>
        <h2>Login Konsol Pengelola</h2>
        <p style={{ fontSize: 13, color: 'var(--soft)' }}>
          Demo Juri: <code>bksda_marapi</code> / <code>CondingGaris2026!</code>
        </p>
        <form onSubmit={handleLogin} style={{ display: 'grid', gap: 10 }}>
          <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" />
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
          {loginError && <div className="alert-red">{loginError}</div>}
          <button className="btn primary">Masuk Konsol</button>
        </form>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Konsol Pengelola: {assessment.volcano.name}</h2>
        <button className="btn outline" onClick={() => { localStorage.removeItem('garis_mgr_token'); setToken(null); }}>Keluar</button>
      </div>

      {trail && (
        <div className="card">
          <h3>Asesmen 2-Lapis Tiap Pos (Official MAGMA + Referensi VAR)</h3>
          <table>
            <thead>
              <tr><th>Pos</th><th>KRB Resmi</th><th>Longsor / Lahar</th><th>Jarak Kawah (Ilustrasi)</th><th>Tier</th></tr>
            </thead>
            <tbody>
              {trail.checkpoints.map((cp) => (
                <tr key={cp.order}>
                  <td><strong>Pos {cp.order}: {cp.name}</strong></td>
                  <td>KRB {cp.officialLayer.krbLevel ?? '-'}</td>
                  <td>{cp.officialLayer.groundMovementLevel ?? '-'} {cp.officialLayer.laharAdvisory ? '· Lahar' : ''}</td>
                  <td>{cp.referenceLayer.distanceToCraterKm} km</td>
                  <td><span className={`badge ${cp.riskTier}`}>{cp.riskTier.toUpperCase()}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <h3>Tanda Tangan Bukti Baca &amp; Dynamic Pos Cutoff</h3>
          <form onSubmit={handleSignBuktiBaca} style={{ display: 'grid', gap: 10 }}>
            <label style={{ fontSize: 13 }}>Tetapkan Batas Pos Maksimal (Saran aman otomatis: Pos {safeOrder})</label>
            <select value={selectedPosOrder} onChange={(e) => setSelectedPosOrder(Number(e.target.value))}>
              <option value={0}>0 — Tutup Total Jalur</option>
              {trail?.checkpoints.map((c) => (
                <option key={c.order} value={c.order}>
                  Pos {c.order}: {c.name} ({c.riskTier.toUpperCase()})
                </option>
              ))}
            </select>
            {isOverrideRedZone && (
              <div className="alert-red" style={{ marginBottom: 0 }}>
                <strong>Soft-Block Zona Merah:</strong> Anda memilih pos di zona bahaya! Wajib isi alasan tertulis (min. 15 karakter) yang akan tampil ke publik.
              </div>
            )}
            <textarea rows={3} placeholder="Alasan / catatan operasional pengelola..." value={reason} onChange={(e) => setReason(e.target.value)} />
            {statusMsg && <div className="alert-warn" style={{ marginBottom: 0 }}>{statusMsg}</div>}
            <button className="btn primary">Tandatangani Bukti Baca (SHA-256)</button>
          </form>
          {auditInfo && (
            <div style={{ marginTop: 12, fontSize: 12.5 }}>
              Audit Chain: <span className={`badge ${auditInfo.valid ? 'safe' : 'danger'}`}>{auditInfo.valid ? 'TERVERIFIKASI UTUH' : 'RUSAK'}</span> ({auditInfo.count} catatan)
            </div>
          )}
        </div>

        <div className="card">
          <h3>Recall &amp; Manifest SAR (Demo Replay Marapi Jan 2024)</h3>
          <p style={{ fontSize: 13, color: 'var(--soft)' }}>
            Uji skenario nyata saat rekomendasi Marapi naik dari <b>3 km → 4,5 km</b> pada Jan 2024 dari arsip <code>var/filter</code>.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <button className="btn primary" onClick={handleReplayMarapi}>Replay Arsip Marapi Jan 2024</button>
            <a className="btn outline" href={`/api/governance/manifest/${assessment.volcano.code}/export.csv`} style={{ textDecoration: 'none' }}>
              Ekspor Manifest SAR (.CSV)
            </a>
          </div>
          {replayResult && (
            <div className="alert-warn" style={{ fontSize: 12.5 }}>
              <strong>Recall Terpicu!</strong> {replayResult.affectedCount} booking terdampak berubah ke <code>RECALL_REQUIRED</code>.<br />
              Webhook HMAC-SHA256: <code style={{ wordBreak: 'break-all' }}>{replayResult.webhookSignature.slice(0, 32)}...</code>
            </div>
          )}
          <div style={{ maxHeight: 200, overflowY: 'auto' }}>
            <table>
              <thead><tr><th>ID</th><th>Pendaki</th><th>Pos</th><th>Status</th></tr></thead>
              <tbody>
                {manifest.bookings.map((b) => (
                  <tr key={b.id}>
                    <td><code>{b.id}</code></td>
                    <td>{b.hiker_name}</td>
                    <td>{b.approved_pos_name}</td>
                    <td><span className={`badge ${b.status === 'RECALL_REQUIRED' ? 'danger' : 'safe'}`}>{b.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
