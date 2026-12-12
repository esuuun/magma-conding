import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { COPY, formatWib } from '@garis/core';
import { GarisLogo } from '../components/GarisLogo';

export function PosterPage() {
  const { route = 'mar-koto-baru' } = useParams();
  const [data, setData] = useState<any | null>(null);

  useEffect(() => {
    fetch(`/api/public/status/${route}`)
      .then((r) => r.json())
      .then(setData);
  }, [route]);

  if (!data) return <div style={{ padding: 24 }}>Memuat poster...</div>;

  const statusUrl = `${window.location.origin}/status/${route}`;

  return (
    <div style={{ maxWidth: 740, margin: '0 auto', background: '#fff', padding: 32, minHeight: '100vh', color: '#000' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <GarisLogo variant="light" size={32} />
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="t-label">Status jalur</span>
          <button className="btn-pill btn-primary no-print" onClick={() => window.print()}>Cetak A4</button>
        </div>
      </div>

      <div style={{ border: '2px solid #111C24', borderRadius: 20, padding: 24, marginBottom: 24 }}>
        <div className="t-body">{data.route.name} · {data.route.volcano_name}</div>
        <div className="t-cap" style={{ marginTop: 8 }}>Izin sampai</div>
        <div className="t-display" style={{ marginTop: 4 }}>{data.permit_until_post?.name ?? data.status_label}</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: 24, alignItems: 'center', marginBottom: 32 }}>
        <QRCodeSVG value={statusUrl} size={190} />
        <div>
          <h2 className="t-h2">Pindai untuk status terkini</h2>
          <p className="t-body" style={{ marginTop: 6 }}>Status bisa berubah setelah poster dicetak.</p>
          <p className="t-body" style={{ marginTop: 12 }}>{data.recommendation?.text}</p>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #ccc', paddingTop: 12, fontSize: 12.5 }}>
        <span>{COPY.posterPrinted(formatWib(new Date()))}</span>
        <span>Sumber: Data MAGMA Indonesia, PVMBG. GARIS bukan kanal peringatan resmi PVMBG.</span>
      </div>
    </div>
  );
}
