import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { COPY } from '@garis/core';
import { Banner } from '../components/Feedback';
import { ExpandablePanel } from '../components/MotionPrimitives';
import { RouteStepper } from '../components/RouteStepper';
import { SourceLine } from '../components/SourceLine';

export function WidgetFramePage() {
  const { route = 'mar-koto-baru' } = useParams();
  const [params] = useSearchParams();
  const [data, setData] = useState<any | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const climbDate = params.get('climb_date') ?? new Date().toISOString().slice(0, 10);
    fetch('/api/cek-izin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': 'pk_contoh_booking_2026' },
      body: JSON.stringify({
        volcano_code: route.split('-')[0].toUpperCase(),
        route_id: route,
        climb_date: climbDate,
        booking_id: params.get('booking_id') || undefined,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        window.parent?.postMessage(
          {
            type: 'garis:status',
            status: d.status,
            permit_until_post: d.permit_until_post,
            version_id: d.recommendation?.version_id,
          },
          '*'
        );
      });
  }, [route]);

  if (!data) return <div className="card">Memuat status jalur...</div>;

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {data.override && (
        <Banner
          tone="peach"
          title="Jalur dibuka melewati batas izin"
          subtitle={`${data.override.manager_name}: "${data.override.reason}"`}
        />
      )}

      <div
        style={{
          background: data.status === 'override_open' ? 'var(--peringatan)' : 'var(--oranye-utama)',
          color: '#fff',
          borderRadius: 22,
          padding: 18,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 13 }}>Izin pendakian sampai</span>
          <span className="pill" style={{ background: 'rgba(17,28,36,0.25)', color: '#fff', fontSize: 12 }}>
            {data.recommendation?.level_label ?? 'MAGMA'}
          </span>
        </div>
        <div className="t-h1" style={{ marginTop: 6 }}>{data.permit_until_post?.name ?? data.status_label}</div>
        <RouteStepper posts={data.posts ?? []} limitPostId={data.permit_until_post?.id ?? null} />
      </div>

      {data.recommendation && (
        <div className="card" style={{ background: 'var(--biru-pendamping)' }}>
          <div className="t-cap" style={{ marginBottom: 4 }}>Rekomendasi PVMBG</div>
          <p className="t-body" style={{ display: expanded ? 'block' : '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {data.recommendation.text}
          </p>
          <ExpandablePanel open={expanded}>
            <div className="t-cap" style={{ marginTop: 6 }}>Nomor laporan: {data.recommendation.notice_number}</div>
          </ExpandablePanel>
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            style={{ background: 'none', border: 0, padding: 0, marginTop: 6, fontWeight: 600, cursor: 'pointer', color: 'var(--navy)' }}
          >
            {expanded ? 'Tutup' : 'Baca selengkapnya'}
          </button>
          <SourceLine text={data.recommendation.source_line} />
        </div>
      )}

      {data.permit_until_post && (
        <div style={{ background: 'var(--kanvas-2)', borderRadius: 14, padding: '10px 14px', fontSize: 13 }}>
          {COPY.permitScope(data.permit_until_post.name)}
        </div>
      )}
    </div>
  );
}
