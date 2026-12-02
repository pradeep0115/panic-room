import { useEffect, useState } from 'react';
import { getSave, updateSave, useSave } from '../save/save';

export const MAX_TOKENS = 10;
export const REGEN_MS = 120_000; // one token every 2 minutes (full recharge from 0 = 20 min)
export const RESPAWNS_PER_TOKEN = 6;

export interface Wallet { tokens: number; at: number }

/** Pure: the wallet as it stands at `now`, with regeneration applied. */
export function settle(w: Wallet, now: number): Wallet {
  if (w.tokens >= MAX_TOKENS) return { tokens: MAX_TOKENS, at: now };
  if (now < w.at) return { tokens: w.tokens, at: now }; // clock moved backwards: restart the timer, never mint tokens
  const gained = Math.floor((now - w.at) / REGEN_MS);
  const tokens = Math.min(MAX_TOKENS, w.tokens + gained);
  return { tokens, at: tokens >= MAX_TOKENS ? now : w.at + gained * REGEN_MS };
}

export function view(w: Wallet, now: number) {
  const s = settle(w, now);
  const msToNext = s.tokens >= MAX_TOKENS ? 0 : Math.max(0, REGEN_MS - (now - s.at));
  const msToFull = s.tokens >= MAX_TOKENS ? 0 : msToNext + (MAX_TOKENS - s.tokens - 1) * REGEN_MS;
  return { tokens: s.tokens, msToNext, msToFull, full: s.tokens >= MAX_TOKENS };
}

/** Spend one token. Returns false (and changes nothing) when the wallet is empty. */
export function spendToken(now = Date.now()): boolean {
  if (settle(getSave().wallet, now).tokens < 1) return false;
  updateSave((d) => { const s = settle(d.wallet, now); d.wallet = { tokens: s.tokens - 1, at: s.tokens >= MAX_TOKENS ? now : s.at }; });
  return true;
}

export const fmtMs = (ms: number) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** Live wallet view; re-renders every second so the countdown ticks. */
export function useWallet() {
  const save = useSave();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return view(save.wallet, now);
}
