// Offline-first Global Leaderboard & Cloud Save Sync client (backed by Cloudflare Workers + D1).
// Works identically on web (same-origin /api) and inside Android Capacitor (https://wild-bread-730e.pg5890168.workers.dev/api).
import { getSave, normalize, type SaveData } from '../save/save';

const PROD_ORIGIN = 'https://wild-bread-730e.pg5890168.workers.dev';

function apiBase(): string {
  if (typeof location === 'undefined') return PROD_ORIGIN;
  const h = location.hostname;
  // Capacitor Android serves on https://localhost, local dev on 127.0.0.1/localhost
  if (h === 'localhost' || h === '127.0.0.1' || location.protocol === 'file:') {
    // Only call remote production API when online & inside Capacitor or explicitly deployed;
    // on local dev server (build.mjs --serve-only) avoid noisy network failures in headless offline tests.
    if (typeof window !== 'undefined' && (window as any).Capacitor?.isNativePlatform?.()) return PROD_ORIGIN;
    return '';
  }
  return location.origin;
}

export interface LeaderboardEntry {
  rank: number;
  guestId: string;
  nickname: string;
  avatar: number;
  score: number;
  bestTime: number | null;
  rooms: number;
  stars: number;
  updatedAt: number;
}

export async function fetchLeaderboard(board: string, limit = 50): Promise<{ ok: boolean; entries: LeaderboardEntry[]; offline?: boolean }> {
  const base = apiBase();
  if (!base || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return { ok: false, entries: [], offline: true };
  }
  try {
    const res = await fetch(`${base}/api/leaderboard?board=${encodeURIComponent(board)}&limit=${limit}`, { cache: 'no-store' });
    if (!res.ok) return { ok: false, entries: [] };
    const data = await res.json();
    return { ok: true, entries: Array.isArray(data.entries) ? data.entries : [] };
  } catch {
    return { ok: false, entries: [], offline: true };
  }
}

export async function submitScore(payload: {
  board: string;
  score: number;
  bestTime?: number | null;
  rooms?: number;
  stars?: number;
}): Promise<boolean> {
  const s = getSave();
  if (!s.settings.onlineSync) return false;
  const base = apiBase();
  if (!base || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
  try {
    const res = await fetch(`${base}/api/score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        board: payload.board,
        guestId: s.guestId,
        nickname: s.nickname,
        avatar: s.avatar,
        score: Math.round(payload.score),
        bestTime: payload.bestTime ?? null,
        rooms: payload.rooms ?? 0,
        stars: payload.stars ?? 0,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function uploadCloudSave(existingCode?: string): Promise<{ ok: boolean; code?: string; error?: string }> {
  const base = apiBase() || PROD_ORIGIN;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, error: 'You are offline.' };
  try {
    const res = await fetch(`${base}/api/cloud-save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: existingCode || undefined, save: getSave() }),
    });
    const data = await res.json();
    if (!res.ok || !data.code) return { ok: false, error: data.error || 'Upload failed.' };
    return { ok: true, code: String(data.code) };
  } catch {
    return { ok: false, error: 'Network error — try again when connected.' };
  }
}

export async function downloadCloudSave(code: string): Promise<{ ok: boolean; save?: SaveData; error?: string }> {
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length < 6) return { ok: false, error: 'Enter a valid sync code.' };
  const base = apiBase() || PROD_ORIGIN;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, error: 'You are offline.' };
  try {
    const res = await fetch(`${base}/api/cloud-load?code=${encodeURIComponent(clean)}`, { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok || !data.save) return { ok: false, error: data.error || 'Sync code not found.' };
    return { ok: true, save: normalize(data.save) };
  } catch {
    return { ok: false, error: 'Network error — try again when connected.' };
  }
}
