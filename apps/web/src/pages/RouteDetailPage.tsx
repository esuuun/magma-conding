import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronLeft, Flag, HelpCircle, Lock, RefreshCw, ShieldAlert, ShieldMinus } from 'lucide-react';
import { COPY, formatDistanceKm, formatIssued, formatWib } from '@garis/core';
import { CctvCard } from '../components/CctvCard';
import { DesktopShell } from '../components/DesktopShell';
import { Banner, Dialog, Snackbar } from '../components/Feedback';
import { CoachmarkPopover, ExpandablePanel, PageTransition, SPRING_SMOOTH } from '../components/MotionPrimitives';
import { RouteMap } from '../components/RouteMap';
import { RouteStepper } from '../components/RouteStepper';
import { SourceLine } from '../components/SourceLine';
import { initials, levelLabel, useManager } from '../lib';

export function RouteDetailPage() {
  const { id = 'mar-koto-baru' } = useParams();
  const nav = useNavigate();
  const manager = useManager();
  const [data, setData] = useState<any | null>(null);
  const [editing, setEditing] = useState(false);
  const [decision, setDecision] = useState<'keep' | 'earlier' | 'close' | 'override'>('keep');
  const [permitPostId, setPermitPostId] = useState<string>('');
  const [reason, setReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showGaRek, setShowGaRek] = useState(true);
  const [showKrb, setShowKrb] = useState(false);
  const [coachStep, setCoachStep] = useState<number>(() => (localStorage.getItem('garis_coach_console') ? 0 : 1));
  const recCardRef = useRef<HTMLDivElement>(null);
  const mapCardRef = useRef<HTMLDivElement>(null);
  const buktiCardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const target = coachStep === 1 ? recCardRef.current : coachStep === 2 ? mapCardRef.current : coachStep === 3 ? buktiCardRef.current : null;
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [coachStep]);

  async function load() {
    const res = await fetch(`/api/manager/routes/${id}`, { credentials: 'include' });
    if (res.status === 401) {
      nav('/konsol/masuk');
      return;
    }
    const json = await res.json();
    if (!res.ok) {
      setLoadError(json?.error?.message ?? COPY.errors.generic);
      return;
    }
    setData(json);
    setEditing(!json.ack);
    setPermitPostId('');
    setDecision(json.limit?.limit_post_id ? 'keep' : 'close');
  }

  useEffect(() => {
    setData(null);
    setLoadError(null);
    load().catch(() => setLoadError('Tidak ada koneksi. Periksa jaringan lalu muat ulang.'));
  }, [id]);

  async function submitAck() {
    if (!data?.version || !data?.limit) return;
    if ((decision === 'earlier' || decision === 'override') && !permitPostId) {
      setConfirmOpen(false);
      setSnack('Pilih dulu pos yang boleh dicapai.');
      return;
    }
    setSaving(true);
    const csrf = localStorage.getItem('garis_csrf') ?? '';
    const res = await fetch('/api/manager/acks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      credentials: 'include',
      body: JSON.stringify({
        route_id: id,
        version_id: data.version.id,
        limit_id: data.limit.id,
        loaded_ack_id: data.ack?.id ?? null,
        decision,
        permit_post_id: decision === 'keep' ? data.limit.limit_post_id : permitPostId || null,
        reason,
        is_public: decision === 'override',
        confirm_public: decision === 'override',
      }),
    });
    const json = await res.json().catch(() => null);
    setSaving(false);
    setConfirmOpen(false);
    if (!res.ok) {
      setSnack(json?.error?.message ?? COPY.errors.generic);
      return;
    }
    setSnack('Bukti Baca berhasil ditandatangani.');
    setReason('');
    await load();
  }

  if (!data) {
    return (
      <DesktopShell>
        <div className="card">{loadError ?? 'Memuat data jalur...'}</div>
      </DesktopShell>
    );
  }

  const posts = data.posts ?? [];
  const checksMap = new Map<string, any>((data.checks ?? []).map((c: any) => [c.post_id, c]));
  const activeLimitId = data.ack?.permit_post_id ?? data.limit?.limit_post_id ?? null;
  const activeLimitPost = posts.find((p: any) => p.id === activeLimitId);
  const computedLimitPost = posts.find((p: any) => p.id === data.limit?.limit_post_id);
  const isOverride = data.ack?.decision === 'override';
  const lastFetch: string | null = data.volcano.last_var_at;
  const issuedLabel = data.version ? formatIssued(data.version.issued_at) : null;
  const computedSeq: number | null = computedLimitPost?.seq ?? null;
  const earlierPosts = posts.filter((p: any) => computedSeq !== null && p.seq < computedSeq);
  const overridePosts = posts.filter((p: any) => computedSeq === null || p.seq > computedSeq);
  const postChoices = decision === 'earlier' ? earlierPosts : overridePosts;

  const radioOptions = [
    ...(computedLimitPost
      ? [{ val: 'keep' as const, title: `Batasi sampai ${computedLimitPost.name}`, sub: 'Sesuai data PVMBG', Icon: Flag }]
      : []),
    ...(earlierPosts.length > 0
      ? [{ val: 'earlier' as const, title: 'Batasi lebih awal', sub: 'Perlu alasan', Icon: ShieldMinus }]
      : []),
    {
      val: 'close' as const,
      title: COPY.managerDecision.close,
      sub: 'Perlu alasan',
      Icon: Lock,
    },
    ...(overridePosts.length > 0
      ? [{ val: 'override' as const, title: 'Buka melewati batas', sub: 'Alasan tampil di e-tiket', Icon: ShieldAlert }]
      : []),
  ];

  return (
    <DesktopShell manager={manager}>
      <PageTransition>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Link to="/konsol" className="icon-circle" aria-label="Kembali"><ChevronLeft size={20} /></Link>
            <div>
              <h1 className="t-h1">{data.route.name}</h1>
              <div className="t-cap">{data.volcano.name}</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="pill pill-peach">{levelLabel(data.volcano.level)}</span>
            <span className="pill pill-white" style={{ fontWeight: 500, color: 'var(--muted)' }}>
              <RefreshCw size={13} /> {lastFetch ? `Diperbarui ${formatWib(lastFetch)}` : 'Belum terhubung MAGMA'}
            </span>
            <button type="button" className="icon-circle" aria-label="Panduan" onClick={() => setCoachStep(1)}>
              <HelpCircle size={17} />
            </button>
          </div>
        </div>

        {isOverride && (
          <Banner
            tone="peach"
            title="Jalur dibuka melewati batas izin"
            subtitle={COPY.overrideBanner(activeLimitPost?.name ?? '-', data.ack.reason, data.ack.manager_name, formatWib(data.ack.signed_at))}
          />
        )}

        <div className="detail-layout">
          <div className="detail-main">
            <div className="detail-top">
              <motion.div
                animate={{ backgroundColor: isOverride ? '#631B08' : '#E2480C' }}
                transition={SPRING_SMOOTH}
                style={{ color: '#fff', borderRadius: 24, padding: 24, minHeight: 196, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, opacity: 0.9 }}>{isOverride ? 'Dibuka sampai' : 'Batas izin'}</span>
                  <span className="pill" style={{ background: 'rgba(17,28,36,0.22)', color: '#fff', fontSize: 12 }}>Dari data PVMBG</span>
                </div>
                <div className="t-h1" style={{ marginTop: 8 }}>{activeLimitPost?.name ?? 'Belum ada batas'}</div>
                <RouteStepper posts={posts} limitPostId={activeLimitId} />
              </motion.div>

              <CctvCard cctv={data.cctv} />
            </div>

            <div ref={mapCardRef} className={`card ${coachStep === 2 ? 'coach-spotlight' : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                <span className="t-label">Peta jalur</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => setShowGaRek((v) => !v)}
                    className="pill"
                    style={{
                      border: 0,
                      cursor: 'pointer',
                      background: showGaRek ? 'var(--oranye-utama)' : 'var(--oranye-pucat)',
                      color: showGaRek ? '#fff' : 'var(--oranye-utama)',
                      fontSize: 12,
                    }}
                  >
                    Zona rekomendasi
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowKrb((v) => !v)}
                    className="pill"
                    style={{
                      border: 0,
                      cursor: 'pointer',
                      background: showKrb ? 'var(--gelap)' : 'var(--kanvas)',
                      color: showKrb ? '#fff' : 'var(--gelap)',
                      fontSize: 12,
                    }}
                  >
                    KRB
                  </button>
                </div>
              </div>
              <RouteMap
                posts={posts.map((p: any) => ({
                  ...p,
                  state: checksMap.get(p.id)?.state ?? 'unchecked',
                  permitted: activeLimitPost ? p.seq <= activeLimitPost.seq : false,
                }))}
                limitPostId={activeLimitId}
                craterLat={data.volcano.lat}
                craterLon={data.volcano.lon}
                volcanoName={data.volcano.name}
                isOverride={isOverride}
                showGaRek={showGaRek}
                showKrb={showKrb}
              />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                {posts.map((p: any) => (
                  <span
                    key={p.id}
                    className={`pill ${p.id === activeLimitId ? 'pill-orange' : ''}`}
                    style={p.id === activeLimitId ? undefined : { background: 'var(--kanvas)', color: 'var(--gelap)', fontWeight: 500 }}
                  >
                    {p.name} <span style={{ opacity: 0.7 }}>{formatDistanceKm(p.crater_km)}</span>
                  </span>
                ))}
              </div>
            </div>

            <div>
              <div ref={recCardRef} className={`card ${coachStep === 1 ? 'coach-spotlight' : ''}`} style={{ background: 'var(--biru-pendamping)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="t-cap" style={{ color: 'var(--gelap)', fontWeight: 600 }}>Rekomendasi PVMBG</span>
                  <span className="t-cap">{issuedLabel}</span>
                </div>
                <p className="t-body">{data.version?.rec_text ?? 'Belum ada rekomendasi dari MAGMA untuk gunung ini. Keputusan baru bisa ditandatangani setelah data masuk.'}</p>
              </div>
              <SourceLine text={COPY.sourceLine(issuedLabel ? `Diterbitkan ${issuedLabel}` : 'Belum ada data')} />
            </div>
          </div>

          <aside ref={buktiCardRef} className={`card ${coachStep === 3 ? 'coach-spotlight' : ''}`} style={{ alignSelf: 'start' }}>
            {!data.version || !data.limit ? (
              <div style={{ display: 'grid', gap: 8 }}>
                <h3 className="t-h2">Bukti Baca</h3>
                <p className="t-cap">Menunggu rekomendasi terbaru dari MAGMA. Belum ada yang perlu ditandatangani.</p>
              </div>
            ) : data.ack && !editing ? (
              <div style={{ display: 'grid', gap: 14 }}>
                <div style={{ width: 42, height: 42, borderRadius: 9999, background: 'var(--biru-pendamping)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Check size={20} />
                </div>
                <h3 className="t-h2">Bukti Baca aktif</h3>
                <div style={{ background: 'var(--kanvas)', borderRadius: 16, padding: 14, display: 'grid', gap: 6, fontSize: 13.5 }}>
                  <div><strong>Keputusan:</strong> {data.ack.decision === 'close' ? 'Jalur ditutup' : `Sampai ${activeLimitPost?.name ?? '-'}`}</div>
                  <div className="t-cap">Ditandatangani: {data.ack.manager_name}, {formatWib(data.ack.signed_at)}</div>
                  <div className="mono t-cap">Kode catatan: #{data.ack.hash.slice(0, 8)}</div>
                </div>
                <button type="button" className="btn-pill btn-kanvas" onClick={() => setEditing(true)}>
                  Ganti keputusan
                </button>
              </div>
            ) : (
              <div>
                <h3 className="t-h2" style={{ marginBottom: 4 }}>Bukti Baca</h3>
                <p className="t-cap" style={{ marginBottom: 14 }}>Pilih keputusan untuk rekomendasi terbaru.</p>

                <div style={{ display: 'grid', gap: 10 }}>
                  {radioOptions.map(({ val, title, sub, Icon }) => {
                    const selected = decision === val;
                    return (
                      <div
                        key={val}
                        role="radio"
                        aria-checked={selected}
                        tabIndex={0}
                        onClick={() => { setDecision(val); setPermitPostId(''); }}
                        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setDecision(val), setPermitPostId(''))}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: 12,
                          borderRadius: 16,
                          border: `1.5px solid ${selected ? 'var(--oranye-utama)' : 'var(--line)'}`,
                          background: selected ? 'var(--oranye-pucat)' : '#fff',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span
                            className="icon-circle"
                            style={{
                              width: 34,
                              height: 34,
                              background: selected ? 'var(--oranye-utama)' : 'var(--kanvas)',
                              color: selected ? '#fff' : 'var(--gelap)',
                            }}
                          >
                            <Icon size={15} />
                          </span>
                          <div>
                            <div style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.25 }}>{title}</div>
                            <div className="t-cap" style={{ fontSize: 12 }}>{sub}</div>
                          </div>
                        </div>
                        <span
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: 9999,
                            border: `2px solid ${selected ? 'var(--oranye-utama)' : 'var(--line)'}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {selected && <span style={{ width: 8, height: 8, borderRadius: 9999, background: 'var(--oranye-utama)' }} />}
                        </span>
                      </div>
                    );
                  })}

                  <ExpandablePanel open={decision === 'override' || decision === 'earlier'}>
                    <div style={{ paddingTop: 4 }}>
                      <label className="t-cap" style={{ display: 'block', marginBottom: 4 }}>{decision === 'earlier' ? 'Dibatasi sampai' : 'Dibuka sampai'}</label>
                      <select className="input-field" value={permitPostId} onChange={(e) => setPermitPostId(e.target.value)}>
                        <option value="">Pilih pos</option>
                        {postChoices.map((p: any) => (
                          <option key={p.id} value={p.id}>{p.name} ({formatDistanceKm(p.crater_km)})</option>
                        ))}
                      </select>
                    </div>
                  </ExpandablePanel>

                  <div>
                    <label className="t-cap" style={{ display: 'block', marginBottom: 6 }}>Catatan</label>
                    <textarea
                      className={`input-field ${decision === 'override' && reason.trim().length > 0 && reason.trim().length < 50 ? 'error' : ''}`}
                      style={{ background: 'var(--kanvas)', borderColor: 'transparent' }}
                      rows={3}
                      placeholder={decision === 'keep' ? 'Opsional' : decision === 'override' ? 'Alasan publik minimal 50 karakter...' : 'Alasan minimal 20 karakter...'}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </div>

                  <button
                    className={`btn-pill ${decision === 'override' || decision === 'close' ? 'btn-peringatan' : 'btn-primary'}`}
                    disabled={saving}
                    onClick={() => (decision === 'override' ? setConfirmOpen(true) : submitAck())}
                  >
                    {saving ? 'Menyimpan...' : 'Tanda tangani'}
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 4 }}>
                    <span style={{ width: 24, height: 24, borderRadius: 9999, background: 'var(--oranye-muda)', fontSize: 10, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                      {initials(manager?.name)}
                    </span>
                    <span className="t-cap" style={{ fontSize: 12 }}>Tercatat atas nama {manager?.name ?? '...'}</span>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>

        <AnimatePresence>
          {coachStep > 0 && (
            <CoachmarkPopover
              step={coachStep}
              total={3}
              title={coachStep === 1 ? 'Rekomendasi Resmi' : coachStep === 2 ? 'Peta Jalur & Pos' : 'Tanda Tangani Bukti Baca'}
              body={
                coachStep === 1
                  ? 'Ini rekomendasi resmi PVMBG, disalin apa adanya dari MAGMA.'
                  : coachStep === 2
                    ? 'Pos bertanda oranye masuk data bahaya PVMBG. Batas izin dihitung dari sini.'
                    : 'Setujui batas izin atau ubah, lalu tanda tangani. Catatan ini tidak bisa diubah.'
              }
              onNext={() => {
                if (coachStep >= 3) {
                  localStorage.setItem('garis_coach_console', '1');
                  setCoachStep(0);
                } else {
                  setCoachStep(coachStep + 1);
                }
              }}
              onSkip={() => {
                localStorage.setItem('garis_coach_console', '1');
                setCoachStep(0);
              }}
            />
          )}
        </AnimatePresence>

        <Dialog
          open={confirmOpen}
          title={`Buka sampai ${posts.find((p: any) => p.id === permitPostId)?.name ?? 'pos pilihan'}?`}
          body={COPY.overrideConfirm}
          primaryLabel="Buka dan tanda tangani"
          danger
          onPrimary={submitAck}
          onClose={() => setConfirmOpen(false)}
        />
        <Snackbar message={snack} />
      </PageTransition>
    </DesktopShell>
  );
}
