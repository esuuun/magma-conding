import { useEffect, useState } from 'react';
import { formatWib } from '@garis/core';

interface Health {
  data_mode?: 'live' | 'archive';
  data_at?: string | null;
}

/** Says on every page when the data shown is an archive, not a live MAGMA answer. */
export function ArchiveBanner() {
  const [health, setHealth] = useState<Health | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then(setHealth)
      .catch(() => setHealth(null)); // offline: each page already says so
  }, []);

  if (health?.data_mode !== 'archive' || !health.data_at) return null;

  return (
    <div role="status" style={{ padding: '8px 16px', background: '#7a4b00', color: '#fff', fontSize: 13, textAlign: 'center' }}>
      ARSIP: API MAGMA tidak tersambung. Data diambil {formatWib(health.data_at)}, bukan data terkini.
    </div>
  );
}
