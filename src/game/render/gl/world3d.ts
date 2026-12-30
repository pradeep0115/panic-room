// High-detail procedural 3D architectural world builder.
// Coordinates: GL x = sim x, GL y = up, GL z = sim y.
import { Batch, MAT, rgb, mulc, mix } from './batch';
import { Stack } from './mat';
import { emitBiomeBlock, emitBiomeTall, type BiomeDef } from './biomes';
import type { Sim, Cell } from '../../engine/sim';
import type { Deco } from '../../levels/types';

export const WALL_H = 1.8;
export const CEIL_H = 2.68;
export const FLOOR_BOT = -0.6;
const noise = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export interface LightDef { x: number; y: number; z: number; r: number; col: [number, number, number]; mode: number; kind: 'lamp' | 'light' | 'exit' | 'misc' }

export interface WorldMesh { batch: Batch; ceil: Batch; lights: LightDef[]; }

const SIGNS: [string, string][] = [['#d4a521', '#14161a'], ['#b82937', '#f5f5f5'], ['#257a94', '#e8f8ff'], ['#438f3a', '#f2fff0'], ['#cfd6e0', '#181c22']];

const topOf = (c: Cell) => (c.closed ? WALL_H : c.kind === 'wall' ? WALL_H : c.top);

export function buildStatic(
  sim: Sim,
  pal: { floor: string; floor2: string; wall: string; accent: string; danger: string },
  biome?: BiomeDef,
): WorldMesh {
  const b = new Batch(220000);
  const ceil = new Batch(36000);
  const lights: LightDef[] = [];
  const W = sim.w, H = sim.h;
  const floorA = biome ? rgb(biome.floorA) : rgb(pal.floor);
  const floorB = biome ? rgb(biome.floorB) : rgb(pal.floor2);
  const wallC = biome ? rgb(biome.wall) : rgb(pal.wall);
  const ceilCol = biome ? rgb(biome.ceil) : mulc(wallC, 0.44);
  const beamCol = biome ? rgb(biome.trim) : mulc(wallC, 0.28);

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = sim.cells[y][x];
    if (c.kind === 'void' || c.st !== 'ok') continue;
    emitCell(b, sim, c, x, y, 0, floorA, floorB, wallC, 0, biome, lights);
    if (!biome?.outdoor) {
      // Single-sided downward-facing ceiling tiles + structural ribs (omitted on outdoor biomes so the midnight sky & moon shine!)
      const cCol = mulc(ceilCol, 0.9 + ((x + y) & 1) * 0.14);
      ceil.quad([x, CEIL_H, y], [x + 1, CEIL_H, y], [x + 1, CEIL_H, y + 1], [x, CEIL_H, y + 1], [0, -1, 0], cCol, 0, biome?.id === 'library' || biome?.id === 'mansion' ? MAT.wood : MAT.wall);
      if (x % 3 === 0) {
        const by = CEIL_H - 0.12;
        ceil.quad([x + 0.36, by, y], [x + 0.64, by, y], [x + 0.64, by, y + 1], [x + 0.36, by, y + 1], [0, -1, 0], beamCol, 0, MAT.metal);
        ceil.quad([x + 0.36, CEIL_H, y], [x + 0.36, by, y], [x + 0.36, by, y + 1], [x + 0.36, CEIL_H, y + 1], [-1, 0, 0], beamCol, 0, MAT.metal);
        ceil.quad([x + 0.64, CEIL_H, y + 1], [x + 0.64, by, y + 1], [x + 0.64, by, y], [x + 0.64, CEIL_H, y], [1, 0, 0], beamCol, 0, MAT.metal);
      }
    }
  }
  // Deep abyss floor so falling reads as plummeting into a dark chasm
  b.box(-40, -9, -40, W + 80, 0.2, H + 80, [0.008, 0.01, 0.016], MAT.generic);

  for (const d of sim.level.deco ?? []) emitDeco(b, ceil, sim, d, lights, pal, biome);

  // Warm atmospheric doorway beacons & threshold sills on every enterable House in the compound!
  for (const h of sim.houses) {
    const col = biome ? rgb(biome.accent) : rgb(pal.accent);
    b.box(h.doorX - 0.88, 0.008, h.doorY - 0.12, 1.76, 0.014, 0.24, rgb('#18202a'), MAT.metal);
    b.box(h.doorX - 0.72, 0.018, h.doorY - 0.04, 1.44, 0.008, 0.08, col, MAT.glow, 0.85);
    // Overhead house-number lantern bar above the 2-tile doorway
    b.box(h.doorX - 0.95, WALL_H - 0.08, h.doorY - 0.16, 1.9, 0.12, 0.32, rgb('#141a22'), MAT.metal);
    b.box(h.doorX - 0.56, WALL_H - 0.095, h.doorY - 0.08, 1.12, 0.035, 0.16, col, MAT.glow, 1.45);
    lights.push({ x: h.doorX, y: WALL_H - 0.2, z: h.doorY, r: 5.4, col: [col[0] * 1.15, col[1] * 1.15, col[2] * 1.15], mode: 1, kind: 'lamp' });
  }
  return { batch: b, ceil, lights };
}

export function emitCell(
  b: Batch, sim: Sim, c: Cell, x: number, y: number, zoff: number,
  floorA: [number, number, number], floorB: [number, number, number], wallC: [number, number, number], shrink = 0,
  biome?: BiomeDef, lights?: LightDef[],
) {
  const par = (x + y) & 1;
  const n = noise(x * 13.7 + y * 7.1);
  const top = topOf(c) + zoff;
  const e = shrink;
  const sx = x + e, sz = y + e, sw = 1 - e * 2;
  const nb = [cellAt(sim, x, y + 1), cellAt(sim, x, y - 1), cellAt(sim, x + 1, y), cellAt(sim, x - 1, y)];
  const hide = (o: Cell | undefined) => (o && o.kind !== 'void' && o.st === 'ok' ? topOf(o) >= topOf(c) : false);
  let skip = 2; // never draw bottom face
  if (hide(nb[0])) skip |= 4; if (hide(nb[1])) skip |= 8; if (hide(nb[2])) skip |= 16; if (hide(nb[3])) skip |= 32;
  if (shrink > 0) skip = 2;
  const baseFloorMat = biome ? biome.floorMat : MAT.floor;

  if (c.ch === 'M') {
    const baseF = mulc(par ? floorA : floorB, 0.9 + n * 0.18);
    b.box(x, FLOOR_BOT, y, 1, -FLOOR_BOT, 1, baseF, baseFloorMat, 0, skip);
    if (biome && lights) emitBiomeTall(b, x, y, n, biome, lights);
    else emitMachine(b, x, y, n, wallC);
    return;
  }
  if (c.ch === 'B') {
    const baseF = mulc(par ? floorA : floorB, 0.9 + n * 0.18);
    b.box(x, FLOOR_BOT, y, 1, -FLOOR_BOT, 1, baseF, baseFloorMat, 0, skip);
    if (biome) emitBiomeBlock(b, x, y, n, biome);
    else emitCrate(b, x, y, n, floorA);
    return;
  }
  if (c.kind === 'wall' || c.closed) {
    let base = mulc(wallC, 1.15 + n * 0.22);
    if (c.closed) base = mulc(rgb('#6b3026'), 1.15);
    const topC = mulc(base, 1.28);
    b.box(sx, FLOOR_BOT, sz, sw, top - FLOOR_BOT, sw, base, MAT.wall, 0, skip, [topC, base, mulc(base, 1.0), mulc(base, 0.86), mulc(base, 0.94), mulc(base, 0.8)]);
    if (shrink === 0) {
      const trim = mulc(base, 0.46);
      const pilaster = mulc(base, 0.56);
      const haz = rgb('#d9b02a');
      const isBay = ((x + y) % 3 === 0);
      const isHaz = c.closed || ((x + y) % 5 === 0);
      // Architectural metal baseboard, recessed dado trim, structural vertical pilasters & selective hazard bands
      if (!(skip & 4)) { // +Z face
        b.box(x, 0, y + 0.985, 1, 0.12, 0.04, trim, MAT.metal);
        b.box(x, WALL_H - 0.09, y + 0.985, 1, 0.09, 0.04, trim, MAT.metal);
        if (isBay) b.box(x + 0.02, 0.12, y + 0.975, 0.14, WALL_H - 0.21, 0.065, pilaster, MAT.metal);
        if (isHaz) b.quad([x, c.closed ? 0.80 : 0.28, y + 1.006], [x + 1, c.closed ? 0.80 : 0.28, y + 1.006], [x + 1, c.closed ? 0.98 : 0.41, y + 1.006], [x, c.closed ? 0.98 : 0.41, y + 1.006], [0, 0, 1], haz, c.closed ? 0.15 : 0, MAT.hazard);
        else b.box(x, 0.72, y + 0.992, 1, 0.045, 0.02, trim, MAT.metal);
      }
      if (!(skip & 8)) { // -Z face
        b.box(x, 0, y - 0.025, 1, 0.12, 0.04, trim, MAT.metal);
        b.box(x, WALL_H - 0.09, y - 0.025, 1, 0.09, 0.04, trim, MAT.metal);
        if (isBay) b.box(x + 0.84, 0.12, y - 0.04, 0.14, WALL_H - 0.21, 0.065, pilaster, MAT.metal);
        if (isHaz && !c.closed) b.quad([x + 1, 0.28, y - 0.006], [x, 0.28, y - 0.006], [x, 0.41, y - 0.006], [x + 1, 0.41, y - 0.006], [0, 0, -1], haz, 0, MAT.hazard);
        else if (!c.closed) b.box(x, 0.72, y - 0.012, 1, 0.045, 0.02, trim, MAT.metal);
      }
      if (!(skip & 16)) { // +X face
        b.box(x + 0.985, 0, y, 0.04, 0.12, 1, trim, MAT.metal);
        b.box(x + 0.985, WALL_H - 0.09, y, 0.04, 0.09, 1, trim, MAT.metal);
        if (isBay) b.box(x + 0.975, 0.12, y + 0.02, 0.065, WALL_H - 0.21, 0.14, pilaster, MAT.metal);
        if (isHaz && !c.closed) b.quad([x + 1.006, 0.28, y + 1], [x + 1.006, 0.28, y], [x + 1.006, 0.41, y], [x + 1.006, 0.41, y + 1], [1, 0, 0], haz, 0, MAT.hazard);
        else if (!c.closed) b.box(x + 0.992, 0.72, y, 0.02, 0.045, 1, trim, MAT.metal);
      }
      if (!(skip & 32)) { // -X face
        b.box(x - 0.025, 0, y, 0.04, 0.12, 1, trim, MAT.metal);
        b.box(x - 0.025, WALL_H - 0.09, y, 0.04, 0.09, 1, trim, MAT.metal);
        if (isBay) b.box(x - 0.04, 0.12, y + 0.84, 0.065, WALL_H - 0.21, 0.14, pilaster, MAT.metal);
        if (isHaz && !c.closed) b.quad([x - 0.006, 0.28, y], [x - 0.006, 0.28, y + 1], [x - 0.006, 0.41, y + 1], [x - 0.006, 0.41, y], [-1, 0, 0], haz, 0, MAT.hazard);
        else if (!c.closed) b.box(x - 0.012, 0.72, y, 0.02, 0.045, 1, trim, MAT.metal);
      }
    }
    return;
  }

  // Floors with biome-authentic materials + baked wall-proximity Ambient Occlusion!
  let base = par ? floorA : floorB;
  let fmat: number = baseFloorMat;
  if (c.ch === 'H' || c.ch === 'D' || c.ch === 'A') { base = rgb('#343f4d'); fmat = MAT.metal; }
  if (c.ch === 'T') base = rgb('#3a2662');
  if (c.ch === 'C') base = par ? rgb('#5a5049') : rgb('#4f463f');
  if (c.ch === 'R') base = par ? rgb('#4b5360') : rgb('#434a57');
  let wallAdj = 0;
  for (const o of nb) if (o && (o.kind === 'wall' || o.closed)) wallAdj++;
  const aoK = 1 - Math.min(0.24, wallAdj * 0.09);
  const col = mulc(base, (0.9 + n * 0.18) * aoK);
  const topC = mulc(col, 1.18);
  b.box(sx, FLOOR_BOT, sz, sw, top - FLOOR_BOT, sw, col, fmat, 0, skip, [topC, col, mulc(col, 0.72), mulc(col, 0.56), mulc(col, 0.64), mulc(col, 0.52)]);
  if (shrink > 0) return;

  const t = top + 0.004;
  if (c.ch === 'H') { // Heavy steel raised platform with diagonal hazard trim & corner bolts
    const haz = rgb('#d9b02a');
    b.box(x, top - 0.035, y, 1, 0.04, 0.075, haz, MAT.hazard);
    b.box(x, top - 0.035, y + 0.925, 1, 0.04, 0.075, haz, MAT.hazard);
    b.box(x, top - 0.035, y, 0.075, 0.04, 1, haz, MAT.hazard);
    b.box(x + 0.925, top - 0.035, y, 0.075, 0.04, 1, haz, MAT.hazard);
    for (const [cx, cz] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]]) {
      b.cyl(x + cx, top, y + cz, 0.03, 0.03, 0.015, 6, rgb('#2a323d'), MAT.metal);
    }
  } else if (c.ch === 'C' || c.ch === 'R') {
    // Structural fractures (fair visual telegraph for collapsing tiles)
    const n1 = noise(x * 31 + y * 17) - 0.5, n2 = noise(x * 13 + y * 29) - 0.5;
    const dk = [0.018, 0.015, 0.015] as [number, number, number];
    crackLine(b, x + 0.5, y + 0.5, x + 0.5 + n1 * 0.92, y + 0.5 + n2 * 0.92, t, dk, 0.015);
    crackLine(b, x + 0.5, y + 0.5, x + 0.5 - n2 * 0.85, y + 0.5 + n1 * 0.72, t, dk, 0.013);
    crackLine(b, x + 0.5, y + 0.5, x + 0.5 - n1 * 0.55, y + 0.5 - n2 * 0.65, t, dk, 0.01);
  } else if (c.ch === 'D') {
    // Blast door floor track with recessed warning studs
    b.box(x + 0.06, t, y + 0.42, 0.88, 0.008, 0.16, rgb('#181d24'), MAT.metal);
    for (let i = -1; i <= 1; i++) b.cyl(x + 0.5 + i * 0.24, t, y + 0.5, 0.045, 0.04, 0.016, 8, rgb('#e0b92c'), MAT.glow, 0.4);
  } else if (c.ch === 'A') {
    b.box(x + 0.12, t, y + 0.12, 0.76, 0.014, 0.76, rgb('#232c38'), MAT.metal);
    b.box(x + 0.18, t + 0.012, y + 0.18, 0.64, 0.006, 0.64, rgb('#d9b02a'), MAT.hazard);
  } else if (c.ch === 'P') {
    // Hydraulic pressure plate with recessed housing + glowing yellow indicator
    b.box(x + 0.14, t, y + 0.14, 0.72, 0.016, 0.72, rgb('#1a2028'), MAT.metal);
    b.box(x + 0.2, t + 0.014, y + 0.2, 0.6, 0.032, 0.6, rgb('#e0b92c'), MAT.metal, 0.18);
    b.box(x + 0.34, t + 0.044, y + 0.34, 0.32, 0.01, 0.32, rgb('#2a2208'), MAT.metal);
    for (const [cx, cz] of [[0.24, 0.24], [0.76, 0.24], [0.24, 0.76], [0.76, 0.76]]) {
      b.box(x + cx - 0.025, t + 0.046, y + cz - 0.025, 0.05, 0.01, 0.05, rgb('#ffae2b'), MAT.glow, 0.85);
    }
  }
}

function cellAt(sim: Sim, x: number, y: number) { return sim.cells[y]?.[x]; }
function crackLine(b: Batch, x0: number, z0: number, x1: number, z1: number, y: number, col: [number, number, number], w = 0.012) {
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1; const nx = (-dz / l) * w, nz = (dx / l) * w;
  b.quad([x0 - nx, y, z0 - nz], [x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz], [x1 - nx, y, z1 - nz], [0, 1, 0], col, 0, MAT.generic);
}

function emitCrate(b: Batch, x: number, y: number, n: number, base: [number, number, number]) {
  const wood = mulc(mix(rgb('#8c6b47'), base, 0.12), 0.88 + n * 0.26);
  const frame = mulc(wood, 0.76);
  const metal = rgb('#242a32');
  // Recessed timber core (PBR wood grain!)
  b.box(x + 0.06, 0.04, y + 0.06, 0.88, 0.92, 0.88, wood, MAT.wood);
  // Corner framing rails
  for (const [cx, cz] of [[0.03, 0.03], [0.85, 0.03], [0.03, 0.85], [0.85, 0.85]]) {
    b.box(x + cx, 0, y + cz, 0.12, 1.0, 0.12, frame, MAT.wood);
    // Steel corner brackets
    b.box(x + cx - 0.008, 0.01, y + cz - 0.008, 0.136, 0.11, 0.136, metal, MAT.metal);
    b.box(x + cx - 0.008, 0.88, y + cz - 0.008, 0.136, 0.12, 0.136, metal, MAT.metal);
  }
  // Top & bottom perimeter frame + iron straps
  b.box(x + 0.03, 0.92, y + 0.03, 0.94, 0.08, 0.94, frame, MAT.wood);
  b.box(x + 0.03, 0.0, y + 0.03, 0.94, 0.07, 0.94, frame, MAT.wood);
  b.box(x + 0.025, 0.45, y + 0.025, 0.95, 0.08, 0.95, metal, MAT.metal);
  b.box(x + 0.36, 1.0, y + 0.36, 0.28, 0.016, 0.28, rgb('#d4a521'), MAT.metal, 0.12);
}

function emitMachine(b: Batch, x: number, y: number, n: number, wallC: [number, number, number]) {
  const kind = (x * 3 + y * 5) % 3;
  const body = mulc(mix(wallC, rgb('#364252'), 0.62), 1.0 + n * 0.26);
  const darkM = mulc(body, 0.55);
  const trim = rgb('#1b222c');

  if (kind === 1) {
    // Glowing cylindrical cryo/coolant tank inside an industrial steel cage!
    b.box(x + 0.05, 0, y + 0.05, 0.9, 0.22, 0.9, darkM, MAT.metal);
    b.box(x + 0.05, 1.54, y + 0.05, 0.9, 0.18, 0.9, darkM, MAT.metal);
    for (const [cx, cz] of [[0.08, 0.08], [0.84, 0.08], [0.08, 0.84], [0.84, 0.84]]) {
      b.box(x + cx, 0.2, y + cz, 0.08, 1.36, 0.08, trim, MAT.metal);
    }
    b.cyl(x + 0.5, 0.22, y + 0.5, 0.34, 0.34, 1.32, 12, rgb('#2de0d0'), MAT.portal, 0.95);
    b.cyl(x + 0.5, 0.82, y + 0.5, 0.36, 0.36, 0.08, 12, trim, MAT.metal);
    b.cyl(x + 0.5, 1.72, y + 0.5, 0.16, 0.14, 0.1, 10, rgb('#5a6878'), MAT.metal);
    return;
  }

  const topY = WALL_H - 0.06 - kind * 0.12;
  b.box(x + 0.04, 0, y + 0.04, 0.92, topY, 0.92, body, MAT.metal, 0, 2);
  // Steel bezel top cap + side rails
  b.box(x + 0.02, topY - 0.02, y + 0.02, 0.96, 0.07, 0.96, trim, MAT.metal);
  b.box(x + 0.02, 0, y + 0.02, 0.96, 0.1, 0.96, trim, MAT.metal);
  const led = [rgb('#4fe0d0'), rgb('#ffb347'), rgb('#ff4a5a')];
  if (kind === 0) {
    // High-density server rack with glowing LED bays + dual exhaust fans on top
    for (let r = 0; r < 5; r++) {
      const ry = 0.2 + r * 0.28;
      b.box(x + 0.1, ry, y + 0.95, 0.8, 0.2, 0.025, rgb('#10151c'), MAT.metal);
      b.box(x + 0.95, ry, y + 0.1, 0.025, 0.2, 0.8, rgb('#10151c'), MAT.metal);
      for (let k = 0; k < 3; k++) {
        const col = led[(r + k + x + y) % 3];
        b.box(x + 0.16 + k * 0.11, ry + 0.07, y + 0.975, 0.05, 0.05, 0.015, col, MAT.glow, 1.3);
        b.box(x + 0.975, ry + 0.07, y + 0.16 + k * 0.11, 0.015, 0.05, 0.05, col, MAT.glow, 1.3);
      }
      // Vent slots
      b.box(x + 0.56, ry + 0.05, y + 0.97, 0.28, 0.09, 0.012, rgb('#222b36'), MAT.metal);
    }
    b.cyl(x + 0.32, topY + 0.05, y + 0.5, 0.16, 0.16, 0.05, 10, rgb('#28323e'), MAT.metal);
    b.cyl(x + 0.68, topY + 0.05, y + 0.5, 0.16, 0.16, 0.05, 10, rgb('#28323e'), MAT.metal);
  } else {
    // Diagnostic console with glowing CRT screen & button bank
    b.box(x + 0.12, 0.82, y + 0.95, 0.76, 0.56, 0.03, rgb('#0c1117'), MAT.metal);
    b.box(x + 0.17, 0.87, y + 0.975, 0.66, 0.46, 0.015, [0.1, 0.85, 0.78], MAT.glow, 1.15);
    b.box(x + 0.95, 0.82, y + 0.12, 0.03, 0.56, 0.76, rgb('#0c1117'), MAT.metal);
    b.box(x + 0.975, 0.87, y + 0.17, 0.015, 0.46, 0.66, [0.1, 0.85, 0.78], MAT.glow, 1.15);
    for (let i = 0; i < 4; i++) {
      b.box(x + 0.18 + i * 0.18, 0.58, y + 0.96, 0.08, 0.07, 0.03, led[(i + x) % 3], MAT.glow, 1.0);
    }
  }
}

// ---------------------------------------------------------------- decorations
function emitDeco(b: Batch, ceil: Batch, sim: Sim, d: Deco, lights: LightDef[], pal: { accent: string; danger: string }, biome?: BiomeDef) {
  const v = d.v ?? 0;
  const f = d.f ?? 'y';
  const wx = Math.floor(d.x), wy = Math.floor(d.y);
  const onFace = (u: number, h: number, w: number, hh: number, depth: number, col: [number, number, number], mat: number, em = 0) => {
    if (f === 'y') b.box(wx + u - w / 2, h - hh / 2, wy + 1, w, hh, depth, col, mat, em);
    else b.box(wx + 1, h - hh / 2, wy + u - w / 2, depth, hh, w, col, mat, em);
  };
  switch (d.k) {
    case 'sign': {
      const [bg, fg] = SIGNS[v % SIGNS.length];
      onFace(0.5, 1.05, 0.66, 0.42, 0.025, rgb('#14181f'), MAT.metal);
      onFace(0.5, 1.05, 0.60, 0.36, 0.036, rgb(bg), MAT.metal, 0.12);
      onFace(0.5, 1.08, 0.42, 0.065, 0.044, rgb(fg), MAT.glow, 0.25);
      onFace(0.5, 0.96, 0.28, 0.045, 0.044, rgb(fg), MAT.glow, 0.25);
      break;
    }
    case 'vent': {
      const cy = v === 2 ? 0.55 : 1.02;
      onFace(0.5, cy, 0.60, 0.60, 0.03, rgb('#2a3440'), MAT.metal);
      onFace(0.5, cy, 0.52, 0.52, 0.038, rgb('#0b0f14'), MAT.generic);
      for (let i = 0; i < 5; i++) onFace(0.5, cy - 0.19 + i * 0.095, 0.48, 0.034, 0.056, rgb('#485566'), MAT.metal);
      break;
    }
    case 'pipe': {
      // Real 8-sided cylindrical pipe with bolted collar flanges!
      const hv = d.v != null && d.v > 2 ? d.v / 10 : 1.32;
      const pipeCol = rgb('#627080');
      const collarCol = rgb('#2b333e');
      const st = new Stack();
      if (f === 'y') {
        st.T(wx + 0.5, hv, wy + 1.07).RZ(Math.PI / 2);
        b.cylM(st.m, 0.052, 0.052, 1.0, 8, pipeCol, MAT.metal, 0, false);
        for (const o of [-0.34, 0.34]) { st.push().T(0, o, 0); b.cylM(st.m, 0.072, 0.072, 0.07, 8, collarCol, MAT.metal); st.pop(); }
      } else {
        st.T(wx + 1.07, hv, wy + 0.5).RX(Math.PI / 2);
        b.cylM(st.m, 0.052, 0.052, 1.0, 8, pipeCol, MAT.metal, 0, false);
        for (const o of [-0.34, 0.34]) { st.push().T(0, o, 0); b.cylM(st.m, 0.072, 0.072, 0.07, 8, collarCol, MAT.metal); st.pop(); }
      }
      break;
    }
    case 'monitor': {
      onFace(0.5, 1.05, 0.66, 0.48, 0.06, rgb('#151c24'), MAT.metal);
      onFace(0.5, 1.05, 0.54, 0.36, 0.072, [0.1, 0.8 + (v % 2) * 0.25, 0.85], MAT.glow, 1.2);
      break;
    }
    case 'locker': {
      onFace(0.5, 0.78, 0.76, 1.56, 0.14, rgb('#395162'), MAT.metal);
      onFace(0.5, 0.78, 0.025, 1.52, 0.15, rgb('#121a22'), MAT.metal);
      for (const sd of [0.31, 0.69]) {
        for (let k = 0; k < 3; k++) onFace(sd, 1.32 - k * 0.08, 0.24, 0.03, 0.155, rgb('#141d26'), MAT.metal);
        onFace(sd + 0.09, 0.8, 0.04, 0.13, 0.165, rgb('#cfd8e3'), MAT.metal);
      }
      break;
    }
    case 'door': {
      onFace(0.5, 0.86, 0.78, 1.72, 0.06, rgb('#181f27'), MAT.metal);
      onFace(0.5, 0.84, 0.64, 1.62, 0.075, rgb('#2c3642'), MAT.metal);
      onFace(0.5, 1.74, 0.84, 0.09, 0.085, rgb('#d9b02a'), MAT.hazard);
      onFace(0.36, 1.18, 0.16, 0.28, 0.085, [0.12, 0.5, 0.55], MAT.glow, 0.6);
      onFace(0.64, 1.18, 0.16, 0.28, 0.085, [0.12, 0.5, 0.55], MAT.glow, 0.6);
      break;
    }
    case 'panel': {
      onFace(0.5, 0.96, 0.68, 0.64, 0.065, rgb('#2c3540'), MAT.metal);
      onFace(0.5, 0.96, 0.58, 0.54, 0.072, rgb('#121820'), MAT.metal);
      for (let i = 0; i < 3; i++) onFace(0.28 + i * 0.22, 1.1, 0.075, 0.075, 0.085, [rgb('#4fe0d0'), rgb('#ffb347'), rgb('#ff4a5a')][i], MAT.glow, 1.4);
      break;
    }
    case 'lamp': {
      // Rounded emergency beacon cage
      onFace(0.5, 1.44, 0.22, 0.22, 0.05, rgb('#1a2028'), MAT.metal);
      onFace(0.5, 1.44, 0.13, 0.13, 0.11, rgb('#ff4858'), MAT.glow, 1.9);
      const lx = f === 'y' ? wx + 0.5 : wx + 1.18, lz = f === 'y' ? wy + 1.18 : wy + 0.5;
      lights.push({ x: lx, y: 1.42, z: lz, r: 4.6, col: [1.55, 0.26, 0.3], mode: 3, kind: 'lamp' });
      break;
    }
    case 'light': {
      if (biome?.outdoor) break;
      const lx = Number.isInteger(d.x) ? d.x + 0.5 : d.x;
      const lz = Number.isInteger(d.y) ? d.y + 0.5 : d.y;
      const bc = biome ? biome.lightCol : [0.95, 1.12, 1.3] as [number, number, number];
      const lc = v === 3 ? rgb('#ff5060') : v === 4 ? rgb('#ffcf86') : ([Math.min(1, bc[0]), Math.min(1, bc[1]), Math.min(1, bc[2])] as [number, number, number]);
      // Recessed downward-facing ceiling light housing (auto-culled from top-down Iso/Visitor)
      const fy = CEIL_H - 0.025;
      ceil.quad([lx - 0.34, fy + 0.014, lz - 0.22], [lx + 0.34, fy + 0.014, lz - 0.22], [lx + 0.34, fy + 0.014, lz + 0.22], [lx - 0.34, fy + 0.014, lz + 0.22], [0, -1, 0], rgb('#182029'), 0, MAT.metal);
      ceil.quad([lx - 0.26, fy, lz - 0.14], [lx + 0.26, fy, lz - 0.14], [lx + 0.26, fy, lz + 0.14], [lx - 0.26, fy, lz + 0.14], [0, -1, 0], lc, 1.85, MAT.glow);
      lights.push({ x: lx, y: 2.38, z: lz, r: 6.4, col: v === 3 ? [1.65, 0.3, 0.34] : v === 4 ? [1.55, 1.0, 0.52] : bc, mode: v === 4 ? 1 : v === 0 ? (Math.floor(lx + lz) % 3 === 0 ? 1 : 0) : v, kind: 'light' });
      break;
    }
    case 'stripe': {
      const len = v || 1; const ax = f === 'x' ? 'x' : 'y';
      const y0 = flr(sim, d.x, d.y);
      const haz = rgb('#d9b02a');
      if (ax === 'x') b.box(d.x, y0, d.y - 0.08, len, 0.006, 0.16, haz, MAT.hazard);
      else b.box(d.x - 0.08, y0, d.y, 0.16, 0.006, len, haz, MAT.hazard);
      break;
    }
    case 'arrow': {
      const y0 = flr(sim, d.x, d.y) + 0.005;
      const dir = (d.v ?? 1) < 0 ? -1 : 1;
      const col = rgb(pal.accent);
      const ax = f === 'y' ? 'y' : 'x';
      const upQuad = (p0: number[], p1: number[], p2: number[], p3: number[]) => {
        const crossY = (p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2]);
        if (crossY >= 0) b.quad(p0, p1, p2, p3, [0, 1, 0], col, 1.15, MAT.glow);
        else b.quad(p0, p3, p2, p1, [0, 1, 0], col, 1.15, MAT.glow);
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
      b.cyl(d.x, y0 - 0.002, d.y, 0.26, 0.26, 0.009, 10, rgb('#0b0e13'), MAT.metal);
      for (let i = -2; i <= 2; i++) b.box(d.x - 0.2, y0 + 0.005, d.y + i * 0.078 - 0.016, 0.4, 0.006, 0.032, rgb('#4c5968'), MAT.metal);
      break;
    }
    case 'puddle': {
      // Organic glistening multi-lobe reflective puddle (MAT.water) flush with concrete floor
      const y0 = flr(sim, d.x, d.y);
      const r = Math.min(0.46, Math.max(0.24, d.v ?? 0.38));
      const water: [number, number, number] = [0.05, 0.11, 0.15];
      b.cyl(d.x, y0 - 0.002, d.y, r * 0.92, r * 0.92, 0.003, 20, water, MAT.water);
      b.cyl(d.x + r * 0.42, y0 - 0.002, d.y - r * 0.18, r * 0.58, r * 0.58, 0.003, 16, water, MAT.water);
      b.cyl(d.x - r * 0.34, y0 - 0.002, d.y + r * 0.24, r * 0.46, r * 0.46, 0.003, 14, water, MAT.water);
      b.cyl(d.x + r * 0.12, y0 - 0.002, d.y + r * 0.38, r * 0.36, r * 0.36, 0.003, 12, water, MAT.water);
      break;
    }
    case 'debris': {
      const y0 = flr(sim, d.x, d.y);
      for (let i = 0; i < 6; i++) {
        const q = noise(d.x * 7 + d.y * 3 + i * 5.1);
        const ox = (noise(i + d.x * 3.1) - 0.5) * 0.65;
        const oz = (noise(i * 2 + d.y * 4.3) - 0.5) * 0.65;
        b.box(d.x + ox, y0, d.y + oz, 0.055 + q * 0.09, 0.028 + q * 0.045, 0.05 + q * 0.085, [0.28 + q * 0.14, 0.29 + q * 0.14, 0.32 + q * 0.14], MAT.wall);
      }
      break;
    }
    case 'cable': {
      const y0 = flr(sim, d.x, d.y); const len = v || 2;
      const st = new Stack();
      if (f === 'x') { st.T(d.x + len / 2, y0 + 0.018, d.y).RZ(Math.PI / 2); b.cylM(st.m, 0.02, 0.02, len, 6, rgb('#181f28'), MAT.metal); }
      else { st.T(d.x, y0 + 0.018, d.y + len / 2).RX(Math.PI / 2); b.cylM(st.m, 0.02, 0.02, len, 6, rgb('#181f28'), MAT.metal); }
      break;
    }
    case 'stain': {
      // Dark glossy industrial oil-slick with organic multi-lobe silhouette
      const y0 = flr(sim, d.x, d.y);
      const r = Math.min(0.42, Math.max(0.22, d.v ?? 0.34));
      const oil: [number, number, number] = [0.035, 0.038, 0.048];
      b.cyl(d.x, y0 - 0.001, d.y, r * 0.94, r * 0.94, 0.004, 18, oil, MAT.water);
      b.cyl(d.x - r * 0.32, y0 - 0.001, d.y + r * 0.18, r * 0.58, r * 0.58, 0.004, 14, oil, MAT.water);
      b.cyl(d.x + r * 0.28, y0 - 0.001, d.y - r * 0.24, r * 0.42, r * 0.42, 0.004, 12, oil, MAT.water);
      break;
    }
    case 'grate': {
      const y0 = flr(sim, d.x, d.y);
      b.box(d.x - 0.34, y0, d.y - 0.34, 0.68, 0.008, 0.68, rgb('#090c10'), MAT.metal);
      for (let i = -2; i <= 2; i++) {
        b.box(d.x - 0.31, y0 + 0.005, d.y + i * 0.125 - 0.016, 0.62, 0.008, 0.032, rgb('#4d5a6a'), MAT.metal);
        b.box(d.x + i * 0.125 - 0.016, y0 + 0.005, d.y - 0.31, 0.032, 0.008, 0.62, rgb('#4d5a6a'), MAT.metal);
      }
      break;
    }
    default: break;
  }
}

function flr(sim: Sim, x: number, y: number) { const c = sim.cells[Math.floor(y)]?.[Math.floor(x)]; return (c ? c.top : 0) + 0.003; }
