// Headless tests for the simulation. Run: npm test  (tsx tests/sim.test.ts)
import { ALL_LEVELS } from '../src/game/levels';
import { LEVELS_W1 as LEGACY } from './fixtures/legacyWorld1';
import type { LevelDef } from '../src/game/levels/types';
import { createSim, step, topOf, type Input, type Sim } from '../src/game/engine/sim';
import { scoreRun } from '../src/game/scoring/scoring';
import { normalize, freshSave } from '../src/systems/save/save';

let pass = 0, fail = 0;
const ok = (cond: boolean, name: string, extra = '') => {
  if (cond) { pass++; console.log('  PASS', name); } else { fail++; console.log('  FAIL', name, extra); }
};
const IDLE: Input = { mx: 0, my: 0, jump: false, interact: false };
const run = (s: Sim, inp: Partial<Input>, secs: number) => {
  for (let i = 0; i < secs * 60; i++) step(s, { ...IDLE, ...inp }, 1 / 60);
};
/** Engine/physics/trap tests use frozen fixture layouts so redesigning real levels can't break them. */
const L = (id: string) => LEGACY.find((l) => l.id === id)!;
const noTraps = (l: LevelDef): LevelDef => ({ ...l, traps: [] });

console.log('Level data sanity');
for (const l of ALL_LEVELS) {
  ok(l.rows.every((r) => r.length === l.width) && l.rows.length === l.height, `${l.id} rows match declared size`);
  const joined = l.rows.join('');
  ok(joined.includes('S') && joined.includes('E'), `${l.id} has start and exit`);
  const clueSigns = (joined.match(/i/g) ?? []).length;
  ok(clueSigns === l.clues.length, `${l.id} clue signs (${clueSigns}) match clue texts (${l.clues.length})`);
}

console.log('Movement feel');
{
  // Screen-right on an iso grid is (+x,-y). Pushing it along the top wall of a corridor that runs along +x
  // must keep (nearly) full speed instead of the 70% a naive axis slide gives.
  const s = createSim(L('w1-l1'));
  run(s, { mx: 0, my: -1 }, 1.0); // park against the north wall (y ~ 3.26)
  const x0 = s.player.x;
  run(s, { mx: 0.7071, my: -0.7071 }, 1.0);
  const v = s.player.x - x0;
  ok(v > 3.9, 'sliding along a wall keeps ~full speed (screen-right in a diagonal corridor)', `dx=${v.toFixed(2)} (naive slide would be ~3.1)`);
}
{
  // Doorway/corner assist: a 1-tile gap is enterable even when slightly misaligned (0.2 tiles off).
  const s = createSim(L('w1-l2'));
  s.player.x = 7.5; s.player.y = 7.5 - 0.3; s.phase = 'playing';
  run(s, { mx: 1, my: 0 }, 1.2);
  ok(s.player.x > 9.2, 'walking through a 1-tile opening while slightly off-centre does not snag', `x=${s.player.x.toFixed(2)} y=${s.player.y.toFixed(2)}`);
}

console.log('Physics');
{
  const s = createSim(L('w1-l1'));
  run(s, {}, 1);
  ok(s.player.grounded && s.player.z === 0, 'stands on floor without sinking/falling');
  ok((s.phase as string) === 'ready', 'timer does not start until the player acts');
}
{
  const s = createSim(L('w1-l1'));
  run(s, { my: -1 }, 3); // walk "north" in world space into the back wall (y=2 row)
  ok(s.player.y >= 3 + 0.25, 'cannot walk through walls', `y=${s.player.y.toFixed(2)}`);
}
{
  const s = createSim(L('w1-l1'));
  s.player.x = 8.5; s.player.y = 4.5;
  run(s, { mx: 1 }, 0.4); // walk into the raised platform without jumping
  ok(s.player.x < 9 && s.player.z === 0, 'raised platform blocks walking (must jump)', `x=${s.player.x.toFixed(2)} z=${s.player.z}`);
  const s2 = createSim(L('w1-l1'));
  s2.player.x = 8.6; s2.player.y = 4.5;
  for (let i = 0; i < 60 * 1.5; i++) step(s2, { mx: i < 30 ? 0.3 : 0, my: 0, jump: i < 45, interact: false }, 1 / 60);
  ok(s2.player.z === 1 && s2.player.grounded, 'can jump onto a raised platform and stand on it', `z=${s2.player.z}`);
}
{
  const s = createSim(L('w1-l1'));
  run(s, { my: 1 }, 2.5); // walk off the south edge into the void
  ok(s.deaths === 1, 'falling into the void kills the player', `deaths=${s.deaths} phase=${s.phase}`);
  run(s, {}, 2.0);
  ok((s.phase as string) === 'ready' && s.player.x === s.start.x && s.deaths === 1, 'death respawns at THIS level start and keeps the death count');
}
{
  const s = createSim(L('w1-l1'));
  let jumps = 0;
  const p = s.player;
  for (let i = 0; i < 60 * 2; i++) { const z0 = p.vz; step(s, { mx: 0, my: 0, jump: true, interact: false }, 1 / 60); if (p.vz > 6 && z0 <= 6) jumps++; }
  ok(jumps === 1, 'holding jump does not auto-repeat jumps', `jumps=${jumps}`);
}
{
  const s = createSim(L('w1-l1'));
  s.player.x = 15.5; s.player.y = 4.5; s.phase = 'playing';
  run(s, {}, 0.1);
  run(s, {}, 0.5);
  const c = s.cells[4][15];
  ok(c.st === 'shake', 'collapsing floor starts shaking when stood on (warning state)', c.st);
  run(s, {}, 2.0);
  ok((s.phase as string) === 'dying' || (s.phase as string) === 'respawning' || (s.phase as string) === 'ready', 'standing on a collapsing floor eventually kills', s.phase);
  run(s, {}, 2.0);
  ok(s.cells[4][15].st === 'ok', 'collapsed floor is restored on respawn (traps reset)');
}

console.log('Traps');
{
  const lvl = L('w1-l2');
  const s = createSim(lvl);
  s.phase = 'playing';
  // park the player in the laser hall and verify a beam can kill, and a jump clears it
  const lz = s.lasers[0];
  s.player.x = lz.def.x; s.player.y = lz.def.y; s.player.z = 0;
  step(s, IDLE, 1 / 60);
  ok((s.phase as string) === 'dying', 'laser kills a grounded player in its path');
  const s2 = createSim(lvl);
  s2.phase = 'playing';
  s2.player.x = lz.def.x; s2.player.y = lz.def.y; s2.player.z = 1.0; s2.player.grounded = false; s2.player.vz = 0;
  step(s2, { ...IDLE, jump: true }, 1 / 60);
  ok(s2.phase === 'playing', 'player above laser height is not hit (lasers are jumpable)');
}
{
  const s = createSim(L('w1-l2'));
  const f = s.fakes.find((x) => x.ch === 'F')!;
  s.player.x = f.x; s.player.y = f.y; s.phase = 'playing';
  run(s, {}, 1.5);
  ok(f.state === 2, 'fake exit triggers prank and does NOT complete the level', `state=${f.state} phase=${s.phase}`);
  ok((s.phase as string) !== 'won', 'fake exit never wins');
}
{
  const s = createSim(L('w1-l3'));
  const pl = s.plates[0];
  s.player.x = pl.def.x + 0.5; s.player.y = pl.def.y + 0.5;
  run(s, { mx: 0.2 }, 0.1);
  ok(pl.state === 'armed', 'pressure plate arms when stepped on');
  s.player.x = pl.def.target[0] + 0.5; s.player.y = pl.def.target[1] + 0.5; s.player.vx = s.player.vy = 0;
  run(s, {}, 1.4);
  ok(s.deaths === 1, 'falling block kills a player standing in the red shadow', `deaths=${s.deaths}`);
}
{
  const s = createSim(L('w1-l3'));
  s.phase = 'playing';
  s.player.x = 15.5; s.player.y = 5.5;
  run(s, { mx: 1 }, 0.3);
  ok(s.rev.warn > 0 || s.rev.t > 0, 'glitch floor starts control-reverse prank (with a warning first)');
  run(s, {}, 4.5);
  ok(s.rev.t <= 0, 'reversed controls restore automatically');
}
{
  const s = createSim(L('w1-l4'));
  const v = s.fakes.find((f) => f.ch === 'V')!;
  s.player.x = v.x; s.player.y = v.y; s.phase = 'playing';
  run(s, {}, 0.3);
  ok(s.fakeWin > 0 && (s.phase as string) !== 'won', 'false victory door shows a fake win, not a real one');
}
{
  const lvl = L('w1-l5');
  const s = createSim(lvl);
  const pn = s.panels[0];
  s.player.x = pn.x; s.player.y = pn.y + 1; s.phase = 'playing';
  ok(s.exitLocked, 'exit is locked before the alarm panel is used');
  step(s, { ...IDLE, interact: true }, 1 / 60);
  ok(s.panic.active && !s.exitLocked && s.alarm, 'interacting with the panel starts panic mode and unlocks the exit');
  run(s, {}, 1.4);
  ok(s.tensionLevel >= 3, 'tension rises to PANIC/ESCAPE during lockdown', `tension=${s.tensionLevel}`);
  const p2 = createSim(lvl);
  p2.phase = 'playing'; p2.player.x = pn.x; p2.player.y = pn.y + 1;
  step(p2, { ...IDLE, interact: true }, 1 / 60);
  run(p2, { mx: 0, my: 0 }, lvl.panic!.seconds + 6);
  ok(p2.deaths >= 1, 'running out the lockdown timer (or the collapsing floor) is a loss, not a soft-lock');
}

console.log('Scoring / save');
{
  const lvl = L('w1-l1');
  const best = scoreRun(lvl, lvl.timeTarget * 0.8, 0, 1, 1);
  const slow = scoreRun(lvl, lvl.timeTarget * 3, 9, 0, 1);
  ok(best.stars === 3 && slow.stars === 1, 'star thresholds: fast+clean = 3, slow+deaths = 1', `${best.stars}/${slow.stars}`);
  ok(best.score > slow.score, 'faster, cleaner run scores higher');
  const sv = normalize({ nickname: '<script>alert(1)</script>', levels: { 'w1-l1': { cleared: true, bestStars: 99 } }, settings: { master: 5 } });
  ok(!/[<>()]/.test(sv.nickname), 'nickname is sanitized', sv.nickname);
  ok(sv.levels['w1-l1'].bestStars === 3 && sv.settings.master === 1, 'save values are clamped');
  ok(normalize('garbage' as unknown).v === freshSave().v, 'garbage save falls back to a fresh save');
}

// ---------------------------------------------------------------- bot playthrough
console.log('Bot playthrough (traps disabled, physics real)');

type Node = { x: number; y: number };
const key = (n: Node) => n.x + ',' + n.y;

function neighbors(s: Sim, n: Node): { n: Node; jump: boolean; dir?: [number, number] }[] {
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

function bfs(s: Sim, a: Node, b: Node) {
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

function botPlay(lvl: LevelDef): { won: boolean; time: number; note: string } {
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

for (const l of ALL_LEVELS) {
  const r = botPlay(l);
  ok(r.won, `${l.id} "${l.name}" is physically completable (${r.time.toFixed(1)}s, target ${l.timeTarget}s)`, r.note);
}

console.log('World build integrity');
for (const l of ALL_LEVELS) {
  const s = createSim(noTraps(l));
  const cellCh = (x: number, y: number) => (l.rows[y] ?? '')[x] ?? '.';
  const find = (ch: string): Node | null => { for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (l.rows[y][x] === ch) return { x, y }; return null; };
  const start = find('S')!;
  const shards: Node[] = [];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (l.rows[y][x] === 'K') shards.push({ x, y });
  const unreachable = shards.filter((k) => !bfs(s, start, k));
  ok(unreachable.length === 0 && shards.length >= 1, `${l.id}: every shard is reachable (${shards.length})`, JSON.stringify(unreachable));
  const walkable = (x: number, y: number) => { const c = cellCh(x, y); return c !== '.' && c !== 'W' && c !== 'M'; };
  const bad: string[] = [];
  for (const d of l.deco ?? []) {
    const x = Math.floor(d.x), y = Math.floor(d.y);
    if (['sign', 'vent', 'pipe', 'monitor', 'locker', 'door', 'panel', 'lamp'].includes(d.k)) {
      if (cellCh(x, y) !== 'W') bad.push(`${d.k}@${x},${y} not on a wall`);
      else if ((d.f ?? 'y') === 'y' ? cellCh(x, y + 1) === 'W' || cellCh(x, y + 1) === 'M' : cellCh(x + 1, y) === 'W' || cellCh(x + 1, y) === 'M') bad.push(`${d.k}@${x},${y} face hidden`);
    } else if (!walkable(x, y)) bad.push(`${d.k}@${x},${y} not on floor`);
  }
  ok(bad.length === 0, `${l.id}: ${l.deco?.length ?? 0} decorations all sit on valid tiles`, bad.join('; '));
  const anchors = l.traps.map((t: any) => ({ id: t.id, x: Math.floor(t.x), y: Math.floor(t.y) })).filter((t) => !walkable(t.x, t.y));
  ok(anchors.length === 0, `${l.id}: every trap is anchored on floor`, JSON.stringify(anchors));
}

// ---- best-run ghost (cosmetic recording)
import { GhostRecorder, decodeGhost, ghostAt } from '../src/game/engine/ghost';
{
  const r = new GhostRecorder();
  for (let i = 0; i <= 50; i++) r.sample(i * 0.05, { x: 4 + i * 0.1, y: 6.5, z: i === 30 ? 1.2 : 0, face: 0.79 });
  const enc = r.encode(); const g = decodeGhost(enc);
  ok(!!g && g.length >= 8, 'ghost recording encodes and decodes');
  const a = g ? ghostAt(g, 1.0) : null;
  ok(!!a && Math.abs(a.x - 6) < 0.15 && Math.abs(a.y - 6.5) < 0.05, 'ghost position interpolates along the recorded path', JSON.stringify(a));
  ok(g ? ghostAt(g, 99) === null : false, 'ghost disappears after the recorded run ends');
  ok(decodeGhost('zz,!!,1') === null && decodeGhost('') === null && decodeGhost(null) === null, 'corrupt ghost data is rejected');
  r.sample(0.0, { x: 1, y: 1, z: 0, face: 0 });
  ok((decodeGhost(r.encode()) ?? []).length === 0 || (decodeGhost(r.encode()) ?? []).length < 8, 'restarting an attempt clears the recording');
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
