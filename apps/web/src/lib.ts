import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatWib } from '@garis/core';

export interface Manager {
  id: string;
  name: string;
  role: string;
  email: string;
}

export const ROUTE_OPTIONS = [
  { id: 'mar-koto-baru', label: 'Koto Baru, Gunung Marapi' },
  { id: 'rin-sembalun', label: 'Sembalun, Gunung Rinjani' },
  { id: 'smr-ranu-pani', label: 'Ranu Pani, Gunung Semeru' },
  { id: 'ije-paltuding', label: 'Paltuding, Gunung Ijen' },
];

export function levelLabel(level?: number): string {
  return ['Belum ada data', 'Level I · Normal', 'Level II · Waspada', 'Level III · Siaga', 'Level IV · Awas'][level ?? 0] ?? 'Belum ada data';
}

export function initials(name?: string): string {
  return (name ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

/** The signed-in manager; sends the visitor to the login page when there is no session. */
export function useManager(): Manager | null {
  const nav = useNavigate();
  const [manager, setManager] = useState<Manager | null>(null);

  useEffect(() => {
    fetch('/api/manager/me', { credentials: 'include' })
      .then(async (r) => {
        if (r.status === 401) {
          nav('/konsol/masuk');
          return;
        }
        const json = await r.json();
        localStorage.setItem('garis_csrf', json.csrfToken ?? '');
        setManager(json.manager);
      })
      .catch(() => {});
  }, [nav]);

  return manager;
}

/** JSON fetch that always surfaces a readable Indonesian error. */
export async function fetchJson<T = any>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: 'include', ...init }).catch(() => null);
  if (!res) throw new Error('Tidak ada koneksi. Periksa jaringan lalu coba lagi.');
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) throw new Error(json?.error?.message ?? 'Terjadi kendala. Coba lagi dalam beberapa saat.');
  return json as T;
}

/** What the hiker-facing screens may claim. An unsigned or outdated limit is never shown as a permit. */
export function headline(data: any): { label: string; value: string } {
  const post: string | undefined = data?.permit_until_post?.name;
  const lastFetch: string | null | undefined = data?.freshness?.last_fetch_at;
  switch (data?.status) {
    case 'ok':
    case 'override_open':
      return { label: 'Izin pendakian sampai', value: post ?? '-' };
    case 'data_stale':
      return {
        label: lastFetch ? `Data terakhir ${formatWib(lastFetch)}` : 'Menunggu data MAGMA',
        value: 'Belum ada izin',
      };
    case 'closed_by_manager':
      return { label: 'Status jalur', value: 'Ditutup pengelola' };
    default:
      return { label: 'Status jalur', value: data?.status_label ?? '-' };
  }
}
