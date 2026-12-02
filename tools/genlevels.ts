// Level generator: composes validated corridor segments into 80 levels (worlds 3-10, ten levels each).
// Every candidate is checked by two bots before it is accepted:
//   1. geometry bot with all traps disabled (route exists, jumps are legal)
//   2. trap-aware bot with look-ahead (must win within 5 attempts: seeds 1..5)
// Run: npx tsx tools/genlevels.ts   -> writes src/game/levels/generated.ts and docs/LEVEL_REPORT.md
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { grid } from '../src/game/levels/builder';
import type { LevelDef, TrapDef, PanicDef } from '../src/game/levels/types';
import { botPlay, botPlayTraps } from '../tests/botlib';

type G = ReturnType<typeof grid>;
type Seg = { kind: string; w: number; paint: (g: G, x0: number) => void; traps: (x0: number) => TrapDef[]; clue?: string; tag: string };
const mulberry = (a: number) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------------------------------------------------------------- worlds (text + signature mechanic)
interface WorldGen { n: number; id: string; sig: string[]; names: string[]; intros: string[]; }
export const WORLD_GEN: WorldGen[] = [
  { n: 3, id: 'sewers', sig: ['plates', 'gap'], names: ['Outflow', 'Grease Trap', 'Slow Drain', 'Overflow', 'The Cistern', 'Rat King Row', 'Sluice Gate', 'Backwash', 'Deep Tunnel', 'Flood Alarm'],
    intros: ['The water is not the worst thing down here.', 'Pipes knock. Nobody is knocking.', 'Something upstream just let go.', 'The tunnel remembers every footstep.'] },
  { n: 4, id: 'frost', sig: ['laser', 'platform'], names: ['Cold Open', 'Drawer Nine', 'Ice Floor', 'Thaw Cycle', 'Cryo Hall', 'Frozen Pulse', 'Sub-Zero', 'Permafrost', 'Last Shift', 'Breaker Trip'],
    intros: ['Everything here is very still. Almost everything.', 'The cold is patient. So are the beams.', 'Frost on the glass. Handprints on the inside.', 'Do not read the tags.'] },
  { n: 5, id: 'neon', sig: ['reverse', 'laser'], names: ['Insert Coin', 'Player Two', 'Glitch Lane', 'Combo Break', 'High Score', 'Dead Pixel', 'Ghost Mode', 'Bonus Round', 'Last Credit', 'Game Over?'],
    intros: ['The machines are playing you.', 'Press start. It was already pressed.', 'The lag is intentional.', 'Every cabinet is smiling.'] },
  { n: 6, id: 'dunes', sig: ['crumble', 'blade'], names: ['Sand Gate', 'Scarab Hall', 'Sinking Floor', 'Sun Dial', 'Canopic Row', 'Dust Devils', 'Weighing Scale', 'The Long Dry', 'Sealed Vault', 'Tomb Lockdown'],
    intros: ['The sand moves when you are not looking.', 'Something sealed this place for a reason.', 'Old floors, older promises.', 'The dead keep strict hours.'] },
  { n: 7, id: 'reactor', sig: ['blade', 'reverse'], names: ['Cooling Loop', 'Rod Hall', 'Hot Corridor', 'Coolant Leak', 'Control Fault', 'Meltdown Row', 'Bypass', 'Core Walk', 'Scram', 'Containment'],
    intros: ['The warning lights are the only honest thing here.', 'It hums at a frequency you can feel in your teeth.', 'Safe was a long time ago.', 'Do not touch the rods. Or the floor.'] },
  { n: 8, id: 'carnival', sig: ['plates', 'crate'], names: ['Ticket Booth', 'Hall of Mirrors', 'Ring Toss', 'Funhouse Floor', 'Big Top', 'Cotton Candy Lane', 'The Midway', 'Ferris Wheel', 'Clown Alley', 'Closing Time'],
    intros: ['Step right up. Nobody has stepped out.', 'The music box stops when you look at it.', 'Every prize is a trap with a ribbon.', 'The smiles are painted on. Hopefully.'] },
  { n: 9, id: 'void', sig: ['gap', 'laser', 'reverse'], names: ['Edge of Maps', 'Floating Hall', 'Drift', 'Null Space', 'Event Horizon', 'Silent Orbit', 'Broken Gravity', 'Starless', 'Last Light', 'Collapse'],
    intros: ['There is no floor. There are floor-shaped promises.', 'Gravity is optional down here.', 'The dark has depth.', 'Something far below is counting.'] },
  { n: 10, id: 'inferno', sig: ['blade', 'plates', 'crumble', 'laser'], names: ['Ember Gate', 'Cinder Walk', 'Ash Fall', 'Slag Floor', 'Furnace Row', 'Smelter', 'Magma Vein', 'The Pyre', 'Heart of Coal', 'The Last Door'],
    intros: ['A hot vault. Everything has been saving up.', 'Every trap you met was practice.', 'It is warm. That is not a comfort.', 'Keep moving. Standing still is also a decision.'] },
  { n: 11, id: 'ward', sig: ['laser', 'reverse', 'crumble', 'plates'], names: ['Reception', 'Visiting Hours', 'Ward B', 'Night Shift', 'Quiet Corridor', 'Surgery Wing', 'Supply Closet', 'Elevator Shaft', 'Archive', 'Code Black'],
    intros: ['Please remain calm. The building will not.', 'Somebody is still on call.', 'The charts all have your name on them.', 'The lights are on a timer. So is everything else.'] },
];

const ALL_KINDS = ['gap', 'crate', 'platform', 'crumble', 'plates', 'laser', 'blade', 'reverse'];
const CLUE: Record<string, string> = {
  gap: 'Gaps in the floor: take a running jump. Short ones only.',
  crate: 'Crates are knee high. Hop over them, or weave between them.',
  platform: 'Raised floor ahead. Jump up onto it.',
  crumble: 'Cracked floor will not hold. Do not stop on it.',
  plates: 'Yellow plates trigger something overhead. A red shadow marks where it lands.',
  laser: 'The beam sweeps the hall. Wait for the gap, then run.',
  blade: 'Blades hover at knee height. Hop across while they are turning away.',
  reverse: 'Glowing floor scrambles your controls for a few seconds. Stay calm.',
};
const TAGS: Record<string, string> = { gap: 'pit', crate: 'crates', platform: 'raised floor', crumble: 'collapse floor', plates: 'pressure plate', laser: 'laser', blade: 'blades', reverse: 'control prank' };

// ---------------------------------------------------------------- segment library
function seg(kind: string, d: number, r: () => number): Seg {
  const tag = TAGS[kind];
  switch (kind) {
    case 'plain': { const w = 2 + Math.floor(r() * 2); return { kind, w, paint: (g, x) => g.rect(x, 5, x + w - 1, 7, '#'), traps: () => [], tag }; }
    case 'gap': { const gw = d >= 4 && r() < 0.5 ? 2 : 1; const w = 4 + gw; return { kind, w, tag, clue: CLUE.gap, paint: (g, x) => { g.rect(x, 5, x + w - 1, 7, '#'); g.rect(x + 2, 5, x + 1 + gw, 7, '.'); }, traps: () => [] }; }
    case 'crate': { const w = 5; return { kind, w, tag, clue: CLUE.crate, paint: (g, x) => { g.rect(x, 5, x + w - 1, 7, '#'); g.set(x + 1, r() < 0.5 ? 5 : 7, 'B'); g.set(x + 3, 6, 'B'); }, traps: () => [] }; }
    case 'platform': { const w = 5; return { kind, w, tag, clue: CLUE.platform, paint: (g, x) => { g.rect(x, 5, x + w - 1, 7, '#'); g.rect(x + 1, 5, x + 2, 7, 'H'); }, traps: () => [] }; }
    case 'crumble': { const w = 4 + Math.min(3, d); return { kind, w, tag, clue: CLUE.crumble, paint: (g, x) => g.rect(x, 5, x + w - 1, 7, 'C'), traps: () => [] }; }
    case 'plates': { const w = 7; return { kind, w, tag, clue: CLUE.plates, paint: (g, x) => { g.rect(x, 5, x + w - 1, 7, 'W'); g.rect(x, 6, x + w - 1, 6, '#'); g.set(x + 1, 6, 'P'); g.set(x + 4, 6, 'P'); },
      traps: (x) => [{ id: `plate-${x}a`, kind: 'plate', x: x + 1, y: 6, target: [x + 3, 6], delay: 0.9 }, { id: `plate-${x}b`, kind: 'plate', x: x + 4, y: 6, target: [x + 5, 6], delay: 0.85 }] }; }
    case 'laser': { const w = 7; const ph = r() < 0.5 ? 0 : Math.PI; const sp = 0.95 + d * 0.09 + r() * 0.1; return { kind, w, tag, clue: CLUE.laser, paint: (g, x) => g.rect(x, 5, x + w - 1, 7, '#'),
      traps: (x) => [{ id: `laser-${x}`, kind: 'laser', x: x + 3, y: 6.5, axis: 'x', range: 2.2, speed: sp, phase: ph, span: 3 }] }; }
    case 'blade': { const w = 5; const sp = (1.6 + d * 0.1 + r() * 0.3) * (r() < 0.5 ? 1 : -1); return { kind, w, tag, clue: CLUE.blade, paint: (g, x) => g.rect(x, 5, x + w - 1, 7, '#'),
      traps: (x) => [{ id: `blade-${x}`, kind: 'blade', x: x + 2.5, y: 6.5, len: 1.6, speed: sp, phase: r() * 6 }] }; }
    case 'reverse': { const w = 6; return { kind, w, tag, clue: CLUE.reverse, paint: (g, x) => { g.rect(x, 5, x + w - 1, 7, '#'); g.rect(x + 1, 5, x + 4, 7, 'T'); },
      traps: (x) => [{ id: `flip-${x}`, kind: 'reverse', x: x + 1, y: 5, w: 4, h: 3, duration: 2.0 + d * 0.15 }] }; }
  }
  throw new Error('bad seg ' + kind);
}

// ---------------------------------------------------------------- level assembly
export interface GenLevel {
  id: string; world: string; index: number; name: string; difficulty: 1 | 2 | 3 | 4 | 5; timeTarget: number; intro: string; objective: string;
  width: number; height: number; rows: string[]; clues: string[]; traps: TrapDef[]; panic?: PanicDef; locksExit?: boolean; trapTypes: string[];
}

export function corridorLevel(wg: WorldGen, l: number, attempt: number): GenLevel {
  const g0 = (wg.n - 3) * 10 + (l - 1); // 0..79 global progression
  const r = mulberry(wg.n * 1009 + l * 131 + attempt * 7919);
  const d = Math.max(1, Math.min(5, Math.round(1 + g0 / 20 + (l === 9 ? 0.6 : 0)))) as 1 | 2 | 3 | 4 | 5;
  const nSeg = Math.max(2, 3 + Math.floor(g0 / 16) + (l >= 6 ? 1 : 0) - Math.floor(attempt / 2));
  // pool: signature mechanics weigh heavily; the first level of a world uses only its signature kinds
  const pool: string[] = [];
  for (const k of wg.sig) for (let i = 0; i < 4; i++) pool.push(k);
  if (l > 1) for (const k of ALL_KINDS) pool.push(k);
  if (l === 1) pool.push('gap');
  const segs: Seg[] = [];
  let last = '';
  for (let i = 0; i < nSeg; i++) {
    let k = pool[Math.floor(r() * pool.length)];
    for (let t = 0; t < 6 && (k === last || (d <= 2 && (k === 'blade' && l < 3))); t++) k = pool[Math.floor(r() * pool.length)];
    last = k; segs.push(seg('plain', d, r), seg(k, d, r));
  }
  segs.push(seg('plain', d, r));
  const L = segs.reduce((a, s) => a + s.w, 0);
  const ex = 9 + L, W = ex + 8, H = 12;
  const g = grid(W, H).rect(0, 1, W - 1, H - 1, 'W');
  // start room
  g.rect(2, 3, 8, 9, '#').set(4, 6, 'S').set(7, 9, 'B').set(8, 9, 'B').set(3, 9, 'B');
  // corridor
  const traps: TrapDef[] = []; const clueTiles: { x: number; y: number; text: string }[] = []; const seen = new Set<string>(); const kindsUsed: string[] = [];
  let x = 9;
  for (const s of segs) {
    s.paint(g, x); traps.push(...s.traps(x));
    if (s.kind !== 'plain' && !seen.has(s.kind)) { seen.add(s.kind); kindsUsed.push(s.tag); if (s.clue && x > 10) clueTiles.push({ x: x - 1, y: s.kind === 'plates' ? 6 : 5, text: s.clue }); }
    x += s.w;
  }
  // end room, exit, pranks
  g.rect(ex, 3, ex + 6, 9, '#').set(ex + 5, 6, 'E').set(ex + 2, 4, 'K').set(ex + 6, 9, 'B').set(ex + 6, 3, 'B');
  g.rect(ex + 1, 10, ex + 3, 10, '#').set(ex + 2, 10, 'F');
  if (d >= 3) g.set(ex + 5, 3, 'V');
  if (r() < 0.7) g.set(10 + Math.floor(r() * 2), 5, 'X');
  clueTiles.push({ x: 6, y: 4, text: `${wg.intros[Math.floor(r() * wg.intros.length)]} Real exits hum. Fake ones only look proud.` });
  clueTiles.sort((a, b) => a.y - b.y || a.x - b.x);
  for (const c of clueTiles) if (g_get(g, c.x, c.y) === '#') g.set(c.x, c.y, 'i');
  const rows = g.rows();
  // clues must be listed in scan order of the 'i' tiles that actually exist
  const clues: string[] = []; for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) if (rows[y][xx] === 'i') clues.push(clueTiles.find((c) => c.x === xx && c.y === y)!.text);
  const name = wg.names[l - 1];
  return {
    id: `w${wg.n}-l${l}`, world: wg.id, index: l, name, difficulty: d, timeTarget: 40, intro: wg.intros[(l + wg.n) % wg.intros.length],
    objective: 'Cross the corridor and find the real exit. Not every door is a win.', width: W, height: H, rows, clues, traps, trapTypes: [...kindsUsed, 'fake exit', ...(d >= 3 ? ['false victory'] : [])],
  };
}
function g_get(g: G, x: number, y: number) { return g.rows()[y]?.[x]; }

/** Lockdown finale (template mirrors the hand-built Midnight Toll), with per-world tuning. */
export function panicLevel(wg: WorldGen, attempt: number): GenLevel {
  const l = 10; const r = mulberry(wg.n * 4099 + attempt * 17);
  const g = grid(37, 12).rect(0, 1, 36, 11, 'W')
    .rect(2, 3, 8, 9, '#').rect(9, 5, 13, 6, '#').rect(14, 5, 14, 6, 'D').rect(15, 3, 21, 9, 'R')
    .rect(22, 5, 27, 6, '#').rect(28, 7, 28, 8, '#').rect(28, 3, 34, 8, '#')
    .set(19, 8, 'A').set(2, 9, 'B').set(3, 9, 'B').set(8, 9, 'B').set(34, 8, 'B')
    .set(4, 6, 'S').set(5, 3, 'i').set(16, 3, 'i').set(29, 8, 'F').set(32, 7, 'K').set(33, 5, 'E');
  if (wg.n >= 6) g.set(11, 5, 'X');
  const sp = 1.0 + (wg.n - 3) * 0.04 + r() * 0.1;
  const traps: TrapDef[] = [
    { id: 'laser-p1', kind: 'laser', x: 24.5, y: 5.5, axis: 'x', range: 1.4, speed: sp, phase: 0, span: 2, dormant: true },
    { id: 'laser-p2', kind: 'laser', x: 26.5, y: 5.5, axis: 'x', range: 1.0, speed: sp + 0.2, phase: Math.PI, span: 2, dormant: true },
  ];
  const seconds = Math.max(22, 28 - Math.floor((wg.n - 3) / 2) - attempt * 0);
  const rows = g.rows();
  return {
    id: `w${wg.n}-l10`, world: wg.id, index: l, name: wg.names[9], difficulty: 5, timeTarget: 38, intro: wg.intros[0] + ' The exit is sealed.',
    objective: 'Pull the lever to unlock the exit, then ESCAPE before the lockdown ends.', width: 37, height: 12, rows,
    clues: ['The lever opens the exit — and wakes everything.', 'Interact at the lever: Enter / E / the lever button.'], traps,
    panic: { seconds, laserBoost: 1.4 + (wg.n - 3) * 0.03, waveInterval: 0.5, objective: 'LOCKDOWN! Reach the exit!' }, locksExit: true,
    trapTypes: ['alarm / panic mode', 'wave collapse', 'closing doors', 'dormant lasers', 'fake exit'],
  };
}

// ---------------------------------------------------------------- validation + run
export interface Report { id: string; geom: boolean; geomTime: number; trapWins: number; seedUsed: number; botTime: number; botDeaths: number; attempt: number; }
export function validate(lv: GenLevel): { ok: boolean; rep: Omit<Report, 'attempt' | 'id'>; why: string } {
  const def = { ...lv, deco: [] } as unknown as LevelDef;
  const geo = botPlay(def);
  if (!geo.won) return { ok: false, rep: { geom: false, geomTime: 0, trapWins: 0, seedUsed: 0, botTime: 0, botDeaths: 0 }, why: 'geometry: ' + geo.note };
  for (let seed = 1; seed <= 5; seed++) {
    const r = botPlayTraps(def, seed, 90, 25);
    if (r.won) return { ok: true, rep: { geom: true, geomTime: geo.time, trapWins: 1, seedUsed: seed, botTime: r.time, botDeaths: r.deaths }, why: '' };
  }
  return { ok: false, rep: { geom: true, geomTime: geo.time, trapWins: 0, seedUsed: 0, botTime: 0, botDeaths: 0 }, why: 'trap bot failed 5 seeds' };
}

if (process.argv[1]?.endsWith('genlevels.ts')) {
  const arg = process.argv[2];
  const cacheDir = 'tools/.cache'; mkdirSync(cacheDir, { recursive: true });
  if (arg && arg !== 'merge') {
    // generate one world, cached to tools/.cache/w<N>.json (resumable, can run in parallel)
    const wg = WORLD_GEN.find((w) => w.n === Number(arg))!; const file = `${cacheDir}/w${wg.n}.json`;
    const have: { lv: GenLevel; rep: Report }[] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
    for (let l = 1; l <= 10; l++) {
      if (have.find((h) => h.lv.index === l)) continue;
      let done = false;
      for (let attempt = 0; attempt < 30 && !done; attempt++) {
        const lv = l === 10 ? panicLevel(wg, attempt) : corridorLevel(wg, l, attempt);
        const v = validate(lv);
        if (v.ok) {
          lv.timeTarget = Math.max(24, Math.round(v.rep.botTime * 1.15 + 10)); have.push({ lv, rep: { id: lv.id, attempt, ...v.rep } }); done = true;
          writeFileSync(file, JSON.stringify(have));
          console.log(lv.id, lv.name, 'ok attempt', attempt, 'bot', v.rep.botTime.toFixed(1) + 's', 'deaths', v.rep.botDeaths, 'seed', v.rep.seedUsed);
        } else console.log(lv.id, 'attempt', attempt, 'rejected:', v.why);
      }
      if (!done) { console.error('FAILED to generate', wg.id, l); process.exit(1); }
    }
    console.log('world', wg.n, 'complete');
  } else {
    const out: GenLevel[] = []; const reps: Report[] = [];
    for (const wg of WORLD_GEN) { const have = JSON.parse(readFileSync(`${cacheDir}/w${wg.n}.json`, 'utf8')) as { lv: GenLevel; rep: Report }[]; if (have.length !== 10) throw new Error('world ' + wg.n + ' incomplete'); have.sort((a, b) => a.lv.index - b.lv.index); for (const h of have) { out.push(h.lv); reps.push(h.rep); } }
    writeFileSync('src/game/levels/generated.ts', `// AUTO-GENERATED by tools/genlevels.ts - do not edit by hand. Re-run: npx tsx tools/genlevels.ts <world 3..10>, then npx tsx tools/genlevels.ts merge\nimport type { TrapDef, PanicDef } from './types';\nexport interface GenLevel { id: string; world: string; index: number; name: string; difficulty: 1 | 2 | 3 | 4 | 5; timeTarget: number; intro: string; objective: string; width: number; height: number; rows: string[]; clues: string[]; traps: TrapDef[]; panic?: PanicDef; locksExit?: boolean; trapTypes: string[]; }\nexport const GEN_LEVELS: GenLevel[] = ${JSON.stringify(out)};\n`);
    mkdirSync('docs', { recursive: true });
    const md = ['# Generated level validation report', '', `${out.length} generated levels (worlds 3-10). Every level below was beaten by BOTH bots: the geometry bot (traps off) and then the look-ahead trap bot within 5 seeds.`, '', 'Bot clear times and deaths are a fairness proxy, NOT a human playtest. "rerolls" = how many candidate layouts were rejected before this one passed.', '', '| level | rerolls | geometry bot (s) | trap bot (s) | trap bot deaths | winning seed |', '|---|---|---|---|---|---|', ...reps.map((x) => `| ${x.id} | ${x.attempt} | ${x.geomTime.toFixed(1)} | ${x.botTime.toFixed(1)} | ${x.botDeaths} | ${x.seedUsed} |`)].join('\n');
    writeFileSync('docs/LEVEL_REPORT.md', md + '\n');
    console.log('merged', out.length, 'levels');
  }
}
