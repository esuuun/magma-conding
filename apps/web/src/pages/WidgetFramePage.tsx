import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { COPY } from '@garis/core';
import { Banner } from '../components/Feedback';
import { ExpandablePanel } from '../components/MotionPrimitives';
import { RouteStepper } from '../components/RouteStepper';
import { SourceLine } from '../components/SourceLine';
import { fetchJson, headline } from '../lib';

/** Embedded in partner sites. Read only: no API key ever reaches the browser. */
export function WidgetFramePage() {
  const { route = 'mar-koto-baru' } = useParams();
  const [params] = useSearchParams();
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bookingId = params.get('booking_id');
    const query = bookingId ? `?booking_id=${encodeURIComponent(bookingId)}` : '';
    fetchJson(`/api/public/status/${encodeURIComponent(route)}${query}`)
      .then((d) => {
        setData(d);
        window.parent?.postMessage(
          { type: 'garis:status', status: d.status, permit_until_post: d.permit_until_post, version_id: d.recommendation?.version_id },
          '*'
        );
      })
      .catch((err: Error) => {
        setError(err.message);
        window.parent?.postMessage({ type: 'garis:status', status: 'error', permit_until_post: null }, '*');
      });
  }, [route]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      window.parent?.postMessage({ type: 'garis:height', height: el.scrollHeight + 4 }, '*');
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [data]);

  if (!data) return <div className="card">{error ?? 'Memuat status jalur...'}</div>;

  const head = headline(data);

  return (
    <div ref={rootRef} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }}>
      {data.override && (
        <Banner tone="peach" title="Jalur dibuka melewati batas izin" subtitle={`${data.override.manager_name}: "${data.override.reason}"`} />
      )}

      <div style={{ background: data.status === 'override_open' ? 'var(--peringatan)' : 'var(--oranye-utama)', color: '#fff', borderRadius: 22, padding: 18, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 13 }}>{head.label}</span>
          {data.recommendation && (
            <span className="pill" style={{ background: 'rgba(17,28,36,0.25)', color: '#fff', fontSize: 12 }}>{data.recommendation.level_label}</span>
          )}
        </div>
        <div className="t-h1" style={{ marginTop: 6 }}>{head.value}</div>
        <RouteStepper posts={data.posts ?? []} limitPostId={data.status === 'ok' || data.status === 'override_open' ? data.permit_until_post?.id ?? null : null} />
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

      {(data.status === 'ok' || data.status === 'override_open') && data.permit_until_post && (
        <div style={{ background: 'var(--kanvas-2)', borderRadius: 14, padding: '10px 14px', fontSize: 13 }}>
          {COPY.permitScope(data.permit_until_post.name)}
        </div>
      )}
    </div>
  );
}
