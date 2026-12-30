// Cosmetic Armory & Coin Economy — 100% earned via gameplay (zero pay-to-win).
import { updateSave, getSave } from '../save/save';

export interface TrailDef {
  id: string;
  name: string;
  color: string;
  color2: string;
  cost: number;
  desc: string;
}

export interface BeamDef {
  id: string;
  name: string;
  hex: string;
  rgb: [number, number, number];
  cost: number;
  desc: string;
}

export interface ExtraSkinDef {
  id: string;
  name: string;
  body: string;
  accent: string;
  cost: number;
  hint: string;
}

export const TRAILS: TrailDef[] = [
  { id: 'none', name: 'Standard', color: '#9aa4b2', color2: '#6b7585', cost: 0, desc: 'Subtle concrete dust' },
  { id: 'cyan', name: 'Cyan Pulse', color: '#4fe0d0', color2: '#1ea3c8', cost: 120, desc: 'Electric cryo sparks' },
  { id: 'ember', name: 'Ember Sparks', color: '#ff8a3d', color2: '#ff3b4a', cost: 180, desc: 'Hot furnace cinders' },
  { id: 'neon', name: 'Neon Glitch', color: '#ff5fa2', color2: '#6cf5e5', cost: 240, desc: 'Arcade chroma burst' },
  { id: 'void', name: 'Void Mist', color: '#9b7dff', color2: '#3f2885', cost: 300, desc: 'Shadow rift embers' },
  { id: 'gold', name: 'Solar Gold', color: '#ffd84a', color2: '#ff9f1c', cost: 420, desc: 'Radiant gilded wake' },
];

export const BEAMS: BeamDef[] = [
  { id: 'warm', name: 'Tactical Warm', hex: '#fff0d6', rgb: [2.1, 1.98, 1.72], cost: 0, desc: 'Classic halogen tactical beam' },
  { id: 'cyan', name: 'Ice Cyan', hex: '#7df6ff', rgb: [1.1, 2.15, 2.25], cost: 100, desc: 'High-contrast cryo beam' },
  { id: 'crimson', name: 'Hunter Red', hex: '#ff6470', rgb: [2.25, 0.72, 0.78], cost: 160, desc: 'Tactical night-vision crimson' },
  { id: 'uv', name: 'UV Violet', hex: '#c084ff', rgb: [1.75, 1.05, 2.35], cost: 220, desc: 'Ultraviolet anomaly scanner' },
  { id: 'bio', name: 'Bio Emerald', hex: '#6eff9e', rgb: [0.95, 2.25, 1.35], cost: 260, desc: 'Phosphor bio-lab beam' },
  { id: 'solar', name: 'Solar Gold', hex: '#ffe169', rgb: [2.35, 1.95, 0.92], cost: 340, desc: 'High-lumen amber flood' },
];

export const SHOP_SKINS: ExtraSkinDef[] = [
  { id: 'frost', name: 'Cyber Frost', body: '#66d9ff', accent: '#0b2236', cost: 160, hint: '160 ◈' },
  { id: 'hazmat', name: 'Toxic Hazmat', body: '#92f244', accent: '#1a2b0d', cost: 220, hint: '220 ◈' },
  { id: 'solar', name: 'Solar Flare', body: '#ff6b35', accent: '#2e1008', cost: 280, hint: '280 ◈' },
  { id: 'obsidian', name: 'Stealth Ops', body: '#3a4659', accent: '#090d14', cost: 360, hint: '360 ◈' },
  { id: 'royal', name: 'Royal Phantom', body: '#d978ff', accent: '#210c30', cost: 480, hint: '480 ◈' },
  { id: 'apex_gold', name: 'Golden Apex', body: '#ffd84a', accent: '#2b1904', cost: 650, hint: '7-Day Streak or 650 ◈' },
];

export const getTrail = (id: string): TrailDef => TRAILS.find((t) => t.id === id) ?? TRAILS[0];
export const getBeam = (id: string): BeamDef => BEAMS.find((b) => b.id === id) ?? BEAMS[0];

/** Coins awarded for completing a level run. */
export function runCoins(stars: number, deaths: number, shards: number, nearMisses: number, daily = false): number {
  const base = 50 + stars * 25 + shards * 25 + (deaths === 0 ? 40 : 0) + Math.min(200, nearMisses * 10);
  return daily ? base + 150 : base;
}

export function buyCosmetic(kind: 'skin' | 'trail' | 'beam', id: string): boolean {
  const s = getSave();
  const key = `${kind}:${id}`;
  if (s.ownedCosmetics.includes(key)) return true;
  const cost = kind === 'skin'
    ? (SHOP_SKINS.find((x) => x.id === id)?.cost ?? Infinity)
    : kind === 'trail'
      ? (TRAILS.find((x) => x.id === id)?.cost ?? Infinity)
      : (BEAMS.find((x) => x.id === id)?.cost ?? Infinity);
  if (cost === 0) return true;
  if (s.coins < cost) return false;
  updateSave((d) => {
    if (d.coins < cost) return;
    d.coins -= cost;
    if (!d.ownedCosmetics.includes(key)) d.ownedCosmetics.push(key);
    if (kind === 'skin') d.character = id;
    else if (kind === 'trail') d.trail = id;
    else d.beam = id;
  });
  return true;
}
