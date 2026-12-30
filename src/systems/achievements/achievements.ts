import { ALL_LEVELS } from '../../game/levels';
import type { RunResult } from '../../game/scoring/scoring';
import type { SaveData } from '../save/save';

export interface AchievementDef { id: string; name: string; desc: string; reward?: string }

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-escape', name: 'First Escape', desc: 'Clear any level.' },
  { id: 'trap-survivor', name: 'Trap Survivor', desc: 'Die 10 times. Learn from each one.' },
  { id: 'no-death', name: 'No Death Run', desc: 'Clear a level without dying.', reward: 'skin:ghost' },
  { id: 'perfect', name: 'First Perfect Level', desc: 'Earn 3 stars on a level.' },
  { id: 'speed', name: 'Speed Runner', desc: 'Clear a level in under 70% of its target time.' },
  { id: 'shard-hunter', name: 'Shard Hunter', desc: 'Collect every shard in a level.' },
  { id: 'ghost-racer', name: 'Ghost Racer', desc: 'Beat your personal best time on a cleared level.' },
  { id: 'panic-master', name: 'Panic Master', desc: 'Escape the Panic Room.', reward: 'skin:hazard' },
  { id: 'world-explorer', name: 'World Explorer', desc: 'Clear every level of The Unknown Facility.', reward: 'skin:neon' },
  { id: 'mansion-clear', name: 'Mansion Survivor', desc: 'Clear every level of The Haunted Mansion.', reward: 'skin:crimson' },
  { id: 'horror-survivor', name: 'Into the Dark', desc: 'Clear a HORROR level on FULL intensity.', reward: 'skin:shadow' },
  { id: 'veteran', name: 'Facility Veteran', desc: 'Clear 25 levels across any worlds.', reward: 'skin:gold' },
  { id: 'master', name: 'Labyrinth Master', desc: 'Clear 50 levels across any worlds.' },
  { id: 'adrenaline', name: 'Adrenaline Rush', desc: 'Reach a 3× Near-Miss combo in a single run.' },
  { id: 'daily-hero', name: 'Daily Challenger', desc: 'Complete a Daily Challenge room.' },
  { id: 'endless-five', name: 'Unstoppable', desc: 'Survive 5 rooms in Endless Survival.' },
  { id: 'boss-slayer', name: 'Boss Slayer', desc: 'Restore power and survive a Sector Boss Floor (F10–F100).' },
  { id: 'apex-conqueror', name: 'Apex Conqueror', desc: 'Defeat the Apex Overseer on Floor 100.' },
];

export interface EvalContext { horrorFull?: boolean; beatBest?: boolean; maxCombo?: number; dailyClear?: boolean; endlessRooms?: number; bossFloor?: boolean; floorNum?: number }

/** Returns ids newly earned by this state change. */
export function evaluate(save: SaveData, run: RunResult | null, ctx?: EvalContext): string[] {
  const have = save.achievements;
  const got: string[] = [];
  const grant = (id: string) => { if (!have[id]) got.push(id); };
  if (save.stats.totalClears > 0) grant('first-escape');
  if (save.stats.totalDeaths >= 10) grant('trap-survivor');
  if (run) {
    const lvl = ALL_LEVELS.find((l) => l.id === run.levelId);
    if (run.deaths === 0) grant('no-death');
    if (run.stars === 3) grant('perfect');
    if (lvl && run.time < lvl.timeTarget * 0.7) grant('speed');
    if (run.shardsTotal > 0 && run.shards >= run.shardsTotal) grant('shard-hunter');
    if (ctx?.beatBest) grant('ghost-racer');
    if (lvl?.panic) grant('panic-master');
    if (lvl?.horror && ctx?.horrorFull) grant('horror-survivor');
    if ((ctx?.maxCombo ?? 0) >= 3) grant('adrenaline');
    if (ctx?.dailyClear) grant('daily-hero');
    if (ctx?.bossFloor || (ctx?.floorNum && ctx.floorNum % 10 === 0)) grant('boss-slayer');
    if (ctx?.floorNum === 100) grant('apex-conqueror');
  }
  if ((ctx?.endlessRooms ?? save.endlessBestRooms) >= 5) grant('endless-five');
  const clearedCount = ALL_LEVELS.filter((l) => save.levels[l.id]?.cleared).length;
  if (ALL_LEVELS.filter((l) => l.world === 'facility').every((l) => save.levels[l.id]?.cleared)) grant('world-explorer');
  if (ALL_LEVELS.filter((l) => l.world === 'mansion').every((l) => save.levels[l.id]?.cleared)) grant('mansion-clear');
  if (clearedCount >= 25) grant('veteran');
  if (clearedCount >= 50) grant('master');
  return got;
}

export const SKINS = [
  { id: 'runner', name: 'Runner', body: '#4fe0d0', accent: '#0e2a33', unlock: null as string | null, hint: 'Default' },
  { id: 'hazard', name: 'Hazard Orange', body: '#ff9f1c', accent: '#2a1a05', unlock: 'panic-master', hint: 'Escape the Panic Room' },
  { id: 'ghost', name: 'Pale Ghost', body: '#e6ecf5', accent: '#2a3140', unlock: 'no-death', hint: 'Clear a level without dying' },
  { id: 'neon', name: 'Neon Pink', body: '#ff5fa2', accent: '#2d0a1c', unlock: 'world-explorer', hint: 'Clear all World 1 levels' },
  { id: 'crimson', name: 'Crimson Velvet', body: '#c92a3e', accent: '#240812', unlock: 'mansion-clear', hint: 'Clear all World 2 levels' },
  { id: 'shadow', name: 'Abyss Walker', body: '#7c6cff', accent: '#120d26', unlock: 'horror-survivor', hint: 'Clear a HORROR level (FULL)' },
  { id: 'gold', name: 'Golden Runner', body: '#ffd24d', accent: '#332406', unlock: 'veteran', hint: 'Clear 25 levels' },
];
