import { grid } from './builder';
import type { Deco, LevelDef, WorldDef } from './types';

const W = 'mansion';
const ch = (rows: string[], x: number, y: number) => rows[y]?.[x] ?? '.';

/** Deterministic set-dressing for the mansion: framed portraits, doors, candle pools, cobwebs of mist, drips. Purely visual. */
function mansionDeco(rows: string[]): Deco[] {
  const out: Deco[] = [];
  const h = (a: number, b: number) => ((a * 73856093) ^ (b * 19349663)) >>> 0;
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
    const c = ch(rows, x, y);
    const open = (q: string) => q !== 'W' && q !== 'M' && q !== '.';
    if (c === 'W' && open(ch(rows, x, y + 1))) {
      const k = h(x, y) % 11;
      if (k === 0) out.push({ k: 'door', x, y, f: 'y', v: 0 });
      else if (k === 1 || k === 2) out.push({ k: 'sign', x, y, f: 'y', v: 4 }); // portrait
      else if (k === 3) out.push({ k: 'lamp', x, y, f: 'y' });
      else if (k === 4) out.push({ k: 'vent', x, y, f: 'y', v: 1 });
    }
    if (c === 'W' && open(ch(rows, x + 1, y)) && ch(rows, x + 1, y) !== 'W') {
      const k = h(x + 5, y) % 13;
      if (k === 0) out.push({ k: 'sign', x, y, f: 'x', v: 4 });
      else if (k === 1) out.push({ k: 'door', x, y, f: 'x', v: 0 });
    }
    if (c === '#' || c === 'S') {
      const k = h(x, y + 9) % 41;
      if (k === 0) out.push({ k: 'light', x, y, v: 4 });
      else if (k === 1) out.push({ k: 'stain', x: x + 0.5, y: y + 0.5, v: 0.4 });
      else if (k === 2) out.push({ k: 'debris', x: x + 0.5, y: y + 0.5 });
      else if (k === 3) out.push({ k: 'drip', x: x + 0.5, y: y + 0.5 });
      else if (k === 4) out.push({ k: 'steam', x: x + 0.5, y: y + 0.5 });
      else if (k === 5) out.push({ k: 'puddle', x: x + 0.5, y: y + 0.5, v: 0.4 });
    }
  }
  return out;
}

const room = (w: number, h: number) => grid(w, h).rect(0, 1, w - 1, h - 1, 'W');

// ---- 1. Foyer
const l1 = room(30, 12)
  .rect(2, 3, 8, 9, '#').rect(9, 5, 19, 7, '#').rect(12, 5, 12, 7, 'H').rect(15, 5, 17, 7, 'C')
  .rect(20, 3, 28, 9, '#').rect(22, 10, 24, 10, '#')
  .set(7, 9, 'B').set(8, 9, 'B').set(26, 9, 'B').set(27, 9, 'B')
  .set(4, 6, 'S').set(6, 4, 'i').set(13, 5, 'i').set(10, 6, 'X')
  .set(14, 6, 'K').set(23, 10, 'F').set(26, 5, 'E');
// ---- 2. Gallery of Eyes
const l2 = room(34, 12)
  .rect(2, 3, 8, 9, '#').rect(9, 5, 28, 7, '#').rect(11, 5, 11, 7, 'H')
  .rect(14, 3, 16, 4, '#').rect(23, 5, 26, 7, 'T')
  .rect(29, 3, 32, 9, '#')
  .set(2, 9, 'B').set(3, 9, 'B').set(8, 9, 'B').set(31, 9, 'B')
  .set(4, 6, 'S').set(5, 4, 'i').set(12, 6, 'i')
  .set(14, 4, 'K').set(16, 3, 'F').set(31, 6, 'E');
// ---- 3. Dining Hall of Plates
const l3 = room(34, 12)
  .rect(2, 3, 9, 9, '#').rect(10, 5, 17, 5, '#').rect(18, 3, 23, 8, '#').rect(24, 5, 27, 5, '#').rect(28, 3, 32, 8, '#')
  .rect(20, 5, 22, 5, 'T')
  .set(3, 3, 'B').set(4, 3, 'B').set(9, 9, 'B').set(18, 8, 'B').set(19, 8, 'B').set(31, 8, 'B').set(30, 3, 'B')
  .set(4, 6, 'S').set(5, 4, 'i').set(10, 5, 'i')
  .set(11, 5, 'P').set(14, 5, 'P').set(25, 5, 'P')
  .set(19, 4, 'X').set(19, 7, 'K').set(30, 7, 'K').set(31, 5, 'E');
// ---- 4. The Cellar Stairs
const l4 = room(36, 12)
  .rect(2, 3, 8, 9, '#').rect(9, 5, 17, 6, '#').rect(18, 5, 18, 6, 'H')
  .rect(20, 5, 21, 6, 'C').rect(23, 5, 24, 6, 'C').rect(26, 5, 27, 6, 'C')
  .rect(19, 5, 19, 6, '.').rect(22, 5, 22, 6, '.').rect(25, 5, 25, 6, '.').rect(28, 5, 28, 6, '.')
  .rect(29, 3, 34, 9, '#')
  .set(2, 9, 'B').set(3, 9, 'B').set(8, 9, 'B').set(29, 9, 'B').set(30, 9, 'B')
  .set(4, 6, 'S').set(5, 4, 'i').set(10, 5, 'X').set(30, 4, 'i')
  .set(32, 5, 'V').set(33, 9, 'K').set(34, 8, 'E');
// ---- 5. Midnight Toll
const l5 = room(37, 12)
  .rect(2, 3, 8, 9, '#').rect(9, 5, 13, 6, '#').rect(14, 5, 14, 6, 'D').rect(15, 3, 21, 9, 'R')
  .rect(22, 5, 27, 6, '#').rect(28, 7, 28, 8, '#').rect(28, 3, 34, 8, '#')
  .set(19, 8, 'A').set(2, 9, 'B').set(3, 9, 'B').set(8, 9, 'B').set(34, 8, 'B')
  .set(4, 6, 'S').set(5, 3, 'i').set(16, 3, 'i')
  .set(29, 8, 'F').set(32, 7, 'K').set(33, 5, 'E');

const base = { world: W } as const;
const rowsOf = (g: { rows(): string[] }) => g.rows();
const mk = (g: ReturnType<typeof room>, o: Omit<LevelDef, 'world' | 'rows' | 'deco' | 'width' | 'height'>): LevelDef => {
  const rows = rowsOf(g);
  return { ...base, ...o, width: rows[0].length, height: rows.length, rows, deco: mansionDeco(rows) };
};

export const LEVELS_W2: LevelDef[] = [
  mk(l1, { id: 'w2-l1', index: 1, name: 'The Foyer', difficulty: 2, timeTarget: 32,
    intro: 'The door locked behind you. It was polite about it.', objective: 'Find the way out. Not every door is an invitation.',
    clues: ['Floorboards that creak will give way. The pale cracked ones are already tired.', 'The doorway in the side room smells of fresh paint.'], traps: [],
    trapTypes: ['collapse floor', 'fake exit', 'fake checkpoint'] }),
  mk(l2, { id: 'w2-l2', index: 2, name: 'Gallery of Eyes', difficulty: 3, timeTarget: 40,
    intro: 'Every portrait follows you. One of the lasers does too.', objective: 'Cross the gallery. Mind the glowing floor.',
    clues: ['The beams sweep along the hall. Wait for a gap, then run.', 'Purple floor boards scramble your steps.'],
    traps: [
      { id: 'laser-a', kind: 'laser', x: 15, y: 6.5, axis: 'x', range: 2.4, speed: 1.1, phase: 0, span: 3 },
      { id: 'laser-b', kind: 'laser', x: 20, y: 6.5, axis: 'x', range: 2.0, speed: 1.3, phase: Math.PI, span: 3 },
      { id: 'flip-1', kind: 'reverse', x: 23, y: 5, w: 4, h: 3, duration: 2.6 },
    ], trapTypes: ['laser', 'control prank', 'fake exit'] }),
  mk(l3, { id: 'w2-l3', index: 3, name: 'Dinner Is Served', difficulty: 3, timeTarget: 46,
    intro: 'The table is set. The ceiling has opinions about guests.', objective: 'Cross the dining hall and escape.',
    clues: ['Brass plates trigger the chandeliers. A growing red shadow shows where one lands.', 'Three plates this time. Keep moving.'],
    traps: [
      { id: 'plate-a', kind: 'plate', x: 11, y: 5, target: [13, 5], delay: 0.9 },
      { id: 'plate-b', kind: 'plate', x: 14, y: 5, target: [15, 5], delay: 0.9 },
      { id: 'plate-c', kind: 'plate', x: 25, y: 5, target: [26, 5], delay: 0.8 },
      { id: 'flip-1', kind: 'reverse', x: 20, y: 5, w: 3, h: 1, duration: 3.0 },
    ], trapTypes: ['pressure plate', 'falling chandelier', 'control prank', 'fake checkpoint'] }),
  mk(l4, { id: 'w2-l4', index: 4, name: 'Cellar Stairs', difficulty: 4, timeTarget: 52,
    intro: 'Down here the floor is mostly a suggestion.', objective: 'Cross the cellar. Find the real exit.',
    clues: ['Saws hover at knee height. Hop over them.', 'A real exit hums. A false one only looks proud of itself.'],
    traps: [
      { id: 'blade-a', kind: 'blade', x: 12.5, y: 6, len: 1.6, speed: 2.3, phase: 0 },
      { id: 'blade-b', kind: 'blade', x: 15.5, y: 5.5, len: 1.6, speed: -2.6, phase: 1.4 },
    ], trapTypes: ['blades', 'collapse stones', 'fake checkpoint', 'false victory'] }),
  mk(l5, { id: 'w2-l5', index: 5, name: 'Midnight Toll', difficulty: 5, timeTarget: 36,
    intro: 'When the clock strikes, the house stops pretending.', objective: 'Pull the lever to unlock the exit, then ESCAPE before the toll ends.',
    clues: ['The lever opens the exit — and wakes the house.', 'Interact at the lever: Enter / E / the lever button.'],
    traps: [
      { id: 'laser-p1', kind: 'laser', x: 24.5, y: 5.5, axis: 'x', range: 1.4, speed: 1.0, phase: 0, span: 2, dormant: true },
      { id: 'laser-p2', kind: 'laser', x: 26.5, y: 5.5, axis: 'x', range: 1.0, speed: 1.2, phase: Math.PI, span: 2, dormant: true },
    ],
    panic: { seconds: 26, laserBoost: 1.5, waveInterval: 0.5, objective: 'THE HOUSE IS AWAKE! Reach the exit!' }, locksExit: true,
    trapTypes: ['alarm / panic mode', 'wave collapse', 'closing doors', 'dormant lasers', 'fake exit'] }),
];

export const WORLD_2: WorldDef = {
  id: W,
  name: 'The Haunted Mansion',
  tagline: 'Every portrait is watching.',
  intro: 'A manor that rearranged itself around you. The candles never burn down. Somebody keeps them lit.',
  reward: 'Bragging rights (new skins soon)',
  palette: { floor: '#4a3328', floor2: '#40291f', wall: '#2c2030', accent: '#ffb347', danger: '#ff3b4a', fog: '#140a10' },
  playable: true,
  levels: LEVELS_W2,
};
