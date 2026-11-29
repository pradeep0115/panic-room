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
  { id: 'panic-master', name: 'Panic Master', desc: 'Escape the Panic Room.', reward: 'skin:hazard' },
  { id: 'world-explorer', name: 'World Explorer', desc: 'Clear every level of The Unknown Facility.', reward: 'skin:neon' },
];

/** Returns ids newly earned by this state change. */
export function evaluate(save: SaveData, run: RunResult | null): string[] {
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
    if (lvl?.panic) grant('panic-master');
  }
  if (ALL_LEVELS.filter((l) => l.world === 'facility').every((l) => save.levels[l.id]?.cleared)) grant('world-explorer');
  return got;
}

export const SKINS = [
  { id: 'runner', name: 'Runner', body: '#4fe0d0', accent: '#0e2a33', unlock: null as string | null, hint: 'Default' },
  { id: 'hazard', name: 'Hazard Orange', body: '#ff9f1c', accent: '#2a1a05', unlock: 'panic-master', hint: 'Escape the Panic Room' },
  { id: 'ghost', name: 'Pale Ghost', body: '#e6ecf5', accent: '#2a3140', unlock: 'no-death', hint: 'Clear a level without dying' },
  { id: 'neon', name: 'Neon Pink', body: '#ff5fa2', accent: '#2d0a1c', unlock: 'world-explorer', hint: 'Clear all World 1 levels' },
];
