import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { VolcanoAssessment } from '../types';
import { VolcanoMap } from './VolcanoMap';

export function BookingGatePage({
  assessment,
  onRefresh,
}: {
  assessment: VolcanoAssessment;
  onRefresh: () => void;
}) {
  const trail = assessment.heroTrail;
  const [hikerName, setHikerName] = useState('');
  const [groupSize, setGroupSize] = useState(2);
  const [requestedPosOrder, setRequestedPosOrder] = useState(
    trail?.recommendedSafePosOrder && trail.recommendedSafePosOrder > 0 ? trail.recommendedSafePosOrder : 1
  );
  const [acknowledged, setAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<any | null>(null);

  const gov = assessment.activeGovernance;
  const maxAllowedOrder = gov ? Number(gov.max_allowed_pos_order) : trail?.recommendedSafePosOrder ?? 3;
  const isClosed = gov?.decision === 'CLOSED' || maxAllowedOrder === 0;

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    if (!trail) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          volcanoCode: assessment.volcano.code,
          trailId: trail.id,
          hikerName,
          groupSize,
          requestedPosOrder,
          acknowledgedVerbatim: acknowledged,
          varNoticenumber: assessment.latestVar?.noticenumber ?? 'LATEST',
          channel: 'ONLINE_BOOKING',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Gagal membuat izin');
      setTicket(json.booking);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="alert-warn">
        <strong>Simulasi Portal Booking — Data MAGMA Asli:</strong> Transaksi pemesanan di halaman ini adalah simulasi demo,
        sedangkan status gunung api, rekomendasi VAR, KRB, Lahar, Longsor, dan CCTV diambil langsung dari <strong>MAGMA Indonesia, PVMBG</strong>.
      </div>

      {gov?.is_override_red_zone === 1 && (
        <div className="alert-red">
          <strong>PERINGATAN PUBLIK — PENGELOLA MEMBUKA POS DI ZONA BAHAYA:</strong>{' '}
          Pengelola kawasan tetap membuka hingga <b>{gov.max_allowed_pos_name}</b> di luar batas aman rekomendasi PVMBG dengan alasan tertulis:{' '}
          <em>"{gov.reason}"</em> (Tercatat permanen di audit log).
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h2>{assessment.volcano.name} ({assessment.volcano.code})</h2>
            <span className={`badge ${assessment.volcano.statusLevel >= 3 ? 'danger' : 'caution'}`}>
              {assessment.volcano.statusText}
            </span>
          </div>
          {trail ? (
            <VolcanoMap
              craterLat={assessment.volcano.lat}
              craterLng={assessment.volcano.lng}
              volcanoName={assessment.volcano.name}
              checkpoints={trail.checkpoints}
              illustrativeRadiusKm={trail.parsed.maxRadiusKm}
              isSectoral={trail.parsed.isSectoral}
            />
          ) : (
            <p>Gunung ini belum memiliki jalur OSM terkurasi di demo.</p>
          )}
        </div>

        <div className="card">
          <h3>Rekomendasi Resmi PVMBG (Verbatim)</h3>
          <p style={{ background: '#f4ecdc', padding: 12, borderRadius: 8, fontSize: 13.5 }}>
            {assessment.latestVar?.rekomendasi ?? 'Tidak ada teks rekomendasi.'}
          </p>
          <div style={{ fontSize: 12.5, color: 'var(--soft)', marginBottom: 14 }}>
            Nomor Laporan: <code>{assessment.latestVar?.noticenumber ?? '-'}</code> · Tanggal: {assessment.latestVar?.tanggal ?? '-'}
          </div>

          {assessment.cameras.length > 0 && assessment.cameras[0].urls?.[0] && (
            <div style={{ marginBottom: 14 }}>
              <strong style={{ fontSize: 13 }}>CCTV / Visual Terkini ({assessment.cameras[0].station} · {assessment.cameras[0].sensor})</strong>
              <img
                src={assessment.cameras[0].urls[0]}
                alt="CCTV Gunung Api"
                style={{ width: '100%', maxHeight: 160, objectFit: 'cover', borderRadius: 8, marginTop: 6 }}
              />
            </div>
          )}

          {trail && (
            <form onSubmit={handleBook} style={{ display: 'grid', gap: 10 }}>
              <h4>Pesan Izin Pendakian (Dynamic Pos Cutoff)</h4>
              {isClosed ? (
                <div className="alert-red">Jalur sedang <strong>DITUTUP</strong> oleh pengelola berdasarkan rekomendasi PVMBG.</div>
              ) : (
                <>
                  <input className="input" placeholder="Nama Ketua Rombongan" value={hikerName} onChange={(e) => setHikerName(e.target.value)} required />
                  <div className="grid-2">
                    <div>
                      <label style={{ fontSize: 12.5 }}>Jumlah Pendaki</label>
                      <input className="input" type="number" min={1} max={20} value={groupSize} onChange={(e) => setGroupSize(Number(e.target.value))} />
                    </div>
                    <div>
                      <label style={{ fontSize: 12.5 }}>Tujuan Pos Maksimal (Batas Aktif: Pos {maxAllowedOrder})</label>
                      <select value={requestedPosOrder} onChange={(e) => setRequestedPosOrder(Number(e.target.value))}>
                        {trail.checkpoints.map((c) => (
                          <option key={c.order} value={c.order} disabled={c.order > maxAllowedOrder}>
                            Pos {c.order}: {c.name} ({c.referenceLayer.distanceToCraterKm} km) {c.order > maxAllowedOrder ? '— TERKUNCI' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <label style={{ display: 'flex', gap: 8, fontSize: 13, alignItems: 'flex-start' }}>
                    <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} required style={{ width: 'auto', marginTop: 4 }} />
                    <span>Saya telah membaca teks rekomendasi resmi PVMBG di atas dan mematuhi batas pos maksimal yang ditetapkan.</span>
                  </label>
                  {error && <div className="alert-red">{error}</div>}
                  <button className="btn primary" disabled={submitting || !acknowledged}>
                    {submitting ? 'Memproses...' : 'Terbitkan E-Tiket Terkendali GARIS'}
                  </button>
                </>
              )}
            </form>
          )}

          {ticket && (
            <div className="card" style={{ marginTop: 14, background: '#e7f1df', borderColor: '#3f622c', display: 'flex', gap: 14, alignItems: 'center' }}>
              <QRCodeSVG value={JSON.stringify({ id: ticket.id, volcano: ticket.volcanoCode, pos: ticket.approvedPosName })} size={86} />
              <div style={{ fontSize: 13 }}>
                <strong>E-Tiket Terbit: {ticket.id}</strong>
                <div>Pendaki: {ticket.hikerName} ({ticket.groupSize} org)</div>
                <div>Batas Pos Sah: <b>{ticket.approvedPosName}</b></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
