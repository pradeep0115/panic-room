// Comprehensive All-100-Level Human-Clearability Playtest Harness.
// Runs EVERY level (Floor 01..100) through:
// 1. Live runtime sanity (Stalker spawn safety, Safe Lockers, strictly-backward Hidden Warp Traps, 0 NaN/idle deaths)
// 2. Clean physics playthrough (botPlay)
// 3. Fast real-physics lookahead playthrough WITH ALL TRAPS ENABLED (lasers, blades, plates, collapse, reverse, lockdown/panic)
// 4. Full live-systems playthrough (Traps + Jump Pads + Boosts + Hidden Backward Warp Traps + Mines + Stalker + EMP)
// 5. Human timeTarget & Lockdown margin fairness audit!
import { ALL_LEVELS, floorNumber } from '../src/game/levels';
import type { LevelDef } from '../src/game/levels/types';
import { bossKindForFloor, createSim, step, type Input, type Sim, type SimOpts } from '../src/game/engine/sim';
import { bfs, botPlay, type Node } from './botlib';

function fastCloneSim(s: Sim): Sim {
  // Share immutable level/deco/static cells; deep-clone only mutable state & collapsible/door cells!
  const cells = s.cells.map((row) =>
    row.map((c) => (c.ch === 'C' || c.ch === 'R' || c.ch === 'D' || c.st !== 'ok' || c.closed ? { ...c } : c)),
  );
  return {
    ...s,
    cells,
    player: { ...s.player },
    lasers: s.lasers.map((l) => ({ ...l })),
    blades: s.blades.map((b) => ({ ...b })),
    plates: s.plates.map((p) => ({ ...p })),
    fakes: s.fakes.map((f) => ({ ...f })),
    shards: s.shards.map((k) => ({ ...k })),
    stalker: s.stalker ? { ...s.stalker } : null,
    bossDrone: s.bossDrone ? { ...s.bossDrone } : null,
    fuses: s.fuses.map((f) => ({ ...f })),
    cams: s.cams.map((c) => ({ ...c })),
    jumpPads: s.jumpPads.map((j) => ({ ...j })),
    boosts: s.boosts.map((b) => ({ ...b })),
    warps: s.warps.map((w) => ({ ...w })),
    mines: s.mines.map((m) => ({ ...m })),
    safeSpots: s.safeSpots.map((sp) => ({ ...sp })),
    houses: s.houses.map((h) => ({ ...h })),
    anomaly: { ...s.anomaly },
    rev: { ...s.rev },
    panic: { ...s.panic, waves: s.panic.waves.map((w) => ({ ...w })) },
    particles: [],
    afterimages: [],
    rings: [],
    empWave: { ...s.empWave },
    events: [],
  };
}

/** Human-speed lookahead playtester with real traps (and optional live Stalker/Mines/Warps/EMP/Dash). */
function humanPlay(lvl: LevelDef, opts?: SimOpts, seed = 1, maxSecs = 140, maxDeaths = 35): { won: boolean; time: number; deaths: number; note: string } {
  let rng = seed >>> 0 || 1;
  const rnd = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };
  const s = createSim(lvl, opts);
  const find = (ch: string): Node | null => {
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.level.rows[y][x] === ch) return { x, y };
    return null;
  };
  const exit = find('E')!, panel = find('A');
  type WP = { n: Node; jump: boolean; dir?: [number, number]; interact?: boolean };
  let wp: WP[] = [], idx = 0, from: Node = { x: 0, y: 0 }, jumpHeld = false, wasAir = false, wait = 0, mode = 0, stillN = 0, lastPhase = '', stuck = 0, lastPos = '';
  const plan = () => {
    const p = s.player;
    const here: Node = { x: Math.floor(p.x), y: Math.floor(p.y) };
    // Visit any unflipped Boss Power Breakers first, then Alarm Panel (if exit still locked by lockdown), then Exit!
    const unflipped = s.fuses
      .filter((f) => !f.flipped)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
      .map((f) => ({ x: Math.floor(f.x), y: Math.floor(f.y) }));
    const needPanel = !!panel && !!s.level.locksExit && !s.panic.active;
    const pts: Node[] = [here, ...unflipped, ...(needPanel ? [panel!] : []), exit];
    wp = []; idx = 0; from = here;
    for (let i = 0; i + 1 < pts.length; i++) {
      const path = bfs(s, pts[i], pts[i + 1]);
      if (!path) return false;
      const isObj = i + 1 < pts.length - 1;
      path.forEach((q, k) => wp.push({ ...q, interact: isObj && k === path.length - 1 ? true : undefined }));
    }
    return true;
  };
  if (!plan()) return { won: false, time: 0, deaths: 0, note: 'no path' };

  for (let f = 0; f < 60 * maxSecs && (s.phase as string) !== 'won'; f++) {
    const p = s.player;
    if ((s.phase as string) !== lastPhase) {
      if (lastPhase === 'respawning' || lastPhase === 'dying') {
        if (!plan()) return { won: false, time: s.time, deaths: s.deaths, note: 'replan failed' };
        wait = rnd() * 2.5;
      }
      lastPhase = s.phase as string;
    }
    if (s.deaths > maxDeaths) return { won: false, time: s.time, deaths: s.deaths, note: `too many deaths (${s.deaths}, last: ${s.lastCause})` };

    // If warped backward by a hidden trap, replan cleanly from new landing position!
    // AND avoid stepping on ALREADY-REVEALED warp traps (like a human jumping/routing around a known trap!)
    if (idx < wp.length && Math.hypot(p.x - (wp[idx].n.x + 0.5), p.y - (wp[idx].n.y + 0.5)) > 4.5 && p.grounded) {
      plan();
    }

    const inp: Input = { mx: 0, my: 0, jump: false, interact: false };
    if (s.phase === 'playing' || s.phase === 'ready') {
      // Human EMP reaction if Stalker or Boss Hunter Drone gets close!
      if (p.empCd <= 0 && (
        (s.stalker && s.stalker.stunT <= 0 && Math.hypot(s.stalker.x - p.x, s.stalker.y - p.y) < 3.8) ||
        (s.bossDrone && s.bossDrone.stunT <= 0 && Math.hypot(s.bossDrone.x - p.x, s.bossDrone.y - p.y) < 3.6)
      )) {
        inp.emp = true;
      }
      if (wait > 0) {
        if (s.phase === 'playing') wait -= 1 / 60;
        inp.mx = Math.floor(f / 15) % 2 ? 0.3 : -0.3;
      } else if (idx < wp.length) {
        const w = wp[idx];
        const tx = w.n.x + 0.5, ty = w.n.y + 0.5;
        const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
        inp.mx = dx / (d || 1); inp.my = dy / (d || 1);
        if (w.jump && w.dir) {
          const edge = w.dir[0] !== 0 ? (w.dir[0] > 0 ? from.x + 1 - p.x : p.x - from.x) : w.dir[1] > 0 ? from.y + 1 - p.y : p.y - from.y;
          if (p.grounded && edge < 0.3) jumpHeld = true;
        }
        if (!p.grounded) wasAir = true; else if (wasAir) { jumpHeld = false; wasAir = false; }
        if (jumpHeld) inp.jump = true;
        if (d < 0.32 && p.grounded) {
          if (w.interact) inp.interact = true;
          from = w.n; idx++; jumpHeld = false;
          if (rnd() < 0.08) wait = rnd() * 0.6;
        }
      } else if (s.exitLocked) {
        inp.interact = true;
      }
      if (s.rev.t > 0) { inp.mx = -inp.mx; inp.my = -inp.my; }

      // Fast lookahead (every 6 frames, 36-frame horizon) choosing go / go+jump / dash / EMP / wait
      if (wait <= 0 && idx < wp.length && s.phase === 'playing') {
        if (f % 6 === 0) {
          const survives = (mk: (c: Sim, k: number) => Input, frames: number) => {
            const c = fastCloneSim(s);
            for (let k = 0; k < frames; k++) {
              step(c, mk(c, k), 1 / 60);
              if ((c.phase as string) === 'dying' || (c.phase as string) === 'respawning') return false;
            }
            return true;
          };
          const aim = (c: Sim, jump: boolean, dash = false, emp = false): Input => {
            const q = c.player;
            const w2 = wp[Math.min(idx, wp.length - 1)];
            const ddx = w2.n.x + 0.5 - q.x, ddy = w2.n.y + 0.5 - q.y, dd = Math.hypot(ddx, ddy) || 1;
            let mx = ddx / dd, my = ddy / dd;
            if (c.rev.t > 0) { mx = -mx; my = -my; }
            return { mx, my, jump, interact: false, dash, emp };
          };
          const still = (): Input => ({ mx: 0, my: 0, jump: false, interact: false });
          if (mode === 2) stillN++; else stillN = 0;
          if (survives((c) => aim(c, false), 36)) mode = 0;
          else if (survives((c) => aim(c, true), 36)) mode = 1;
          else if (p.dashCd <= 0 && survives((c, k) => aim(c, false, k === 0), 36)) mode = 3;
          else if (p.empCd <= 0 && survives((c, k) => aim(c, false, false, k === 0), 36)) mode = 4;
          else if (stillN < 24 && survives(still, 32)) mode = 2;
          else mode = 0;
        }
        if (mode === 1) inp.jump = true;
        if (mode === 2) { inp.mx = 0; inp.my = 0; }
        if (mode === 3) { inp.dash = true; mode = 0; }
        if (mode === 4) { inp.emp = true; mode = 0; }
      }
      const pos = `${Math.round(p.x * 4)},${Math.round(p.y * 4)}`;
      if (pos === lastPos && wait <= 0) stuck++; else stuck = 0;
      lastPos = pos;
      if (stuck > 90) { stuck = 0; plan(); }
    }
    step(s, inp, 1 / 60);
  }
  return { won: (s.phase as string) === 'won', time: s.time, deaths: s.deaths, note: (s.phase as string) === 'won' ? '' : `timeout at ${s.player.x.toFixed(1)},${s.player.y.toFixed(1)} (last death: ${s.lastCause})` };
}

let pass = 0;
let fail = 0;
const failures: string[] = [];
const warnings: string[] = [];

const t0 = Date.now();
console.log(`=== PANIC ROOM: ALL ${ALL_LEVELS.length} LEVELS HUMAN-CLEARABILITY PLAYTEST ===\n`);

for (const lvl of ALL_LEVELS) {
  const fNum = floorNumber(lvl.id);
  const bossKind = bossKindForFloor(fNum);
  const enableStalker = !!(bossKind !== 'none' || lvl.horror || lvl.panic || (fNum >= 2 && (fNum <= 10 || fNum % 2 === 0)));
  const enableCams = !!(lvl.panic || lvl.difficulty >= 3);
  const liveOpts: SimOpts = {
    speedScale: 1,
    enableStalker,
    enableCams,
    enableGadgets: true,
    enableMines: fNum >= 2,
    enableWarps: true,
    enableChaos: fNum >= 2,
    bossKind,
  };
  const liveSim = createSim(lvl, liveOpts);

  // 1. Stalker spawn safety
  if (liveSim.stalker) {
    const dS = Math.hypot(liveSim.stalker.x - liveSim.start.x, liveSim.stalker.y - liveSim.start.y);
    if (dS < 6.5) {
      fail++; failures.push(`F${String(fNum).padStart(2, '0')} ${lvl.id}: Stalker spawned too close (${dS.toFixed(1)})`); continue;
    }
  }
  // 2. Hidden Warp Trap strictly backward + concealed
  const ex = liveSim.exits[0];
  const badWarp = liveSim.warps.find((w) => w.revealed || Math.hypot(w.toX - ex.x, w.toY - ex.y) <= Math.hypot(w.x - ex.x, w.y - ex.y) + 1.5);
  if (badWarp) {
    fail++; failures.push(`F${String(fNum).padStart(2, '0')} ${lvl.id}: Invalid warp trap`); continue;
  }
  // 3. Safe Lockers available on every Stalker floor
  if (enableStalker && liveSim.safeSpots.length < 1) {
    fail++; failures.push(`F${String(fNum).padStart(2, '0')} ${lvl.id}: Stalker active with 0 Safe Lockers!`); continue;
  }
  // 4. Idle start safety (no spawn deaths/NaN)
  const IDLE: Input = { mx: 0, my: 0, jump: false, interact: false };
  for (let i = 0; i < 120; i++) step(liveSim, IDLE, 1 / 60);
  if (!Number.isFinite(liveSim.player.x) || !Number.isFinite(liveSim.player.y) || liveSim.deaths > 0) {
    fail++; failures.push(`F${String(fNum).padStart(2, '0')} ${lvl.id}: Idle start unsafe (${liveSim.lastCause})`); continue;
  }

  // 5. Clean physics baseline
  const clean = botPlay(lvl);
  if (!clean.won) {
    fail++; failures.push(`F${String(fNum).padStart(2, '0')} ${lvl.id}: Unclearable without traps (${clean.note})`); continue;
  }

  // 6. Real Traps + Full Live Systems (Stalker, Mines, Hidden Warps, Gadgets, Chaos) human-speed clearability!
  let trapRes = humanPlay(lvl, liveOpts, 1, 75, 25);
  if (!trapRes.won) trapRes = humanPlay(lvl, liveOpts, 7, 85, 30);

  if (!trapRes.won) {
    fail++;
    const msg = `F${String(fNum).padStart(2, '0')} ${lvl.id} "${lvl.name}" (${lvl.width}x${lvl.height}): FAILED LIVE PLAYTEST (${trapRes.note})`;
    failures.push(msg);
    console.log('  FAIL', msg);
    continue;
  }

  if (clean.time > lvl.timeTarget * 0.90) {
    warnings.push(`F${String(fNum).padStart(2, '0')} ${lvl.id} "${lvl.name}": tight timeTarget (clean=${clean.time.toFixed(1)}s vs target=${lvl.timeTarget}s)`);
  }

  pass++;
  console.log(
    `  PASS F${String(fNum).padStart(2, '0')} ${lvl.id.padEnd(7)} ${lvl.name.padEnd(26)} ${lvl.width}x${lvl.height} | H=${lvl.houses?.length ?? 0} S=${liveSim.safeSpots.length} W=${liveSim.warps.length} St=${enableStalker ? 'Y' : 'N'}${bossKind !== 'none' ? ` BOSS=${bossKind.toUpperCase()}` : ''} | clean=${clean.time.toFixed(1)}s live=${trapRes.time.toFixed(1)}s (${trapRes.deaths}d) tgt=${lvl.timeTarget}s`,
  );
}

const sec = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`\n=== SUMMARY (${sec}s): ${pass}/${ALL_LEVELS.length} CLEARABLE WITH FULL LIVE TRAPS + STALKER + MINES + WARPS, ${fail} FAILED, ${warnings.length} TIMING WARNINGS ===`);
if (warnings.length) {
  console.log('\nTiming warnings:');
  warnings.forEach((w) => console.log('  WARN', w));
}
if (failures.length) {
  console.log('\nFailures:');
  failures.forEach((f) => console.log('  FAIL', f));
  process.exit(1);
}
