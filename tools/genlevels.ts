// Level generator: composes validated corridor segments into 80 levels (worlds 3-10, ten levels each).
// Every candidate is checked by two bots before it is accepted:
//   1. geometry bot with all traps disabled (route exists, jumps are legal)
//   2. trap-aware bot with look-ahead (must win within 5 attempts: seeds 1..5)
// Run: npx tsx tools/genlevels.ts   -> writes src/game/levels/generated.ts and docs/LEVEL_REPORT.md
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { grid } from '../src/game/levels/builder';
import type { LevelDef, TrapDef, PanicDef } from '../src/game/levels/types';
import { botPlay, botPlayTraps } from '../tests/botlib';


// ---------------------------------------------------------------- worlds (text + signature mechanic)
export interface WorldGen { n: number; id: string; sig: string[]; names: string[]; intros: string[]; }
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

import { corridorLevel, panicLevel, type GenLevel } from './layouts';
export type { GenLevel };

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
    writeFileSync('src/game/levels/generated.ts', `// AUTO-GENERATED by tools/genlevels.ts - do not edit by hand. Re-run: npx tsx tools/genlevels.ts <world 3..10>, then npx tsx tools/genlevels.ts merge\nimport type { TrapDef, PanicDef } from './types';\nexport interface GenLevel { id: string; world: string; index: number; name: string; difficulty: 1 | 2 | 3 | 4 | 5; timeTarget: number; intro: string; objective: string; width: number; height: number; rows: string[]; clues: string[]; traps: TrapDef[]; panic?: PanicDef; locksExit?: boolean; trapTypes: string[]; layout?: string; }\nexport const GEN_LEVELS: GenLevel[] = ${JSON.stringify(out)};\n`);
    mkdirSync('docs', { recursive: true });
    const md = ['# Generated level validation report', '', `${out.length} generated levels (worlds 3-10). Every level below was beaten by BOTH bots: the geometry bot (traps off) and then the look-ahead trap bot within 5 seeds.`, '', 'Bot clear times and deaths are a fairness proxy, NOT a human playtest. "rerolls" = how many candidate layouts were rejected before this one passed.', '', '| level | rerolls | geometry bot (s) | trap bot (s) | trap bot deaths | winning seed |', '|---|---|---|---|---|---|', ...reps.map((x) => `| ${x.id} | ${x.attempt} | ${x.geomTime.toFixed(1)} | ${x.botTime.toFixed(1)} | ${x.botDeaths} | ${x.seedUsed} |`)].join('\n');
    writeFileSync('docs/LEVEL_REPORT.md', md + '\n');
    console.log('merged', out.length, 'levels');
  }
}
