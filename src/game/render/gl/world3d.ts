// Builds the static 3D mesh for a level (and decoration geometry). Coordinates: GL x = sim x, GL y = up, GL z = sim y.
import { Batch, MAT, rgb, mulc, mix } from './batch';
import type { Sim, Cell } from '../../engine/sim';
import type { Deco } from '../../levels/types';

export const WALL_H = 1.8;
export const CEIL_H = 2.68;
export const FLOOR_BOT = -0.6;
const noise = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export interface LightDef { x: number; y: number; z: number; r: number; col: [number, number, number]; mode: number; kind: 'lamp' | 'light' | 'exit' | 'misc' }

export interface WorldMesh { batch: Batch; ceil: Batch; lights: LightDef[]; }

const SIGNS: [string, string][] = [['#c9a227', '#1b1b1b'], ['#b32d3a', '#f2f2f2'], ['#2f7a8f', '#e8f6ff'], ['#4a8f3a', '#f2fff0'], ['#d9d9d9', '#222']];

const topOf = (c: Cell) => (c.closed ? WALL_H : c.kind === 'wall' ? WALL_H : c.top);

export function buildStatic(sim: Sim, pal: { floor: string; floor2: string; wall: string; accent: string; danger: string }): WorldMesh {
  const b = new Batch(80000);
  const ceil = new Batch(12000);
  const lights: LightDef[] = [];
  const W = sim.w, H = sim.h;
  const floorA = rgb(pal.floor), floorB = rgb(pal.floor2), wallC = rgb(pal.wall);
  const ceilCol = mulc(wallC, 0.48);

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = sim.cells[y][x];
    if (c.kind === 'void' || c.st !== 'ok') continue;
    emitCell(b, sim, c, x, y, 0, floorA, floorB, wallC);
    // Single-sided downward-facing ceiling tile over non-void tiles: visible in 1st/3rd person,
    // automatically back-face culled from above in Iso 3D & Visitor views (and excluded from shadow pass).
    const cCol = mulc(ceilCol, 0.9 + ((x + y) & 1) * 0.14);
    ceil.quad([x, CEIL_H, y], [x + 1, CEIL_H, y], [x + 1, CEIL_H, y + 1], [x, CEIL_H, y + 1], [0, -1, 0], cCol, 0, MAT.wall);
  }
  // abyss floor so falling reads as "into the dark" rather than into nothing
  b.box(-40, -9, -40, W + 80, 0.2, H + 80, [0.01, 0.01, 0.015], MAT.generic);

  // decorations
  for (const d of sim.level.deco ?? []) emitDeco(b, ceil, sim, d, lights, pal);
  return { batch: b, ceil, lights };
}

export function emitCell(b: Batch, sim: Sim, c: Cell, x: number, y: number, zoff: number, floorA: [number, number, number], floorB: [number, number, number], wallC: [number, number, number], shrink = 0) {
  const par = (x + y) & 1;
  const n = noise(x * 13.7 + y * 7.1);
  const top = topOf(c) + zoff;
  const e = shrink;
  const sx = x + e, sz = y + e, sw = 1 - e * 2;
  // which side faces are exposed
  const nb = [cellAt(sim, x, y + 1), cellAt(sim, x, y - 1), cellAt(sim, x + 1, y), cellAt(sim, x - 1, y)];
  const hide = (o: Cell | undefined) => (o && o.kind !== 'void' && o.st === 'ok' ? topOf(o) >= topOf(c) : false);
  // FACES order in Batch: 0 +Y,1 -Y,2 +Z,3 -Z,4 +X,5 -X
  let skip = 2; // never draw the bottom
  if (hide(nb[0])) skip |= 4; if (hide(nb[1])) skip |= 8; if (hide(nb[2])) skip |= 16; if (hide(nb[3])) skip |= 32;
  if (shrink > 0) skip = 2;

  if (c.ch === 'M') {
    const baseF = mulc(par ? floorA : floorB, 0.9 + n * 0.2);
    b.box(x, FLOOR_BOT, y, 1, -FLOOR_BOT, 1, baseF, MAT.floor, 0, skip);
    emitMachine(b, x, y, n, wallC);
    return;
  }
  if (c.ch === 'B') {
    const baseF = mulc(par ? floorA : floorB, 0.9 + n * 0.2);
    b.box(x, FLOOR_BOT, y, 1, -FLOOR_BOT, 1, baseF, MAT.floor, 0, skip);
    emitCrate(b, x, y, n, floorA);
    return;
  }
  if (c.kind === 'wall' || c.closed) {
    let base = mulc(wallC, 1.15 + n * 0.25);
    if (c.closed) base = mulc(rgb('#6b3a2a'), 1.1);
    const topC = mulc(base, 1.35);
    const side = base;
    b.box(sx, FLOOR_BOT, sz, sw, top - FLOOR_BOT, sw, base, MAT.wall, 0, skip, [topC, base, mulc(side, 1.0), mulc(side, 0.85), mulc(side, 0.95), mulc(side, 0.78)]);
    // hazard band along the base of exposed faces
    if (!c.closed && shrink === 0) {
      const col = par ? rgb('#c9a227') : rgb('#242424');
      if (!(skip & 4)) b.quad([x, 0.3, y + 1.003], [x + 1, 0.3, y + 1.003], [x + 1, 0.46, y + 1.003], [x, 0.46, y + 1.003], [0, 0, 1], col, 0.0, MAT.metal);
      if (!(skip & 16)) b.quad([x + 1.003, 0.3, y + 1], [x + 1.003, 0.3, y], [x + 1.003, 0.46, y], [x + 1.003, 0.46, y + 1], [1, 0, 0], col, 0.0, MAT.metal);
    }
    return;
  }
  // floors
  let base = par ? floorA : floorB;
  if (c.ch === 'H' || c.ch === 'D' || c.ch === 'A') base = rgb('#5b6574');
  if (c.ch === 'T') base = rgb('#3a2d5c');
  if (c.ch === 'C') base = mulc(par ? rgb('#57514c') : rgb('#4e4843'), 1);
  if (c.ch === 'R') base = par ? rgb('#4f5560') : rgb('#474d58');
  const col = mulc(base, 0.9 + n * 0.2);
  const topC = mulc(col, 1.25);
  b.box(sx, FLOOR_BOT, sz, sw, top - FLOOR_BOT, sw, col, MAT.floor, 0, skip, [topC, col, mulc(col, 0.7), mulc(col, 0.55), mulc(col, 0.62), mulc(col, 0.5)]);
  if (shrink > 0) return;
  const t = top + 0.004;
  if (c.ch === 'H') { // hazard trim
    b.box(x, top - 0.02, y, 1, 0.025, 0.06, rgb('#d9b02a'), MAT.metal, 0.1); b.box(x, top - 0.02, y + 0.94, 1, 0.025, 0.06, rgb('#d9b02a'), MAT.metal, 0.1);
    b.box(x, top - 0.02, y, 0.06, 0.025, 1, rgb('#d9b02a'), MAT.metal, 0.1); b.box(x + 0.94, top - 0.02, y, 0.06, 0.025, 1, rgb('#d9b02a'), MAT.metal, 0.1);
  } else if (c.ch === 'C' || c.ch === 'R') {
    // hairline cracks (subtle: this is the fair tell)
    const n1 = noise(x * 31 + y * 17) - 0.5, n2 = noise(x * 13 + y * 29) - 0.5;
    const dk = [0.02, 0.02, 0.02] as [number, number, number];
    crackLine(b, x + 0.5, y + 0.5, x + 0.5 + n1 * 0.9, y + 0.5 + n2 * 0.9, t, dk);
    crackLine(b, x + 0.5, y + 0.5, x + 0.5 - n2 * 0.8, y + 0.5 + n1 * 0.7, t, dk);
  } else if (c.ch === 'D') {
    for (let i = -1; i <= 1; i++) b.box(x + 0.5 + i * 0.22 - 0.03, t, y + 0.47, 0.06, 0.01, 0.06, rgb('#d9b02a'), MAT.metal, 0.4);
  } else if (c.ch === 'A') {
    b.box(x + 0.15, t, y + 0.15, 0.7, 0.01, 0.7, rgb('#2a3340'), MAT.metal, 0);
  } else if (c.ch === 'P') {
    b.box(x + 0.2, t, y + 0.2, 0.6, 0.03, 0.6, rgb('#e0b92c'), MAT.metal, 0.15);
    b.box(x + 0.32, t + 0.03, y + 0.32, 0.36, 0.01, 0.36, rgb('#2a2208'), MAT.metal, 0);
  }
}
function cellAt(sim: Sim, x: number, y: number) { return sim.cells[y]?.[x]; }
function crackLine(b: Batch, x0: number, z0: number, x1: number, z1: number, y: number, col: [number, number, number]) {
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1; const nx = -dz / l * 0.012, nz = dx / l * 0.012;
  b.quad([x0 - nx, y, z0 - nz], [x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz], [x1 - nx, y, z1 - nz], [0, 1, 0], col, 0, MAT.generic);
}

function emitCrate(b: Batch, x: number, y: number, n: number, base: [number, number, number]) {
  const wood = mulc(mix(rgb('#7a6247'), base, 0.15), 0.85 + n * 0.3);
  b.box(x + 0.03, FLOOR_BOT, y + 0.03, 0.94, 1.0 - FLOOR_BOT - 0.0, 0.94, wood, MAT.metal);
  const strap = rgb('#2b2f36');
  b.box(x + 0.01, 0.15, y + 0.01, 0.98, 0.1, 0.98, strap, MAT.metal);
  b.box(x + 0.01, 0.75, y + 0.01, 0.98, 0.1, 0.98, strap, MAT.metal);
  b.box(x + 0.4, 0.0, y + 0.015, 0.2, 1.002, 0.97, mulc(strap, 1.2), MAT.metal);
  b.box(x + 0.35, 1.0, y + 0.35, 0.3, 0.02, 0.3, rgb('#c9a227'), MAT.metal, 0.12); // stencil plate
}

function emitMachine(b: Batch, x: number, y: number, n: number, wallC: [number, number, number]) {
  const kind = (x * 3 + y * 5) % 3; // rack / tank / console, like the 2D art
  const body = mulc(mix(wallC, rgb('#3b4654'), 0.6), 1.05 + n * 0.3);
  const topY = WALL_H - 0.05 - kind * 0.15;
  b.box(x + 0.04, 0, y + 0.04, 0.92, topY, 0.92, body, MAT.metal, 0, 2);
  const led = [rgb('#4fe0d0'), rgb('#ffb347'), rgb('#ff5a6a')];
  for (let i = 0; i < 5; i++) {
    b.box(x + 0.12 + i * 0.16, 0.3 + (i % 2) * 0.35 + kind * 0.1, y + 0.955, 0.06, 0.06, 0.02, led[(i + x + y) % 3], MAT.glow, 0.9);
    b.box(x + 0.955, 0.4 + (i % 3) * 0.25, y + 0.12 + i * 0.16, 0.02, 0.06, 0.06, led[(i + 1 + x) % 3], MAT.glow, 0.9);
  }
  // grill slats
  for (let i = 0; i < 6; i++) { b.box(x + 0.1, 0.95 + i * 0.1, y + 0.945, 0.8, 0.035, 0.015, mulc(body, 0.5), MAT.metal); }
  b.box(x + 0.1, topY, y + 0.1, 0.8, 0.04, 0.8, mulc(body, 1.3), MAT.metal);
}

// ---------------------------------------------------------------- decorations
function emitDeco(b: Batch, ceil: Batch, sim: Sim, d: Deco, lights: LightDef[], pal: { accent: string; danger: string }) {
  const v = d.v ?? 0;
  const f = d.f ?? 'y';
  const wx = Math.floor(d.x), wy = Math.floor(d.y);
  // helper: a thin box on the wall face (u along the face 0..1, h height, w/hh size)
  const onFace = (u: number, h: number, w: number, hh: number, depth: number, col: [number, number, number], mat: number, em = 0) => {
    if (f === 'y') b.box(wx + u - w / 2, h - hh / 2, wy + 1, w, hh, depth, col, mat, em);
    else b.box(wx + 1, h - hh / 2, wy + u - w / 2, depth, hh, w, col, mat, em);
  };
  switch (d.k) {
    case 'sign': { const [bg, fg] = SIGNS[v % SIGNS.length]; onFace(0.5, 1.05, 0.62, 0.38, 0.03, rgb(bg), MAT.metal, 0.08); onFace(0.5, 1.05, 0.44, 0.07, 0.036, rgb(fg), MAT.glow, 0.0); onFace(0.5, 0.93, 0.3, 0.05, 0.036, rgb(fg), MAT.glow, 0.0); break; }
    case 'vent': { const cy = v === 2 ? 0.55 : 1.0; onFace(0.5, cy, 0.56, 0.56, 0.03, rgb('#10151b'), MAT.metal); for (let i = 0; i < 5; i++) onFace(0.5, cy - 0.2 + i * 0.1, 0.5, 0.035, 0.05, rgb('#3a4452'), MAT.metal); break; }
    case 'pipe': { const hv = d.v != null && d.v > 2 ? d.v / 10 : 1.3; onFace(0.5, hv, 1.0, 0.1, 0.1, rgb('#5a6572'), MAT.metal); onFace(0.15, hv, 0.06, 0.16, 0.12, rgb('#2b323b'), MAT.metal); onFace(0.85, hv, 0.06, 0.16, 0.12, rgb('#2b323b'), MAT.metal); break; }
    case 'monitor': { onFace(0.5, 1.05, 0.6, 0.42, 0.06, rgb('#161b22'), MAT.metal); onFace(0.5, 1.05, 0.5, 0.32, 0.07, [0.08, 0.5 + (v % 2) * 0.2, 0.5], MAT.glow, 0.85); break; }
    case 'locker': { onFace(0.5, 0.75, 0.7, 1.5, 0.12, rgb('#3d5666'), MAT.metal); onFace(0.5, 1.2, 0.5, 0.05, 0.13, rgb('#16212a'), MAT.metal); onFace(0.5, 0.95, 0.5, 0.05, 0.13, rgb('#16212a'), MAT.metal); onFace(0.62, 0.8, 0.05, 0.12, 0.15, rgb('#c9d3dc'), MAT.metal); break; }
    case 'door': { onFace(0.5, 0.85, 0.7, 1.7, 0.05, rgb('#1b2129'), MAT.metal); onFace(0.5, 1.75, 0.8, 0.08, 0.07, rgb('#d9b02a'), MAT.metal, 0.1); onFace(0.5, 1.05, 0.14, 0.2, 0.09, rgb('#8896a6'), MAT.metal); break; }
    case 'panel': { onFace(0.5, 0.95, 0.66, 0.6, 0.06, rgb('#333b46'), MAT.metal); for (let i = 0; i < 3; i++) onFace(0.25 + i * 0.25, 1.1, 0.07, 0.07, 0.075, [rgb('#4fe0d0'), rgb('#ffb347'), rgb('#ff5a6a')][i], MAT.glow, 0.9); break; }
    case 'lamp': {
      onFace(0.5, 1.45, 0.14, 0.14, 0.09, rgb('#ff6070'), MAT.glow, 1.4);
      const lx = f === 'y' ? wx + 0.5 : wx + 1.15, lz = f === 'y' ? wy + 1.15 : wy + 0.5;
      lights.push({ x: lx, y: 1.4, z: lz, r: 4.2, col: [1.5, 0.28, 0.32], mode: 3, kind: 'lamp' });
      break;
    }
    case 'light': {
      const lx = Number.isInteger(d.x) ? d.x + 0.5 : d.x;
      const lz = Number.isInteger(d.y) ? d.y + 0.5 : d.y;
      const lc = v === 3 ? rgb('#ff6670') : v === 4 ? rgb('#ffd296') : rgb('#e8f4ff');
      // Single-sided downward-facing recessed ceiling fixture (visible from 1st/3rd person, invisible from top-down Iso/Visitor)
      const fy = CEIL_H - 0.015;
      ceil.quad([lx - 0.26, fy + 0.008, lz - 0.26], [lx + 0.26, fy + 0.008, lz - 0.26], [lx + 0.26, fy + 0.008, lz + 0.26], [lx - 0.26, fy + 0.008, lz + 0.26], [0, -1, 0], rgb('#1a222b'), 0, MAT.metal);
      ceil.quad([lx - 0.18, fy, lz - 0.18], [lx + 0.18, fy, lz - 0.18], [lx + 0.18, fy, lz + 0.18], [lx - 0.18, fy, lz + 0.18], [0, -1, 0], lc, 1.2, MAT.glow);
      lights.push({ x: lx, y: 2.35, z: lz, r: 6.5, col: v === 3 ? [1.6, 0.3, 0.35] : v === 4 ? [1.55, 1.0, 0.5] : [0.95, 1.1, 1.25], mode: v === 4 ? 1 : v, kind: 'light' });
      break;
    }
    // floor markings (anchored to match props.ts coordinates exactly)
    case 'stripe': {
      const len = v || 1; const ax = f === 'x' ? 'x' : 'y'; const seg = Math.max(1, Math.round(len * 4));
      const step = len / seg;
      const y0 = flr(sim, d.x, d.y);
      for (let i = 0; i < seg; i++) {
        const col = i % 2 ? rgb('#16181c') : rgb('#d9b02a');
        if (ax === 'x') b.box(d.x + i * step, y0, d.y - 0.08, step, 0.006, 0.16, col, MAT.generic);
        else b.box(d.x - 0.08, y0, d.y + i * step, 0.16, 0.006, step, col, MAT.generic);
      }
      break;
    }
    case 'arrow': {
      // Illuminated chevron trio matching props.ts (guaranteed CCW +Y winding in all 4 directions)
      const y0 = flr(sim, d.x, d.y) + 0.004;
      const dir = (d.v ?? 1) < 0 ? -1 : 1;
      const col = rgb(pal.accent);
      const ax = f === 'y' ? 'y' : 'x';
      const upQuad = (p0: number[], p1: number[], p2: number[], p3: number[]) => {
        // Ensure upward (+Y) CCW winding regardless of dir sign
        const crossY = (p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2]);
        if (crossY >= 0) b.quad(p0, p1, p2, p3, [0, 1, 0], col, 0.75, MAT.glow);
        else b.quad(p0, p3, p2, p1, [0, 1, 0], col, 0.75, MAT.glow);
      };
      for (let i = -1; i <= 1; i++) {
        const o = i * 0.25 * dir;
        if (ax === 'x') {
          const cx = d.x + o, cz = d.y;
          upQuad([cx - 0.08 * dir, y0, cz - 0.18], [cx - 0.15 * dir, y0, cz - 0.13], [cx + 0.04 * dir, y0, cz], [cx + 0.11 * dir, y0, cz]);
          upQuad([cx + 0.11 * dir, y0, cz], [cx + 0.04 * dir, y0, cz], [cx - 0.15 * dir, y0, cz + 0.13], [cx - 0.08 * dir, y0, cz + 0.18]);
        } else {
          const cx = d.x, cz = d.y + o;
          upQuad([cx - 0.18, y0, cz - 0.08 * dir], [cx - 0.13, y0, cz - 0.15 * dir], [cx, y0, cz + 0.04 * dir], [cx, y0, cz + 0.11 * dir]);
          upQuad([cx, y0, cz + 0.11 * dir], [cx, y0, cz + 0.04 * dir], [cx + 0.13, y0, cz - 0.15 * dir], [cx + 0.18, y0, cz - 0.08 * dir]);
        }
      }
      break;
    }
    case 'drain': {
      const y0 = flr(sim, d.x, d.y);
      b.box(d.x - 0.22, y0, d.y - 0.22, 0.44, 0.007, 0.44, rgb('#0b0e12'), MAT.metal);
      for (let i = -2; i <= 2; i++) b.box(d.x - 0.19, y0 + 0.004, d.y + i * 0.075 - 0.018, 0.38, 0.006, 0.036, rgb('#44505e'), MAT.metal);
      break;
    }
    case 'puddle': {
      const y0 = flr(sim, d.x, d.y);
      const r = Math.min(0.46, Math.max(0.24, d.v ?? 0.4));
      b.box(d.x - r * 0.9, y0, d.y - r * 0.65, r * 1.8, 0.005, r * 1.3, [0.06, 0.14, 0.2], MAT.metal, 0.08);
      b.box(d.x - r * 0.6, y0, d.y - r * 0.85, r * 1.2, 0.005, r * 1.7, [0.06, 0.14, 0.2], MAT.metal, 0.08);
      b.box(d.x - r * 0.45, y0 + 0.002, d.y - r * 0.45, r * 0.9, 0.004, r * 0.9, [0.1, 0.22, 0.3], MAT.metal, 0.12);
      break;
    }
    case 'debris': {
      const y0 = flr(sim, d.x, d.y);
      for (let i = 0; i < 5; i++) {
        const q = noise(d.x * 7 + d.y * 3 + i * 5.1);
        const ox = (noise(i + d.x * 3.1) - 0.5) * 0.65;
        const oz = (noise(i * 2 + d.y * 4.3) - 0.5) * 0.65;
        b.box(d.x + ox, y0, d.y + oz, 0.06 + q * 0.1, 0.03 + q * 0.05, 0.05 + q * 0.09, [0.26 + q * 0.12, 0.27 + q * 0.12, 0.3 + q * 0.12], MAT.generic);
      }
      break;
    }
    case 'cable': {
      const y0 = flr(sim, d.x, d.y); const len = v || 2;
      if (f === 'x') b.box(d.x, y0, d.y - 0.025, len, 0.026, 0.05, rgb('#141920'), MAT.metal);
      else b.box(d.x - 0.025, y0, d.y, 0.05, 0.026, len, rgb('#141920'), MAT.metal);
      break;
    }
    case 'stain': {
      const y0 = flr(sim, d.x, d.y);
      const r = Math.min(0.42, Math.max(0.22, d.v ?? 0.35));
      b.box(d.x - r * 0.8, y0, d.y - r * 0.6, r * 1.6, 0.004, r * 1.2, [0.045, 0.036, 0.034], MAT.generic);
      b.box(d.x - r * 0.55, y0, d.y - r * 0.8, r * 1.1, 0.004, r * 1.6, [0.045, 0.036, 0.034], MAT.generic);
      break;
    }
    case 'grate': {
      const y0 = flr(sim, d.x, d.y);
      b.box(d.x - 0.32, y0, d.y - 0.32, 0.64, 0.007, 0.64, rgb('#0b0e12'), MAT.metal);
      for (let i = -2; i <= 2; i++) {
        b.box(d.x - 0.3, y0 + 0.005, d.y + i * 0.12 - 0.015, 0.6, 0.008, 0.03, rgb('#4a5563'), MAT.metal);
        b.box(d.x + i * 0.12 - 0.015, y0 + 0.005, d.y - 0.3, 0.03, 0.008, 0.6, rgb('#4a5563'), MAT.metal);
      }
      break;
    }
    default: break; // steam / spark / drip are dynamic (renderer)
  }
}
function flr(sim: Sim, x: number, y: number) { const c = sim.cells[Math.floor(y)]?.[Math.floor(x)]; return (c ? c.top : 0) + 0.003; }
