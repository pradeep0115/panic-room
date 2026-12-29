// Daily Challenge Gauntlet & Endless Survival Mode generators.
import { ALL_LEVELS } from '../levels';
import type { LevelDef } from '../levels/types';
import { todayKey } from '../../systems/missions/missions';

export type PlayMode = 'campaign' | 'daily' | 'endless';

export interface DailyChallengeDef {
  date: string;
  level: LevelDef;
  modifierName: string;
  modifierDesc: string;
  speedScale: number;
  forceHorror: boolean;
  oneLife: boolean;
}

const MODIFIERS: { name: string; desc: string; speed: number; horror: boolean; oneLife: boolean }[] = [
  { name: 'OVERCLOCK 1.2×', desc: 'All traps run 20% faster — sharp reflexes win.', speed: 1.2, horror: false, oneLife: false },
  { name: 'BLACKOUT GAUNTLET', desc: 'Forced darkness + flashlight beam + Stalker threat.', speed: 1.08, horror: true, oneLife: false },
  { name: 'SUDDEN DEATH', desc: 'One life only. Survive without a single slip.', speed: 1.1, horror: false, oneLife: true },
  { name: 'NIGHTMARE OVERDRIVE', desc: 'Darkness + 15% faster traps for 3× glory.', speed: 1.15, horror: true, oneLife: false },
];

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/** Same deterministic Daily Challenge room & modifier for every player worldwide on `date`. */
export function dailyChallengeFor(date = todayKey()): DailyChallengeDef {
  const h = hashStr('daily:' + date);
  const idx = h % ALL_LEVELS.length;
  const mod = MODIFIERS[(h >>> 8) % MODIFIERS.length];
  return {
    date,
    level: ALL_LEVELS[idx],
    modifierName: mod.name,
    modifierDesc: mod.desc,
    speedScale: mod.speed,
    forceHorror: mod.horror,
    oneLife: mod.oneLife,
  };
}

/** Picks the next escalating room for Endless Survival (never repeating recent rooms). */
export function nextEndlessLevel(roomNum: number, seenIds: string[], seed = Date.now()): { level: LevelDef; speedScale: number } {
  const minDiff = Math.min(4, 1 + Math.floor(roomNum / 3));
  const pool = ALL_LEVELS.filter((l) => l.difficulty >= minDiff && !seenIds.includes(l.id));
  const src = pool.length ? pool : ALL_LEVELS.filter((l) => !seenIds.includes(l.id));
  const finalPool = src.length ? src : ALL_LEVELS;
  const h = hashStr(`endless:${seed}:${roomNum}`);
  const level = finalPool[h % finalPool.length];
  const speedScale = Math.min(1.6, 1 + roomNum * 0.06);
  return { level, speedScale };
}
