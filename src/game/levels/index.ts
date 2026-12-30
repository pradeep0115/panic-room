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
export const floorNumber = (id: string): number => Math.max(1, ALL_LEVELS.findIndex((l) => l.id === id) + 1);

/** HORROR levels: same fair, bot-validated layouts, but played in forced darkness with extra (cosmetic) scares. */
export const HORROR_INTROS: Record<string, string> = {
  'w2-l2': 'The portraits stopped watching you. They are watching something behind you.',
  'w3-l6': 'Something in the water is keeping pace with you.',
  'w4-l6': 'Drawer eleven is open. It was not open when you came in.',
  'w5-l6': 'The screens all show the same room. Your room. From behind.',
  'w6-l6': 'Dry whispering in the walls. It knows your name.',
  'w7-l6': 'The lights failed. Something in the dark did not.',
  'w8-l6': 'The music box is playing. Nobody wound it.',
  'w9-l6': 'In the void, a shape that is also looking for the exit. Or for you.',
  'w10-l6': 'The heat is not coming from the furnaces.',
  'w11-l6': 'Everyone left in a hurry. They left the doors open for you.',
};
for (const l of ALL_LEVELS) {
  const t = HORROR_INTROS[l.id];
  if (t) { l.horror = true; l.intro = t; l.trapTypes = ['HORROR', ...l.trapTypes]; }
}
