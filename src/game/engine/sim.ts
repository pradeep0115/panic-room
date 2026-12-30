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

export type BossKind = 'none' | 'screamer' | 'wraith' | 'warden' | 'apex';
export interface BossMeta { kind: BossKind; title: string; subtitle: string; color: string }

/** Every 10th floor (F10, F20, ..., F100) unleashes a unique Sector Boss & Power Breaker objective! */
export function bossKindForFloor(floorNum: number): BossKind {
  if (floorNum <= 0 || floorNum % 10 !== 0) return 'none';
  if (floorNum >= 100) return 'apex';
  const tier = Math.floor(floorNum / 10);
  return tier % 3 === 1 ? 'screamer' : tier % 3 === 2 ? 'wraith' : 'warden';
}

export function bossMeta(kind: BossKind): BossMeta | null {
  switch (kind) {
    case 'screamer': return { kind, title: 'BLIND SCREAMER', subtitle: 'Blind at range — hunts sprinting & dash noise! Flip 2 Power Breakers to unlock exit.', color: '#ffb84a' };
    case 'wraith': return { kind, title: 'PHANTOM WRAITH', subtitle: 'Phase-blinks through shadow rifts with violet telegraphs! Flip 2 Power Breakers.', color: '#c468ff' };
    case 'warden': return { kind, title: 'TWIN WARDEN + DRONE', subtitle: 'Armored Stalker paired with a Recon Hunter Drone — EMP fries both! Flip 2 Breakers.', color: '#ff4252' };
    case 'apex': return { kind, title: 'THE APEX OVERSEER', subtitle: 'Floor 100 Sovereign — Sonar, Phase-Blink & Hunter Drone active! Flip 2 Breakers.', color: '#ffd84a' };
    default: return null;
  }
}

export type SimEvent =
  | { t: 'sfx'; name: string; sub?: string; haptic?: number | number[]; x?: number; y?: number }
  | { t: 'focus'; x: number; y: number; ms: number }
  | { t: 'banner'; text: string; sub?: string; ms: number; tone: Tone }
  | { t: 'nearmiss'; combo: number; points: number; label: string }
  | { t: 'emp'; hits: number; stalkerHit: boolean }
  | { t: 'scare'; kind: 'warp' | 'stalker' }
  | { t: 'house'; name: string; visited: number; total: number }
  | { t: 'fuse'; flipped: number; total: number }
  | { t: 'overseer'; trigger: 'fake' | 'reverse' | 'panic' | 'camera' | 'stalker' | 'emp' | 'emp_stalker' | 'nearmiss' | 'mine' | 'warp' | 'overdrive' | 'anomaly' | 'hide' | 'house' | 'stalker_search' | 'boss' | 'fuse' }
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
  /** optional tactical dash trigger (Shift / K / touch DASH / gamepad RB) */
  dash?: boolean;
  /** optional tactical EMP Pulse trigger (F / G / touch EMP / gamepad LB) */
  emp?: boolean;
}

export interface SimOpts {
  speedScale?: number;
  enableStalker?: boolean;
  enableCams?: boolean;
  enableGadgets?: boolean;
  enableMines?: boolean;
  enableWarps?: boolean;
  enableChaos?: boolean;
  bossKind?: BossKind;
  trailColor?: string;
  trailColor2?: string;
}

export interface JumpPadRT { x: number; y: number; cd: number }
export interface BoostPadRT { x: number; y: number; dx: number; dy: number; yaw: number; cd: number }
export interface WarpPadRT { x: number; y: number; toX: number; toY: number; color: string; pair: number; revealed: boolean }
export interface MineRT { x: number; y: number; state: 'idle' | 'armed' | 'blown'; t: number; beepIdx: number }
export interface SafeSpotRT { id: number; x: number; y: number; yaw: number; occupied: boolean; houseName?: string }
export interface HouseRT { id: string; name: string; x0: number; y0: number; x1: number; y1: number; doorX: number; doorY: number; visited: boolean }
export interface FuseBoxRT { id: number; x: number; y: number; yaw: number; flipped: boolean; holdT: number; label: string }
export interface BossDroneRT {
  x: number; y: number; yaw: number; anim: number;
  alert: number; stunT: number;
  waypoints: { x: number; y: number }[];
  wpIdx: number; spawnX: number; spawnY: number;
}
export type AnomalyKind = 'none' | 'lowgrav' | 'hyperspeed' | 'blackout' | 'glitch' | 'bloodmoon' | 'phantom';

export interface StalkerRT {
  x: number; y: number; yaw: number;
  state: 'patrol' | 'alert' | 'chase' | 'search';
  bossKind: BossKind;
  alertT: number; lostT: number; stunT: number; anim: number; stepDist: number;
  searchX: number; searchY: number; searchT: number; stuckT: number; bangCd: number;
  sonarCd: number; sonarT: number;
  phaseCd: number; phaseT: number; phaseX: number; phaseY: number;
  waypoints: { x: number; y: number }[];
  wpIdx: number;
  spawnX: number; spawnY: number;
  announced: boolean;
}

export interface SecCamRT {
  x: number; y: number;
  baseYaw: number; yaw: number; phase: number;
  alert: number; jamT: number; triggered: boolean;
}

export interface Afterimage {
  x: number; y: number; z: number; face: number; anim: number; t: number; maxT: number;
}

export interface ShockRing {
  x: number; y: number; z: number; maxR: number; col: string; t: number; dur: number;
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

interface LaserRT { def: Extract<TrapDef, { kind: 'laser' }>; ang: number; jamT: number }
interface BladeRT { def: Extract<TrapDef, { kind: 'blade' }>; ang: number; jamT: number }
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
    dashT: number; dashCd: number; dashX: number; dashY: number; dashesUsed: number;
    empCd: number; empUsed: number; afterimageCd: number;
    boostT: number; boostX: number; boostY: number; warpCd: number;
    hiding: boolean; hideSpotId: number; hideT: number; hideExitX: number; hideExitY: number; hideGraceT: number;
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
  stalker: StalkerRT | null;
  bossKind: BossKind;
  bossAnnounced: boolean;
  bossDrone: BossDroneRT | null;
  fuses: FuseBoxRT[];
  fusesFlipped: number;
  ambientPipeCd: number;
  breathCd: number;
  cams: SecCamRT[];
  jumpPads: JumpPadRT[];
  boosts: BoostPadRT[];
  warps: WarpPadRT[];
  mines: MineRT[];
  safeSpots: SafeSpotRT[];
  houses: HouseRT[];
  currentHouse: string;
  housesVisited: number;
  chaosEnabled: boolean;
  anomaly: { kind: AnomalyKind; t: number; nextAt: number; label: string; count: number };
  overdriveT: number;
  rev: { warn: number; t: number; inside: boolean; dur: number };
  panic: { active: boolean; t: number; remaining: number; waves: { x: number; y: number; at: number }[]; timedOut: boolean };
  exitLocked: boolean;
  fakeWin: number;
  tension: number;
  tensionLevel: 0 | 1 | 2 | 3 | 4;
  combo: number;
  maxCombo: number;
  comboT: number;
  comboScore: number;
  nearMisses: number;
  nearMissCd: number;
  slowMo: number;
  speedScale: number;
  trailColor: string;
  trailColor2: string;
  particles: Particle[];
  afterimages: Afterimage[];
  rings: ShockRing[];
  empWave: { active: boolean; x: number; y: number; z: number; t: number; dur: number; maxR: number };
  particleCap: number;
  shake: number;
  events: SimEvent[];
  clueText: string | null;
  prompt: string | null;
  alarm: boolean;
  moved: boolean;
}

// ------------------------------------------------------------------ creation
export function createSim(level: LevelDef, opts?: SimOpts): Sim {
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
    player: { x: start.x, y: start.y, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, coyote: 0, jumpBuf: 0, jumpHeld: false, face: 0, anim: 0, landT: 0, stepDist: 0, react: 'none', reactT: 0, airT: 0, wallX: false, wallY: false, dashT: 0, dashCd: 0, dashX: 1, dashY: 0, dashesUsed: 0, empCd: 0, empUsed: 0, afterimageCd: 0, boostT: 0, boostX: 1, boostY: 0, warpCd: 0, hiding: false, hideSpotId: -1, hideT: 0, hideExitX: start.x, hideExitY: start.y, hideGraceT: 0 },
    phase: 'ready', phaseT: 0, clock: 0, trapTime: 0, time: 0, deaths: 0, lastCause: '', survivalBest: 0,
    lasers: [], blades: [], plates: [], fakes,
    stalker: null,
    bossKind: opts?.bossKind ?? 'none',
    bossAnnounced: false,
    bossDrone: null,
    fuses: [],
    fusesFlipped: 0,
    ambientPipeCd: 9.5,
    breathCd: 0,
    cams: [],
    jumpPads: [], boosts: [], warps: [], mines: [],
    safeSpots: [],
    houses: (level.houses ?? []).map((ho) => ({ ...ho, visited: false })),
    currentHouse: '',
    housesVisited: 0,
    chaosEnabled: !!opts?.enableChaos,
    anomaly: { kind: 'none', t: 0, nextAt: 13.5, label: '', count: 0 },
    overdriveT: 0,
    rev: { warn: 0, t: 0, inside: false, dur: 3 },
    panic: { active: false, t: 0, remaining: 0, waves: [], timedOut: false },
    exitLocked: !!level.locksExit,
    fakeWin: 0, tension: 0, tensionLevel: 0,
    combo: 0, maxCombo: 0, comboT: 0, comboScore: 0, nearMisses: 0, nearMissCd: 0, slowMo: 0,
    speedScale: Math.max(0.7, Math.min(2.0, opts?.speedScale ?? 1)),
    trailColor: opts?.trailColor ?? '#9aa4b2',
    trailColor2: opts?.trailColor2 ?? '#6b7585',
    particles: [], afterimages: [], rings: [],
    empWave: { active: false, x: start.x, y: start.y, z: 0, t: 0, dur: 0.45, maxR: 5.5 },
    particleCap: 240, shake: 0, events: [],
    clueText: null, prompt: null, alarm: false, moved: false,
  };
  for (const d of level.traps) {
    if (d.kind === 'laser') s.lasers.push({ def: d, ang: d.phase, jamT: 0 });
    else if (d.kind === 'blade') s.blades.push({ def: d, ang: d.phase ?? 0, jamT: 0 });
    else if (d.kind === 'plate') s.plates.push({ def: d, state: 'idle', t: 0, dropZ: 0 });
  }
  if (opts?.enableStalker || s.bossKind !== 'none') s.stalker = buildStalker(s, s.bossKind);
  if (opts?.enableCams) s.cams = buildSecCams(s);
  if (opts?.enableGadgets || opts?.enableMines || opts?.enableWarps) buildFloorGadgets(s, opts);
  buildSafeSpots(s);
  if (s.bossKind !== 'none') {
    buildBossFuses(s);
    if (s.bossKind === 'warden' || s.bossKind === 'apex') s.bossDrone = buildBossDrone(s);
  }
  resetAttempt(s, true);
  return s;
}

function buildStalker(s: Sim, bossKind: BossKind = 'none'): StalkerRT | null {
  const flatWalk = (ix: number, iy: number) => {
    const c = s.cells[iy]?.[ix];
    return !!c && c.kind === 'floor' && c.top === 0 && c.ch !== 'C' && c.ch !== 'R' && c.ch !== 'E' && c.ch !== 'S';
  };
  const candidates: { x: number; y: number; d: number }[] = [];
  for (let y = 1; y < s.h - 1; y++) {
    for (let x = 1; x < s.w - 1; x++) {
      if (!flatWalk(x, y)) continue;
      const d = dist(x + 0.5, y + 0.5, s.start.x, s.start.y);
      if (d >= 7.5) candidates.push({ x: x + 0.5, y: y + 0.5, d });
    }
  }
  if (candidates.length < 3) return null;
  candidates.sort((a, b) => a.d - b.d);
  // On large multi-house compounds, spawn the Stalker along the central street & patrol past house doors!
  const anchor = candidates[Math.floor(candidates.length * 0.42)];
  const waypoints: { x: number; y: number }[] = [{ x: anchor.x, y: anchor.y }];
  const maxStep = s.w >= 48 ? 11 : 5;
  for (const [dx, dy] of [[1, 0], [0, -1], [-1, 0], [0, 1]]) {
    let bx = anchor.x, by = anchor.y;
    for (let st = 1; st <= maxStep; st++) {
      const nx = Math.floor(anchor.x) + dx * st, ny = Math.floor(anchor.y) + dy * st;
      if (!flatWalk(nx, ny)) break;
      bx = nx + 0.5; by = ny + 0.5;
    }
    if (dist(bx, by, anchor.x, anchor.y) >= 2.2) waypoints.push({ x: bx, y: by });
    if (waypoints.length >= 6) break;
  }
  // Add 2 extra distant street/house-front waypoints on huge compounds so the Stalker roams the whole district!
  if (s.w >= 48 && candidates.length > 20) {
    for (const frac of [0.22, 0.72]) {
      const c = candidates[Math.floor(candidates.length * frac)];
      if (c && !waypoints.some((w) => dist(w.x, w.y, c.x, c.y) < 5.0)) {
        waypoints.push({ x: c.x, y: c.y });
      }
    }
  }
  if (waypoints.length < 2) {
    const far = candidates[candidates.length - 1];
    waypoints.push({ x: far.x, y: far.y });
  }
  return {
    x: anchor.x, y: anchor.y, yaw: 0,
    state: 'patrol', bossKind, alertT: 0, lostT: 0, stunT: 0, anim: 0, stepDist: 0,
    searchX: anchor.x, searchY: anchor.y, searchT: 0, stuckT: 0, bangCd: 0,
    sonarCd: 2.6, sonarT: 0,
    phaseCd: 6.5, phaseT: 0, phaseX: anchor.x, phaseY: anchor.y,
    waypoints, wpIdx: 1 % waypoints.length,
    spawnX: anchor.x, spawnY: anchor.y,
    announced: false,
  };
}

/** Places 2 guaranteed-reachable Power Breakers on Boss Floors (never blocking 1-tile bottlenecks). */
function buildBossFuses(s: Sim) {
  const sx = Math.floor(s.start.x), sy = Math.floor(s.start.y);
  const visited = new Set<string>([`${sx},${sy}`]);
  const distMap = new Map<string, number>([[`${sx},${sy}`, 0]]);
  const queue: [number, number][] = [[sx, sy]];
  const walkable = (ix: number, iy: number) => {
    const c = s.cells[iy]?.[ix];
    return !!c && c.kind === 'floor';
  };
  let head = 0;
  while (head < queue.length) {
    const [cx, cy] = queue[head++];
    const d0 = distMap.get(`${cx},${cy}`) ?? 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      const k = `${nx},${ny}`;
      if (visited.has(k) || !walkable(nx, ny)) continue;
      visited.add(k);
      distMap.set(k, d0 + 1);
      queue.push([nx, ny]);
    }
  }
  const ex0 = s.exits[0];
  const cands: { x: number; y: number; dStart: number; dExit: number; yaw: number }[] = [];
  const dirs: [number, number, number][] = [[0, 1, Math.PI / 2], [0, -1, -Math.PI / 2], [1, 0, 0], [-1, 0, Math.PI]];
  for (const [k, dStart] of distMap) {
    if (dStart < 5) continue;
    const [ix, iy] = k.split(',').map(Number);
    const c = s.cells[iy]?.[ix];
    if (!c || c.kind !== 'floor' || c.top !== 0 || c.ch !== '#') continue;
    const cx = ix + 0.5, cy = iy + 0.5;
    if (dist(cx, cy, s.start.x, s.start.y) < 4.5) continue;
    if (s.exits.some((e) => dist(cx, cy, e.x, e.y) < 2.2)) continue;
    if (s.panels.some((a) => dist(cx, cy, a.x, a.y) < 2.0)) continue;
    if (s.safeSpots.some((sp) => dist(cx, cy, sp.x, sp.y) < 1.8)) continue;
    let flatOpen = 0;
    let wallYaw = 0;
    for (const [dx, dy, yw] of dirs) {
      const nb = s.cells[iy + dy]?.[ix + dx];
      if (nb && nb.kind === 'floor' && nb.top === 0 && nb.ch !== 'C' && nb.ch !== 'R') flatOpen++;
      const back = s.cells[iy - dy]?.[ix - dx];
      if (back?.kind === 'wall' && nb?.kind === 'floor' && nb.top === 0) wallYaw = yw;
    }
    if (flatOpen < 3) continue;
    const dExit = ex0 ? dist(cx, cy, ex0.x, ex0.y) : dStart;
    cands.push({ x: cx, y: cy, dStart, dExit, yaw: wallYaw });
  }
  if (cands.length === 0) return;
  cands.sort((a, b) => a.dStart - b.dStart);
  const labels = ['BREAKER ALPHA', 'BREAKER BETA'];
  for (const frac of [0.28, 0.64]) {
    const pick = cands[Math.min(cands.length - 1, Math.floor(cands.length * frac))];
    if (!pick) continue;
    if (s.fuses.some((f) => dist(f.x, f.y, pick.x, pick.y) < 4.0)) {
      const alt = cands.find((cc) => s.fuses.every((f) => dist(f.x, f.y, cc.x, cc.y) >= 4.0));
      if (alt) s.fuses.push({ id: s.fuses.length + 1, x: alt.x, y: alt.y, yaw: alt.yaw, flipped: false, holdT: 0, label: labels[s.fuses.length] ?? `BREAKER ${s.fuses.length + 1}` });
    } else {
      s.fuses.push({ id: s.fuses.length + 1, x: pick.x, y: pick.y, yaw: pick.yaw, flipped: false, holdT: 0, label: labels[s.fuses.length] ?? `BREAKER ${s.fuses.length + 1}` });
    }
    if (s.fuses.length >= 2) break;
  }
}

/** Spawns a patrolling Recon Hunter Drone on Twin Warden & Floor 100 Apex Boss floors. */
function buildBossDrone(s: Sim): BossDroneRT | null {
  const open: { x: number; y: number; d: number }[] = [];
  for (let y = 2; y < s.h - 2; y++) {
    for (let x = 2; x < s.w - 2; x++) {
      const c = s.cells[y][x];
      if (c.kind !== 'floor' || c.top !== 0 || c.ch !== '#') continue;
      const d = dist(x + 0.5, y + 0.5, s.start.x, s.start.y);
      if (d >= 8.5) open.push({ x: x + 0.5, y: y + 0.5, d });
    }
  }
  if (open.length < 4) return null;
  open.sort((a, b) => a.d - b.d);
  const fracs = [0.68, 0.48, 0.82, 0.34];
  const waypoints: { x: number; y: number }[] = [];
  for (const fr of fracs) {
    const p = open[Math.floor(open.length * fr)];
    if (p && waypoints.every((w) => dist(w.x, w.y, p.x, p.y) >= 3.2)) waypoints.push({ x: p.x, y: p.y });
  }
  if (waypoints.length < 2) waypoints.push({ x: open[open.length - 1].x, y: open[open.length - 1].y });
  const a0 = waypoints[0];
  return {
    x: a0.x, y: a0.y, yaw: 0, anim: 0, alert: 0, stunT: 0,
    waypoints, wpIdx: 1 % waypoints.length, spawnX: a0.x, spawnY: a0.y,
  };
}

function buildSecCams(s: Sim): SecCamRT[] {
  const cams: SecCamRT[] = [];
  const dirs: [number, number, number][] = [[1, 0, 0], [0, 1, Math.PI / 2], [-1, 0, Math.PI], [0, -1, -Math.PI / 2]];
  for (let y = 1; y < s.h - 1 && cams.length < 3; y++) {
    for (let x = 1; x < s.w - 1 && cams.length < 3; x++) {
      const c = s.cells[y][x];
      if (c.kind !== 'wall') continue;
      if (dist(x + 0.5, y + 0.5, s.start.x, s.start.y) < 5.5) continue;
      if (cams.some((k) => dist(k.x, k.y, x + 0.5, y + 0.5) < 6.0)) continue;
      for (const [dx, dy, ang] of dirs) {
        const f1 = s.cells[y + dy]?.[x + dx];
        const f2 = s.cells[y + dy * 2]?.[x + dx * 2];
        const f3 = s.cells[y + dy * 3]?.[x + dx * 3];
        if (f1?.kind === 'floor' && f2?.kind === 'floor' && f3?.kind === 'floor') {
          cams.push({
            x: x + 0.5 + dx * 0.48,
            y: y + 0.5 + dy * 0.48,
            baseYaw: ang, yaw: ang,
            phase: (x * 1.7 + y * 2.3) % (Math.PI * 2),
            alert: 0, jamT: 0, triggered: false,
          });
          break;
        }
      }
    }
  }
  return cams;
}

/** Deterministically populates safe flat open floor tiles with Jump Pads, Turbo Boost Strips, Quantum Warps & Proximity Mines. */
function buildFloorGadgets(s: Sim, opts: SimOpts) {
  const safeFlat: { x: number; y: number; dStart: number }[] = [];
  const used = new Set<string>();
  const key = (x: number, y: number) => `${Math.floor(x)},${Math.floor(y)}`;
  const nearSpecial = (cx: number, cy: number, minD: number) => {
    if (dist(cx, cy, s.start.x, s.start.y) < minD) return true;
    for (const e of s.exits) if (dist(cx, cy, e.x, e.y) < minD) return true;
    for (const a of s.panels) if (dist(cx, cy, a.x, a.y) < 1.8) return true;
    for (const f of s.fakes) if (dist(cx, cy, f.x, f.y) < 1.8) return true;
    for (const p of s.plates) if (dist(cx, cy, p.def.x + 0.5, p.def.y + 0.5) < 1.6 || dist(cx, cy, p.def.target[0] + 0.5, p.def.target[1] + 0.5) < 1.6) return true;
    for (const sh of s.shards) if (dist(cx, cy, sh.x, sh.y) < 1.4) return true;
    return false;
  };
  for (let y = 1; y < s.h - 1; y++) {
    for (let x = 1; x < s.w - 1; x++) {
      const c = s.cells[y][x];
      if (c.kind !== 'floor' || c.top !== 0 || c.ch !== '#') continue;
      const cx = x + 0.5, cy = y + 0.5;
      if (nearSpecial(cx, cy, 2.4)) continue;
      safeFlat.push({ x: cx, y: cy, dStart: dist(cx, cy, s.start.x, s.start.y) });
    }
  }
  if (safeFlat.length < 4) return;
  safeFlat.sort((a, b) => a.dStart - b.dStart);

  const flatOpenNeighbors = (cx: number, cy: number) => {
    const ix = Math.floor(cx), iy = Math.floor(cy);
    let n = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nb = s.cells[iy + dy]?.[ix + dx];
      if (nb && nb.kind === 'floor' && nb.top === 0 && nb.ch !== 'C' && nb.ch !== 'R' && nb.ch !== 'D') n++;
    }
    return n;
  };

  // 1. Anti-Gravity Jump Pads (only on wide safe interior tiles with 4 flat floor neighbors so humans never get launched into void pits!)
  if (opts.enableGadgets) {
    const wideFlat = safeFlat.filter((c) => flatOpenNeighbors(c.x, c.y) === 4);
    for (const frac of [0.22, 0.68]) {
      const cand = wideFlat[Math.floor(wideFlat.length * frac)];
      if (!cand || used.has(key(cand.x, cand.y))) continue;
      if (s.jumpPads.some((j) => dist(j.x, j.y, cand.x, cand.y) < 4.5)) continue;
      s.jumpPads.push({ x: cand.x, y: cand.y, cd: 0 });
      used.add(key(cand.x, cand.y));
    }
    // 2. Speed-Boost Overdrive Strips (pointing down open 4-tile flat corridors flowing forward toward the exit!)
    const ex0 = s.exits[0];
    for (const cand of safeFlat) {
      if (s.boosts.length >= 2) break;
      if (used.has(key(cand.x, cand.y)) || flatOpenNeighbors(cand.x, cand.y) < 3) continue;
      if (s.boosts.some((b) => dist(b.x, b.y, cand.x, cand.y) < 5.5)) continue;
      const ix = Math.floor(cand.x), iy = Math.floor(cand.y);
      for (const [dx, dy, yaw] of [[1, 0, 0], [0, 1, Math.PI / 2], [0, -1, -Math.PI / 2], [-1, 0, Math.PI]] as [number, number, number][]) {
        if (ex0) {
          const toExX = ex0.x - cand.x, toExY = ex0.y - cand.y;
          const len = Math.hypot(toExX, toExY) || 1;
          if ((dx * toExX + dy * toExY) / len < 0.45) continue;
        }
        const c1 = s.cells[iy + dy]?.[ix + dx];
        const c2 = s.cells[iy + dy * 2]?.[ix + dx * 2];
        const c3 = s.cells[iy + dy * 3]?.[ix + dx * 3];
        const c4 = s.cells[iy + dy * 4]?.[ix + dx * 4];
        if (c1?.kind === 'floor' && c1.top === 0 && c1.ch === '#' && c2?.kind === 'floor' && c2.top === 0 && c2.ch === '#' && c3?.kind === 'floor' && c3.top === 0 && c3.ch === '#' && c4?.kind === 'floor' && c4.top === 0 && c4.ch === '#') {
          s.boosts.push({ x: cand.x, y: cand.y, dx, dy, yaw, cd: 0 });
          used.add(key(cand.x, cand.y));
          break;
        }
      }
    }
  }

  // 3. HIDDEN ONE-WAY TRAP TELEPORTERS: NEVER shortcut toward the exit, NEVER clog 1-tile bottlenecks!
  // Every trap tile lurks invisibly in wide mid/late rooms/halls and yanks the player BACKWARD
  // strictly FARTHER away from the real exit (into dark early streets or distant rooms).
  if (opts.enableWarps && safeFlat.length >= 8 && s.exits.length > 0) {
    const ex = s.exits[0];
    const spacious = safeFlat.filter((c) => flatOpenNeighbors(c.x, c.y) >= 3);
    const pool = spacious.length >= 6 ? spacious : safeFlat;
    const byExitAsc = [...pool].sort((u, v) => dist(u.x, u.y, ex.x, ex.y) - dist(v.x, v.y, ex.x, ex.y));
    const byExitDesc = [...byExitAsc].reverse();
    const maxWarps = s.w >= 48 ? 4 : 2;
    const trapFracs = s.w >= 48 ? [0.12, 0.28, 0.44, 0.58] : [0.22, 0.42];
    const trapColors = ['#ff2e55', '#c048ff', '#ff5522', '#b82bff'];
    for (let wi = 0; wi < trapFracs.length && s.warps.length < maxWarps; wi++) {
      const startIdx = Math.floor(byExitAsc.length * trapFracs[wi]);
      const src = byExitAsc.slice(startIdx).find((c) =>
        !used.has(key(c.x, c.y))
        && dist(c.x, c.y, s.start.x, s.start.y) >= 4.5
        && dist(c.x, c.y, ex.x, ex.y) >= 3.5
        && s.warps.every((w) => dist(w.x, w.y, c.x, c.y) >= 5.5),
      );
      if (!src) continue;
      const srcDExit = dist(src.x, src.y, ex.x, ex.y);
      // Destination MUST be strictly FARTHER from the exit (+5.0 tiles minimum) than the trap itself!
      const dst = byExitDesc.find((c) => {
        const dE = dist(c.x, c.y, ex.x, ex.y);
        return dE >= srcDExit + 5.0
          && dist(c.x, c.y, src.x, src.y) >= 6.0
          && s.warps.every((w) => dist(w.toX, w.toY, c.x, c.y) >= 3.0);
      }) ?? byExitDesc.find((c) => dist(c.x, c.y, ex.x, ex.y) > srcDExit + 2.5 && dist(c.x, c.y, src.x, src.y) >= 4.0);
      if (!dst) continue;
      s.warps.push({
        x: src.x, y: src.y,
        toX: dst.x, toY: dst.y,
        color: trapColors[wi % trapColors.length],
        pair: wi,
        revealed: false,
      });
      used.add(key(src.x, src.y));
    }
  }

  // 4. Proximity Blast Mines (placed on spacious open tiles >= 4.2 tiles from start/exit so humans can always dodge!)
  if (opts.enableMines) {
    const minePool = safeFlat.filter((c) => flatOpenNeighbors(c.x, c.y) >= 3);
    const maxMines = s.w >= 48 ? 5 : 3;
    const mineFracs = s.w >= 48 ? [0.24, 0.42, 0.58, 0.72, 0.84] : [0.38, 0.56, 0.78];
    for (const frac of mineFracs) {
      if (s.mines.length >= maxMines) break;
      const cand = minePool[Math.floor(minePool.length * frac)];
      if (!cand || used.has(key(cand.x, cand.y))) continue;
      if (cand.dStart < 4.2 || nearSpecial(cand.x, cand.y, 3.8)) continue;
      if (s.mines.some((m) => dist(m.x, m.y, cand.x, cand.y) < 4.8)) continue;
      s.mines.push({ x: cand.x, y: cand.y, state: 'idle', t: 0, beepIdx: 0 });
      used.add(key(cand.x, cand.y));
    }
  }
}

/** Deterministically places Armored Safe Hiding Lockers inside houses & shelters so players can hide from the Stalker! */
function buildSafeSpots(s: Sim) {
  const dirs: [number, number, number][] = [[0, 1, Math.PI / 2], [0, -1, -Math.PI / 2], [1, 0, 0], [-1, 0, Math.PI]];
  const isClear = (x: number, y: number) => {
    const c = s.cells[y]?.[x];
    if (!c || c.kind !== 'floor' || c.top !== 0 || c.ch !== '#') return false;
    const cx = x + 0.5, cy = y + 0.5;
    if (dist(cx, cy, s.start.x, s.start.y) < 2.2) return false;
    if (s.exits.some((e) => dist(cx, cy, e.x, e.y) < 2.0)) return false;
    if (s.panels.some((a) => dist(cx, cy, a.x, a.y) < 1.8)) return false;
    if (s.fakes.some((f) => dist(cx, cy, f.x, f.y) < 1.8)) return false;
    if (s.shards.some((k) => dist(cx, cy, k.x, k.y) < 1.5)) return false;
    if (s.clues.some((cl) => dist(cx, cy, cl.x, cl.y) < 1.6)) return false;
    if (s.jumpPads.some((j) => dist(cx, cy, j.x, j.y) < 1.6)) return false;
    if (s.boosts.some((b) => dist(cx, cy, b.x, b.y) < 1.6)) return false;
    if (s.warps.some((w) => dist(cx, cy, w.x, w.y) < 1.6 || dist(cx, cy, w.toX, w.toY) < 1.6)) return false;
    if (s.mines.some((m) => dist(cx, cy, m.x, m.y) < 2.2)) return false;
    if (s.safeSpots.some((sp) => dist(cx, cy, sp.x, sp.y) < 5.0)) return false;
    // Never plug a 1-tile doorway: require at least 2 open orthogonal floor neighbors!
    let openN = 0;
    for (const [dx, dy] of dirs) {
      const nb = s.cells[y + dy]?.[x + dx];
      if (nb && nb.kind === 'floor' && nb.top === 0) openN++;
    }
    return openN >= 2;
  };
  const wallBackYaw = (x: number, y: number): number | null => {
    for (const [dx, dy, yaw] of dirs) {
      const back = s.cells[y - dy]?.[x - dx];
      const front = s.cells[y + dy]?.[x + dx];
      if (back?.kind === 'wall' && front?.kind === 'floor' && front.top === 0) return yaw;
    }
    return null;
  };

  let nextId = 1;
  // 1. Place 1 Safe Locker inside EVERY named house/wing so every building is a potential lifeline!
  for (const h of s.houses) {
    let placed = false;
    for (let y = h.y0; y <= h.y1 && !placed; y++) {
      for (let x = h.x0; x <= h.x1 && !placed; x++) {
        if (!isClear(x, y)) continue;
        const yaw = wallBackYaw(x, y);
        if (yaw === null) continue;
        s.safeSpots.push({ id: nextId++, x: x + 0.5, y: y + 0.5, yaw, occupied: false, houseName: h.name });
        placed = true;
      }
    }
  }
  // 2. Also ensure 2-3 Safe Lockers along main streets/corridors (or on non-house maps)
  const targetMin = s.w >= 48 ? Math.max(s.safeSpots.length + 2, 7) : Math.max(s.safeSpots.length, 3);
  for (let y = 2; y < s.h - 2 && s.safeSpots.length < targetMin; y++) {
    for (let x = 2; x < s.w - 2 && s.safeSpots.length < targetMin; x++) {
      if (!isClear(x, y)) continue;
      const yaw = wallBackYaw(x, y);
      if (yaw === null) continue;
      s.safeSpots.push({ id: nextId++, x: x + 0.5, y: y + 0.5, yaw, occupied: false });
    }
  }
}

export function resetAttempt(s: Sim, first = false) {
  for (const row of s.cells) for (const c of row) { c.st = 'ok'; c.t = 0; c.closed = false; }
  for (const l of s.lasers) { l.ang = l.def.phase; l.jamT = 0; }
  for (const b of s.blades) { b.ang = b.def.phase ?? 0; b.jamT = 0; }
  for (const p of s.plates) { p.state = 'idle'; p.t = 0; p.dropZ = 0; }
  for (const f of s.fakes) { f.state = 0; f.t = 0; }
  for (const k of s.shards) k.got = false;
  if (s.stalker) {
    s.stalker.x = s.stalker.spawnX; s.stalker.y = s.stalker.spawnY;
    s.stalker.state = 'patrol'; s.stalker.alertT = 0; s.stalker.lostT = 0; s.stalker.stunT = 0; s.stalker.stepDist = 0; s.stalker.wpIdx = 1 % s.stalker.waypoints.length;
    s.stalker.searchX = s.stalker.spawnX; s.stalker.searchY = s.stalker.spawnY; s.stalker.searchT = 0; s.stalker.stuckT = 0; s.stalker.bangCd = 0;
    s.stalker.sonarCd = 2.6; s.stalker.sonarT = 0;
    s.stalker.phaseCd = 6.5; s.stalker.phaseT = 0; s.stalker.phaseX = s.stalker.spawnX; s.stalker.phaseY = s.stalker.spawnY;
  }
  if (s.bossDrone) {
    s.bossDrone.x = s.bossDrone.spawnX; s.bossDrone.y = s.bossDrone.spawnY;
    s.bossDrone.alert = 0; s.bossDrone.stunT = 0; s.bossDrone.wpIdx = 1 % s.bossDrone.waypoints.length;
  }
  for (const fz of s.fuses) { fz.flipped = false; fz.holdT = 0; }
  s.fusesFlipped = 0;
  s.ambientPipeCd = 9.5; s.breathCd = 0;
  for (const cm of s.cams) { cm.alert = 0; cm.jamT = 0; cm.triggered = false; }
  for (const j of s.jumpPads) j.cd = 0;
  for (const b of s.boosts) b.cd = 0;
  for (const wp of s.warps) wp.revealed = false;
  for (const m of s.mines) { m.state = 'idle'; m.t = 0; m.beepIdx = 0; }
  for (const sp of s.safeSpots) sp.occupied = false;
  for (const ho of s.houses) ho.visited = false;
  s.currentHouse = ''; s.housesVisited = 0;
  s.anomaly = { kind: 'none', t: 0, nextAt: 13.5, label: '', count: 0 };
  s.overdriveT = 0;
  s.rev = { warn: 0, t: 0, inside: false, dur: 3 };
  s.panic = { active: false, t: 0, remaining: 0, waves: [], timedOut: false };
  s.exitLocked = !!s.level.locksExit || s.fuses.length > 0;
  s.fakeWin = 0; s.tension = 0; s.tensionLevel = 0;
  s.combo = 0; s.comboT = 0; s.nearMissCd = 0; s.slowMo = 0;
  s.trapTime = 0; s.time = 0; s.alarm = false; s.moved = false;
  s.particles.length = 0; s.afterimages.length = 0; s.rings.length = 0;
  s.empWave.active = false; s.shake = 0;
  const p = s.player;
  p.x = s.start.x; p.y = s.start.y; p.z = 0; p.vx = p.vy = p.vz = 0; p.grounded = true;
  p.coyote = 0; p.jumpBuf = 0; p.react = 'none'; p.reactT = 0; p.stepDist = 0; p.airT = 0; p.wallX = p.wallY = false;
  p.dashT = 0; p.dashCd = 0; p.empCd = 0; p.afterimageCd = 0; p.boostT = 0; p.warpCd = 0;
  p.hiding = false; p.hideSpotId = -1; p.hideT = 0; p.hideExitX = s.start.x; p.hideExitY = s.start.y; p.hideGraceT = 0;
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
const sfx = (s: Sim, name: string, sub?: string, haptic?: number | number[], x?: number, y?: number) => emit(s, { t: 'sfx', name, sub, haptic, x, y });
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
  for (let i = s.afterimages.length - 1; i >= 0; i--) {
    s.afterimages[i].t -= dt;
    if (s.afterimages[i].t <= 0) s.afterimages.splice(i, 1);
  }
  for (let i = s.rings.length - 1; i >= 0; i--) {
    s.rings[i].t += dt;
    if (s.rings[i].t >= s.rings[i].dur) s.rings.splice(i, 1);
  }
  if (s.empWave.active) {
    s.empWave.t += dt;
    if (s.empWave.t >= s.empWave.dur) s.empWave.active = false;
  }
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
  if (s.phase === 'ready' && (moving || inp.jump || inp.dash || inp.emp)) s.phase = 'playing';
  const active = s.phase === 'playing';
  if (active) {
    s.time += dt; s.trapTime += dt;
    if (moving || inp.jump || inp.dash || inp.emp) s.moved = true;
    if (s.nearMissCd > 0) s.nearMissCd = Math.max(0, s.nearMissCd - dt);
    if (s.comboT > 0) { s.comboT -= dt; if (s.comboT <= 0) { s.comboT = 0; s.combo = 0; } }
    if (s.overdriveT > 0) {
      s.overdriveT = Math.max(0, s.overdriveT - dt);
      if (Math.random() < 0.45) spawn(s, 1, p.x, p.y, p.z + 0.35, '#ffd84a', 1.2, 1.3, 2.3);
    }
  }

  movePlayer(s, inp, dt);
  if (!active) { updateTension(s, dt); return; }

  updateCells(s, dt);
  updateTraps(s, dt);
  updateFloorGadgetsAndChaos(s, dt);
  updateStalkerAndCams(s, dt);
  updateInteractions(s, inp, dt);
  updateTension(s, dt);
  if (s.phase === 'playing' && p.z < -3.5) die(s, 'You fell.');
}

function triggerNearMiss(s: Sim, label: string) {
  if (s.nearMissCd > 0 || s.phase !== 'playing') return;
  s.combo++;
  if (s.combo > s.maxCombo) s.maxCombo = s.combo;
  s.comboT = 4.5;
  const mult = (s.overdriveT > 0 ? 2 : 1) * (s.anomaly.kind === 'glitch' ? 2 : s.anomaly.kind === 'bloodmoon' ? 3 : 1);
  const pts = 120 * s.combo * mult;
  s.comboScore += pts;
  s.nearMisses++;
  s.nearMissCd = 0.85;
  s.slowMo = 0.14;
  emit(s, { t: 'nearmiss', combo: s.combo, points: pts, label });
  if (s.combo >= 3 && s.overdriveT <= 0) {
    s.overdriveT = 5.5;
    sfx(s, 'overdrive', '[OVERDRIVE ACTIVATED]', [25, 20, 40]);
    s.rings.push({ x: s.player.x, y: s.player.y, z: s.player.z + 0.08, maxR: 2.2, col: '#ffd84a', t: 0, dur: 0.4 });
    banner(s, '🔥 OVERDRIVE MODE', 'info', 2000, '+30% Speed · 2× Dash · 2× Combo Score!');
    emit(s, { t: 'overseer', trigger: 'overdrive' });
  } else if (s.combo >= 2) {
    emit(s, { t: 'overseer', trigger: 'nearmiss' });
  }
  sfx(s, 'nearmiss', undefined, [12, 16, 22]);
  spawn(s, 10, s.player.x, s.player.y, s.player.z + 0.55, '#ffd84a', 2.8, 2.4, 2.8);
  spawn(s, 6, s.player.x, s.player.y, s.player.z + 0.55, '#4fe0d0', 2.4, 2.0, 2.5);
}

function triggerEmp(s: Sim) {
  const p = s.player;
  const maxR = 5.5;
  p.empCd = 10.0;
  p.empUsed++;
  s.empWave = { active: true, x: p.x, y: p.y, z: p.z + 0.45, t: 0, dur: 0.45, maxR };
  s.rings.push({ x: p.x, y: p.y, z: p.z + 0.05, maxR, col: '#47e8ff', t: 0, dur: 0.45 });
  s.shake = Math.max(s.shake, 0.36);
  sfx(s, 'emp', '[EMP pulse discharged]', [25, 20, 55]);
  spawn(s, 22, p.x, p.y, p.z + 0.5, '#47e8ff', 4.6, 2.5, 3.0);
  spawn(s, 10, p.x, p.y, p.z + 0.5, '#d2fbff', 3.4, 1.8, 2.4);

  let hits = 0;
  let stalkerHit = false;
  if (s.stalker && dist(p.x, p.y, s.stalker.x, s.stalker.y) <= maxR + 0.8) {
    s.stalker.stunT = s.bossKind !== 'none' ? 4.5 : 4.0;
    s.stalker.state = 'patrol';
    s.stalker.alertT = 0;
    s.stalker.lostT = 0;
    s.stalker.phaseT = 0;
    hits++;
    stalkerHit = true;
    sfx(s, 'stalker-stun', '[Stalker stunned by EMP]', [35, 25, 45], s.stalker.x, s.stalker.y);
    spawn(s, 18, s.stalker.x, s.stalker.y, 0.9, '#47e8ff', 3.2, 2.8, 3.0);
  }
  if (s.bossDrone && dist(p.x, p.y, s.bossDrone.x, s.bossDrone.y) <= maxR + 1.0) {
    s.bossDrone.stunT = 5.5;
    s.bossDrone.alert = 0;
    hits++;
    sfx(s, 'stalker-stun', '[Hunter Drone fried by EMP]', [25, 20, 40], s.bossDrone.x, s.bossDrone.y);
    spawn(s, 14, s.bossDrone.x, s.bossDrone.y, 1.35, '#47e8ff', 2.8, 2.0, 2.6);
  }
  for (const cam of s.cams) {
    if (dist(p.x, p.y, cam.x, cam.y) <= maxR + 0.8) {
      cam.jamT = 6.0;
      cam.alert = 0;
      cam.triggered = false;
      hits++;
      spawn(s, 10, cam.x, cam.y, 1.4, '#47e8ff', 2.2, 1.4, 2.4);
    }
  }
  for (const l of s.lasers) {
    if (dist(p.x, p.y, l.def.x, l.def.y) <= maxR + l.def.span * 0.5) {
      l.jamT = 2.4;
      hits++;
    }
  }
  for (const b of s.blades) {
    if (dist(p.x, p.y, b.def.x, b.def.y) <= maxR + b.def.len) {
      b.jamT = 2.4;
      hits++;
      spawn(s, 8, b.def.x, b.def.y, 0.5, '#47e8ff', 2.0, 1.5, 2.4);
    }
  }
  if (hits > 0) {
    const pts = stalkerHit ? 200 : 120;
    s.comboScore += pts;
    s.slowMo = Math.max(s.slowMo, 0.10);
    emit(s, { t: 'nearmiss', combo: Math.max(1, s.combo), points: pts, label: stalkerHit ? 'STALKER EMP STUN' : 'GRID DISRUPTED' });
  }
  emit(s, { t: 'emp', hits, stalkerHit });
  emit(s, { t: 'overseer', trigger: stalkerHit ? 'emp_stalker' : 'emp' });
}

function hasLOS(s: Sim, ax: number, ay: number, bx: number, by: number): boolean {
  const d = dist(ax, ay, bx, by);
  const steps = Math.max(2, Math.ceil(d * 3));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const c = cellAt(s, Math.floor(ax + (bx - ax) * t), Math.floor(ay + (by - ay) * t));
    if (!c || c.kind === 'wall' || c.closed) return false;
  }
  return true;
}

function movePlayer(s: Sim, inp: Input, dt: number) {
  const p = s.player;
  const dashRate = s.overdriveT > 0 ? 2.0 : 1.0;
  if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt * dashRate);
  if (p.empCd > 0) p.empCd = Math.max(0, p.empCd - dt);
  if (p.boostT > 0) p.boostT = Math.max(0, p.boostT - dt);
  if (p.warpCd > 0) p.warpCd = Math.max(0, p.warpCd - dt);
  if (p.hideGraceT > 0) p.hideGraceT = Math.max(0, p.hideGraceT - dt);
  if (p.hiding) {
    // Player is sealed safely inside a Safe Locker! Wait for explicit exit (E / Space / Dash)
    p.hideT += dt;
    p.vx = 0; p.vy = 0; p.vz = 0; p.grounded = true;
    const spot = s.safeSpots.find((sp) => sp.id === p.hideSpotId);
    if (spot) { p.x = spot.x; p.y = spot.y; p.face = spot.yaw; }
    const jumpExit = inp.jump && !p.jumpHeld && p.hideT > 0.3;
    p.jumpHeld = inp.jump;
    if ((inp.interact && p.hideT > 0.22) || jumpExit || (inp.dash && p.hideT > 0.22)) {
      exitSafeSpot(s);
    }
    return;
  }
  if (inp.emp && p.empCd <= 0 && s.fakeWin <= 0 && s.phase === 'playing') {
    triggerEmp(s);
  }
  let mx = inp.mx, my = inp.my;
  if (s.fakeWin > 0) { mx = 0; my = 0; }
  if (s.rev.t > 0) { mx = -mx; my = -my; }
  const mag = Math.hypot(mx, my);
  if (mag > 1) { mx /= mag; my /= mag; }
  const runSpd = RUN * (s.overdriveT > 0 ? 1.30 : 1) * (s.anomaly.kind === 'hyperspeed' ? 1.28 : 1);

  // Tactical Dash trigger (explosive 0.17s speed burst + 3D hologram echoes + shockwave ring!)
  if (inp.dash && p.dashCd <= 0 && p.dashT <= 0 && s.fakeWin <= 0 && s.phase === 'playing') {
    const dx = mag > 0.1 ? mx / mag : Math.cos(p.face);
    const dy = mag > 0.1 ? my / mag : Math.sin(p.face);
    p.dashX = dx; p.dashY = dy;
    p.dashT = 0.17; p.dashCd = 1.25; p.dashesUsed++; p.afterimageCd = 0;
    p.vx = dx * runSpd * 2.35; p.vy = dy * runSpd * 2.35;
    p.face = Math.atan2(dy, dx);
    sfx(s, 'dash', undefined, 14);
    alertStalkerNoise(s, p.x, p.y, 12.5);
    s.rings.push({ x: p.x, y: p.y, z: p.z + 0.04, maxR: 1.05, col: s.overdriveT > 0 ? '#ffd84a' : s.trailColor !== '#9aa4b2' ? s.trailColor : '#4fe0d0', t: 0, dur: 0.28 });
    spawn(s, 10, p.x, p.y, p.z + 0.35, s.overdriveT > 0 ? '#ffd84a' : s.trailColor, 2.4, 1.4, 2.8);
    spawn(s, 6, p.x, p.y, p.z + 0.25, s.trailColor2, 1.8, 1.0, 2.4);
  }
  if (p.dashT > 0) {
    p.dashT = Math.max(0, p.dashT - dt);
    p.vx = p.dashX * runSpd * 2.35;
    p.vy = p.dashY * runSpd * 2.35;
    p.afterimageCd -= dt;
    if (p.afterimageCd <= 0 && s.afterimages.length < 6) {
      p.afterimageCd = 0.042;
      s.afterimages.push({ x: p.x, y: p.y, z: p.z, face: p.face, anim: p.anim, t: 0.28, maxT: 0.28 });
    }
    if (Math.random() < 0.7) spawn(s, 1, p.x, p.y, p.z + 0.3, s.overdriveT > 0 ? '#ffd84a' : s.trailColor, 0.7, 0.5, 2.5);
  } else if (p.boostT > 0) {
    // Turbo Overdrive Strip surge with FULL player steering control (never shoves you into a wall!)
    const bx = mag > 0.2 ? mx / mag : p.boostX;
    const by = mag > 0.2 ? my / mag : p.boostY;
    p.vx = bx * runSpd * 1.75;
    p.vy = by * runSpd * 1.75;
    if (Math.random() < 0.65) spawn(s, 1, p.x, p.y, p.z + 0.2, '#ffd84a', 1.4, 0.8, 2.4);
  } else {
    const accel = p.grounded ? 40 : 22;
    const wantSpeed = Math.min(1, mag) * runSpd;
    const tx = p.wallY && Math.abs(mx) > 0.05 ? Math.sign(mx) * wantSpeed : mx * runSpd;
    const ty = p.wallX && Math.abs(my) > 0.05 ? Math.sign(my) * wantSpeed : my * runSpd;
    const ax = Math.max(-accel * dt, Math.min(accel * dt, tx - p.vx));
    const ay = Math.max(-accel * dt, Math.min(accel * dt, ty - p.vy));
    p.vx += ax; p.vy += ay;
    if (mag < 0.05 && p.grounded) { p.vx *= 0.7; p.vy *= 0.7; }
  }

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

  // jump (edge triggered + generous 140ms jump buffer + 130ms coyote time)
  const jumpEdge = inp.jump && !p.jumpHeld;
  p.jumpHeld = inp.jump;
  if (jumpEdge) p.jumpBuf = 0.14; else p.jumpBuf = Math.max(0, p.jumpBuf - dt);
  p.coyote = p.grounded ? 0.13 : Math.max(0, p.coyote - dt);
  if (p.jumpBuf > 0 && (p.grounded || p.coyote > 0) && s.fakeWin <= 0) {
    p.vz = JUMP_V; p.grounded = false; p.coyote = 0; p.jumpBuf = 0;
    sfx(s, 'jump'); spawn(s, 4, p.x, p.y, p.z, '#aab', 1.2, 0.6, 2);
  }
  if (!inp.jump && p.vz > 3.2 && p.vz <= JUMP_V + 0.5) p.vz = 3.2; // variable jump height (preserves Jump Pad mega-launches!)

  const zPrev = p.z;
  const gravEff = s.anomaly.kind === 'lowgrav' ? GRAV * 0.46 : GRAV;
  p.vz -= gravEff * dt;
  p.z += p.vz * dt;
  const sup = supportTop(s, p.x, p.y, zPrev + STEP);
  if (p.vz <= 0 && sup > -Infinity && p.z <= sup) {
    if (!p.grounded && p.vz < -5.8) {
      sfx(s, 'land', undefined, 8);
      spawn(s, 7, p.x, p.y, sup, '#9aa4b2', 1.6, 0.85, 2);
      s.rings.push({ x: p.x, y: p.y, z: sup + 0.03, maxR: 0.78, col: '#b8c4d4', t: 0, dur: 0.24 });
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
      if (s.trailColor !== '#9aa4b2') {
        spawn(s, 2, p.x, p.y, p.z + 0.06, Math.random() < 0.65 ? s.trailColor : s.trailColor2, 0.9, 0.9, 2.2);
      }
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

function alertStalkerNoise(s: Sim, nx: number, ny: number, radius: number) {
  const st = s.stalker;
  if (!st || st.stunT > 0 || st.state === 'chase' || st.state === 'alert') return;
  if (dist(st.x, st.y, nx, ny) <= radius) {
    st.state = 'search';
    st.searchX = nx;
    st.searchY = ny;
    st.searchT = 3.2;
  }
}

function enterSafeSpot(s: Sim, sp: SafeSpotRT) {
  const p = s.player;
  p.hiding = true;
  p.hideSpotId = sp.id;
  p.hideT = 0;
  // Save safe exit spot just in front of the locker door
  const fx = sp.x + Math.cos(sp.yaw) * 0.72;
  const fy = sp.y + Math.sin(sp.yaw) * 0.72;
  p.hideExitX = !blocked(s, fx, fy, 0) ? fx : p.x;
  p.hideExitY = !blocked(s, fx, fy, 0) ? fy : p.y;
  p.x = sp.x; p.y = sp.y; p.vx = 0; p.vy = 0; p.vz = 0; p.face = sp.yaw;
  sp.occupied = true;
  sfx(s, 'locker-in', '[safe locker sealed]', [20, 25]);
  emit(s, { t: 'overseer', trigger: 'hide' });
  const st = s.stalker;
  if (st && st.stunT <= 0 && (st.state === 'chase' || st.state === 'alert')) {
    const dSt = dist(st.x, st.y, sp.x, sp.y);
    st.state = 'search';
    st.searchX = p.hideExitX;
    st.searchY = p.hideExitY;
    st.searchT = dSt < 4.5 ? 2.9 : 2.2;
    st.lostT = 0;
    if (dSt < 2.6) {
      sfx(s, 'slam', '[Stalker slammed the locker!]', [50, 30, 70]);
      s.shake = Math.max(s.shake, 0.55);
      triggerNearMiss(s, 'CLUTCH SAFE HIDE');
      banner(s, 'STALKER RIGHT OUTSIDE!', 'panic', 1800, 'Hold still inside the Safe Locker until it leaves!');
    } else {
      banner(s, 'HIDDEN IN SAFE LOCKER', 'info', 1600, 'Wait for the Stalker to pass — press E or Space to exit.');
    }
  } else {
    banner(s, 'SAFE SPOT SEALED', 'info', 1400, 'Press E / Space to step out.');
  }
}

function exitSafeSpot(s: Sim) {
  const p = s.player;
  const spot = s.safeSpots.find((sp) => sp.id === p.hideSpotId);
  if (spot) spot.occupied = false;
  p.hiding = false;
  p.hideSpotId = -1;
  p.hideT = 0;
  p.hideGraceT = 0.45;
  p.x = p.hideExitX;
  p.y = p.hideExitY;
  p.vx = 0; p.vy = 0; p.vz = 0;
  sfx(s, 'locker-out', '[locker opened]', 12);
}

function updateTraps(s: Sim, dt: number) {
  const p = s.player;
  const boost = (s.panic.active ? s.level.panic?.laserBoost ?? 1 : 1) * s.speedScale * (s.anomaly.kind === 'hyperspeed' ? 1.32 : 1);
  const pSpd = Math.hypot(p.vx, p.vy);

  for (const l of s.lasers) {
    if (l.jamT > 0) {
      l.jamT = Math.max(0, l.jamT - dt);
      continue;
    }
    l.ang += dt * l.def.speed * boost;
    const live = !l.def.dormant || s.panic.active;
    if (!live || p.hiding) continue;
    const off = Math.sin(l.ang) * l.def.range;
    const perp = l.def.axis === 'x' ? Math.abs(p.x - (l.def.x + off)) : Math.abs(p.y - (l.def.y + off));
    const along = l.def.axis === 'x' ? Math.abs(p.y - l.def.y) : Math.abs(p.x - l.def.x);
    const hit = perp < 0.12 + R * 0.7 && along < l.def.span / 2 + 0.05;
    if (hit && p.z < 0.85) { die(s, 'Cut by a laser barrier.'); return; }
    // Near-miss adrenaline combo when leaping over or skimming right beside a live laser!
    if (along < l.def.span / 2 + 0.1 && ((hit && p.z >= 0.85 && p.z < 1.5) || (!hit && perp < 0.68 && pSpd > 2.2))) {
      triggerNearMiss(s, 'LASER GRAZE');
    }
  }
  for (const b of s.blades) {
    if (b.jamT > 0) {
      b.jamT = Math.max(0, b.jamT - dt);
      if (Math.random() < 0.25) spawn(s, 1, b.def.x, b.def.y, 0.55, '#47e8ff', 1.5, 1.2, 2.0);
      continue;
    }
    b.ang += dt * b.def.speed * s.speedScale;
    if (p.hiding) continue;
    const dx = Math.cos(b.ang) * b.def.len, dy = Math.sin(b.ang) * b.def.len;
    const dSeg = segDist(p.x, p.y, b.def.x - dx, b.def.y - dy, b.def.x + dx, b.def.y + dy);
    if (dSeg < 0.16 + R * 0.8 && p.z < 0.8) { die(s, 'Caught by a spinning blade.'); return; }
    if ((dSeg < 0.72 && pSpd > 2.2 && p.z < 1.45) || (dSeg < 0.4 && p.z >= 0.8 && p.z < 1.5)) {
      triggerNearMiss(s, 'BLADE DODGE');
    }
  }
  for (const pl of s.plates) {
    const onPlate = p.grounded && Math.floor(p.x) === pl.def.x && Math.floor(p.y) === pl.def.y;
    if (pl.state === 'idle' && onPlate) {
      pl.state = 'armed'; pl.t = 0;
      sfx(s, 'plate', '[click]', 20);
      emit(s, { t: 'focus', x: pl.def.target[0] + 0.5, y: pl.def.target[1] + 0.5, ms: 900 });
    } else if (pl.state === 'armed') {
      pl.t += dt * s.speedScale;
      if (pl.t >= pl.def.delay) { pl.state = 'drop'; pl.dropZ = 7; sfx(s, 'whoosh', '[something falling]'); }
    } else if (pl.state === 'drop') {
      pl.dropZ -= 32 * dt * s.speedScale;
      if (pl.dropZ <= 0) {
        pl.state = 'done'; pl.t = 0;
        const [tx, ty] = pl.def.target;
        sfx(s, 'impact', '[heavy impact]', 50);
        s.shake = Math.max(s.shake, 0.5);
        spawn(s, 14, tx + 0.5, ty + 0.5, 0.3, '#9aa4b2', 3, 3, 3);
        const cd = dist(p.x, p.y, tx + 0.5, ty + 0.5);
        if (Math.abs(p.x - (tx + 0.5)) < 0.5 + R * 0.5 && Math.abs(p.y - (ty + 0.5)) < 0.5 + R * 0.5 && p.z < 1.3) { die(s, 'Crushed by a falling block.'); return; }
        if (cd < 1.45) triggerNearMiss(s, 'CRUSHER ESCAPE');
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
      emit(s, { t: 'overseer', trigger: 'reverse' });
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
        banner(s, 'THAT WAS NEVER AN EXIT', 'prank', 2400, 'The alarm echoed — search another house!');
        sfx(s, 'prank', '[the door slides away]', [30, 60, 30]);
        emit(s, { t: 'overseer', trigger: 'fake' });
        alertStalkerNoise(s, f.x, f.y, 18);
        p.react = 'surprise'; p.reactT = 1.4; s.tension = Math.max(s.tension, 2.5);
        spawn(s, 16, f.x, f.y, 0.8, '#ffb347', 3, 2, 3);
      }
      if (f.ch === 'V' && f.t >= 2.0) {
        f.state = 2; f.t = 0;
        banner(s, 'JUST KIDDING', 'prank', 2400, 'The real exit hums. Listen for it.');
        sfx(s, 'buzz', '[wrong buzzer]', 40);
        emit(s, { t: 'overseer', trigger: 'fake' });
        alertStalkerNoise(s, f.x, f.y, 18);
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

const ANOMALY_POOL: { kind: AnomalyKind; label: string; sub: string }[] = [
  { kind: 'bloodmoon', label: 'BLOOD MOON HUNT', sub: 'Crimson hunt active — Stalker enraged, 3× Combo Score!' },
  { kind: 'lowgrav', label: 'LOW GRAVITY SURGE', sub: 'Gravity 46% — huge moon-jumps over traps!' },
  { kind: 'blackout', label: 'POWER BLACKOUT', sub: 'Facility lights offline — flashlight & Safe Lockers only!' },
  { kind: 'phantom', label: 'PHANTOM SWARM', sub: 'Shadows awake in every house — watch the dark corners!' },
  { kind: 'hyperspeed', label: 'HYPER-OVERDRIVE', sub: 'Everything +30% speed — stay sharp!' },
  { kind: 'glitch', label: 'REALITY GLITCH STORM', sub: '2× Combo Score multiplier while glitching!' },
];

function updateFloorGadgetsAndChaos(s: Sim, dt: number) {
  const p = s.player;

  // 1. Anti-Gravity Jump Pads (catapults player sky-high; 1.65s cooldown prevents endless pogo-bounce on landing!)
  for (const jp of s.jumpPads) {
    if (jp.cd > 0) jp.cd = Math.max(0, jp.cd - dt);
    if (!p.hiding && jp.cd <= 0 && dist(p.x, p.y, jp.x, jp.y) < 0.56 && p.z < 0.35) {
      jp.cd = 1.65;
      p.vz = 11.4;
      p.grounded = false;
      p.coyote = 0;
      sfx(s, 'jumppad', '[anti-grav launch]', 20);
      s.rings.push({ x: jp.x, y: jp.y, z: 0.08, maxR: 1.55, col: '#3cff9d', t: 0, dur: 0.35 });
      spawn(s, 14, jp.x, jp.y, 0.25, '#3cff9d', 2.8, 4.6, 2.8);
    }
  }

  // 2. Speed-Boost Overdrive Strips (rockets player smoothly in their chosen movement direction!)
  for (const bp of s.boosts) {
    if (bp.cd > 0) bp.cd = Math.max(0, bp.cd - dt);
    if (!p.hiding && bp.cd <= 0 && dist(p.x, p.y, bp.x, bp.y) < 0.58 && p.z < 0.35) {
      bp.cd = 1.4;
      p.boostT = 0.65;
      p.boostX = bp.dx;
      p.boostY = bp.dy;
      sfx(s, 'boost', '[turbo boost]', 16);
      s.rings.push({ x: bp.x, y: bp.y, z: 0.06, maxR: 1.35, col: '#ffd84a', t: 0, dur: 0.3 });
      spawn(s, 12, bp.x, bp.y, 0.25, '#ffd84a', 3.0, 1.8, 2.5);
    }
  }

  // 3. HIDDEN ONE-WAY TRAP TELEPORTERS (completely invisible until sprung — ALWAYS drag you BACKWARD away from the exit!)
  // Each trap ambushes ONCE per attempt (leaving a glowing cracked scar so players never get stuck in an infinite loop!),
  // and pauses during Lockdown panic so a closed blast door can never soft-lock an escape!
  if (!p.hiding && !s.panic.active && p.warpCd <= 0 && p.z < 0.5) {
    for (const wp of s.warps) {
      if (wp.revealed) continue;
      if (dist(p.x, p.y, wp.x, wp.y) < 0.52) {
        wp.revealed = true;
        p.warpCd = 2.6;
        s.rings.push({ x: wp.x, y: wp.y, z: 0.12, maxR: 2.0, col: '#ff2e55', t: 0, dur: 0.42 });
        spawn(s, 22, wp.x, wp.y, 0.5, '#ff2e55', 3.6, 3.2, 3.0);
        p.x = wp.toX;
        p.y = wp.toY;
        p.z = Math.max(p.z, 0.06);
        p.react = 'fear'; p.reactT = 1.5;
        s.tension = Math.max(s.tension, 3.4);
        s.rings.push({ x: wp.toX, y: wp.toY, z: 0.12, maxR: 2.2, col: '#c048ff', t: 0, dur: 0.45 });
        spawn(s, 24, wp.toX, wp.toY, 0.6, '#c048ff', 3.8, 3.4, 3.0);
        s.shake = Math.max(s.shake, 0.62);
        sfx(s, 'warp-trap', '[CURSED WARP TRAP!]', [35, 20, 65]);
        alertStalkerNoise(s, wp.toX, wp.toY, 18);
        banner(s, 'HIDDEN WARP TRAP!', 'prank', 2200, 'The floor tore open and dragged you back into the dark!');
        emit(s, { t: 'scare', kind: 'warp' });
        emit(s, { t: 'overseer', trigger: 'warp' });
        break;
      }
    }
  }

  // 4. Proximity Blast Mines (blinking red fuse -> fiery shockwave; can BLAST & STUN the Cyber-Stalker!)
  for (const m of s.mines) {
    if (m.state === 'blown') {
      m.t += dt;
      continue;
    }
    const dP = p.hiding ? 99 : dist(p.x, p.y, m.x, m.y);
    const dSt = s.stalker && s.stalker.stunT <= 0 ? dist(s.stalker.x, s.stalker.y, m.x, m.y) : 99;
    if (m.state === 'idle' && ((dP < 1.38 && p.z < 1.2) || dSt < 1.15)) {
      m.state = 'armed';
      m.t = 0;
      m.beepIdx = 1;
      sfx(s, 'mine-arm', '[proximity mine armed]', [15, 25, 15]);
      if (dP < 2.2) emit(s, { t: 'overseer', trigger: 'mine' });
    } else if (m.state === 'armed') {
      m.t += dt;
      const nextBeep = Math.floor(m.t / 0.24) + 1;
      if (nextBeep > m.beepIdx && m.t < 0.82) {
        m.beepIdx = nextBeep;
        sfx(s, 'mine-arm');
      }
      if (m.t >= 0.85) {
        m.state = 'blown';
        m.t = 0;
        sfx(s, 'mine-boom', '[MINE DETONATED]', [70, 30, 90]);
        s.shake = Math.max(s.shake, 0.72);
        s.rings.push({ x: m.x, y: m.y, z: 0.12, maxR: 2.4, col: '#ff5522', t: 0, dur: 0.45 });
        s.rings.push({ x: m.x, y: m.y, z: 0.35, maxR: 1.9, col: '#ffd84a', t: 0, dur: 0.38 });
        spawn(s, 28, m.x, m.y, 0.35, '#ff5522', 5.2, 4.4, 3.5);
        spawn(s, 18, m.x, m.y, 0.45, '#ffd84a', 4.2, 3.8, 3.0);
        // Check Stalker caught in mine blast -> STUNS & KNOCKS STALKER BACK!
        if (s.stalker && dist(s.stalker.x, s.stalker.y, m.x, m.y) < 2.45) {
          s.stalker.stunT = 4.5;
          s.stalker.state = 'patrol';
          s.comboScore += 250;
          s.slowMo = Math.max(s.slowMo, 0.15);
          sfx(s, 'stalker-stun', '[Stalker blasted by mine!]', [45, 25, 65]);
          emit(s, { t: 'nearmiss', combo: Math.max(1, s.combo + 1), points: 250, label: 'STALKER MINE BLAST' });
        }
        // Check player in blast radius vs clutch dodge!
        const blastD = p.hiding ? 99 : dist(p.x, p.y, m.x, m.y);
        if (blastD < 1.55 && p.z < 1.35) {
          die(s, 'Blasted by a proximity mine.');
          return;
        }
        alertStalkerNoise(s, m.x, m.y, 16);
        if (blastD < 2.65) {
          triggerNearMiss(s, 'MINE DODGE');
        }
      }
    }
  }

  // 5. Live Facility Chaos Anomalies (every ~15s on Floors 2+, Daily & Endless)
  if (s.chaosEnabled) {
    if (s.anomaly.t > 0) {
      s.anomaly.t -= dt;
      if (s.anomaly.kind === 'lowgrav' && Math.random() < 0.35) {
        spawn(s, 1, p.x + (Math.random() - 0.5) * 6, p.y + (Math.random() - 0.5) * 6, 0.15, '#c47bff', 0.4, 2.2, 2.2);
      }
      if (s.anomaly.t <= 0) {
        s.anomaly.kind = 'none';
        s.anomaly.label = '';
        s.anomaly.nextAt = s.time + 15.0;
      }
    } else if (s.time >= s.anomaly.nextAt) {
      const idx = (s.anomaly.count + s.w + s.h) % ANOMALY_POOL.length;
      const pick = ANOMALY_POOL[idx];
      s.anomaly.kind = pick.kind;
      s.anomaly.label = pick.label;
      s.anomaly.t = 6.5;
      s.anomaly.count++;
      sfx(s, 'anomaly', `[${pick.label}]`, [30, 20, 45]);
      banner(s, `⚡ ANOMALY: ${pick.label}`, 'warn', 2400, pick.sub);
      emit(s, { t: 'overseer', trigger: 'anomaly' });
    }
  }
}

function updateStalkerAndCams(s: Sim, dt: number) {
  const p = s.player;
  const pSpd = Math.hypot(p.vx, p.vy);

  // Sweeping security cameras
  for (const cam of s.cams) {
    if (cam.jamT > 0) {
      cam.jamT = Math.max(0, cam.jamT - dt);
      cam.alert = 0;
      if (Math.random() < 0.16) spawn(s, 1, cam.x, cam.y, 1.45, '#47e8ff', 1.2, 0.9, 1.8);
      continue;
    }
    cam.yaw = cam.baseYaw + Math.sin(s.clock * 1.05 * s.speedScale + cam.phase) * 0.65;
    const d = dist(p.x, p.y, cam.x, cam.y);
    const toP = Math.atan2(p.y - cam.y, p.x - cam.x);
    const diff = Math.abs(((toP - cam.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const seen = !p.hiding && d < 4.3 && diff < 0.34 && hasLOS(s, cam.x, cam.y, p.x, p.y);
    if (seen) {
      cam.alert = Math.min(1, cam.alert + dt * 1.15);
      if (cam.alert >= 1 && !cam.triggered) {
        cam.triggered = true;
        sfx(s, 'cam-alert', '[security camera tripped]', [25, 25, 45]);
        banner(s, 'CAMERA ALARM', 'warn', 1600, 'Break line of sight or pop EMP (F)!');
        emit(s, { t: 'overseer', trigger: 'camera' });
        s.tension = Math.max(s.tension, 3.0);
        if (s.stalker && s.stalker.state === 'patrol' && s.stalker.stunT <= 0) {
          s.stalker.state = 'alert'; s.stalker.alertT = 0.5;
        }
      }
    } else {
      if (cam.alert > 0.45 && cam.alert < 1 && p.dashT > 0) triggerNearMiss(s, 'CAMERA SLIP');
      cam.alert = Math.max(0, cam.alert - dt * 0.7);
      if (cam.alert === 0) cam.triggered = false;
    }
  }

  // Atmospheric spatial horror Foley: distant metal pipe clangs & Safe-Locker trembling breath!
  if (s.phase === 'playing') {
    if (s.bossKind !== 'none' && !s.bossAnnounced && s.time > 0.25) {
      s.bossAnnounced = true;
      const bm = bossMeta(s.bossKind)!;
      sfx(s, 'boss-intro', `[BOSS: ${bm.title}]`, [50, 30, 80]);
      banner(s, `⚠ SECTOR BOSS · ${bm.title}`, 'panic', 3400, bm.subtitle);
      emit(s, { t: 'overseer', trigger: 'boss' });
    }
    s.ambientPipeCd -= dt;
    if (s.ambientPipeCd <= 0) {
      s.ambientPipeCd = 11.5 + ((s.clock * 7.3) % 9.5);
      const ang = (s.clock * 2.7) % (Math.PI * 2);
      sfx(s, 'pipe-clang', undefined, undefined, p.x + Math.cos(ang) * 7.5, p.y + Math.sin(ang) * 7.5);
    }
    if (p.hiding) {
      s.breathCd -= dt;
      const stClose = s.stalker && dist(p.x, p.y, s.stalker.x, s.stalker.y) < 7.5;
      if (s.breathCd <= 0) {
        s.breathCd = stClose ? 1.55 : 2.9;
        sfx(s, 'breath');
      }
    }
  }

  // Boss Recon Hunter Drone (Twin Warden & Floor 100 Apex Overseer)
  const dr = s.bossDrone;
  if (dr && s.phase === 'playing') {
    dr.anim += dt;
    if (dr.stunT > 0) {
      dr.stunT = Math.max(0, dr.stunT - dt);
      dr.alert = 0;
      if (Math.random() < 0.25) spawn(s, 1, dr.x, dr.y, 1.35, '#47e8ff', 1.4, 1.0, 2.0);
    } else {
      const wp = dr.waypoints[dr.wpIdx];
      const dx = wp.x - dr.x, dy = wp.y - dr.y, dd = Math.hypot(dx, dy);
      if (dd < 0.35) {
        dr.wpIdx = (dr.wpIdx + 1) % dr.waypoints.length;
      } else {
        const want = Math.atan2(dy, dx);
        const dyaw = ((want - dr.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        dr.yaw += dyaw * Math.min(1, dt * 6);
        const spd = 2.3 * Math.min(1.25, s.speedScale);
        const nx = dr.x + (dx / dd) * spd * dt, ny = dr.y + (dy / dd) * spd * dt;
        if (!blocked(s, nx, ny, 0)) { dr.x = nx; dr.y = ny; } else dr.wpIdx = (dr.wpIdx + 1) % dr.waypoints.length;
      }
      const dDr = dist(p.x, p.y, dr.x, dr.y);
      const toPDr = Math.atan2(p.y - dr.y, p.x - dr.x);
      const diffDr = Math.abs(((toPDr - dr.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      const seenDr = !p.hiding && p.hideGraceT <= 0 && dDr < 4.5 && diffDr < 0.44 && hasLOS(s, dr.x, dr.y, p.x, p.y);
      if (seenDr) {
        dr.alert = Math.min(1, dr.alert + dt * 1.35);
        if (dr.alert >= 1) {
          dr.alert = 0.4;
          sfx(s, 'drone-alert', '[Hunter Drone locked on!]', [30, 20, 50], dr.x, dr.y);
          alertStalkerNoise(s, p.x, p.y, 18);
          s.tension = Math.max(s.tension, 3.3);
        }
      } else {
        dr.alert = Math.max(0, dr.alert - dt * 0.75);
      }
      if (!p.hiding && p.hideGraceT <= 0 && dDr < 0.46 && p.z < 1.35) {
        die(s, 'Neutralized by the Hunter Drone.');
        return;
      }
    }
  }

  // Patrolling Horror / Multi-House Stalker Hunter AI (with Search, Noise Hearing, Boss Archetypes & Safe-Locker Reaction!)
  const st = s.stalker;
  if (!st || s.phase !== 'playing') return;
  st.anim += dt;
  if (st.bangCd > 0) st.bangCd = Math.max(0, st.bangCd - dt);
  if (st.sonarT > 0) st.sonarT = Math.max(0, st.sonarT - dt);
  if (st.stunT > 0) {
    st.stunT = Math.max(0, st.stunT - dt);
    st.phaseT = 0;
    if (Math.random() < 0.32) spawn(s, 1, st.x, st.y, 0.75 + Math.random() * 0.5, '#47e8ff', 1.8, 1.4, 2.2);
    return;
  }
  const dP = dist(p.x, p.y, st.x, st.y);
  const toP = Math.atan2(p.y - st.y, p.x - st.x);
  const angDiff = Math.abs(((toP - st.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  const canDetect = !p.hiding && p.hideGraceT <= 0;
  const los = canDetect && dP < 8.5 && hasLOS(s, st.x, st.y, p.x, p.y);
  const bloodBoost = s.anomaly.kind === 'bloodmoon' ? 1.24 : 1.0;

  // Boss Archetype Specials: Blind Screamer Sonar + Phantom Wraith Phase-Blink!
  if (st.bossKind === 'screamer' || st.bossKind === 'apex') {
    st.sonarCd -= dt;
    if (st.sonarCd <= 0) {
      st.sonarCd = st.bossKind === 'apex' ? 4.2 : 3.4;
      st.sonarT = 0.85;
      s.rings.push({ x: st.x, y: st.y, z: 0.14, maxR: 7.2, col: st.bossKind === 'apex' ? '#ffd84a' : '#ffb84a', t: 0, dur: 0.78 });
      if (dP < 16) sfx(s, 'boss-sonar', '[echolocation sonar]', undefined, st.x, st.y);
      // If player is actively sprinting or dashing during a sonar sweep, Screamer locks on!
      if (canDetect && dP < 9.5 && (pSpd > 3.25 || p.dashT > 0)) {
        st.searchX = p.x; st.searchY = p.y;
        if (st.state === 'patrol') { st.state = 'search'; st.searchT = 3.2; }
      }
    }
  }
  if (st.bossKind === 'wraith' || st.bossKind === 'apex') {
    if (st.phaseT > 0) {
      st.phaseT -= dt;
      if (Math.random() < 0.45) {
        spawn(s, 1, st.phaseX, st.phaseY, 0.7, '#c468ff', 1.2, 1.8, 2.5);
        spawn(s, 1, st.x, st.y, 0.7, '#c468ff', 1.2, 1.8, 2.2);
      }
      if (st.phaseT <= 0) {
        st.x = st.phaseX; st.y = st.phaseY;
        s.rings.push({ x: st.x, y: st.y, z: 0.12, maxR: 2.8, col: '#c468ff', t: 0, dur: 0.45 });
        spawn(s, 14, st.x, st.y, 0.8, '#c468ff', 2.8, 2.2, 2.8);
      }
      return;
    } else if (st.state !== 'chase') {
      st.phaseCd -= dt;
      if (st.phaseCd <= 0) {
        st.phaseCd = st.bossKind === 'apex' ? 8.6 : 7.5;
        // Pick a safe patrol waypoint >= 5.0 tiles from the player (never cheap-blinks onto player!)
        const safeWps = st.waypoints.filter((w) => dist(w.x, w.y, p.x, p.y) >= 5.0 && dist(w.x, w.y, st.x, st.y) >= 3.0);
        if (safeWps.length > 0) {
          const tgt = safeWps[Math.floor(s.clock * 3) % safeWps.length];
          st.phaseX = tgt.x; st.phaseY = tgt.y; st.phaseT = 1.15;
          s.rings.push({ x: tgt.x, y: tgt.y, z: 0.1, maxR: 2.2, col: '#c468ff', t: 0, dur: 1.1 });
          if (dP < 16) sfx(s, 'boss-phase', '[phase rift opening]', undefined, tgt.x, tgt.y);
          return;
        }
      }
    }
  }

  const isScreamer = st.bossKind === 'screamer';
  const spotted = isScreamer
    ? (canDetect && ((los && dP < 2.3) || (dP < 7.8 && (pSpd > 3.35 || p.dashT > 0) && hasLOS(s, st.x, st.y, p.x, p.y))))
    : (los && ((dP < 6.4 && angDiff < 0.6) || (dP < 4.0 && (pSpd > 3.1 || p.dashT > 0))));
  const prevSx = st.x, prevSy = st.y;

  const moveToward = (tx: number, ty: number, spd: number): boolean => {
    const dx = tx - st.x, dy = ty - st.y, dd = Math.hypot(dx, dy);
    if (dd < 0.32) return true;
    const wantYaw = Math.atan2(dy, dx);
    const dyaw = ((wantYaw - st.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    st.yaw += dyaw * Math.min(1, dt * 8);
    const nx = st.x + (dx / dd) * spd * dt, ny = st.y + (dy / dd) * spd * dt;
    let moved = false;
    if (!blocked(s, nx, st.y, 0)) { st.x = nx; moved = true; }
    if (!blocked(s, st.x, ny, 0)) { st.y = ny; moved = true; }
    // Corner slide assist so Stalker navigates smoothly around house doorways & walls
    if (!moved) {
      const px = -dy / dd, py = dx / dd;
      const sx1 = st.x + px * spd * dt * 0.8, sy1 = st.y + py * spd * dt * 0.8;
      if (!blocked(s, sx1, sy1, 0)) { st.x = sx1; st.y = sy1; moved = true; }
      else {
        const sx2 = st.x - px * spd * dt * 0.8, sy2 = st.y - py * spd * dt * 0.8;
        if (!blocked(s, sx2, sy2, 0)) { st.x = sx2; st.y = sy2; moved = true; }
      }
    }
    if (!moved) st.stuckT += dt; else st.stuckT = 0;
    return false;
  };

  if (st.state === 'patrol') {
    if (spotted) {
      st.state = 'alert'; st.alertT = 0.56; st.lostT = 0;
      sfx(s, 'stalker-alert', '[something saw you]', [40, 25, 65]);
      emit(s, { t: 'scare', kind: 'stalker' });
      emit(s, { t: 'overseer', trigger: 'stalker' });
      if (!st.announced) {
        st.announced = true;
        banner(s, 'THE STALKER SPOTTED YOU', 'panic', 2200, 'Hide in a green Safe Locker (E) or stun with EMP (F)!');
      }
      s.tension = Math.max(s.tension, 3.2);
      p.react = 'fear'; p.reactT = 1.2;
    } else {
      const wp = st.waypoints[st.wpIdx];
      const arrived = moveToward(wp.x, wp.y, 1.95 * s.speedScale * bloodBoost);
      if (arrived || st.stuckT > 0.7) {
        st.wpIdx = (st.wpIdx + 1) % st.waypoints.length;
        st.stuckT = 0;
      }
    }
  } else if (st.state === 'search') {
    if (spotted) {
      st.state = 'alert'; st.alertT = 0.42; st.lostT = 0;
      sfx(s, 'stalker-alert', '[it found you!]', [40, 25, 65]);
      emit(s, { t: 'scare', kind: 'stalker' });
    } else {
      st.searchT -= dt;
      const arrived = moveToward(st.searchX, st.searchY, 2.35 * s.speedScale * bloodBoost);
      if (arrived || dist(st.x, st.y, st.searchX, st.searchY) < 0.9 || st.stuckT > 0.7) {
        // Sweep scanner head left and right outside the locker/doorway looking for you!
        st.yaw += Math.sin(st.anim * 3.6) * dt * 2.8;
      }
      if (st.searchT <= 0) {
        st.state = 'patrol';
        st.stuckT = 0;
        if (p.hiding) emit(s, { t: 'overseer', trigger: 'stalker_search' });
      }
    }
  } else if (st.state === 'alert') {
    if (p.hiding) {
      st.state = 'search'; st.searchT = 2.4;
    } else {
      const dyaw = ((toP - st.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      st.yaw += dyaw * Math.min(1, dt * 10);
      st.alertT -= dt;
      if (st.alertT <= 0) st.state = 'chase';
    }
  } else if (st.state === 'chase') {
    if (p.hiding) {
      st.state = 'search';
      st.searchX = p.hideExitX;
      st.searchY = p.hideExitY;
      st.searchT = 2.6;
    } else {
      if (los) { st.lostT = 0; st.searchX = p.x; st.searchY = p.y; } else st.lostT += dt;
      if (st.lostT > 2.4) {
        st.state = 'search';
        st.searchT = 2.2;
      } else {
        moveToward(p.x, p.y, 3.1 * Math.min(1.25, s.speedScale) * bloodBoost);
      }
    }
  }

  // Heavy metallic footsteps when the Stalker moves close by (with 3D spatial stereo coordinates!)
  const stMoved = Math.hypot(st.x - prevSx, st.y - prevSy);
  if (stMoved > 0.001 && dP < 13.5) {
    st.stepDist += stMoved;
    if (st.stepDist > 1.35) {
      st.stepDist = 0;
      sfx(s, 'stalker-step', undefined, undefined, st.x, st.y);
    }
  }

  // Catch check (COMPLETELY SAFE while hiding inside a Safe Locker or stepping out during brief grace!)
  if (!p.hiding && p.hideGraceT <= 0 && dP < 0.56 && p.z < 1.0) {
    die(s, 'Caught by the Stalker.');
    return;
  }
  if (!p.hiding && dP < 1.3 && (p.dashT > 0 || pSpd > 3.6)) {
    triggerNearMiss(s, 'STALKER JUKE');
  }
}

function updateInteractions(s: Sim, inp: Input, dt: number) {
  const p = s.player;
  // House discovery & live room location tracker ("search every house for the exit")
  let inHouse = '';
  for (const h of s.houses) {
    if (p.x >= h.x0 && p.x <= h.x1 + 1 && p.y >= h.y0 && p.y <= h.y1 + 1) {
      inHouse = h.name;
      if (!h.visited) {
        h.visited = true;
        s.housesVisited++;
        sfx(s, 'creak');
        emit(s, { t: 'house', name: h.name, visited: s.housesVisited, total: s.houses.length });
        if (s.housesVisited === 1 || s.housesVisited === Math.ceil(s.houses.length / 2)) {
          emit(s, { t: 'overseer', trigger: 'house' });
        }
      }
      break;
    }
  }
  s.currentHouse = inHouse;

  if (p.hiding) {
    const stClose = s.stalker && s.stalker.stunT <= 0 && dist(p.x, p.y, s.stalker.x, s.stalker.y) < 5.5;
    s.prompt = stClose
      ? '⚠ STALKER OUTSIDE — HOLD STILL!  (E / Space to exit)'
      : 'SAFE LOCKER · COAST CLEAR  (E / Space to exit)';
    return;
  }

  // collectibles
  for (const k of s.shards) {
    if (!k.got && dist(p.x, p.y, k.x, k.y) < 0.55 && p.z < 1.4) {
      k.got = true; p.empCd = 0; emit(s, { t: 'collect' }); sfx(s, 'collect', undefined, 10);
      s.rings.push({ x: k.x, y: k.y, z: 0.1, maxR: 1.4, col: '#ffe066', t: 0, dur: 0.35 });
      spawn(s, 14, k.x, k.y, 0.6, '#ffe066', 2.4, 3.2, 3);
    }
  }
  // clue signs
  s.clueText = null;
  for (const c of s.clues) if (dist(p.x, p.y, c.x, c.y) < 1.7) { s.clueText = c.text; break; }
  // Boss Power Breakers, alarm panel & Safe Hiding Lockers
  s.prompt = null;
  let usedInteract = false;
  // Power Breakers on Boss Floors (instant flip on E/Enter OR quick 0.22s walk-up auto-flip!)
  for (const fz of s.fuses) {
    if (fz.flipped) continue;
    const dF = dist(p.x, p.y, fz.x, fz.y);
    if (dF < 1.35) {
      s.prompt = `⚡ FLIP ${fz.label}  (E / Hold)`;
      if (dF < 0.98) fz.holdT += dt; else fz.holdT = 0;
      if (inp.interact || fz.holdT >= 0.22) {
        fz.flipped = true;
        s.fusesFlipped++;
        usedInteract = true;
        sfx(s, 'fuse-flip', `[${fz.label} online]`, [25, 25, 50], fz.x, fz.y);
        s.rings.push({ x: fz.x, y: fz.y, z: 0.25, maxR: 3.4, col: '#3cff9d', t: 0, dur: 0.55 });
        spawn(s, 18, fz.x, fz.y, 0.9, '#ffd84a', 3.4, 2.8, 3.0);
        alertStalkerNoise(s, fz.x, fz.y, 12.5);
        emit(s, { t: 'fuse', flipped: s.fusesFlipped, total: s.fuses.length });
        emit(s, { t: 'overseer', trigger: 'fuse' });
        if (s.fusesFlipped >= s.fuses.length) {
          if (!s.level.locksExit || s.panic.active) {
            s.exitLocked = false;
            sfx(s, 'restore', '[sector power restored]', [35, 30, 75]);
            banner(s, '⚡ POWER RESTORED — EXIT UNLOCKED!', 'info', 2600, 'Escape through the glowing portal now!');
          } else {
            sfx(s, 'restore', '[breakers online]', [30, 25, 50]);
            banner(s, '⚡ BREAKERS ONLINE!', 'info', 2400, 'Pull the Lockdown Lever to open the exit!');
          }
        } else {
          banner(s, `⚡ ${fz.label} ENGAGED (${s.fusesFlipped}/${s.fuses.length})`, 'info', 1800, 'Find the remaining Power Breaker!');
        }
        break;
      }
    } else {
      fz.holdT = 0;
    }
  }
  const fusesPending = s.fuses.length > 0 && s.fusesFlipped < s.fuses.length;
  if (!usedInteract && s.level.panic && !s.panic.active) {
    for (const pn of s.panels) {
      if (dist(p.x, p.y, pn.x, pn.y) < 1.15) {
        if (fusesPending) {
          s.prompt = `⚡ POWER OFFLINE — FLIP BREAKERS FIRST (${s.fusesFlipped}/${s.fuses.length})`;
          if (inp.interact) {
            sfx(s, 'buzz', '[no power]');
            banner(s, 'POWER OFFLINE', 'warn', 1800, `Flip ${s.fuses.length - s.fusesFlipped} Power Breaker(s) first!`);
            usedInteract = true;
          }
        } else {
          s.prompt = 'PULL LEVER  (Enter / E / button)';
          if (inp.interact) { startPanic(s); usedInteract = true; }
        }
      }
    }
  }
  if (!usedInteract && !s.prompt && p.hideGraceT <= 0) {
    for (const sp of s.safeSpots) {
      if (dist(p.x, p.y, sp.x, sp.y) < 1.28) {
        const urgent = s.stalker && (s.stalker.state === 'chase' || s.stalker.state === 'alert');
        s.prompt = urgent ? '⚠ HIDE NOW! SAFE LOCKER  (E / Enter)' : 'HIDE IN SAFE LOCKER  (E / Enter)';
        if (inp.interact) {
          enterSafeSpot(s, sp);
          return;
        }
        break;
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
    const lockMsg = s.fuses.length > 0 && s.fusesFlipped < s.fuses.length
      ? `EXIT LOCKED — flip Power Breakers (${s.fusesFlipped}/${s.fuses.length})`
      : 'EXIT LOCKED — find the alarm panel';
    for (const e of s.exits) if (dist(p.x, p.y, e.x, e.y) < 1.2) s.prompt = lockMsg;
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
  emit(s, { t: 'overseer', trigger: 'panic' });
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
  if (s.stalker) {
    const sd = dist(p.x, p.y, s.stalker.x, s.stalker.y);
    if (s.stalker.state === 'chase' || sd < 3.5) target = Math.max(target, 3);
    else if (sd < 6.5) target = Math.max(target, 2);
  }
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
