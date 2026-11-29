// Dynamic triangle batch. Vertex = pos(3) normal(3) colour(3) emissive(1) material(1) = 11 floats.
import type { M4 } from './mat';
export const FLOATS = 11;
export const MAT = { generic: 0, floor: 1, wall: 2, metal: 3, glow: 4, skin: 5, cloth: 6 } as const;

const hex = new Map<string, [number, number, number]>();
export function rgb(c: string): [number, number, number] {
  let v = hex.get(c);
  if (v) return v;
  let h = c.replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h.slice(0, 6), 16);
  v = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  hex.set(c, v);
  return v;
}
export const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mulc = (a: [number, number, number], k: number): [number, number, number] => [a[0] * k, a[1] * k, a[2] * k];

// unit cube faces: normal + 4 corners (ccw seen from outside), centred on origin, size 1
const FACES: { n: [number, number, number]; v: [number, number, number][] }[] = [
  { n: [0, 1, 0], v: [[-.5, .5, -.5], [-.5, .5, .5], [.5, .5, .5], [.5, .5, -.5]] },
  { n: [0, -1, 0], v: [[-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5], [-.5, -.5, .5]] },
  { n: [0, 0, 1], v: [[-.5, -.5, .5], [.5, -.5, .5], [.5, .5, .5], [-.5, .5, .5]] },
  { n: [0, 0, -1], v: [[.5, -.5, -.5], [-.5, -.5, -.5], [-.5, .5, -.5], [.5, .5, -.5]] },
  { n: [1, 0, 0], v: [[.5, -.5, .5], [.5, -.5, -.5], [.5, .5, -.5], [.5, .5, .5]] },
  { n: [-1, 0, 0], v: [[-.5, -.5, -.5], [-.5, -.5, .5], [-.5, .5, .5], [-.5, .5, -.5]] },
];

export class Batch {
  data: Float32Array;
  n = 0; // floats used
  constructor(cap = 60000) { this.data = new Float32Array(cap * FLOATS); }
  clear() { this.n = 0; }
  get verts() { return this.n / FLOATS; }
  private grow(need: number) {
    if (this.n + need <= this.data.length) return;
    const d = new Float32Array(Math.max(this.data.length * 2, this.n + need));
    d.set(this.data.subarray(0, this.n)); this.data = d;
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: [number, number, number], em: number, mat: number) {
    const d = this.data, i = this.n;
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = nx; d[i + 4] = ny; d[i + 5] = nz;
    d[i + 6] = c[0]; d[i + 7] = c[1]; d[i + 8] = c[2]; d[i + 9] = em; d[i + 10] = mat;
    this.n += FLOATS;
  }
  quad(a: number[], b: number[], c: number[], d: number[], nrm: [number, number, number], col: [number, number, number], em = 0, mat = 0) {
    this.grow(6 * FLOATS);
    for (const p of [a, b, c, a, c, d]) this.vert(p[0], p[1], p[2], nrm[0], nrm[1], nrm[2], col, em, mat);
  }
  /** axis-aligned box from min corner (x,y,z) with size (w,h,d). Y is up. faceMask skips faces (bit per FACES index). */
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: [number, number, number], mat = 0, em = 0, skip = 0, tint?: [number, number, number][]) {
    this.grow(36 * FLOATS);
    const cx = x + w / 2, cy = y + h / 2, cz = z + d / 2;
    for (let f = 0; f < 6; f++) {
      if (skip & (1 << f)) continue;
      const F = FACES[f]; const c = tint ? tint[f] : col;
      const v = F.v.map((p) => [cx + p[0] * w, cy + p[1] * h, cz + p[2] * d]);
      this.quad(v[0], v[1], v[2], v[3], F.n, c, em, mat);
    }
  }
  /** unit box transformed by matrix m (centre at origin, scaled by w,h,d) — for articulated parts */
  boxM(m: M4, w: number, h: number, d: number, col: [number, number, number], mat = 0, em = 0) {
    this.grow(36 * FLOATS);
    for (let f = 0; f < 6; f++) {
      const F = FACES[f];
      const t = F.v.map((p) => xf(m, p[0] * w, p[1] * h, p[2] * d));
      const nn = xfn(m, F.n);
      this.quad(t[0], t[1], t[2], t[3], nn, col, em, mat);
    }
  }
  /** soft contact shadow: flat quad multiplied into the scene (material 8) */
  shade(x: number, y: number, z: number, r: number, dark: number) {
    this.grow(6 * FLOATS);
    const c: [number, number, number] = [1 - dark, 1 - dark, 1 - dark];
    const q: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (const [sx, sz] of q) this.vert(x + sx * r, y, z + sz * r, sx, sz, 0, c, 1, 8);
  }
  /** camera-facing quad (for particles/glows) given right/up vectors */
  billboard(x: number, y: number, z: number, s: number, rx: number, ry: number, rz: number, ux: number, uy: number, uz: number, col: [number, number, number], em = 1) {
    this.grow(6 * FLOATS);
    const P = (sx: number, sy: number) => [x + (rx * sx + ux * sy) * s, y + (ry * sx + uy * sy) * s, z + (rz * sx + uz * sy) * s];
    const q: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (const [sx, sy] of q) { const v = P(sx, sy); this.vert(v[0], v[1], v[2], sx, sy, 0, col, em, 7); }
  }
}
function xf(m: M4, x: number, y: number, z: number) {
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}
function xfn(m: M4, n: [number, number, number]): [number, number, number] {
  const x = m[0] * n[0] + m[4] * n[1] + m[8] * n[2], y = m[1] * n[0] + m[5] * n[1] + m[9] * n[2], z = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
  const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l];
}
