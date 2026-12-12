import { useState } from 'react';

export function WidgetApiDocsPage({ volcanoCode }: { volcanoCode: string }) {
  const [posOrder, setPosOrder] = useState(3);
  const [result, setResult] = useState<any | null>(null);

  async function testCekIzin() {
    const res = await fetch('/api/cek-izin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volcanoCode, requestedPosOrder: posOrder }),
    });
    setResult(await res.json());
  }

  return (
    <div className="grid-2">
      <div className="card">
        <h3>Embed Widget 1 Baris (Untuk Web Booking Mitra)</h3>
        <p style={{ fontSize: 13.5, color: 'var(--soft)' }}>
          Pengelola web booking cukup menempelkan 1 baris skrip ini di halaman checkout:
        </p>
        <pre style={{ background: '#1d1712', color: '#f9f4ea', padding: 12, borderRadius: 8, overflowX: 'auto', fontSize: 12 }}>
{`<div id="garis-gate"></div>
<script src="${window.location.origin}/api/widget.js?code=${volcanoCode}"></script>`}
        </pre>
      </div>

      <div className="card">
        <h3>Playground <code>POST /api/cek-izin</code></h3>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
          <input className="input" type="number" min={1} max={5} value={posOrder} onChange={(e) => setPosOrder(Number(e.target.value))} style={{ maxWidth: 100 }} />
          <button className="btn primary" onClick={testCekIzin}>Uji Cek Izin ({volcanoCode})</button>
        </div>
        {result && (
          <pre style={{ background: '#f4ecdc', padding: 12, borderRadius: 8, overflowX: 'auto', fontSize: 12 }}>
            {JSON.stringify(result, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
