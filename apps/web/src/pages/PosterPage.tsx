import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { COPY, formatWib } from '@garis/core';
import { fetchJson, headline } from '../lib';
import { GarisLogo } from '../components/GarisLogo';

export function PosterPage() {
  const { route = 'mar-koto-baru' } = useParams();
  const [data, setData] = useState<any | null>(null);

  const [error, setError] = useState<string | null>(null);
  // The QR carries the print time so the status page can say what changed since (EC-40)
  const [printedAt] = useState(() => new Date().toISOString());

  useEffect(() => {
    fetchJson(`/api/public/status/${route}`).then(setData).catch((err: Error) => setError(err.message));
  }, [route]);

  if (!data) return <div style={{ padding: 24 }}>{error ?? 'Memuat poster...'}</div>;

  const head = headline(data);

  const statusUrl = `${window.location.origin}/status/${route}?dicetak=${encodeURIComponent(printedAt)}`;

  return (
    <div style={{ maxWidth: 740, margin: '0 auto', background: '#fff', padding: 'clamp(16px, 4vw, 32px)', minHeight: '100vh', color: '#000' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 24 }}>
        <GarisLogo variant="light" size={32} />
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="t-label">Status jalur</span>
          <button className="btn-pill btn-primary no-print" onClick={() => window.print()}>Cetak A4</button>
        </div>
      </div>

      <div style={{ border: '2px solid #111C24', borderRadius: 20, padding: 24, marginBottom: 24 }}>
        <div className="t-body">{data.route.name} · {data.route.volcano_name}</div>
        <div className="t-cap" style={{ marginTop: 8 }}>{head.label}</div>
        <div className="t-display" style={{ marginTop: 4 }}>{head.value}</div>
      </div>

      <div className="poster-row" style={{ marginBottom: 32 }}>
        <QRCodeSVG value={statusUrl} size={190} />
        <div>
          <h2 className="t-h2">Pindai untuk status terkini</h2>
          <p className="t-body" style={{ marginTop: 6 }}>Status bisa berubah setelah poster dicetak.</p>
          <p className="t-body" style={{ marginTop: 12 }}>{data.recommendation?.text}</p>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, borderTop: '1px solid #ccc', paddingTop: 12, fontSize: 12.5 }}>
        <span>{COPY.posterPrinted(formatWib(printedAt))}</span>
        <span>{data.recommendation?.source_line ?? COPY.sourceLine('Data belum tersedia')}</span>
      </div>
    </div>
  );
}
