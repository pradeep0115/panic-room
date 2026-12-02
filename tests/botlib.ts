// Shared test bots: BFS route planner + a physical-movement follower.
import type { LevelDef } from '../src/game/levels/types';
import { createSim, step, topOf, type Input, type Sim } from '../src/game/engine/sim';
export const noTraps = (l: LevelDef): LevelDef => ({ ...l, traps: [] });
export type Node = { x: number; y: number };
export const key = (n: Node) => n.x + ',' + n.y;

export function neighbors(s: Sim, n: Node): { n: Node; jump: boolean; dir?: [number, number] }[] {
  const out: { n: Node; jump: boolean; dir?: [number, number] }[] = [];
  const here = topOf(s.cells[n.y][n.x]);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][]) {
    const nx = n.x + dx, ny = n.y + dy;
    const c = s.cells[ny]?.[nx];
    if (c && c.kind === 'floor') {
      if (topOf(c) - here <= 1.0) out.push({ n: { x: nx, y: ny }, jump: topOf(c) - here > 0.35, dir: [dx, dy] });
    } else if (c && c.kind === 'void') {
      for (let k = 2; k <= 3; k++) {
        const tx = n.x + dx * k, ty = n.y + dy * k;
        const t = s.cells[ty]?.[tx];
        if (t && t.kind === 'floor' && topOf(t) - here <= 0.3) { out.push({ n: { x: tx, y: ty }, jump: true, dir: [dx, dy] }); break; }
        if (!t || t.kind !== 'void') break;
      }
    }
  }
  return out;
}

export function bfs(s: Sim, a: Node, b: Node) {
  const prev = new Map<string, { from: Node; jump: boolean; dir?: [number, number] }>();
  const q: Node[] = [a];
  const seen = new Set([key(a)]);
  while (q.length) {
    const cur = q.shift()!;
    if (key(cur) === key(b)) break;
    for (const nb of neighbors(s, cur)) {
      if (seen.has(key(nb.n))) continue;
      seen.add(key(nb.n));
      prev.set(key(nb.n), { from: cur, jump: nb.jump, dir: nb.dir });
      q.push(nb.n);
    }
  }
  if (!seen.has(key(b))) return null;
  const path: { n: Node; jump: boolean; dir?: [number, number] }[] = [];
  let c = b;
  while (key(c) !== key(a)) { const p = prev.get(key(c))!; path.unshift({ n: c, jump: p.jump, dir: p.dir }); c = p.from; }
  return path;
}

export function botPlay(lvl: LevelDef): { won: boolean; time: number; note: string } {
  const s = createSim(noTraps(lvl));
  const find = (ch: string): Node | null => {
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.level.rows[y][x] === ch) return { x, y };
    return null;
  };
  const start = find('S')!, exit = find('E')!, panel = find('A');
  const legs: Node[][] = [];
  const pts = panel ? [start, panel, exit] : [start, exit];
  const wp: { n: Node; jump: boolean; dir?: [number, number]; interact?: boolean }[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const path = bfs(s, pts[i], pts[i + 1]);
    if (!path) return { won: false, time: 0, note: `no path ${key(pts[i])} -> ${key(pts[i + 1])}` };
    path.forEach((p, k) => wp.push({ ...p, interact: i === 0 && panel && k === path.length - 1 ? true : undefined }));
  }
  void legs;
  let idx = 0, jumpHeld = false, wasAir = false;
  let from: Node = start;
  for (let f = 0; f < 60 * 120 && (s.phase as string) !== 'won'; f++) {
    const p = s.player;
    const inp: Input = { mx: 0, my: 0, jump: false, interact: false };
    if (idx < wp.length) {
      const w = wp[idx];
      const tx = w.n.x + 0.5, ty = w.n.y + 0.5;
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      inp.mx = dx / (d || 1); inp.my = dy / (d || 1);
      if (w.jump && w.dir) {
        // jump when near the edge of the launch cell
        const edge = w.dir[0] !== 0 ? (w.dir[0] > 0 ? from.x + 1 - p.x : p.x - from.x) : w.dir[1] > 0 ? from.y + 1 - p.y : p.y - from.y;
        if (p.grounded && edge < 0.3) jumpHeld = true;
      }
      if (!p.grounded) wasAir = true; else if (wasAir) { jumpHeld = false; wasAir = false; }
      if (jumpHeld) inp.jump = true;
      if (d < 0.3 && p.grounded) {
        if (w.interact) inp.interact = true;
        from = w.n; idx++; jumpHeld = false;
      }
    }
    if (process.env.TRACE === lvl.id && idx >= 11 && f % 3 === 0) console.log(f, 'wp', idx, 'x', p.x.toFixed(2), 'z', p.z.toFixed(2), 'g', p.grounded, 'jh', jumpHeld, 'inp.jump', inp.jump);
    step(s, inp, 1 / 60);
    if (s.deaths > 0 && (s.phase as string) === 'dying') return { won: false, time: s.time, note: `died (${s.lastCause}) near ${p.x.toFixed(1)},${p.y.toFixed(1)} wp#${idx}/${wp.length}` };
  }
  return { won: (s.phase as string) === 'won', time: s.time, note: (s.phase as string) === 'won' ? '' : `stuck at wp#${idx}/${wp.length} pos ${s.player.x.toFixed(1)},${s.player.y.toFixed(1)}` };
}


/**
 * Persistent bot WITH traps enabled. It follows the BFS route, hops near blades, hesitates randomly (so it samples
 * different trap timings), replans after every death and keeps trying. Returns whether it escaped within the budget.
 * This is an empirical fairness probe, not a proof: a level a simple bot can beat in a few lives is learnable.
 */
export function botPlayTraps(lvl: LevelDef, seed = 1, maxSecs = 150, maxDeaths = 60): { won: boolean; time: number; deaths: number; note: string } {
  let rng = seed >>> 0 || 1; const rnd = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };
  const s = createSim(lvl);
  const find = (ch: string): Node | null => { for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.level.rows[y][x] === ch) return { x, y }; return null; };
  const exit = find('E')!, panel = find('A');
  type WP = { n: Node; jump: boolean; dir?: [number, number]; interact?: boolean };
  let wp: WP[] = [], idx = 0, from: Node = { x: 0, y: 0 }, jumpHeld = false, wasAir = false, wait = 0, mode = 0, stillN = 0, lastPhase = '', stuck = 0, lastPos = '';
  const plan = () => {
    const p = s.player; const here: Node = { x: Math.floor(p.x), y: Math.floor(p.y) };
    const pts: Node[] = s.exitLocked && panel ? [here, panel, exit] : [here, exit];
    wp = []; idx = 0; from = here;
    for (let i = 0; i + 1 < pts.length; i++) {
      const path = bfs(s, pts[i], pts[i + 1]); if (!path) return false;
      path.forEach((q, k) => wp.push({ ...q, interact: i === 0 && s.exitLocked && panel && k === path.length - 1 ? true : undefined }));
    }
    return true;
  };
  if (!plan()) return { won: false, time: 0, deaths: 0, note: 'no path' };
  for (let f = 0; f < 60 * maxSecs && (s.phase as string) !== 'won'; f++) {
    const p = s.player;
    if ((s.phase as string) !== lastPhase) { if (lastPhase === 'respawning' || lastPhase === 'dying') { if (!plan()) return { won: false, time: s.time, deaths: s.deaths, note: 'replan failed' }; wait = rnd() * 4.5; } lastPhase = s.phase as string; }
    if (process.env.DEATHS === lvl.id || process.env.DEATHS === '*' && s.phase === 'dying' && s.phaseT < 0.02) console.log('death', s.deaths, 'f', f, 'pos', p.x.toFixed(2), p.y.toFixed(2), 'z', p.z.toFixed(2), 'trapTime', s.trapTime.toFixed(2), 'idx', idx, 'wait', wait.toFixed(2));
    if (s.deaths > maxDeaths) return { won: false, time: s.time, deaths: s.deaths, note: `too many deaths (last: ${s.lastCause})` };
    const inp: Input = { mx: 0, my: 0, jump: false, interact: false };
    if (s.phase === 'playing' || s.phase === 'ready') {
      if (wait > 0) { if (s.phase === 'playing') wait -= 1 / 60; inp.mx = Math.floor(f / 15) % 2 ? 0.3 : -0.3; /* jitter in place: traps only tick once we move */ }
      else if (idx < wp.length) {
        const w = wp[idx]; const tx = w.n.x + 0.5, ty = w.n.y + 0.5; const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
        inp.mx = dx / (d || 1); inp.my = dy / (d || 1);
        if (w.jump && w.dir) { const edge = w.dir[0] !== 0 ? (w.dir[0] > 0 ? from.x + 1 - p.x : p.x - from.x) : w.dir[1] > 0 ? from.y + 1 - p.y : p.y - from.y; if (p.grounded && edge < 0.3) jumpHeld = true; }
        if (!p.grounded) wasAir = true; else if (wasAir) { jumpHeld = false; wasAir = false; }
        const nearBlade = s.blades.some((b: any) => Math.hypot(b.def.x - p.x, b.def.y - p.y) < b.def.len + 1.2);
        if (jumpHeld) inp.jump = true; void nearBlade;
        if (d < 0.3 && p.grounded) {
          if (w.interact) inp.interact = true;
          from = w.n; idx++; jumpHeld = false;
          if (rnd() < 0.12) wait = rnd() * 0.9; // hesitate: samples a different trap phase next time
        }
      } else if (s.exitLocked) { inp.interact = true; }
      if (s.rev.t > 0) { inp.mx = -inp.mx; inp.my = -inp.my; } // compensate the control-flip prank
      // lookahead: clone the sim and pick the first safe option of go / go+jump / stand still
      if (wait <= 0 && idx < wp.length && s.phase === 'playing') {
        if (f % 3 === 0) {
          const survives = (mk: (c: Sim, k: number) => Input, frames: number) => {
            const c: Sim = structuredClone(s);
            for (let k = 0; k < frames; k++) { step(c, mk(c, k), 1 / 60); if ((c.phase as string) === 'dying' || (c.phase as string) === 'respawning') return false; }
            return true;
          };
          const aim = (c: Sim, jump: boolean): Input => {
            const q = c.player; const w2 = wp[Math.min(idx, wp.length - 1)];
            const ddx = w2.n.x + 0.5 - q.x, ddy = w2.n.y + 0.5 - q.y, dd = Math.hypot(ddx, ddy) || 1;
            let mx = ddx / dd, my = ddy / dd; if (c.rev.t > 0) { mx = -mx; my = -my; }
            return { mx, my, jump, interact: false };
          };
          const still = (): Input => ({ mx: 0, my: 0, jump: false, interact: false });
          if (mode === 2) stillN++; else stillN = 0;
          if (survives((c) => aim(c, false), 70)) mode = 0;
          else if (survives((c) => aim(c, true), 70)) mode = 1;
          else if (stillN < 40 && survives(still, 50)) mode = 2;
          else mode = 0;
        }
        if (mode === 1) inp.jump = true; // bunny-hop through blade discs
        if (mode === 2) { inp.mx = 0; inp.my = 0; }
      }
      // unstuck: if we have not moved for 2s, replan
      const pos = `${Math.round(p.x * 4)},${Math.round(p.y * 4)}`; if (pos === lastPos && wait <= 0) stuck++; else stuck = 0; lastPos = pos;
      if (stuck > 120) { stuck = 0; plan(); }
    }
    if (process.env.TRACE_BOT === lvl.id && f % 60 === 0) console.log(f, s.phase, 'idx', idx, '/', wp.length, 'wait', wait.toFixed(2), 'pos', p.x.toFixed(2), p.y.toFixed(2), 'g', p.grounded, 'wp', JSON.stringify(wp[idx]?.n), 'stuck', stuck);
    step(s, inp, 1 / 60);
  }
  return { won: (s.phase as string) === 'won', time: s.time, deaths: s.deaths, note: (s.phase as string) === 'won' ? '' : `timeout at ${s.player.x.toFixed(1)},${s.player.y.toFixed(1)} (last death: ${s.lastCause})` };
}
