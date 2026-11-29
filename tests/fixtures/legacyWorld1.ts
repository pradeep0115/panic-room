import { grid } from '../../src/game/levels/builder';
import type { LevelDef, WorldDef } from '../../src/game/levels/types';

const W = 'facility';

// ---------- Level 1: Entry Hall (tutorial: move, jump, collapsing floor) ----------
const l1 = grid(23, 9)
  .rect(1, 2, 22, 2, 'W')
  .rect(1, 3, 1, 6, 'W')
  .rect(22, 3, 22, 6, 'W')
  .rect(2, 3, 8, 6, '#')
  .rect(9, 4, 9, 5, 'H')
  .rect(12, 3, 14, 6, '#')
  .rect(15, 4, 17, 5, 'C')
  .rect(18, 3, 21, 6, '#')
  .set(3, 4, 'S')
  .set(5, 3, 'i')
  .set(13, 3, 'i')
  .set(19, 5, 'K')
  .set(21, 4, 'E');

// ---------- Level 2: Wrong Door (fake exit + low laser barriers) ----------
const l2 = grid(26, 12)
  .rect(1, 2, 25, 2, 'W')
  .rect(1, 3, 1, 8, 'W')
  .rect(25, 5, 25, 9, 'W')
  .rect(2, 3, 7, 8, '#')
  .rect(8, 4, 12, 4, '#') // decoy corridor
  .rect(8, 7, 8, 7, '#') // real route
  .rect(9, 5, 19, 5, 'W')
  .rect(9, 6, 19, 8, '#') // laser hall
  .rect(20, 6, 24, 8, '#')
  .set(3, 5, 'S')
  .set(5, 3, 'i')
  .set(10, 4, 'i')
  .set(9, 6, 'i')
  .set(12, 4, 'F')
  .set(22, 8, 'K')
  .set(24, 7, 'E');

// ---------- Level 3: Pressure (plates, falling blocks, reverse controls, fake checkpoint) ----------
const l3 = grid(28, 11)
  .rect(1, 2, 27, 2, 'W')
  .rect(1, 3, 1, 7, 'W')
  .rect(27, 3, 27, 8, 'W')
  .rect(2, 3, 6, 7, '#')
  .rect(7, 4, 13, 4, 'W')
  .rect(7, 5, 12, 5, '#') // plate corridor
  .rect(13, 3, 17, 8, '#') // junction
  .rect(18, 4, 19, 4, 'W')
  .rect(18, 5, 21, 5, '#')
  .rect(15, 5, 17, 5, 'T') // glitch floor = reverse zone clue
  .rect(22, 3, 26, 8, '#')
  .set(3, 5, 'S')
  .set(5, 3, 'i')
  .set(7, 5, 'i')
  .set(14, 4, 'X')
  .set(14, 7, 'K')
  .set(8, 5, 'P')
  .set(11, 5, 'P')
  .set(25, 7, 'K')
  .set(26, 5, 'E');

// ---------- Level 4: False Victory (blades, stepping stones, fake win) ----------
const l4 = grid(30, 12)
  .rect(1, 2, 29, 2, 'W')
  .rect(1, 3, 1, 8, 'W')
  .rect(29, 3, 29, 9, 'W')
  .rect(2, 3, 6, 8, '#')
  .rect(7, 4, 7, 4, 'W')
  .rect(7, 5, 14, 6, '#') // blade corridor
  .rect(8, 4, 14, 4, 'W')
  .rect(15, 5, 15, 6, 'H')
  .rect(17, 5, 18, 6, 'C')
  .rect(20, 5, 21, 6, 'C')
  .rect(23, 3, 28, 9, '#')
  .set(3, 5, 'S')
  .set(5, 3, 'i')
  .set(8, 5, 'X')
  .set(24, 3, 'i')
  .set(26, 5, 'V')
  .set(27, 9, 'K')
  .set(28, 8, 'E');

// ---------- Level 5: Panic Room (alarm, closing doors, wave collapse, boosted lasers) ----------
const l5 = grid(34, 12)
  .rect(1, 2, 33, 2, 'W')
  .rect(1, 3, 1, 8, 'W')
  .rect(33, 3, 33, 8, 'W')
  .rect(2, 3, 6, 8, '#')
  .rect(7, 5, 11, 6, '#')
  .rect(7, 4, 12, 4, 'W')
  .rect(12, 5, 12, 6, 'D')
  .rect(13, 3, 19, 9, 'R')
  .set(16, 4, 'A')
  .rect(20, 5, 25, 6, '#') // laser corridor
  .rect(20, 4, 25, 4, 'W')
  .rect(26, 7, 26, 8, '#') // decoy nook
  .rect(26, 3, 32, 8, '#')
  .set(3, 5, 'S')
  .set(5, 3, 'i')
  .set(14, 3, 'i')
  .set(27, 8, 'F')
  .set(30, 7, 'K')
  .set(31, 5, 'E');

const base = { world: W } as const;

export const LEVELS_W1: LevelDef[] = [
  {
    ...base,
    id: 'w1-l1',
    index: 1,
    name: 'Entry Hall',
    difficulty: 1,
    timeTarget: 22,
    intro: 'Nothing here has been maintained in years. Some of it has been maintained very recently.',
    objective: 'Reach the exit.',
    width: 23,
    height: 9,
    rows: l1.rows(),
    clues: [
      'Move: WASD / arrows / left stick. Jump: Space / JUMP. Gaps up to two tiles are jumpable.',
      'The cracks in this floor look new. Cross quickly and do not linger.',
    ],
    traps: [],
    tutorial: true,
    trapTypes: ['collapse'],
  },
  {
    ...base,
    id: 'w1-l2',
    index: 2,
    name: 'Wrong Door',
    difficulty: 2,
    timeTarget: 28,
    intro: 'One of these doors is lying to you.',
    objective: 'Find the real exit.',
    width: 26,
    height: 12,
    rows: l2.rows(),
    clues: [
      'Real exits hum and glow steadily. If a door flickers, it is nervous.',
      'This door has no hum behind it.',
      'The beams are low. Jump them as they pass.',
    ],
    traps: [
      { id: 'laser-a', kind: 'laser', x: 12.5, y: 7, axis: 'x', range: 2.4, speed: 1.1, phase: 0, span: 3 },
      { id: 'laser-b', kind: 'laser', x: 17.5, y: 7, axis: 'x', range: 2.0, speed: 1.3, phase: Math.PI, span: 3 },
    ],
    trapTypes: ['fake exit', 'laser'],
  },
  {
    ...base,
    id: 'w1-l3',
    index: 3,
    name: 'Pressure',
    difficulty: 3,
    timeTarget: 34,
    intro: 'The floor listens to your footsteps. Keep moving.',
    objective: 'Cross the plate corridor and escape.',
    width: 28,
    height: 11,
    rows: l3.rows(),
    clues: [
      'Yellow plates trigger things overhead. A red shadow shows where it lands.',
      'Do not stand on a plate. Do not stand where the shadow grows.',
    ],
    traps: [
      { id: 'plate-a', kind: 'plate', x: 8, y: 5, target: [10, 5], delay: 0.9 },
      { id: 'plate-b', kind: 'plate', x: 11, y: 5, target: [12, 5], delay: 0.9 },
      { id: 'flip-1', kind: 'reverse', x: 15, y: 5, w: 3, h: 1, duration: 3.2 },
    ],
    trapTypes: ['pressure plate', 'falling block', 'control prank', 'fake checkpoint'],
  },
  {
    ...base,
    id: 'w1-l4',
    index: 4,
    name: 'False Victory',
    difficulty: 4,
    timeTarget: 40,
    intro: 'Celebrate too early and the room will notice.',
    objective: 'Find the real exit. Not every door is a win.',
    width: 30,
    height: 12,
    rows: l4.rows(),
    clues: [
      'Spinning blades hover at knee height. Hop over them.',
      'A real exit hums. A false one only looks proud of itself.',
    ],
    traps: [
      { id: 'blade-a', kind: 'blade', x: 10.5, y: 6, len: 1.6, speed: 2.3, phase: 0 },
      { id: 'blade-b', kind: 'blade', x: 13, y: 5.5, len: 1.6, speed: -2.6, phase: 1.4 },
    ],
    trapTypes: ['blades', 'collapse stones', 'fake checkpoint', 'false victory'],
  },
  {
    ...base,
    id: 'w1-l5',
    index: 5,
    name: 'Panic Room',
    difficulty: 5,
    timeTarget: 30,
    intro: 'The lockdown is not a malfunction. It is a feature.',
    objective: 'Pull the alarm lever to unlock the exit, then ESCAPE before lockdown.',
    width: 34,
    height: 12,
    rows: l5.rows(),
    clues: ['Control panel ahead. The exit will not open without it. Pulling it will wake the facility.', 'Interact at the panel: Enter / E / the lever button.'],
    traps: [
      { id: 'laser-p1', kind: 'laser', x: 22.5, y: 5.5, axis: 'x', range: 1.4, speed: 1.0, phase: 0, span: 2, dormant: true },
      { id: 'laser-p2', kind: 'laser', x: 24.5, y: 5.5, axis: 'x', range: 1.0, speed: 1.2, phase: Math.PI, span: 2, dormant: true },
    ],
    panic: {
      seconds: 24,
      laserBoost: 1.5,
      waveInterval: 0.5,
      objective: 'LOCKDOWN! Reach the exit!',
    },
    locksExit: true,
    trapTypes: ['alarm / panic mode', 'wave collapse', 'closing doors', 'dormant lasers', 'fake exit'],
  },
];

export const WORLD_1: WorldDef = {
  id: W,
  name: 'The Unknown Facility',
  tagline: 'Nothing is what it seems.',
  intro: 'An abandoned experimental facility. The emergency lights still work. Somebody made sure of it.',
  reward: 'Skin: Hazard Orange',
  palette: { floor: '#4b5563', floor2: '#434c59', wall: '#2c333d', accent: '#4fe0d0', danger: '#ff3b4a', fog: '#0a1118' },
  playable: true,
  levels: LEVELS_W1,
};
