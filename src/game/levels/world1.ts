import { grid } from './builder';
import type { Deco, DecoKind, LevelDef, WorldDef } from './types';

const W = 'facility';

// ---- set-dressing helpers (purely visual) ----
const d = (k: DecoKind, x: number, y: number, f?: 'x' | 'y', v?: number): Deco => ({ k, x, y, f, v });
/** a run of the same wall deco along a wall: horizontally (face y) from x0..x1 at row y */
const runX = (k: DecoKind, x0: number, x1: number, y: number, v?: number): Deco[] => Array.from({ length: x1 - x0 + 1 }, (_, i) => d(k, x0 + i, y, 'y', v));
const runY = (k: DecoKind, x: number, y0: number, y1: number, v?: number): Deco[] => Array.from({ length: y1 - y0 + 1 }, (_, i) => d(k, x, y0 + i, 'x', v));

// ---------- Level 1: Entry Hall (tutorial: move, jump, collapsing floor) ----------
// reception -> corridor (jump the raised block, cross the cracked bridge) -> exit hall; storage alcove holds a shard
const l1 = grid(30, 13)
  .rect(1, 2, 29, 2, 'W').rect(1, 3, 1, 9, 'W').rect(29, 3, 29, 9, 'W')
  .rect(2, 3, 9, 9, '#') // reception
  .rect(10, 3, 10, 4, 'W').rect(10, 8, 10, 11, 'W')
  .rect(11, 3, 18, 4, 'W') // corridor north wall
  .rect(10, 5, 18, 7, '#') // corridor
  .rect(13, 5, 13, 7, 'H') // raised block: must jump
  .rect(16, 5, 18, 7, 'C') // cracked bridge
  .rect(11, 8, 14, 11, '#') // storage alcove
  .rect(19, 3, 28, 9, '#') // exit hall
  .rect(2, 3, 4, 3, 'M') // machines along the back wall
  .set(8, 9, 'B').set(9, 9, 'B').set(9, 8, 'B')
  .set(12, 9, 'B').set(14, 10, 'B').set(11, 11, 'M')
  .set(23, 4, 'M').set(23, 8, 'M').set(26, 9, 'B').set(27, 9, 'B')
  .set(4, 6, 'S').set(6, 4, 'i').set(14, 5, 'i')
  .set(13, 11, 'K').set(20, 9, 'K').set(27, 5, 'E');
const l1deco: Deco[] = [
  d('monitor', 5, 2, 'y'), d('lamp', 6, 2, 'y'), d('sign', 7, 2, 'y', 2), d('panel', 8, 2, 'y'), d('vent', 9, 2, 'y', 1),
  ...runY('locker', 1, 4, 5, 0), d('sign', 1, 7, 'x', 6), d('vent', 1, 8, 'x', 2), d('lamp', 1, 9, 'x'),
  ...runX('pipe', 11, 17, 4), d('sign', 12, 4, 'y', 0), d('vent', 15, 4, 'y', 1), d('lamp', 18, 4, 'y'), d('lamp', 10, 4, 'y'),
  d('panel', 10, 9, 'x'), d('sign', 10, 10, 'x', 4),
  d('door', 21, 2, 'y', 0), d('lamp', 19, 2, 'y'), d('sign', 24, 2, 'y', 3), d('monitor', 25, 2, 'y'), d('vent', 27, 2, 'y', 1), ...runX('pipe', 22, 28, 2, 15).filter((p) => p.x !== 24 && p.x !== 25),
  d('stripe', 10.5, 5, 'y', 3), d('arrow', 7.5, 6.5, 'x', 1), d('arrow', 11.5, 6.5, 'x', 1), d('arrow', 20.5, 6.5, 'x', 1),
  d('puddle', 5.5, 8.5, undefined, 0.5), d('drain', 7.5, 8.5), d('cable', 3, 5.5, 'x', 3.5), d('stain', 8.5, 5.5, undefined, 0.4), d('debris', 8.5, 3.6),
  d('puddle', 22.5, 6.5, undefined, 0.55), d('drip', 22.5, 6.5), d('drain', 25.5, 7.5), d('stain', 24.5, 4.5, undefined, 0.4), d('debris', 27.5, 4.5), d('grate', 26.5, 8.5),
  d('puddle', 13.5, 10.5, undefined, 0.4), d('debris', 12.5, 10.5),
  d('spark', 5.5, 3.5, undefined, 1.1), d('steam', 18.5, 6.5),
  d('light', 5.5, 6.5, undefined, 0), d('light', 14.5, 6, undefined, 1), d('light', 24, 6, undefined, 0), d('light', 13, 10, undefined, 2),
];

// ---------- Level 2: Wrong Door (fake exit + low laser barriers) ----------
const l2 = grid(33, 13)
  .rect(1, 2, 31, 2, 'W').rect(1, 3, 1, 9, 'W').rect(23, 3, 31, 4, 'W').rect(31, 5, 31, 10, 'W').rect(18, 3, 18, 4, 'W')
  .rect(2, 3, 8, 9, '#') // start hall
  .rect(9, 3, 17, 4, '#') // decoy corridor
  .rect(9, 5, 22, 5, 'W') // partition
  .rect(9, 6, 22, 8, '#') // laser hall
  .rect(23, 5, 30, 10, '#') // exit room
  .rect(25, 11, 27, 12, '#') // shard pocket
  .rect(2, 3, 3, 3, 'M').set(2, 9, 'B').set(3, 9, 'B').set(8, 9, 'B').set(12, 3, 'B').set(13, 3, 'B').set(28, 5, 'M').set(29, 5, 'M').set(24, 10, 'B')
  .set(4, 6, 'S').set(5, 4, 'i').set(11, 4, 'i').set(9, 6, 'i')
  .set(17, 3, 'F').set(26, 12, 'K').set(29, 8, 'E');
const l2deco: Deco[] = [
  d('monitor', 4, 2, 'y'), d('sign', 6, 2, 'y', 2), d('lamp', 5, 2, 'y'), d('panel', 7, 2, 'y'), ...runX('pipe', 9, 17, 2, 15).filter((p) => p.x > 8),
  ...runY('locker', 1, 4, 5, 1), d('sign', 1, 7, 'x', 6), d('lamp', 1, 9, 'x'),
  d('sign', 10, 2, 'y', 1), d('vent', 14, 2, 'y', 1), d('lamp', 16, 2, 'y'), d('door', 17, 2, 'y', 1),
  ...runX('pipe', 10, 21, 5, 0), d('sign', 12, 5, 'y', 0), d('lamp', 15, 5, 'y'), d('vent', 19, 5, 'y', 1), d('sign', 21, 5, 'y', 5), d('lamp', 9, 5, 'y'),
  d('door', 25, 4, 'y', 0), d('monitor', 27, 4, 'y'), d('lamp', 24, 4, 'y'), d('sign', 30, 4, 'y', 3), d('vent', 23, 4, 'y', 2),
  d('stripe', 8.5, 6, 'y', 3), d('arrow', 11, 7.5, 'x', 1), d('arrow', 16.5, 7.5, 'x', 1), d('arrow', 21, 7.5, 'x', 1),
  d('stripe', 13.5, 6, 'y', 3), d('stripe', 19, 6, 'y', 3),
  d('puddle', 5.5, 8, undefined, 0.5), d('drain', 7.5, 8), d('cable', 3, 6, 'x', 3.5), d('debris', 7.5, 3.6),
  d('arrow', 12.5, 3.5, 'x', 1), d('debris', 15.5, 4.2), d('stain', 11.5, 3.6, undefined, 0.35),
  d('puddle', 26.5, 8.5, undefined, 0.55), d('drip', 26.5, 8.5), d('grate', 25.5, 6.5), d('debris', 29.5, 10), d('stain', 24.5, 8.5, undefined, 0.4),
  d('spark', 4.5, 3.6, undefined, 1.2), d('steam', 22.5, 8.5), d('steam', 26.5, 11.5),
  d('light', 5.5, 6.5, undefined, 0), d('light', 13, 4, undefined, 1), d('light', 16, 7, undefined, 1), d('light', 26.5, 7.5, undefined, 0),
];

// ---------- Level 3: Pressure (plates, falling blocks, reverse controls, fake checkpoint) ----------
const l3 = grid(32, 12)
  .rect(1, 2, 31, 2, 'W').rect(1, 3, 1, 9, 'W').rect(9, 3, 14, 4, 'W').rect(20, 3, 23, 4, 'W').rect(29, 3, 29, 8, 'W')
  .rect(2, 3, 8, 9, '#') // lobby
  .rect(9, 5, 14, 5, '#') // plate corridor (1 wide)
  .rect(15, 3, 19, 8, '#') // junction
  .rect(17, 5, 19, 5, 'T') // glitch floor (reverse zone)
  .rect(20, 5, 23, 5, '#')
  .rect(24, 3, 28, 8, '#') // exit room
  .rect(2, 3, 3, 3, 'M').set(7, 3, 'M').set(2, 9, 'B').set(3, 9, 'B').set(8, 9, 'B').set(15, 8, 'B').set(16, 8, 'B').set(24, 3, 'M').set(28, 8, 'B').set(28, 3, 'M')
  .set(4, 6, 'S').set(5, 4, 'i').set(9, 5, 'i')
  .set(10, 5, 'P').set(13, 5, 'P')
  .set(16, 4, 'X').set(16, 7, 'K').set(27, 7, 'K').set(28, 5, 'E');
const l3deco: Deco[] = [
  d('monitor', 4, 2, 'y'), d('lamp', 5, 2, 'y'), d('sign', 6, 2, 'y', 4), d('panel', 8, 2, 'y'), ...runY('locker', 1, 4, 6, 0), d('sign', 1, 8, 'x', 6), d('lamp', 1, 9, 'x'),
  ...runX('pipe', 9, 14, 4, 1), d('sign', 10, 4, 'y', 0), d('lamp', 12, 4, 'y'), d('vent', 14, 4, 'y', 1), d('sign', 9, 4, 'y', 0),
  ...runX('pipe', 15, 19, 2, 15), d('door', 16, 2, 'y', 0), d('monitor', 18, 2, 'y'), d('sign', 19, 2, 'y', 1), d('lamp', 17, 2, 'y'),
  d('monitor', 21, 4, 'y'), d('lamp', 20, 4, 'y'), d('vent', 22, 4, 'y', 1), d('lamp', 23, 4, 'y'),
  d('door', 26, 2, 'y', 2), d('sign', 25, 2, 'y', 3), d('monitor', 27, 2, 'y'),
  d('stripe', 8.5, 5, 'y', 1), d('arrow', 6.5, 6.5, 'x', 1), d('cable', 3, 5.5, 'x', 3),
  d('stain', 11.5, 5.5, undefined, 0.3), d('debris', 12.5, 5.7), d('puddle', 5.5, 8.5, undefined, 0.5), d('drain', 7.5, 7.5),
  d('arrow', 20.5, 5.5, 'x', 1), d('stripe', 16.5, 6, 'y', 3), d('stripe', 19.5, 6, 'y', 3), d('debris', 17.5, 7.5), d('stain', 17.5, 3.6, undefined, 0.4),
  d('grate', 26.5, 6.5), d('puddle', 26.5, 4.5, undefined, 0.45), d('drip', 26.5, 4.5), d('debris', 25.5, 7.6),
  d('spark', 5.5, 3.6, undefined, 1.2), d('steam', 22.5, 5.5), d('spark', 21.5, 5.5, undefined, 1.0),
  d('light', 5.5, 6.5, undefined, 0), d('light', 11.5, 5.5, undefined, 1), d('light', 17.5, 5.5, undefined, 2), d('light', 26.5, 5.5, undefined, 0),
];

// ---------- Level 4: False Victory (blades, stepping stones, fake win) ----------
const l4 = grid(33, 13)
  .rect(1, 2, 32, 2, 'W').rect(1, 3, 1, 9, 'W').rect(9, 3, 16, 4, 'W').rect(31, 3, 31, 9, 'W')
  .rect(2, 3, 8, 9, '#') // lobby
  .rect(9, 5, 16, 6, '#') // blade corridor
  .rect(17, 5, 17, 6, 'H') // raised ledge (jump)
  .rect(19, 5, 20, 6, 'C').rect(22, 5, 23, 6, 'C') // collapsing stepping stones (1-tile gaps)
  .rect(25, 3, 30, 9, '#') // end hall
  .rect(2, 3, 4, 3, 'M').set(2, 9, 'B').set(3, 9, 'B').set(8, 9, 'B').set(25, 9, 'B').set(26, 9, 'B').set(30, 3, 'M').set(25, 3, 'M').set(27, 7, 'M')
  .set(4, 6, 'S').set(5, 4, 'i').set(10, 5, 'X').set(26, 4, 'i')
  .set(28, 5, 'V').set(29, 9, 'K').set(30, 8, 'E');
const l4deco: Deco[] = [
  d('monitor', 5, 2, 'y'), d('lamp', 6, 2, 'y'), d('sign', 7, 2, 'y', 2), d('panel', 8, 2, 'y'), ...runY('locker', 1, 4, 5, 1), d('sign', 1, 7, 'x', 6), d('vent', 1, 8, 'x', 2), d('lamp', 1, 9, 'x'),
  ...runX('pipe', 9, 16, 4, 1), d('sign', 10, 4, 'y', 4), d('lamp', 12, 4, 'y'), d('vent', 14, 4, 'y', 1), d('sign', 16, 4, 'y', 0), d('lamp', 9, 4, 'y'),
  d('door', 20, 2, 'y', 3), d('sign', 22, 2, 'y', 1), d('vent', 18, 2, 'y', 1), ...runX('pipe', 17, 24, 2, 15).filter((p) => p.x !== 20 && p.x !== 22), d('lamp', 24, 2, 'y'),
  d('door', 27, 2, 'y', 4), d('monitor', 28, 2, 'y'), d('sign', 29, 2, 'y', 5), d('lamp', 26, 2, 'y'), ...runY('locker', 31, 4, 5, 0),
  d('stripe', 8.5, 5, 'y', 2), d('arrow', 6.5, 6.5, 'x', 1), d('cable', 3, 5.5, 'x', 3), d('puddle', 5.5, 8.5, undefined, 0.5), d('drain', 7.5, 8.5), d('debris', 7.5, 3.6),
  d('stripe', 11.5, 6, 'y', 2), d('stain', 12.5, 5.5, undefined, 0.35), d('stain', 15.5, 5.5, undefined, 0.3), d('debris', 14.5, 6.5),
  d('arrow', 26.5, 6.5, 'x', 1), d('grate', 28.5, 7.5), d('puddle', 27.5, 4.5, undefined, 0.5), d('drip', 27.5, 4.5), d('debris', 29.5, 4.6), d('stain', 26.5, 8.5, undefined, 0.4),
  d('spark', 5.5, 3.6, undefined, 1.2), d('steam', 17.5, 6.5), d('steam', 25.5, 7.5), d('spark', 29.5, 3.6, undefined, 1.2),
  d('light', 5.5, 6, undefined, 0), d('light', 12.5, 5.5, undefined, 1), d('light', 22.5, 5.5, undefined, 2), d('light', 28, 6, undefined, 0),
];

// ---------- Level 5: Panic Room (alarm, closing doors, wave collapse, boosted lasers) ----------
const l5 = grid(37, 12)
  .rect(1, 2, 35, 2, 'W').rect(1, 3, 1, 9, 'W').rect(9, 3, 14, 4, 'W').rect(22, 3, 27, 4, 'W').rect(35, 3, 35, 8, 'W')
  .rect(2, 3, 8, 9, '#') // lobby
  .rect(9, 5, 13, 6, '#') // approach
  .rect(14, 5, 14, 6, 'D') // blast door
  .rect(15, 3, 21, 9, 'R') // wave-collapse hall
  .rect(22, 5, 27, 6, '#') // laser corridor
  .rect(28, 7, 28, 8, '#') // decoy nook
  .rect(28, 3, 34, 8, '#') // exit chamber
  .set(18, 4, 'A')
  .rect(2, 3, 4, 3, 'M').set(2, 9, 'B').set(3, 9, 'B').set(8, 9, 'B').set(31, 3, 'M').set(33, 3, 'M').set(34, 8, 'B')
  .set(4, 6, 'S').set(5, 3, 'i').set(16, 3, 'i')
  .set(29, 8, 'F').set(32, 7, 'K').set(33, 5, 'E');
const l5deco: Deco[] = [
  d('monitor', 5, 2, 'y'), d('lamp', 6, 2, 'y', 3), d('sign', 7, 2, 'y', 1), d('panel', 8, 2, 'y'), ...runY('locker', 1, 4, 5, 1), d('sign', 1, 7, 'x', 6), d('lamp', 1, 9, 'x'),
  ...runX('pipe', 9, 13, 4, 2), d('lamp', 10, 4, 'y'), d('sign', 11, 4, 'y', 0), d('vent', 13, 4, 'y', 1), d('lamp', 9, 4, 'y'), d('lamp', 14, 4, 'y'),
  d('monitor', 16, 2, 'y'), d('lamp', 17, 2, 'y'), d('door', 19, 2, 'y', 5), d('lamp', 21, 2, 'y'), d('sign', 18, 2, 'y', 1), d('panel', 20, 2, 'y'), ...runX('pipe', 15, 21, 2, 15).filter((p) => ![16, 18, 19, 20].includes(p.x)),
  d('lamp', 22, 4, 'y'), ...runX('pipe', 23, 27, 4, 2), d('lamp', 25, 4, 'y'), d('sign', 24, 4, 'y', 1), d('vent', 26, 4, 'y', 1), d('lamp', 27, 4, 'y'),
  d('door', 30, 2, 'y', 5), d('monitor', 32, 2, 'y'), d('lamp', 29, 2, 'y', 3), d('lamp', 34, 2, 'y'), d('sign', 28, 2, 'y', 6),
  d('stripe', 13.5, 5, 'y', 2), d('stripe', 14.5, 5, 'y', 2), d('arrow', 6.5, 6.5, 'x', 1), d('cable', 3, 5.5, 'x', 3), d('puddle', 5.5, 8.5, undefined, 0.5), d('drain', 7.5, 8.5),
  d('stripe', 21.5, 5, 'y', 2), d('stripe', 24.5, 5, 'y', 2), d('stripe', 26.5, 5, 'y', 2), d('arrow', 23.5, 5.5, 'x', 1), d('debris', 20.5, 8.5), d('stain', 17.5, 7.5, undefined, 0.4),
  d('grate', 31.5, 6.5), d('puddle', 30.5, 4.5, undefined, 0.5), d('drip', 30.5, 4.5), d('arrow', 29.5, 5.5, 'x', 1), d('debris', 33.5, 7.5),
  d('spark', 5.5, 3.6, undefined, 1.2), d('spark', 32, 3.6, undefined, 1.2), d('steam', 12.5, 6.5), d('steam', 25.5, 6.5),
  d('light', 5.5, 6.5, undefined, 0), d('light', 11, 5.5, undefined, 1), d('light', 18, 6, undefined, 3), d('light', 25, 5.5, undefined, 3), d('light', 31, 5.5, undefined, 0),
];

const base = { world: W } as const;

export const LEVELS_W1: LevelDef[] = [
  {
    ...base,
    id: 'w1-l1',
    index: 1,
    name: 'Entry Hall',
    difficulty: 1,
    timeTarget: 30,
    intro: 'Nothing here has been maintained in years. Some of it has been maintained very recently.',
    objective: 'Reach the exit.',
    width: 30,
    height: 13,
    rows: l1.rows(),
    deco: l1deco,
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
    timeTarget: 36,
    intro: 'One of these doors is lying to you.',
    objective: 'Find the real exit.',
    width: 33,
    height: 13,
    rows: l2.rows(),
    deco: l2deco,
    clues: [
      'Real exits hum and glow steadily. If a door flickers, it is nervous.',
      'This door has no hum behind it.',
      'The beams are low. Jump them as they pass.',
    ],
    traps: [
      { id: 'laser-a', kind: 'laser', x: 13.5, y: 7, axis: 'x', range: 2.6, speed: 1.1, phase: 0, span: 3 },
      { id: 'laser-b', kind: 'laser', x: 19, y: 7, axis: 'x', range: 2.4, speed: 1.3, phase: Math.PI, span: 3 },
    ],
    trapTypes: ['fake exit', 'laser'],
  },
  {
    ...base,
    id: 'w1-l3',
    index: 3,
    name: 'Pressure',
    difficulty: 3,
    timeTarget: 42,
    intro: 'The floor listens to your footsteps. Keep moving.',
    objective: 'Cross the plate corridor and escape.',
    width: 32,
    height: 12,
    rows: l3.rows(),
    deco: l3deco,
    clues: [
      'Yellow plates trigger things overhead. A red shadow shows where it lands.',
      'Do not stand on a plate. Do not stand where the shadow grows.',
    ],
    traps: [
      { id: 'plate-a', kind: 'plate', x: 10, y: 5, target: [12, 5], delay: 0.9 },
      { id: 'plate-b', kind: 'plate', x: 13, y: 5, target: [14, 5], delay: 0.9 },
      { id: 'flip-1', kind: 'reverse', x: 17, y: 5, w: 3, h: 1, duration: 3.2 },
    ],
    trapTypes: ['pressure plate', 'falling block', 'control prank', 'fake checkpoint'],
  },
  {
    ...base,
    id: 'w1-l4',
    index: 4,
    name: 'False Victory',
    difficulty: 4,
    timeTarget: 48,
    intro: 'Celebrate too early and the room will notice.',
    objective: 'Find the real exit. Not every door is a win.',
    width: 33,
    height: 13,
    rows: l4.rows(),
    deco: l4deco,
    clues: [
      'Spinning blades hover at knee height. Hop over them.',
      'A real exit hums. A false one only looks proud of itself.',
    ],
    traps: [
      { id: 'blade-a', kind: 'blade', x: 12.5, y: 6, len: 1.6, speed: 2.3, phase: 0 },
      { id: 'blade-b', kind: 'blade', x: 15, y: 5.5, len: 1.6, speed: -2.6, phase: 1.4 },
    ],
    trapTypes: ['blades', 'collapse stones', 'fake checkpoint', 'false victory'],
  },
  {
    ...base,
    id: 'w1-l5',
    index: 5,
    name: 'Panic Room',
    difficulty: 5,
    timeTarget: 34,
    intro: 'The lockdown is not a malfunction. It is a feature.',
    objective: 'Pull the alarm lever to unlock the exit, then ESCAPE before lockdown.',
    width: 37,
    height: 12,
    rows: l5.rows(),
    deco: l5deco,
    clues: ['Control panel ahead. The exit will not open without it. Pulling it will wake the facility.', 'Interact at the panel: Enter / E / the lever button.'],
    traps: [
      { id: 'laser-p1', kind: 'laser', x: 24.5, y: 5.5, axis: 'x', range: 1.4, speed: 1.0, phase: 0, span: 2, dormant: true },
      { id: 'laser-p2', kind: 'laser', x: 26.5, y: 5.5, axis: 'x', range: 1.0, speed: 1.2, phase: Math.PI, span: 2, dormant: true },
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
