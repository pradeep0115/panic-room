import { THEME_IDS } from '../../game/levels/themes';
// Versioned, corruption-tolerant local save. No passwords or personal data are stored.
import { useSyncExternalStore } from 'react';

export const SAVE_KEY = 'panicroom.save';
export const SAVE_VERSION = 1;

export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  quality: Quality;
  shadows: boolean;
  effects: 0 | 1 | 2; // particles / glow / fog density
  resScale: number; // 0.5..1
  fps: 30 | 60;
  master: number;
  music: number;
  sfx: number;
  ambient: number;
  mute: boolean;
  joySens: number; // 0.6..1.4
  layout: 'right' | 'left';
  moveMode: 'screen' | 'grid'; // keyboard mapping
  camera: 'classic' | 'iso' | 'third' | 'first' | 'visitor'; // view mode (C cycles in game)
  horror: 0 | 1 | 2; // 0 lit, 1 dim + flashlight, 2 dark + scares
  avatar: 'male' | 'female';
  ghost: boolean; // show the best-run ghost
  minimap: boolean; // show tactical fog-of-war minimap
  onlineSync: boolean; // submit anonymous scores to Global Leaderboards when online
  horrorLevels: 0 | 1 | 2; // how hard special HORROR levels hit: 0 off (play like normal), 1 mild, 2 full
  theme: string; // colour theme id ('auto' = per-world palette)
  autoQuality: boolean; // step graphics down automatically if the frame rate can't be held
  btnSize: number; // 0.8..1.4
  camSens: number; // 0.5..1.5 (camera follow responsiveness)
  reducedShake: boolean;
  reducedFlash: boolean;
  subtitles: boolean;
  haptics: boolean;
  hapticIntensity: number; // 0.4..1
  colorblind: boolean;
  textSize: number; // 0.9..1.4
  language: 'en';
}

export interface LevelRecord {
  cleared: boolean;
  bestTime: number | null;
  bestScore: number;
  bestStars: 0 | 1 | 2 | 3;
  fewestDeaths: number | null;
  bestShards: number;
  attempts: number;
  ghost?: string; // best-run path (see game/engine/ghost.ts)
}

export interface SaveData {
  v: number;
  guestId: string;
  nickname: string;
  avatar: number;
  character: string;
  firstRunDone: boolean;
  levels: Record<string, LevelRecord>;
  achievements: Record<string, number>;
  stats: { totalDeaths: number; totalClears: number; longestSurvival: number; panicClears: number };
  settings: Settings;
  /** play tokens: 1 per level run, regenerates 1 per 2 minutes up to 10 (local only) */
  wallet: { tokens: number; at: number };
  /** timestamp of last claimed daily token bonus (0 if never claimed) */
  dailyBonusAt: number;
  /** coins earned via shards, level clears, missions & combos (cosmetic armory only) */
  coins: number;
  /** equipped footstep/dash trail id */
  trail: string;
  /** equipped flashlight beam color id */
  beam: string;
  /** purchased cosmetic keys: 'skin:frost', 'trail:cyan', 'beam:cyan', etc. */
  ownedCosmetics: string[];
  /** rotating daily missions state */
  missions: { date: string; progress: Record<string, number>; claimed: Record<string, boolean> };
  /** Daily Challenge streak & Endless Survival bests */
  dailyStreak: number;
  lastDailyDate: string;
  endlessBestRooms: number;
  endlessBestScore: number;
  /** optional anonymous 8-char cloud sync recovery code */
  syncCode: string;
  /** 7-day consecutive Play Store login streak */
  loginStreak: number;
  lastStreakDate: string;
  /** optional rewarded-video token refill daily counter */
  rewardedAdsDate: string;
  rewardedAdsCount: number;
  /** Google Play Games Services linked flag */
  pgsLinked: boolean;
  /** milestone Sector Boss floors defeated */
  bossClears: number;
}

export function defaultSettings(q: Quality = 'medium'): Settings {
  return {
    quality: q, shadows: q !== 'low', effects: q === 'low' ? 0 : q === 'medium' ? 1 : 2, resScale: q === 'low' ? 0.75 : 1, fps: 60,
    master: 0.8, music: 0.6, sfx: 0.9, ambient: 0.7, mute: false,
    joySens: 1, layout: 'right', moveMode: 'screen', camera: 'third', horror: 1, avatar: 'male', ghost: true, minimap: true, onlineSync: true, theme: 'auto', horrorLevels: 2, autoQuality: true, btnSize: 1, camSens: 1,
    reducedShake: false, reducedFlash: false, subtitles: true, haptics: true, hapticIntensity: 1, colorblind: false, textSize: 1, language: 'en',
  };
}

export function presetFor(q: Quality): Partial<Settings> {
  const d = defaultSettings(q);
  return { quality: q, shadows: d.shadows, effects: d.effects, resScale: d.resScale };
}

/** Pick a starting quality from rough device capability. */
export function detectQuality(): Quality {
  try {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const cores = nav.hardwareConcurrency ?? 4;
    const mem = nav.deviceMemory ?? 4;
    const mobile = /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent);
    if (mem <= 2 || cores <= 2) return 'low';
    if (mobile || mem <= 4 || cores <= 4) return 'medium';
    return 'high';
  } catch {
    return 'medium';
  }
}

export function sanitizeNickname(raw: string): string {
  const s = raw.replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  return s;
}

function makeGuestId(): string {
  const a = new Uint8Array(8);
  try { crypto.getRandomValues(a); } catch { for (let i = 0; i < 8; i++) a[i] = Math.floor(Math.random() * 256); }
  return 'guest-' + Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function freshSave(): SaveData {
  const id = makeGuestId();
  return {
    v: SAVE_VERSION, guestId: id, nickname: 'Guest' + id.slice(-4).toUpperCase(), avatar: 0, character: 'runner',
    firstRunDone: false, levels: {}, achievements: {},
    stats: { totalDeaths: 0, totalClears: 0, longestSurvival: 0, panicClears: 0 },
    settings: defaultSettings(detectQuality()),
    wallet: { tokens: 10, at: Date.now() },
    dailyBonusAt: 0,
    coins: 0,
    trail: 'none',
    beam: 'warm',
    ownedCosmetics: [],
    missions: { date: '', progress: {}, claimed: {} },
    dailyStreak: 0,
    lastDailyDate: '',
    endlessBestRooms: 0,
    endlessBestScore: 0,
    syncCode: '',
    loginStreak: 0,
    lastStreakDate: '',
    rewardedAdsDate: '',
    rewardedAdsCount: 0,
    pgsLinked: false,
    bossClears: 0,
  };
}

const num = (x: unknown, d: number, lo: number, hi: number) => (typeof x === 'number' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);

/** Merge arbitrary parsed JSON into a valid SaveData (also acts as migration entry point). */
export function normalize(raw: unknown): SaveData {
  const base = freshSave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, any>;
  const out: SaveData = { ...base };
  if (typeof r.guestId === 'string' && /^guest-[0-9a-f]{16}$/.test(r.guestId)) out.guestId = r.guestId;
  const nick = typeof r.nickname === 'string' ? sanitizeNickname(r.nickname) : '';
  out.nickname = nick || base.nickname;
  out.avatar = Math.floor(num(r.avatar, 0, 0, 5));
  out.character = typeof r.character === 'string' ? r.character : 'runner';
  out.firstRunDone = !!r.firstRunDone;
  if (r.levels && typeof r.levels === 'object') {
    for (const [id, v] of Object.entries<any>(r.levels)) {
      if (!v || typeof v !== 'object') continue;
      out.levels[id] = {
        cleared: !!v.cleared,
        bestTime: typeof v.bestTime === 'number' && v.bestTime > 0 ? v.bestTime : null,
        bestScore: num(v.bestScore, 0, 0, 1e7),
        bestStars: Math.floor(num(v.bestStars, 0, 0, 3)) as 0 | 1 | 2 | 3,
        fewestDeaths: typeof v.fewestDeaths === 'number' ? Math.max(0, Math.floor(v.fewestDeaths)) : null,
        bestShards: Math.floor(num(v.bestShards, 0, 0, 99)),
        attempts: Math.floor(num(v.attempts, 0, 0, 1e6)),
        ...(typeof v.ghost === 'string' && v.ghost.length < 60000 ? { ghost: v.ghost } : {}),
      };
    }
  }
  if (r.wallet && typeof r.wallet === 'object') out.wallet = { tokens: Math.floor(num(r.wallet.tokens, 10, 0, 10)), at: Math.min(Date.now(), num(r.wallet.at, Date.now(), 0, 1e15)) };
  out.dailyBonusAt = Math.min(Date.now(), Math.floor(num(r.dailyBonusAt, 0, 0, 1e15)));
  out.coins = Math.floor(num(r.coins, 0, 0, 1e7));
  out.trail = typeof r.trail === 'string' && r.trail.length < 24 ? r.trail : 'none';
  out.beam = typeof r.beam === 'string' && r.beam.length < 24 ? r.beam : 'warm';
  out.ownedCosmetics = Array.isArray(r.ownedCosmetics) ? r.ownedCosmetics.filter((x: unknown): x is string => typeof x === 'string' && x.length < 40).slice(0, 100) : [];
  if (r.missions && typeof r.missions === 'object') {
    const m = r.missions as Record<string, any>;
    const prog: Record<string, number> = {};
    const clm: Record<string, boolean> = {};
    if (m.progress && typeof m.progress === 'object') for (const [k, v] of Object.entries(m.progress)) if (typeof v === 'number' && isFinite(v)) prog[k] = Math.max(0, Math.floor(v));
    if (m.claimed && typeof m.claimed === 'object') for (const [k, v] of Object.entries(m.claimed)) if (v) clm[k] = true;
    out.missions = { date: typeof m.date === 'string' ? m.date.slice(0, 16) : '', progress: prog, claimed: clm };
  }
  out.dailyStreak = Math.floor(num(r.dailyStreak, 0, 0, 9999));
  out.lastDailyDate = typeof r.lastDailyDate === 'string' ? r.lastDailyDate.slice(0, 16) : '';
  out.endlessBestRooms = Math.floor(num(r.endlessBestRooms, 0, 0, 9999));
  out.endlessBestScore = Math.floor(num(r.endlessBestScore, 0, 0, 1e8));
  out.syncCode = typeof r.syncCode === 'string' ? r.syncCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) : '';
  out.loginStreak = Math.floor(num(r.loginStreak, 0, 0, 365));
  out.lastStreakDate = typeof r.lastStreakDate === 'string' ? r.lastStreakDate.slice(0, 16) : '';
  out.rewardedAdsDate = typeof r.rewardedAdsDate === 'string' ? r.rewardedAdsDate.slice(0, 16) : '';
  out.rewardedAdsCount = Math.floor(num(r.rewardedAdsCount, 0, 0, 50));
  out.pgsLinked = !!r.pgsLinked;
  out.bossClears = Math.floor(num(r.bossClears, 0, 0, 9999));
  if (r.achievements && typeof r.achievements === 'object') for (const [k, v] of Object.entries<any>(r.achievements)) if (typeof v === 'number') out.achievements[k] = v;
  if (r.stats && typeof r.stats === 'object') {
    out.stats = {
      totalDeaths: Math.floor(num(r.stats.totalDeaths, 0, 0, 1e9)),
      totalClears: Math.floor(num(r.stats.totalClears, 0, 0, 1e9)),
      longestSurvival: num(r.stats.longestSurvival, 0, 0, 1e6),
      panicClears: Math.floor(num(r.stats.panicClears, 0, 0, 1e9)),
    };
  }
  const d = base.settings;
  const s = (r.settings && typeof r.settings === 'object' ? r.settings : {}) as Record<string, any>;
  const q: Quality = s.quality === 'low' || s.quality === 'medium' || s.quality === 'high' ? s.quality : d.quality;
  out.settings = {
    quality: q,
    shadows: typeof s.shadows === 'boolean' ? s.shadows : d.shadows,
    effects: ([0, 1, 2].includes(s.effects) ? s.effects : d.effects) as 0 | 1 | 2,
    resScale: num(s.resScale, d.resScale, 0.5, 1),
    fps: s.fps === 30 ? 30 : 60,
    master: num(s.master, d.master, 0, 1), music: num(s.music, d.music, 0, 1), sfx: num(s.sfx, d.sfx, 0, 1), ambient: num(s.ambient, d.ambient, 0, 1),
    mute: !!s.mute,
    joySens: num(s.joySens, 1, 0.6, 1.4), layout: s.layout === 'left' ? 'left' : 'right', moveMode: s.moveMode === 'grid' ? 'grid' : 'screen', autoQuality: s.autoQuality !== false, ghost: s.ghost !== false, minimap: s.minimap !== false, onlineSync: s.onlineSync !== false, camera: (['classic', 'iso', 'third', 'first', 'visitor'] as const).find((m) => m === s.camera) ?? 'third', horror: s.horror === 0 ? 0 : s.horror === 2 ? 2 : 1, avatar: s.avatar === 'female' ? 'female' : 'male', horrorLevels: s.horrorLevels === 0 ? 0 : s.horrorLevels === 1 ? 1 : 2, theme: typeof s.theme === 'string' && THEME_IDS.includes(s.theme) ? s.theme : 'auto', btnSize: num(s.btnSize, 1, 0.8, 1.4), camSens: num(s.camSens, 1, 0.5, 1.5),
    reducedShake: !!s.reducedShake, reducedFlash: !!s.reducedFlash, subtitles: s.subtitles !== false, haptics: s.haptics !== false,
    hapticIntensity: num(s.hapticIntensity, 1, 0.4, 1), colorblind: !!s.colorblind, textSize: num(s.textSize, 1, 0.9, 1.4), language: 'en',
  };
  out.v = SAVE_VERSION;
  return out;
}

// ------------------------------------------------------------ store
let storageOk = true;
let version = 0;
const listeners = new Set<() => void>();
let data: SaveData = load();

function load(): SaveData {
  try {
    const txt = localStorage.getItem(SAVE_KEY);
    if (!txt) return freshSave();
    try {
      return normalize(JSON.parse(txt));
    } catch {
      // corrupted: keep a backup for recovery, start clean
      try { localStorage.setItem(SAVE_KEY + '.corrupt', txt); } catch { /* ignore */ }
      return freshSave();
    }
  } catch {
    storageOk = false; // storage blocked (private mode etc.): game still works, progress won't persist
    return freshSave();
  }
}

function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); storageOk = true; } catch { storageOk = false; }
}

export const getSave = () => data;
export const isStorageOk = () => storageOk;

export function updateSave(fn: (d: SaveData) => void) {
  const next = structuredClone(data);
  fn(next);
  data = normalize(next);
  version++;
  persist();
  listeners.forEach((l) => l());
}

export function resetSave() {
  data = freshSave();
  version++;
  persist();
  listeners.forEach((l) => l());
}

export function replaceSave(next: SaveData) {
  data = normalize(next);
  version++;
  persist();
  listeners.forEach((l) => l());
}

export function useSave(): SaveData {
  useSyncExternalStore(
    (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => version,
  );
  return data;
}

export const emptyRecord = (): LevelRecord => ({ cleared: false, bestTime: null, bestScore: 0, bestStars: 0, fewestDeaths: null, bestShards: 0, attempts: 0 });
