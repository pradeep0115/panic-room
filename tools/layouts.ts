// Level layouts for the generator. Five different level shapes, each built from the same validated trap segments:
//   hall        - start room, one straight trap corridor, end room (varied room shapes)
//   serpentine  - 2-3 trap lanes joined by switchbacks
//   fork        - two lanes: one leads to the real exit, the other to a dead end with a fake exit
//   arena       - islands over a void: jump, crumble and blade-guarded platforms
//   chambers    - a chain of rooms, each with its own puzzle (lasers, pillars, pits, plates, crates, crumbling floor...)
import { grid } from '../src/game/levels/builder';
import type { TrapDef, PanicDef } from '../src/game/levels/types';
import type { WorldGen } from './genlevels';

export type G = ReturnType<typeof grid>;
export type Rnd = () => number;
export const mulberry = (a: number): Rnd => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export interface GenLevel {
  id: string; world: string; index: number; name: string; difficulty: 1 | 2 | 3 | 4 | 5; timeTarget: number; intro: string; objective: string;
  width: number; height: number; rows: string[]; clues: string[]; traps: TrapDef[]; panic?: PanicDef; locksExit?: boolean; trapTypes: string[]; layout?: string;
}

export const ALL_KINDS = ['gap', 'crate', 'platform', 'crumble', 'plates', 'laser', 'blade', 'reverse'];
export const CLUE: Record<string, string> = {
  gap: 'Gaps in the floor: take a running jump. Short ones only.',
  crate: 'Crates are knee high. Hop over them, or weave between them.',
  platform: 'Raised floor ahead. Jump up onto it.',
  crumble: 'Cracked floor will not hold. Do not stop on it.',
  plates: 'Yellow plates trigger something overhead. A red shadow marks where it lands.',
  laser: 'The beam sweeps the hall. Wait for the gap, then run.',
  blade: 'Blades hover at knee height. Hop across while they are turning away.',
  reverse: 'Glowing floor scrambles your controls for a few seconds. Stay calm.',
};
export const TAGS: Record<string, string> = { gap: 'pit', crate: 'crates', platform: 'raised floor', crumble: 'collapse floor', plates: 'pressure plate', laser: 'laser', blade: 'blades', reverse: 'control prank' };

interface Seg { kind: string; w: number; paint: (g: G, x0: number) => void; traps: (x0: number) => TrapDef[]; clue?: string; tag: string }

/** Horizontal trap segment occupying lane rows y0..y0+2 (blades/lasers centred on y0+1.5). */
function seg(kind: string, d: number, r: Rnd, y0: number): Seg {
  const tag = TAGS[kind]; const m = y0 + 1, cyf = y0 + 1.5;
  switch (kind) {
    case 'plain': { const w = 2 + Math.floor(r() * 2); return { kind, w, paint: (g, x) => g.rect(x, y0, x + w - 1, y0 + 2, '#'), traps: () => [], tag }; }
    case 'gap': { const gw = d >= 4 && r() < 0.5 ? 2 : 1; const w = 4 + gw; return { kind, w, tag, clue: CLUE.gap, paint: (g, x) => { g.rect(x, y0, x + w - 1, y0 + 2, '#'); g.rect(x + 2, y0, x + 1 + gw, y0 + 2, '.'); }, traps: () => [] }; }
    case 'crate': { const w = 5; const top = r() < 0.5; return { kind, w, tag, clue: CLUE.crate, paint: (g, x) => { g.rect(x, y0, x + w - 1, y0 + 2, '#'); g.set(x + 1, top ? y0 : y0 + 2, 'B'); g.set(x + 3, m, 'B'); }, traps: () => [] }; }
    case 'platform': { const w = 5; return { kind, w, tag, clue: CLUE.platform, paint: (g, x) => { g.rect(x, y0, x + w - 1, y0 + 2, '#'); g.rect(x + 1, y0, x + 2, y0 + 2, 'H'); }, traps: () => [] }; }
    case 'crumble': { const w = 4 + Math.min(3, d); return { kind, w, tag, clue: CLUE.crumble, paint: (g, x) => g.rect(x, y0, x + w - 1, y0 + 2, 'C'), traps: () => [] }; }
    case 'plates': { const w = 7; return { kind, w, tag, clue: CLUE.plates, paint: (g, x) => { g.rect(x, y0, x + w - 1, y0 + 2, 'W'); g.rect(x, m, x + w - 1, m, '#'); g.set(x + 1, m, 'P'); g.set(x + 4, m, 'P'); },
      traps: (x) => [{ id: `plate-${x}-${y0}a`, kind: 'plate', x: x + 1, y: m, target: [x + 3, m], delay: 0.9 }, { id: `plate-${x}-${y0}b`, kind: 'plate', x: x + 4, y: m, target: [x + 5, m], delay: 0.85 }] }; }
    case 'laser': { const w = 7; const ph = r() < 0.5 ? 0 : Math.PI; const sp = 0.95 + d * 0.09 + r() * 0.1; return { kind, w, tag, clue: CLUE.laser, paint: (g, x) => g.rect(x, y0, x + w - 1, y0 + 2, '#'),
      traps: (x) => [{ id: `laser-${x}-${y0}`, kind: 'laser', x: x + 3, y: cyf, axis: 'x', range: 2.2, speed: sp, phase: ph, span: 3 }] }; }
    case 'blade': { const w = 5; const sp = (1.6 + d * 0.1 + r() * 0.3) * (r() < 0.5 ? 1 : -1); const ph = r() * 6; return { kind, w, tag, clue: CLUE.blade, paint: (g, x) => g.rect(x, y0, x + w - 1, y0 + 2, '#'),
      traps: (x) => [{ id: `blade-${x}-${y0}`, kind: 'blade', x: x + 2.5, y: cyf, len: 1.6, speed: sp, phase: ph }] }; }
    case 'reverse': { const w = 6; return { kind, w, tag, clue: CLUE.reverse, paint: (g, x) => { g.rect(x, y0, x + w - 1, y0 + 2, '#'); g.rect(x + 1, y0, x + 4, y0 + 2, 'T'); },
      traps: (x) => [{ id: `flip-${x}-${y0}`, kind: 'reverse', x: x + 1, y: y0, w: 4, h: 3, duration: 2.0 + d * 0.15 }] }; }
  }
  throw new Error('bad seg ' + kind);
}

interface Ctx { wg: WorldGen; l: number; attempt: number; r: Rnd; d: 1 | 2 | 3 | 4 | 5; traps: TrapDef[]; clues: { x: number; y: number; text: string }[]; kinds: string[]; seen: Set<string> }
const mark = (c: Ctx, kind: string, tag: string, at: { x: number; y: number }, clue?: string) => { if (!c.seen.has(kind)) { c.seen.add(kind); c.kinds.push(tag); if (clue) c.clues.push({ ...at, text: clue }); } };

function pickKinds(c: Ctx, n: number): string[] {
  const { wg, l, d, r } = c; const pool: string[] = [];
  for (const k of wg.sig) for (let i = 0; i < 4; i++) pool.push(k);
  if (l > 1) for (const k of ALL_KINDS) pool.push(k);
  if (l === 1) pool.push('gap');
  const out: string[] = []; let last = '';
  for (let i = 0; i < n; i++) { let k = pool[Math.floor(r() * pool.length)]; for (let t = 0; t < 8 && (k === last || (k === 'blade' && d <= 1 && l < 3)); t++) k = pool[Math.floor(r() * pool.length)]; last = k; out.push(k); }
  return out;
}

/** Fill lane y0..y0+2 from x0 to xEnd (inclusive) with trap segments; the remainder is plain floor. */
function fillLane(g: G, c: Ctx, x0: number, xEnd: number, y0: number, kinds: string[]) {
  let x = x0; g.rect(x0, y0 - 1, xEnd, y0 + 3, 'W');
  for (const k of kinds) {
    const a = seg('plain', c.d, c.r, y0), b = seg(k, c.d, c.r, y0);
    if (x + a.w + b.w + 2 > xEnd) break;
    a.paint(g, x); x += a.w; b.paint(g, x); c.traps.push(...b.traps(x));
    mark(c, k, b.tag, { x: x - 1, y: k === 'plates' ? y0 + 1 : y0 }, b.clue); x += b.w;
  }
  if (x <= xEnd) g.rect(x, y0, xEnd, y0 + 2, '#');
}

// ------------------------------------------------------------------------------ helpers
const free = (g: G, x0: number, y0: number, x1: number, y1: number): [number, number][] => { const o: [number, number][] = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g.get(x, y) === '#') o.push([x, y]); return o; };
function pick(g: G, r: Rnd, x0: number, y0: number, x1: number, y1: number, ch: string, away: [number, number][] = [], minD = 2): [number, number] | null {
  const cells = free(g, x0, y0, x1, y1).filter(([x, y]) => away.every(([ax, ay]) => Math.abs(ax - x) + Math.abs(ay - y) >= minD));
  if (!cells.length) return null; const [x, y] = cells[Math.floor(r() * cells.length)]; g.set(x, y, ch); return [x, y];
}
/** Room with a random shape: rectangle, cut corners, or an L notch. Returns nothing; floors are '#'. */
function room(g: G, r: Rnd, x: number, y: number, w: number, h: number) {
  g.rect(x, y, x + w - 1, y + h - 1, '#');
  const v = Math.floor(r() * 3);
  if (v === 1 && w >= 6 && h >= 6) { for (const [cx, cy] of [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1]] as [number, number][]) if (r() < 0.7) g.set(cx, cy, 'W'); }
  if (v === 2 && w >= 7 && h >= 6) { const nx = r() < 0.5 ? x : x + w - 2; g.rect(nx, y, nx + 1, y + 1, 'W'); }
}
function props(g: G, r: Rnd, x0: number, y0: number, x1: number, y1: number, keep: [number, number][], crates: number, pillars: number) {
  for (let i = 0; i < pillars; i++) { const c = pick(g, r, x0 + 1, y0 + 1, x1 - 1, y1 - 1, 'M', keep, 3); void c; }
  for (let i = 0; i < crates; i++) pick(g, r, x0, y0, x1, y1, 'B', keep, 2);
}

interface Built { g: G; W: number; H: number }

// ------------------------------------------------------------------------------ layouts
function hall(c: Ctx): Built {
  const { r, d, l } = c; const nSeg = Math.max(2, 3 + Math.floor(((c.wg.n - 3) * 10 + l - 1) / 16) + (l >= 6 ? 1 : 0) - Math.floor(c.attempt / 3));
  const kinds = pickKinds(c, nSeg);
  const sw = 5 + Math.floor(r() * 4), sh = 5 + Math.floor(r() * 4), ew = 5 + Math.floor(r() * 4), eh = 5 + Math.floor(r() * 4);
  const y0 = 4 + Math.floor(r() * 3);
  const lanes = kinds.reduce((a, k) => a + seg('plain', d, r, y0).w + seg(k, d, r, y0).w, 0) + 6;
  const x0 = 2 + sw, xEnd = x0 + lanes - 1, W = xEnd + ew + 3;
  const ys = Math.max(2, y0 + 1 - Math.floor(sh / 2)), ye = Math.max(2, y0 + 1 - Math.floor(eh / 2)); const H = Math.max(ys + sh, ye + eh, y0 + 4) + 2;
  const g = grid(W, H).rect(0, 1, W - 1, H - 1, 'W');
  room(g, r, 2, ys, sw, sh); room(g, r, xEnd + 1, ye, ew, eh);
  fillLane(g, c, x0, xEnd, y0, kinds);
  const S = pick(g, r, 3, ys, 2 + sw - 3, ys + sh - 1, 'S')!; const E = pick(g, r, xEnd + 3, ye, xEnd + ew - 1, ye + eh - 1, 'E', [], 1)!;
  props(g, r, 2, ys, 1 + sw, ys + sh - 1, [S, [x0, y0 + 1]], 2 + Math.floor(r() * 3), Math.floor(r() * 3));
  props(g, r, xEnd + 1, ye, xEnd + ew, ye + eh - 1, [E, [xEnd + 1, y0 + 1]], 1 + Math.floor(r() * 3), Math.floor(r() * 3));
  pick(g, r, xEnd + 1, ye, xEnd + ew, ye + eh - 1, 'K', [E], 2); pick(g, r, xEnd + 1, ye, xEnd + ew, ye + eh - 1, 'F', [E], 3);
  if (d >= 3) pick(g, r, xEnd + 1, ye, xEnd + ew, ye + eh - 1, 'V', [E], 2);
  return { g, W, H };
}

function serpentine(c: Ctx): Built {
  const { r, d } = c; const n = c.l <= 3 ? 2 : 3; const Lw = 22 + Math.floor(r() * 8); const X0 = 8, X1 = X0 + Lw - 1;
  const ys = Array.from({ length: n }, (_, i) => 3 + i * 6); const H = ys[n - 1] + 8, W = X1 + 8;
  const g = grid(W, H).rect(0, 1, W - 1, H - 1, 'W');
  for (let i = 0; i < n; i++) fillLane(g, c, X0, X1, ys[i], pickKinds(c, 2 + (d >= 3 ? 1 : 0)));
  for (let i = 0; i < n - 1; i++) { // switchbacks at alternating ends
    const right = i % 2 === 0; const cx0 = right ? X1 - 2 : X0, cx1 = right ? X1 : X0 + 2;
    g.rect(cx0, ys[i] + 3, cx1, ys[i + 1] - 1, '#');
    const kind = r(); if (d >= 3 && kind < 0.35) g.rect(cx0, ys[i] + 4, cx1, ys[i] + 4, '.'); else if (kind < 0.6) g.set(cx0 + 1, ys[i] + 3, 'B'); else if (d >= 2 && kind < 0.8) g.rect(cx0, ys[i] + 3, cx1, ys[i + 1] - 1, 'C');
  }
  room(g, r, 2, ys[0] - 1, 6, 5); const S = pick(g, r, 3, ys[0], 6, ys[0] + 2, 'S')!;
  const rightEnd = (n - 1) % 2 === 0; const ex = rightEnd ? X1 + 1 : 2; const ew = rightEnd ? 6 : 6; const ly = ys[n - 1];
  room(g, r, rightEnd ? X1 + 1 : 2, ly - 1, ew, 5);
  const E = pick(g, r, rightEnd ? X1 + 3 : 2, ly, rightEnd ? X1 + 6 : 5, ly + 2, 'E', [], 1)!;
  pick(g, r, ex, ly - 1, ex + ew - 1, ly + 3, 'K', [E], 2); pick(g, r, ex, ly - 1, ex + ew - 1, ly + 3, 'F', [E], 2);
  if (d >= 3) pick(g, r, ex, ly - 1, ex + ew - 1, ly + 3, 'V', [E], 2);
  props(g, r, 2, ys[0] - 1, 7, ys[0] + 3, [S, [8, ys[0] + 1]], 2, 1);
  void S; return { g, W, H };
}

function fork(c: Ctx): Built {
  const { r, d } = c; const Lw = 24 + Math.floor(r() * 8); const X0 = 9, X1 = X0 + Lw - 1; const ya = 3, yb = 11; const H = 19, W = X1 + 8;
  const g = grid(W, H).rect(0, 1, W - 1, H - 1, 'W');
  fillLane(g, c, X0, X1, ya, pickKinds(c, 3)); fillLane(g, c, X0, X1, yb, pickKinds(c, 3));
  room(g, r, 2, ya - 1, 7, yb - ya + 5); // big junction hall joins both lanes
  g.rect(5, ya + 3, 5, yb - 1, '#');
  const S = pick(g, r, 3, ya + 2, 7, yb + 1, 'S')!;
  const realTop = r() < 0.5; const rc = realTop ? ya : yb, dc = realTop ? yb : ya;
  room(g, r, X1 + 1, rc - 1, 6, 5); room(g, r, X1 + 1, dc - 1, 6, 5);
  const E = pick(g, r, X1 + 3, rc, X1 + 6, rc + 2, 'E', [], 1)!; void E;
  pick(g, r, X1 + 1, dc - 1, X1 + 6, dc + 3, 'F', [], 2); pick(g, r, X1 + 1, dc - 1, X1 + 6, dc + 3, 'K', [], 2); pick(g, r, 3, ya, 8, yb + 2, 'X', [S], 2);
  props(g, r, 2, ya - 1, 8, yb + 3, [S, [X0, ya + 1], [X0, yb + 1]], 3, 2);
  c.clues.push({ x: 4, y: ya + 2, text: 'Two ways forward. Only one of them is real.' });
  return { g, W, H };
}

function arena(c: Ctx): Built {
  const { r, d } = c; const cols = 3 + (c.l >= 5 ? 1 : 0), rowsN = 3; const isz = 3;
  const gapX = (i: number) => (d >= 3 && r() < 0.4 ? 2 : 1); const gx = Array.from({ length: cols }, () => gapX(0)); const gy = 1 + (d >= 4 && r() < 0.3 ? 1 : 0);
  let x = 8; const colX: number[] = []; for (let i = 0; i < cols; i++) { colX.push(x); x += isz + gx[i]; }
  const W = x + 7; const H = 5 + rowsN * (isz + gy) + 4; const g = grid(W, H).rect(0, 1, W - 1, H - 1, 'W');
  g.rect(1, 2, W - 2, H - 2, '.');
  const cy0 = Math.floor((H - (rowsN * isz + (rowsN - 1) * gy)) / 2); const rowY = Array.from({ length: rowsN }, (_, i) => cy0 + i * (isz + gy));
  const midY = rowY[1] + 1;
  g.rect(2, midY - 2, 6, midY + 2, '#'); g.rect(x, midY - 2, x + 4, midY + 2, '#'); // start / exit platforms (one gap tile from the island grid)
  for (let ci = 0; ci < cols; ci++) for (let ri = 0; ri < rowsN; ri++) {
    const kind = r(); let ch = '#'; if (ci === 0 && ri === 1) ch = '#'; else if (d >= 2 && kind < 0.28) ch = 'C'; else if (kind < 0.42) ch = 'H';
    if (ci > 0 && ri !== 1 && r() < 0.18) continue; // missing island (a hole in the grid; middle row always exists)
    g.rect(colX[ci], rowY[ri], colX[ci] + isz - 1, rowY[ri] + isz - 1, ch);
    if (ch === '#' && ci > 0 && ci < cols - 1 && r() < 0.35) { c.traps.push({ id: `blade-${ci}-${ri}`, kind: 'blade', x: colX[ci] + 1.5, y: rowY[ri] + 1.5, len: 1.1, speed: (1.6 + d * 0.1) * (r() < 0.5 ? 1 : -1), phase: r() * 6 }); mark(c, 'blade', TAGS.blade, { x: 3, y: midY - 1 }, CLUE.blade); }
    if (ch === 'C') mark(c, 'crumble', TAGS.crumble, { x: 3, y: midY - 1 }, CLUE.crumble);
  }
  const S = pick(g, r, 2, midY - 2, 6, midY + 2, 'S')!; pick(g, r, x, midY - 2, x + 4, midY + 2, 'E', [], 1);
  pick(g, r, x, midY - 2, x + 4, midY + 2, 'K', [], 2); pick(g, r, 2, midY - 2, 6, midY + 2, 'X', [S], 2);
  c.clues.push({ x: 3, y: midY + 1, text: 'No floor between the islands. Jump. Do not stop on cracked ones.' });
  void S; return { g, W, H };
}

const CHAMBER_TYPES = ['crates', 'pillars', 'laser', 'crumble', 'pit', 'plates', 'reverse', 'blade'];
function chambers(c: Ctx): Built {
  const { r, d, wg } = c; const n = 3 + (c.l >= 4 ? 1 : 0) + (c.l >= 8 ? 1 : 0); const H = 15, cyc = 7;
  const dims: { x: number; w: number; h: number; t: string }[] = []; let x = 2;
  const sigMap: Record<string, string> = { plates: 'plates', gap: 'pit', laser: 'laser', crumble: 'crumble', blade: 'blade', reverse: 'reverse', crate: 'crates', platform: 'pillars' };
  const prefer = wg.sig.map((s) => sigMap[s]).filter(Boolean); let last = '';
  for (let i = 0; i < n + 2; i++) {
    const w = i === 0 ? 7 : i === n + 1 ? 7 : 7 + Math.floor(r() * 3), h = i === 0 || i === n + 1 ? 7 : 6 + Math.floor(r() * 4);
    let t = i === 0 ? 'start' : i === n + 1 ? 'end' : ''; if (!t) { const pool = [...prefer, ...prefer, ...CHAMBER_TYPES]; for (let k = 0; k < 8; k++) { t = pool[Math.floor(r() * pool.length)]; if (t !== last && !(t === 'blade' && d <= 1 && c.l < 3)) break; } last = t; }
    dims.push({ x, w, h, t }); x += w + 3;
  }
  const W = x - 3 + 3; const g = grid(W, H).rect(0, 1, W - 1, H - 1, 'W');
  for (let i = 0; i < dims.length; i++) {
    const { x: cx, w, h, t } = dims[i]; const top = cyc - Math.floor(h / 2); const bot = top + h - 1;
    if (t === 'start' || t === 'end') room(g, r, cx, top, w, h); else g.rect(cx, top, cx + w - 1, bot, '#');
    if (i < dims.length - 1) g.rect(cx + w, cyc - 1, cx + w + 2, cyc + 1, '#'); // connector (3 wide)
    const mid = cx + Math.floor(w / 2); const gate: [number, number][] = [[cx, cyc], [cx + w - 1, cyc]];
    switch (t) {
      case 'crates': { for (let k = 0; k < 6 + Math.floor(r() * 4); k++) pick(g, r, cx + 2, top, cx + w - 3, bot, 'B', gate, 2); mark(c, 'crate', TAGS.crate, { x: cx, y: cyc - 1 }, CLUE.crate); break; }
      case 'pillars': { for (let px = cx + 2; px <= cx + w - 3; px += 2) for (let py = top + 1; py <= bot - 1; py += 2) if (r() < 0.8 && Math.abs(py - cyc) + Math.abs(px - mid) > 0) g.set(px, py, 'M'); g.rect(cx, cyc, cx + w - 1, cyc, '#'); break; }
      case 'laser': { c.traps.push({ id: `laser-c${i}`, kind: 'laser', x: mid + 0.5, y: cyc + 0.5, axis: 'x', range: Math.max(1.2, w / 2 - 1.8), speed: 0.9 + d * 0.09 + r() * 0.1, phase: r() < 0.5 ? 0 : Math.PI, span: h }); mark(c, 'laser', TAGS.laser, { x: cx, y: cyc - 1 }, CLUE.laser); break; }
      case 'crumble': { g.rect(cx + 1, top, cx + w - 2, bot, 'C'); for (let k = 0; k < 3; k++) { const hx = cx + 2 + Math.floor(r() * (w - 4)), hy = top + Math.floor(r() * h); if (Math.abs(hy - cyc) > 0 || r() < 0.3) g.set(hx, hy, '.'); } mark(c, 'crumble', TAGS.crumble, { x: cx, y: cyc - 1 }, CLUE.crumble); break; }
      case 'pit': { g.rect(cx + 2, top + 2, cx + w - 3, bot - 2, '.'); mark(c, 'gap', TAGS.gap, { x: cx, y: cyc - 1 }, CLUE.gap); break; }
      case 'plates': { const px = cx + 1; const rows = [cyc - 2, cyc + 2].map((y) => Math.max(top, Math.min(bot, y))); rows.forEach((y, k) => { g.set(px + k, y, 'P'); c.traps.push({ id: `plate-c${i}-${k}`, kind: 'plate', x: px + k, y, target: [mid + k, cyc], delay: 0.9 - k * 0.05 }); }); mark(c, 'plates', TAGS.plates, { x: cx, y: cyc - 1 }, CLUE.plates); break; }
      case 'reverse': { g.rect(cx + 1, top, cx + w - 2, bot, 'T'); c.traps.push({ id: `flip-c${i}`, kind: 'reverse', x: cx + 1, y: top, w: w - 2, h, duration: 2 + d * 0.15 }); for (let k = 0; k < 3; k++) pick(g, r, cx + 2, top, cx + w - 3, bot, 'B', gate, 2); mark(c, 'reverse', TAGS.reverse, { x: cx, y: cyc - 1 }, CLUE.reverse); break; }
      case 'blade': { c.traps.push({ id: `blade-c${i}`, kind: 'blade', x: mid + 0.5, y: cyc + 0.5, len: 1.7, speed: (1.6 + d * 0.1 + r() * 0.3) * (r() < 0.5 ? 1 : -1), phase: r() * 6 }); mark(c, 'blade', TAGS.blade, { x: cx, y: cyc - 1 }, CLUE.blade); break; }
    }
  }
  const f = dims[0], e = dims[dims.length - 1];
  const S = pick(g, r, f.x + 1, cyc - 2, f.x + 3, cyc + 2, 'S')!; props(g, r, f.x, cyc - 3, f.x + f.w - 1, cyc + 3, [S, [f.x + f.w - 1, cyc]], 2, 1);
  const E = pick(g, r, e.x + 3, cyc - 2, e.x + e.w - 2, cyc + 2, 'E', [], 1)!; props(g, r, e.x, cyc - 3, e.x + e.w - 1, cyc + 3, [E, [e.x, cyc]], 2, 1);
  const mid = dims[Math.floor(dims.length / 2)]; pick(g, r, e.x, cyc - 3, e.x + e.w - 1, cyc + 3, 'K', [E], 2); pick(g, r, e.x, cyc - 3, e.x + e.w - 1, cyc + 3, 'F', [E], 3); void mid;
  if (d >= 3) pick(g, r, e.x, cyc - 3, e.x + e.w - 1, cyc + 3, 'V', [E], 2);
  return { g, W, H };
}

const LAYOUTS: Record<string, (c: Ctx) => Built> = { hall, serpentine, fork, arena, chambers };
const ORDER = ['hall', 'chambers', 'serpentine', 'arena', 'fork'];
export const layoutFor = (wg: WorldGen, l: number, attempt: number) => (attempt >= 8 ? 'hall' : l === 1 ? (wg.n % 2 ? 'hall' : 'chambers') : ORDER[(l + wg.n) % 5]);

export function corridorLevel(wg: WorldGen, l: number, attempt: number): GenLevel {
  const g0 = (wg.n - 3) * 10 + (l - 1); const r = mulberry(wg.n * 1009 + l * 131 + attempt * 7919);
  const d = Math.max(1, Math.min(5, Math.round(1 + g0 / 20 + (l === 9 ? 0.6 : 0)))) as 1 | 2 | 3 | 4 | 5;
  const c: Ctx = { wg, l, attempt, r, d, traps: [], clues: [], kinds: [], seen: new Set() };
  const layout = layoutFor(wg, l, attempt); const { g, W, H } = LAYOUTS[layout](c);
  c.clues.push({ x: -1, y: -1, text: `${wg.intros[Math.floor(r() * wg.intros.length)]} Real exits hum. Fake ones only look proud.` });
  // place clue signs on free floor near their anchor; scan order of the final 'i' tiles decides the text order
  const placed: { x: number; y: number; text: string }[] = [];
  const intro = c.clues.pop()!; const sPos = findCh(g, 'S');
  const put = (x: number, y: number, text: string) => { for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [2, 0]]) { const xx = x + dx, yy = y + dy; if (g.get(xx, yy) === '#') { g.set(xx, yy, 'i'); placed.push({ x: xx, y: yy, text }); return; } } };
  if (sPos) put(sPos.x + 2, sPos.y - 1, intro.text);
  for (const k of c.clues) put(k.x, k.y, k.text);
  const rows = g.rows(); const clues: string[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (rows[y][x] === 'i') clues.push(placed.find((p) => p.x === x && p.y === y)!.text);
  const hasV = rows.some((row) => row.includes('V'));
  return {
    id: `w${wg.n}-l${l}`, world: wg.id, index: l, name: wg.names[l - 1], difficulty: d, timeTarget: 40, intro: wg.intros[(l + wg.n) % wg.intros.length], layout,
    objective: layout === 'fork' ? 'Two routes lead on. Find the real exit. Not every door is a win.' : 'Find the real exit. Not every door is a win.', width: W, height: H, rows, clues, traps: c.traps,
    trapTypes: [...c.kinds, 'fake exit', ...(hasV ? ['false victory'] : [])],
  };
}
function findCh(g: G, ch: string) { const rows = g.rows(); for (let y = 0; y < rows.length; y++) { const x = rows[y].indexOf(ch); if (x >= 0) return { x, y }; } return null; }

/** Lockdown finale. Same rules as the hand-built Midnight Toll, but room sizes, lever spot and corridors vary per world. */
export function panicLevel(wg: WorldGen, attempt: number): GenLevel {
  const l = 10; const r = mulberry(wg.n * 4099 + attempt * 17);
  const pre = 4 + Math.floor(r() * 4), rw = 7 + Math.floor(r() * 3), rh = 5 + Math.floor(r() * 5), post = 5 + Math.floor(r() * 4), ew = 6 + Math.floor(r() * 3);
  const H = 14; const cyc = 7; const sx = 2, sw = 6 + Math.floor(r() * 3);
  const dX = sx + sw + pre; const rx = dX + 1; const px = rx + rw; const ex = px + post; const W = ex + ew + 3;
  const g = grid(W, H).rect(0, 1, W - 1, H - 1, 'W');
  const top = cyc - Math.floor(rh / 2), bot = top + rh - 1;
  room(g, r, sx, cyc - 3, sw, 7);
  g.rect(sx + sw, cyc - 1, dX - 1, cyc, '#').rect(dX, cyc - 1, dX, cyc, 'D').rect(rx, top, rx + rw - 1, bot, 'R');
  g.rect(rx + rw, cyc - 1, ex - 1, cyc, '#'); room(g, r, ex, cyc - 3, ew, 7);
  const lever = [rx + 1 + Math.floor(r() * (rw - 2)), r() < 0.5 ? top : bot] as [number, number];
  g.set(lever[0], lever[1], 'A');
  const S = pick(g, r, sx + 1, cyc - 2, sx + 3, cyc + 2, 'S')!; const E = pick(g, r, ex + 2, cyc - 2, ex + ew - 1, cyc + 2, 'E', [], 1)!;
  pick(g, r, ex, cyc - 3, ex + ew - 1, cyc + 3, 'F', [E], 3); pick(g, r, ex, cyc - 3, ex + ew - 1, cyc + 3, 'K', [E], 2);
  props(g, r, sx, cyc - 3, sx + sw - 1, cyc + 3, [S, [sx + sw - 1, cyc]], 2, 1); props(g, r, ex, cyc - 3, ex + ew - 1, cyc + 3, [E, [ex, cyc]], 2, 1);
  if (wg.n >= 6) pick(g, r, sx, cyc - 2, sx + sw - 1, cyc + 2, 'X', [S], 2);
  const sp = 1.0 + (wg.n - 3) * 0.04 + r() * 0.1; const lx = rx + rw + Math.floor(post / 2);
  const traps: TrapDef[] = [
    { id: 'laser-p1', kind: 'laser', x: lx + 0.5, y: cyc, axis: 'x', range: Math.min(1.8, post / 2 - 0.6), speed: sp, phase: 0, span: 2, dormant: true },
    { id: 'laser-p2', kind: 'laser', x: ex - 1.5, y: cyc, axis: 'x', range: 0.9, speed: sp + 0.2, phase: Math.PI, span: 2, dormant: true },
  ];
  // two clue signs: one in the first room, one at the door
  const placed: { x: number; y: number; text: string }[] = [];
  const put = (x: number, y: number, text: string) => { for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [2, 0]]) { const xx = x + dx, yy = y + dy; if (g.get(xx, yy) === '#') { g.set(xx, yy, 'i'); placed.push({ x: xx, y: yy, text }); return; } } };
  put(sx + 1, cyc - 2, 'The lever opens the exit — and wakes everything.'); put(dX - 1, cyc - 1, 'Interact at the lever: Enter / E / the lever button.');
  const rows = g.rows(); const clueList: string[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (rows[y][x] === 'i') clueList.push(placed.find((q) => q.x === x && q.y === y)!.text); const seconds = Math.max(22, 28 - Math.floor((wg.n - 3) / 2));
  return {
    id: `w${wg.n}-l10`, world: wg.id, index: l, name: wg.names[9], difficulty: 5, timeTarget: 38, intro: wg.intros[0] + ' The exit is sealed.', layout: 'lockdown',
    objective: 'Pull the lever to unlock the exit, then ESCAPE before the lockdown ends.', width: W, height: H, rows,
    clues: clueList, traps,
    panic: { seconds, laserBoost: 1.4 + (wg.n - 3) * 0.03, waveInterval: 0.5, objective: 'LOCKDOWN! Reach the exit!' }, locksExit: true,
    trapTypes: ['alarm / panic mode', 'wave collapse', 'closing doors', 'dormant lasers', 'fake exit'],
  };
}
