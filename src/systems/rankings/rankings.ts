import { ALL_LEVELS } from '../../game/levels';
import type { SaveData } from '../save/save';

export const RANKS = [
  { name: 'Rookie', min: 0 },
  { name: 'Survivor', min: 100 },
  { name: 'Fearless', min: 250 },
  { name: 'Phantom', min: 450 },
  { name: 'Nightmare', min: 700 },
  { name: 'Unbreakable', min: 1000 },
  { name: 'Legend', min: 2500 },
  { name: 'Apex', min: 5000 },
] as const;

/**
 * Rank points are DERIVED from verified results (best stars + clears + achievements),
 * not accumulated per attempt, so repeatedly opening or replaying a level cannot farm RP.
 * These are LOCAL records only - not verified global rankings.
 */
export function rankPoints(save: SaveData): number {
  let rp = 0;
  for (const lvl of ALL_LEVELS) {
    const r = save.levels[lvl.id];
    if (!r?.cleared) continue;
    rp += 30 + r.bestStars * 40 + lvl.difficulty * 10;
  }
  rp += Object.keys(save.achievements).length * 25;
  return rp;
}

export function rankInfo(rp: number) {
  let idx = 0;
  for (let i = 0; i < RANKS.length; i++) if (rp >= RANKS[i].min) idx = i;
  const next = RANKS[idx + 1];
  return { index: idx, name: RANKS[idx].name, rp, next: next ? next.name : null, toNext: next ? next.min - rp : 0, floor: RANKS[idx].min, ceil: next ? next.min : RANKS[idx].min };
}

export const totalCleared = (save: SaveData) => ALL_LEVELS.filter((l) => save.levels[l.id]?.cleared).length;
export const totalScore = (save: SaveData) => ALL_LEVELS.reduce((a, l) => a + (save.levels[l.id]?.bestScore ?? 0), 0);

export function isWorldUnlocked(save: SaveData, worldId: string): boolean {
  const first = ALL_LEVELS.find((l) => l.world === worldId);
  return first ? isUnlocked(save, first.id) : false;
}

export function isUnlocked(save: SaveData, levelId: string): boolean {
  const i = ALL_LEVELS.findIndex((l) => l.id === levelId);
  if (i <= 0) return i === 0;
  if (save.levels[ALL_LEVELS[i - 1].id]?.cleared) return true;
  // a new world opens once at least 5 levels of the previous world are cleared (so one hard level never walls you off)
  const me = ALL_LEVELS[i], prev = ALL_LEVELS[i - 1];
  if (me.world !== prev.world) return ALL_LEVELS.filter((l) => l.world === prev.world && save.levels[l.id]?.cleared).length >= 5;
  return false;
}
