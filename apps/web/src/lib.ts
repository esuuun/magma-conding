import { useEffect, useRef, useState } from 'react';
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

/** "2026-12-20" → "Sab, 20 Des" (the date is a calendar day, no timezone shift). */
export function formatShortDate(ymd?: string | null): string {
  if (!ymd) return '-';
  const [y, m, d] = ymd.split('-').map(Number);
  const date = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
  const day = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][date.getUTCDay()];
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][date.getUTCMonth()];
  return `${day}, ${d} ${month}`;
}

/** "2026-12-20" → "Sabtu, 20 Desember". */
export function formatLongDate(ymd?: string | null): string {
  if (!ymd) return '-';
  const [y, m, d] = ymd.split('-').map(Number);
  const date = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
  const day = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][date.getUTCDay()];
  const month = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][date.getUTCMonth()];
  return `${day}, ${d} ${month}`;
}

/** "09.55" in WIB, for short status notes. */
export function formatClockWib(iso?: string | null): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).replace(':', '.');
}

/** Tickets bought on this device. No account: the ticket code itself is the key, like a paper ticket. */
const MY_TICKETS_KEY = 'garis_my_tickets';

export function myTicketCodes(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(MY_TICKETS_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((c) => typeof c === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberTicket(code: string) {
  const list = [code, ...myTicketCodes().filter((c) => c !== code)].slice(0, 20);
  localStorage.setItem(MY_TICKETS_KEY, JSON.stringify(list));
}

/** Remembers the last answer of an API call, so a screen can show "status terakhir" when offline. */
export function rememberJson(key: string, data: unknown) {
  try {
    localStorage.setItem(`garis_cache:${key}`, JSON.stringify({ at: new Date().toISOString(), data }));
  } catch {
    /* storage full: the network copy still works */
  }
}

export function recallJson<T = any>(key: string): { at: string; data: T } | null {
  try {
    return JSON.parse(localStorage.getItem(`garis_cache:${key}`) ?? 'null');
  } catch {
    return null;
  }
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/** "Level II (Waspada)" → "Level II", the short form used on hiker cards. */
export function shortLevel(label?: string | null): string {
  return label ? label.split(' (')[0]!.split(' · ')[0]! : '-';
}

/** "13 Des, 07.00" in WIB. */
export function formatDayTimeWib(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const day = d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short' }).replace('.', '');
  return `${day}, ${formatClockWib(iso)}`;
}

/**
 * Re-runs `refresh` while the page stays open: every `intervalMs` when the tab is visible,
 * and right away when the hiker returns to the tab. A ticket left open on the phone must
 * show a recall without a manual reload.
 */
export function useLiveRefresh(refresh: () => void, intervalMs = 30_000) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    const run = () => {
      if (document.visibilityState === 'visible') latest.current();
    };
    const timer = setInterval(run, intervalMs);
    document.addEventListener('visibilitychange', run);
    window.addEventListener('focus', run);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
      window.removeEventListener('focus', run);
    };
  }, [intervalMs]);
}
