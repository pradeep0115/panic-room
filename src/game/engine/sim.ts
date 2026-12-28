// Deterministic game simulation. No DOM, no rendering, no audio: those consume
// `sim.events` and read state. This keeps the logic testable and lets the
// renderer be swapped (Canvas now, Three.js later) without touching gameplay.
import type { LevelDef, TrapDef } from '../levels/types';

export const GRAV = 22;
export const JUMP_V = 7.4;
export const RUN = 4.4;
export const R = 0.26; // player radius
export const STEP = 0.35; // auto step-up height
export const WALL_H = 1.8;
export const RAISED_H = 1;

export type Phase = 'ready' | 'playing' | 'dying' | 'respawning' | 'won';
export type Tone = 'warn' | 'prank' | 'info' | 'panic';

export type SimEvent =
  | { t: 'sfx'; name: string; sub?: string; haptic?: number | number[] }
  | { t: 'focus'; x: number; y: number; ms: number }
  | { t: 'banner'; text: string; sub?: string; ms: number; tone: Tone }
  | { t: 'died'; cause: string }
  | { t: 'won' }
  | { t: 'collect' }
  | { t: 'panic' };

export interface Input {
  /** world-space movement direction, magnitude 0..1 (already mapped from screen/iso) */
  mx: number;
  my: number;
  jump: boolean;
  /** true only on the frame interact was pressed */
  interact: boolean;
}

export interface Cell {
  ch: string;
  kind: 'void' | 'floor' | 'wall';
  top: number;
  st: 'ok' | 'shake' | 'fall' | 'gone';
  t: number;
  dur: number;
  closed: boolean;
  wave: boolean;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

interface LaserRT { def: Extract<TrapDef, { kind: 'laser' }>; ang: number }
interface BladeRT { def: Extract<TrapDef, { kind: 'blade' }>; ang: number }
interface PlateRT { def: Extract<TrapDef, { kind: 'plate' }>; state: 'idle' | 'armed' | 'drop' | 'done'; t: number; dropZ: number }
export interface FakeRT { ch: 'F' | 'V' | 'X'; x: number; y: number; state: 0 | 1 | 2; t: number }
interface Shard { x: number; y: number; got: boolean }
interface ClueSign { x: number; y: number; text: string }

export interface Sim {
  level: LevelDef;
  w: number;
  h: number;
  cells: Cell[][];
  start: { x: number; y: number };
  exits: { x: number; y: number }[];
  shards: Shard[];
  clues: ClueSign[];
  panels: { x: number; y: number }[];
  player: {
    x: number; y: number; z: number; vx: number; vy: number; vz: number;
    grounded: boolean; coyote: number; jumpBuf: number; jumpHeld: boolean;
    face: number; anim: number; landT: number; stepDist: number;
    react: 'none' | 'surprise' | 'fear'; reactT: number; airT: number;
    wallX: boolean; wallY: boolean;
  };
  phase: Phase;
  phaseT: number;
  clock: number;
  trapTime: number;
  time: number;
  deaths: number;
  lastCause: string;
  survivalBest: number;
  lasers: LaserRT[];
  blades: BladeRT[];
  plates: PlateRT[];
  fakes: FakeRT[];
  rev: { warn: number; t: number; inside: boolean; dur: number };
  panic: { active: boolean; t: number; remaining: number; waves: { x: number; y: number; at: number }[]; timedOut: boolean };
  exitLocked: boolean;
  fakeWin: number;
  tension: number;
  tensionLevel: 0 | 1 | 2 | 3 | 4;
  particles: Particle[];
  particleCap: number;
  shake: number;
  events: SimEvent[];
  clueText: string | null;
  prompt: string | null;
  alarm: boolean;
  moved: boolean;
}

// ------------------------------------------------------------------ creation
export function createSim(level: LevelDef): Sim {
  const h = level.rows.length;
  const w = level.rows[0].length;
  const cells: Cell[][] = [];
  const shards: Shard[] = [];
  const clues: ClueSign[] = [];
  const panels: { x: number; y: number }[] = [];
  const exits: { x: number; y: number }[] = [];
  const fakes: FakeRT[] = [];
  let start = { x: 1.5, y: 1.5 };
  let clueIdx = 0;
  for (let y = 0; y < h; y++) {
    const row: Cell[] = [];
    for (let x = 0; x < w; x++) {
      const ch = level.rows[y][x] ?? '.';
      let kind: Cell['kind'] = 'floor';
      let top = 0;
      if (ch === '.') kind = 'void';
      else if (ch === 'W') { kind = 'wall'; top = WALL_H; }
      else if (ch === 'H' || ch === 'B') top = RAISED_H; // B = crate (solid, jumpable like H)
      else if (ch === 'M') { kind = 'wall'; top = WALL_H; } // M = machine (solid, wall height)
      if (ch === 'S') start = { x: x + 0.5, y: y + 0.5 };
      if (ch === 'E') exits.push({ x: x + 0.5, y: y + 0.5 });
      if (ch === 'K') shards.push({ x: x + 0.5, y: y + 0.5, got: false });
      if (ch === 'A') panels.push({ x: x + 0.5, y: y + 0.5 });
      if (ch === 'i') clues.push({ x: x + 0.5, y: y + 0.5, text: level.clues[clueIdx++] ?? '' });
      if (ch === 'F' || ch === 'V' || ch === 'X') fakes.push({ ch, x: x + 0.5, y: y + 0.5, state: 0, t: 0 });
      row.push({ ch, kind, top, st: 'ok', t: 0, dur: 0.9, closed: false, wave: ch === 'R' || (ch === 'A' && !!level.panic) });
    }
    cells.push(row);
  }
  const s: Sim = {
    level, w, h, cells, start, exits, shards, clues, panels,
    player: { x: start.x, y: start.y, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, coyote: 0, jumpBuf: 0, jumpHeld: false, face: 0, anim: 0, landT: 0, stepDist: 0, react: 'none', reactT: 0, airT: 0, wallX: false, wallY: false },
    phase: 'ready', phaseT: 0, clock: 0, trapTime: 0, time: 0, deaths: 0, lastCause: '', survivalBest: 0,
    lasers: [], blades: [], plates: [], fakes,
    rev: { warn: 0, t: 0, inside: false, dur: 3 },
    panic: { active: false, t: 0, remaining: 0, waves: [], timedOut: false },
    exitLocked: !!level.locksExit,
    fakeWin: 0, tension: 0, tensionLevel: 0,
    particles: [], particleCap: 160, shake: 0, events: [],
    clueText: null, prompt: null, alarm: false, moved: false,
  };
  for (const d of level.traps) {
    if (d.kind === 'laser') s.lasers.push({ def: d, ang: d.phase });
    else if (d.kind === 'blade') s.blades.push({ def: d, ang: d.phase ?? 0 });
    else if (d.kind === 'plate') s.plates.push({ def: d, state: 'idle', t: 0, dropZ: 0 });
  }
  resetAttempt(s, true);
  return s;
}

export function resetAttempt(s: Sim, first = false) {
  for (const row of s.cells) for (const c of row) { c.st = 'ok'; c.t = 0; c.closed = false; }
  for (const l of s.lasers) l.ang = l.def.phase;
  for (const b of s.blades) b.ang = b.def.phase ?? 0;
  for (const p of s.plates) { p.state = 'idle'; p.t = 0; p.dropZ = 0; }
  for (const f of s.fakes) { f.state = 0; f.t = 0; }
  for (const k of s.shards) k.got = false;
  s.rev = { warn: 0, t: 0, inside: false, dur: 3 };
  s.panic = { active: false, t: 0, remaining: 0, waves: [], timedOut: false };
  s.exitLocked = !!s.level.locksExit;
  s.fakeWin = 0; s.tension = 0; s.tensionLevel = 0;
  s.trapTime = 0; s.time = 0; s.alarm = false; s.moved = false;
  s.particles.length = 0; s.shake = 0;
  const p = s.player;
  p.x = s.start.x; p.y = s.start.y; p.z = 0; p.vx = p.vy = p.vz = 0; p.grounded = true;
  p.coyote = 0; p.jumpBuf = 0; p.react = 'none'; p.reactT = 0; p.stepDist = 0; p.airT = 0; p.wallX = p.wallY = false;
  s.phase = first ? 'ready' : 'respawning';
  s.phaseT = 0;
}

// ------------------------------------------------------------------ helpers
const cellAt = (s: Sim, ix: number, iy: number): Cell | null =>
  ix < 0 || iy < 0 || ix >= s.w || iy >= s.h ? null : s.cells[iy][ix];

export function topOf(c: Cell | null): number {
  if (!c) return Infinity; // outside the map: solid barrier
  if (c.kind === 'void') return -Infinity;
  if (c.st === 'fall' || c.st === 'gone') return -Infinity;
  if (c.closed || c.kind === 'wall') return Infinity; // walls and machines are solid at ANY height: no climbing a crate onto a wall to skip the level
  return c.top;
}

/** Highest surface under the footprint that is at or below `limit`. */
export function supportTop(s: Sim, x: number, y: number, limit: number): number {
  let m = -Infinity;
  for (let iy = Math.floor(y - R); iy <= Math.floor(y + R); iy++)
    for (let ix = Math.floor(x - R); ix <= Math.floor(x + R); ix++) {
      const t = topOf(cellAt(s, ix, iy));
      if (t <= limit && t > m) m = t;
    }
  return m;
}

function blocked(s: Sim, x: number, y: number, z: number): boolean {
  for (let iy = Math.floor(y - R); iy <= Math.floor(y + R); iy++)
    for (let ix = Math.floor(x - R); ix <= Math.floor(x + R); ix++)
      if (topOf(cellAt(s, ix, iy)) > z + STEP) return true;
  return false;
}

const emit = (s: Sim, e: SimEvent) => s.events.push(e);
const sfx = (s: Sim, name: string, sub?: string, haptic?: number | number[]) => emit(s, { t: 'sfx', name, sub, haptic });
const banner = (s: Sim, text: string, tone: Tone, ms = 2200, sub?: string) => emit(s, { t: 'banner', text, sub, ms, tone });

export function spawn(s: Sim, n: number, x: number, y: number, z: number, color: string, speed = 2, up = 2, size = 3) {
  for (let i = 0; i < n && s.particles.length < s.particleCap; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = Math.random() * speed;
    s.particles.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: Math.random() * up, life: 0.5 + Math.random() * 0.6, max: 1.1, color, size });
  }
}

function updateParticles(s: Sim, dt: number) {
  for (let i = s.particles.length - 1; i >= 0; i--) {
    const p = s.particles[i];
    p.life -= dt;
    if (p.life <= 0) { s.particles.splice(i, 1); continue; }
    p.vz -= 9 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.z < 0) { p.z = 0; p.vz *= -0.3; p.vx *= 0.6; p.vy *= 0.6; }
  }
}

function die(s: Sim, cause: string) {
  if (s.phase !== 'playing' && s.phase !== 'ready') return;
  s.phase = 'dying';
  s.phaseT = 0;
  s.deaths++;
  s.lastCause = cause;
  s.survivalBest = Math.max(s.survivalBest, s.time);
  s.alarm = false;
  s.fakeWin = 0;
  emit(s, { t: 'died', cause });
  sfx(s, 'death', '[you died]', [60, 30, 90]);
  spawn(s, 18, s.player.x, s.player.y, s.player.z + 0.5, '#ff6a5a', 3, 3, 3);
  s.shake = 0.6;
}

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return dist(px, py, ax + dx * t, ay + dy * t);
}

// ------------------------------------------------------------------ main step
export function step(s: Sim, inp: Input, rawDt: number) {
  const dt = Math.max(0, Math.min(rawDt, 1 / 30));
  if (dt <= 0) return;
  s.clock += dt;
  updateParticles(s, dt);
  s.shake = Math.max(0, s.shake - dt * 2.5);
  const p = s.player;
  p.anim += dt;
  if (p.reactT > 0) { p.reactT -= dt; if (p.reactT <= 0) p.react = 'none'; }

  if (s.phase === 'dying') {
    s.phaseT += dt;
    p.vz -= GRAV * dt * 0.4; p.z += p.vz * dt;
    s.tension = Math.max(0, s.tension - dt);
    if (s.phaseT > 1.0) resetAttempt(s);
    return;
  }
  if (s.phase === 'respawning') {
    s.phaseT += dt;
    if (s.phaseT > 0.55) { s.phase = 'ready'; s.phaseT = 0; }
    return;
  }
  if (s.phase === 'won') { s.phaseT += dt; return; }

  const moving = Math.abs(inp.mx) + Math.abs(inp.my) > 0.15;
  if (s.phase === 'ready' && (moving || inp.jump)) s.phase = 'playing';
  const active = s.phase === 'playing';
  if (active) { s.time += dt; s.trapTime += dt; if (moving || inp.jump) s.moved = true; }

  movePlayer(s, inp, dt);
  if (!active) { updateTension(s, dt); return; }

  updateCells(s, dt);
  updateTraps(s, dt);
  updateInteractions(s, inp, dt);
  updateTension(s, dt);
  if (s.phase === 'playing' && p.z < -3.5) die(s, 'You fell.');
}

function movePlayer(s: Sim, inp: Input, dt: number) {
  const p = s.player;
  let mx = inp.mx, my = inp.my;
  if (s.fakeWin > 0) { mx = 0; my = 0; }
  if (s.rev.t > 0) { mx = -mx; my = -my; }
  const mag = Math.hypot(mx, my);
  if (mag > 1) { mx /= mag; my /= mag; }
  const accel = p.grounded ? 40 : 22;
  const wantSpeed = Math.min(1, mag) * RUN;
  // wall-slide assist: if last frame we were pressed against a wall on one axis, command full speed on the other
  const tx = p.wallY && Math.abs(mx) > 0.05 ? Math.sign(mx) * wantSpeed : mx * RUN;
  const ty = p.wallX && Math.abs(my) > 0.05 ? Math.sign(my) * wantSpeed : my * RUN;
  const ax = Math.max(-accel * dt, Math.min(accel * dt, tx - p.vx));
  const ay = Math.max(-accel * dt, Math.min(accel * dt, ty - p.vy));
  p.vx += ax; p.vy += ay;
  if (mag < 0.05 && p.grounded) { p.vx *= 0.7; p.vy *= 0.7; }

  // Collision with wall-slide assist: on an isometric grid most corridors run diagonally on screen,
  // so a plain axis-separated slide would halve your speed (and feel "sticky") whenever you push into
  // a wall. When one axis is blocked we keep the full commanded speed along the free axis, and nudge
  // around tile corners so doorways never catch you.
  const nx = p.x + p.vx * dt;
  let bx = false, by = false;
  if (!blocked(s, nx, p.y, p.z)) p.x = nx; else { p.vx = 0; bx = true; }
  const ny = p.y + p.vy * dt;
  if (!blocked(s, p.x, ny, p.z)) p.y = ny; else { p.vy = 0; by = true; }
  p.wallX = bx && !by; p.wallY = by && !bx;
  if (mag > 0.1 && (bx !== by || (bx && by))) {
    // corner nudge: if a small sideways shift clears the obstacle, slide toward it
    const tryAxis = (axis: 'x' | 'y') => {
      for (const d of [0.1, 0.2, 0.3]) for (const sg of [1, -1]) {
        const ox = axis === 'y' ? sg * d : 0, oy = axis === 'x' ? sg * d : 0;
        const fx = axis === 'x' ? p.x + Math.sign(mx || 1) * 0.1 : p.x + ox;
        const fy = axis === 'y' ? p.y + Math.sign(my || 1) * 0.1 : p.y + oy;
        if (!blocked(s, fx, fy, p.z) && !blocked(s, p.x + ox, p.y + oy, p.z)) return sg;
      }
      return 0;
    };
    if (bx && !by && Math.abs(mx) > 0.3 && Math.abs(my) < 0.3) { const sg = tryAxis('x'); if (sg) { const q = p.y + sg * 3 * dt; if (!blocked(s, p.x, q, p.z)) p.y = q; } }
    if (by && !bx && Math.abs(my) > 0.3 && Math.abs(mx) < 0.3) { const sg = tryAxis('y'); if (sg) { const q = p.x + sg * 3 * dt; if (!blocked(s, q, p.y, p.z)) p.x = q; } }
  }
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > 0.3) p.face = Math.atan2(p.vy, p.vx);

  // jump (edge triggered + buffered + coyote)
  const jumpEdge = inp.jump && !p.jumpHeld;
  p.jumpHeld = inp.jump;
  if (jumpEdge) p.jumpBuf = 0.12; else p.jumpBuf = Math.max(0, p.jumpBuf - dt);
  p.coyote = p.grounded ? 0.1 : Math.max(0, p.coyote - dt);
  if (p.jumpBuf > 0 && (p.grounded || p.coyote > 0) && s.fakeWin <= 0) {
    p.vz = JUMP_V; p.grounded = false; p.coyote = 0; p.jumpBuf = 0;
    sfx(s, 'jump'); spawn(s, 3, p.x, p.y, p.z, '#aab', 1, 0.5, 2);
  }
  if (!inp.jump && p.vz > 3.2) p.vz = 3.2; // variable jump height

  const zPrev = p.z;
  p.vz -= GRAV * dt;
  p.z += p.vz * dt;
  const sup = supportTop(s, p.x, p.y, zPrev + STEP);
  if (p.vz <= 0 && sup > -Infinity && p.z <= sup) {
    if (!p.grounded && p.vz < -6) {
      sfx(s, 'land', undefined, 8);
      spawn(s, 6, p.x, p.y, sup, '#9aa4b2', 1.5, 0.8, 2);
      p.landT = 0.18;
    }
    p.z = sup; p.vz = 0; p.grounded = true; p.airT = 0;
  } else {
    p.grounded = false;
    p.airT += dt;
  }
  p.landT = Math.max(0, p.landT - dt);

  // footsteps
  if (p.grounded && sp > 1) {
    p.stepDist += sp * dt;
    if (p.stepDist > 1.25) {
      p.stepDist = 0;
      const c = cellAt(s, Math.floor(p.x), Math.floor(p.y));
      const surf = !c ? 'concrete' : c.ch === 'H' || c.ch === 'B' || c.ch === 'D' || c.ch === 'A' ? 'metal' : c.ch === 'T' ? 'glitch' : c.ch === 'C' || c.ch === 'R' ? 'hollow' : 'concrete';
      sfx(s, 'step:' + surf);
    }
  }
}

function updateCells(s: Sim, dt: number) {
  const p = s.player;
  const pcx = Math.floor(p.x), pcy = Math.floor(p.y);
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < s.w; x++) {
      const c = s.cells[y][x];
      if (c.ch === 'C' && c.st === 'ok' && p.grounded && x === pcx && y === pcy) startShake(s, c, x, y, 0.9);
      if (c.st === 'shake') {
        c.t += dt;
        if (c.t >= c.dur) {
          c.st = 'fall'; c.t = 0;
          sfx(s, 'collapse', '[floor collapses]', 40);
          spawn(s, 8, x + 0.5, y + 0.5, 0.2, '#6b7482', 2, 2, 3);
        }
      } else if (c.st === 'fall') {
        c.t += dt;
        if (c.t > 0.8) { c.st = 'gone'; }
      }
    }
}

function startShake(s: Sim, c: Cell, x: number, y: number, dur: number) {
  c.st = 'shake'; c.t = 0; c.dur = dur;
  sfx(s, 'crack', '[floor cracking]', 15);
  spawn(s, 4, x + 0.5, y + 0.5, 0.1, '#8b93a0', 1, 1, 2);
}

function updateTraps(s: Sim, dt: number) {
  const p = s.player;
  const boost = s.panic.active ? s.level.panic?.laserBoost ?? 1 : 1;

  for (const l of s.lasers) {
    l.ang += dt * l.def.speed * boost;
    const live = !l.def.dormant || s.panic.active;
    if (!live) continue;
    const off = Math.sin(l.ang) * l.def.range;
    const hit = l.def.axis === 'x'
      ? Math.abs(p.x - (l.def.x + off)) < 0.12 + R * 0.7 && Math.abs(p.y - l.def.y) < l.def.span / 2 + 0.05
      : Math.abs(p.y - (l.def.y + off)) < 0.12 + R * 0.7 && Math.abs(p.x - l.def.x) < l.def.span / 2 + 0.05;
    if (hit && p.z < 0.85) { die(s, 'Cut by a laser barrier.'); return; }
  }
  for (const b of s.blades) {
    b.ang += dt * b.def.speed;
    const dx = Math.cos(b.ang) * b.def.len, dy = Math.sin(b.ang) * b.def.len;
    if (segDist(p.x, p.y, b.def.x - dx, b.def.y - dy, b.def.x + dx, b.def.y + dy) < 0.16 + R * 0.8 && p.z < 0.8) { die(s, 'Caught by a spinning blade.'); return; }
  }
  for (const pl of s.plates) {
    const onPlate = p.grounded && Math.floor(p.x) === pl.def.x && Math.floor(p.y) === pl.def.y;
    if (pl.state === 'idle' && onPlate) {
      pl.state = 'armed'; pl.t = 0;
      sfx(s, 'plate', '[click]', 20);
      emit(s, { t: 'focus', x: pl.def.target[0] + 0.5, y: pl.def.target[1] + 0.5, ms: 900 });
    } else if (pl.state === 'armed') {
      pl.t += dt;
      if (pl.t >= pl.def.delay) { pl.state = 'drop'; pl.dropZ = 7; sfx(s, 'whoosh', '[something falling]'); }
    } else if (pl.state === 'drop') {
      pl.dropZ -= 32 * dt;
      if (pl.dropZ <= 0) {
        pl.state = 'done'; pl.t = 0;
        const [tx, ty] = pl.def.target;
        sfx(s, 'impact', '[heavy impact]', 50);
        s.shake = Math.max(s.shake, 0.5);
        spawn(s, 14, tx + 0.5, ty + 0.5, 0.3, '#9aa4b2', 3, 3, 3);
        if (Math.abs(p.x - (tx + 0.5)) < 0.5 + R * 0.5 && Math.abs(p.y - (ty + 0.5)) < 0.5 + R * 0.5 && p.z < 1.3) { die(s, 'Crushed by a falling block.'); return; }
      }
    } else if (pl.state === 'done') pl.t += dt;
  }

  // control prank
  let insideAny = false;
  for (const d of s.level.traps) {
    if (d.kind !== 'reverse') continue;
    const inside = p.x >= d.x && p.x <= d.x + d.w && p.y >= d.y && p.y <= d.y + d.h && p.grounded;
    insideAny = insideAny || inside;
    if (inside && !s.rev.inside && s.rev.t <= 0 && s.rev.warn <= 0) {
      s.rev.warn = 0.5;
      s.rev.dur = d.duration;
      banner(s, 'CONTROL FAULT…', 'warn', 900);
      sfx(s, 'glitch', '[static]', [10, 40, 10]);
    }
  }
  s.rev.inside = insideAny;
  if (s.rev.warn > 0) {
    s.rev.warn -= dt;
    if (s.rev.warn <= 0) {
      s.rev.t = s.rev.dur || 3;
      banner(s, 'CONTROLS FLIPPED', 'prank', (s.rev.t * 1000) | 0, 'They restore on their own.');
      sfx(s, 'prank', '[controls reversed]', [30, 30, 30]);
    }
  }
  if (s.rev.t > 0) { s.rev.t -= dt; if (s.rev.t <= 0) sfx(s, 'restore', '[controls restored]'); }

  // fakes (prank exits, false victory, fake checkpoints)
  for (const f of s.fakes) {
    const near = dist(p.x, p.y, f.x, f.y) < 0.62 && p.grounded;
    if (f.state === 0 && near) {
      f.state = 1; f.t = 0;
      if (f.ch === 'F') sfx(s, 'door-open', '[door creaks open]');
      if (f.ch === 'V') { s.fakeWin = 2.0; sfx(s, 'fakewin', '[victory fanfare?]', [20, 20, 20]); p.react = 'surprise'; p.reactT = 1.0; }
      if (f.ch === 'X') { sfx(s, 'chime', '[checkpoint chime?]'); banner(s, 'CHECKPOINT?', 'info', 1000); }
    } else if (f.state === 1) {
      f.t += dt;
      if (f.ch === 'F' && f.t >= 0.7) {
        f.state = 2; f.t = 0;
        banner(s, 'THAT WAS NEVER AN EXIT', 'prank', 2400, 'Nothing is what it seems.');
        sfx(s, 'prank', '[the door slides away]', [30, 60, 30]);
        p.react = 'surprise'; p.reactT = 1.4; s.tension = Math.max(s.tension, 2.5);
        spawn(s, 16, f.x, f.y, 0.8, '#ffb347', 3, 2, 3);
      }
      if (f.ch === 'V' && f.t >= 2.0) {
        f.state = 2; f.t = 0;
        banner(s, 'JUST KIDDING', 'prank', 2400, 'The real exit hums. Listen for it.');
        sfx(s, 'buzz', '[wrong buzzer]', 40);
        s.tension = Math.max(s.tension, 2.5);
      }
      if (f.ch === 'X' && f.t >= 1.0) {
        f.state = 2; f.t = 0;
        banner(s, 'NOT A CHECKPOINT', 'prank', 2000, 'Your progress is safe. Your dignity is not.');
        sfx(s, 'prank', '[confetti cannon]', [20, 40]);
        p.react = 'surprise'; p.reactT = 1.1;
        spawn(s, 30, f.x, f.y, 1.2, '#ff5fa2', 3.5, 4, 3);
        spawn(s, 20, f.x, f.y, 1.2, '#4fe0d0', 3.5, 4, 3);
      }
    }
  }
  if (s.fakeWin > 0) s.fakeWin -= dt;

  // panic mode
  if (s.panic.active) {
    s.panic.t += dt;
    s.panic.remaining -= dt;
    for (const w of s.panic.waves) {
      if (w.at >= 0 && s.panic.t >= w.at) {
        const c = s.cells[w.y][w.x];
        if (c.st === 'ok') startShake(s, c, w.x, w.y, 0.6);
        w.at = -1;
      }
    }
    if (s.panic.t > 1.0) {
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
        const c = s.cells[y][x];
        if (c.ch === 'D' && !c.closed && dist(p.x, p.y, x + 0.5, y + 0.5) > 1.0) {
          c.closed = true; sfx(s, 'slam', '[blast door slams]', 35); s.shake = Math.max(s.shake, 0.35);
        }
      }
    }
    if (s.panic.remaining <= 0 && !s.panic.timedOut) { s.panic.timedOut = true; die(s, 'Lockdown complete. You were too slow.'); }
  }
}

function updateInteractions(s: Sim, inp: Input, _dt: number) {
  const p = s.player;
  // collectibles
  for (const k of s.shards) {
    if (!k.got && dist(p.x, p.y, k.x, k.y) < 0.55 && p.z < 1.4) {
      k.got = true; emit(s, { t: 'collect' }); sfx(s, 'collect', undefined, 10);
      spawn(s, 10, k.x, k.y, 0.6, '#ffe066', 2, 3, 3);
    }
  }
  // clue signs
  s.clueText = null;
  for (const c of s.clues) if (dist(p.x, p.y, c.x, c.y) < 1.7) { s.clueText = c.text; break; }
  // alarm panel
  s.prompt = null;
  if (s.level.panic && !s.panic.active) {
    for (const pn of s.panels) {
      if (dist(p.x, p.y, pn.x, pn.y) < 1.15) {
        s.prompt = 'PULL LEVER  (Enter / E / button)';
        if (inp.interact) startPanic(s);
      }
    }
  }
  // exits
  if (s.phase === 'playing' && !s.exitLocked) {
    for (const e of s.exits) {
      if (dist(p.x, p.y, e.x, e.y) < 0.6 && p.grounded) {
        s.phase = 'won'; s.phaseT = 0; s.alarm = false;
        s.survivalBest = Math.max(s.survivalBest, s.time);
        emit(s, { t: 'won' });
        sfx(s, 'victory', '[you escaped]', [30, 30, 80]);
        spawn(s, 40, e.x, e.y, 1, '#4fe0d0', 4, 5, 3);
        return;
      }
    }
  } else if (s.exitLocked) {
    for (const e of s.exits) if (dist(p.x, p.y, e.x, e.y) < 1.2) s.prompt = 'EXIT LOCKED — find the alarm panel';
  }
}

function startPanic(s: Sim) {
  const pd = s.level.panic!;
  s.panic = { active: true, t: 0, remaining: pd.seconds, waves: [], timedOut: false };
  s.exitLocked = false;
  s.alarm = true;
  let minX = Infinity;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.cells[y][x].wave) minX = Math.min(minX, x);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    if (s.cells[y][x].wave) s.panic.waves.push({ x, y, at: 1.0 + (x - minX) * pd.waveInterval });
  }
  banner(s, 'LOCKDOWN INITIATED', 'panic', 2600, pd.objective);
  sfx(s, 'alarm', '[ALARM]', [80, 40, 80, 40, 120]);
  emit(s, { t: 'panic' });
  s.shake = 0.4;
  s.player.react = 'fear'; s.player.reactT = 2.0;
}

function updateTension(s: Sim, dt: number) {
  const p = s.player;
  let target = 0;
  const near = (x: number, y: number, r: number) => dist(p.x, p.y, x, y) < r;
  for (const f of s.fakes) if (f.state === 0 && near(f.x, f.y, 3.5)) target = Math.max(target, 1);
  for (const row of s.cells) for (let x = 0; x < row.length; x++) {
    const c = row[x];
    if (c.st === 'shake' && Math.abs(p.x - x) < 4) target = Math.max(target, 2);
  }
  for (let y = 0; y < s.h && target < 1; y++) for (let x = 0; x < s.w; x++) {
    const c = s.cells[y][x];
    if (c.ch === 'C' && c.st === 'ok' && near(x + 0.5, y + 0.5, 2.2)) { target = 1; break; }
  }
  for (const b of s.blades) {
    const d = dist(p.x, p.y, b.def.x, b.def.y);
    if (d < b.def.len + 1.2) target = Math.max(target, 2); else if (d < 4) target = Math.max(target, 1);
  }
  for (const l of s.lasers) {
    if (l.def.dormant && !s.panic.active) continue;
    const d = l.def.axis === 'x' ? Math.abs(p.x - l.def.x) : Math.abs(p.y - l.def.y);
    if (d < l.def.range + 1.5) target = Math.max(target, 2); else if (d < l.def.range + 3.5) target = Math.max(target, 1);
  }
  for (const pl of s.plates) {
    if (pl.state === 'armed' || pl.state === 'drop') target = Math.max(target, 2);
    else if (pl.state === 'idle' && near(pl.def.x + 0.5, pl.def.y + 0.5, 2.6)) target = Math.max(target, 1);
  }
  if (s.rev.warn > 0) target = Math.max(target, 2);
  if (s.rev.t > 0) target = Math.max(target, 3);
  if (s.panic.active) {
    const ex = s.exits[0];
    target = s.panic.remaining <= 8 || (ex && near(ex.x, ex.y, 7)) ? 4 : 3;
  }
  if (s.phase === 'won') target = 0;
  if (target > s.tension) s.tension += (target - s.tension) * Math.min(1, dt * 6);
  else s.tension += (target - s.tension) * Math.min(1, dt * 1.1); // slow decay: tension lingers
  s.tensionLevel = Math.max(0, Math.min(4, Math.round(s.tension))) as Sim['tensionLevel'];
}

export const TENSION_NAMES = ['CALM', 'SUSPICIOUS', 'WARNING', 'PANIC', 'ESCAPE'] as const;

/** Picks the clearest cardinal facing angle from start (preferring open corridor + exit direction). */
export function bestStartYaw(s: Sim): number {
  const sx = Math.floor(s.start.x), sy = Math.floor(s.start.y);
  const ex = s.exits[0];
  const dirs: [number, number, number][] = [[1, 0, 0], [0, 1, Math.PI / 2], [0, -1, -Math.PI / 2], [-1, 0, Math.PI]];
  let bestAng = 0, bestScore = -1e9;
  for (const [dx, dy, ang] of dirs) {
    let open = 0;
    for (let step = 1; step <= 8; step++) {
      const c = s.cells[sy + dy * step]?.[sx + dx * step];
      if (!c || c.kind === 'wall' || c.ch === 'M' || c.kind === 'void') break;
      open++;
    }
    let score = open * 2;
    if (ex) {
      const vx = ex.x - s.start.x, vy = ex.y - s.start.y;
      const l = Math.hypot(vx, vy) || 1;
      score += ((vx * dx + vy * dy) / l) * 3;
    }
    if (score > bestScore) { bestScore = score; bestAng = ang; }
  }
  return bestAng;
}
