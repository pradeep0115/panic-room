import { WORLD_1, LEVELS_W1 } from './world1';
import { WORLD_2, LEVELS_W2 } from './world2';
import { GENERATED_WORLDS } from './worlds3to10';
import type { LevelDef, WorldDef } from './types';

/** Planned worlds are listed (locked, "coming soon") but not playable yet. */
export const planned = (id: string, name: string, tagline: string, color: string): WorldDef => ({
  id,
  name,
  tagline,
  intro: 'Not built yet.',
  reward: 'TBD',
  palette: { floor: color, floor2: color, wall: color, accent: color, danger: '#ff3b4a', fog: '#0a0a10' },
  playable: false,
  levels: [],
});

export const WORLDS: WorldDef[] = [
  WORLD_1,
  WORLD_2,
  ...GENERATED_WORLDS,
];

export const ALL_LEVELS: LevelDef[] = [...LEVELS_W1, ...LEVELS_W2, ...GENERATED_WORLDS.flatMap((w) => w.levels)];
export const getLevel = (id: string): LevelDef | undefined => ALL_LEVELS.find((l) => l.id === id);
export const getWorld = (id: string): WorldDef | undefined => WORLDS.find((w) => w.id === id);
export const nextLevelId = (id: string): string | null => {
  const i = ALL_LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < ALL_LEVELS.length ? ALL_LEVELS[i + 1].id : null;
};
