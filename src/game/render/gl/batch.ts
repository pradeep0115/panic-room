// Dynamic triangle batch. Vertex = pos(3) normal(3) colour(3) emissive(1) material(1) = 11 floats.
import type { M4 } from './mat';
export const FLOATS = 11;
export const MAT = {
  generic: 0,
  floor: 1,
  wall: 2,
  metal: 3,
  glow: 4,
  skin: 5,
  cloth: 6,
  billboard: 7,
  shadow: 8,
  wood: 9,
  water: 10,
  portal: 11,
  hazard: 12,
  beam: 13,
  foliage: 14,
  ceramic: 15,
} as const;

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
  /** Vertical cylinder centered at (cx, y0..y0+h, cz) with radii rBot..rTop and smooth normals. */
  cyl(cx: number, y0: number, cz: number, rBot: number, rTop: number, h: number, segs: number, col: [number, number, number], mat = 0, em = 0, caps = true) {
    this.grow(segs * 12 * FLOATS);
    const y1 = y0 + h;
    const slope = (rBot - rTop) / (h || 1);
    const ny = slope / Math.hypot(1, slope);
    const nr = 1 / Math.hypot(1, slope);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      // CCW viewed from outside (+X right, +Z toward viewer: increasing angle goes +X -> +Z -> -X -> -Z which is CW from +Y, so swap a0/a1 for CCW outside!)
      const bx0 = cx + c0 * rBot, bz0 = cz + s0 * rBot;
      const bx1 = cx + c1 * rBot, bz1 = cz + s1 * rBot;
      const tx0 = cx + c0 * rTop, tz0 = cz + s0 * rTop;
      const tx1 = cx + c1 * rTop, tz1 = cz + s1 * rTop;
      const n0x = c0 * nr, n0z = s0 * nr;
      const n1x = c1 * nr, n1z = s1 * nr;
      // tri 1: (b1, b0, t0), tri 2: (b1, t0, t1) -> outward CCW
      this.vert(bx1, y0, bz1, n1x, ny, n1z, col, em, mat);
      this.vert(bx0, y0, bz0, n0x, ny, n0z, col, em, mat);
      this.vert(tx0, y1, tz0, n0x, ny, n0z, col, em, mat);
      this.vert(bx1, y0, bz1, n1x, ny, n1z, col, em, mat);
      this.vert(tx0, y1, tz0, n0x, ny, n0z, col, em, mat);
      this.vert(tx1, y1, tz1, n1x, ny, n1z, col, em, mat);
      if (caps && rTop > 0.001) {
        this.vert(cx, y1, cz, 0, 1, 0, col, em, mat);
        this.vert(tx1, y1, tz1, 0, 1, 0, col, em, mat);
        this.vert(tx0, y1, tz0, 0, 1, 0, col, em, mat);
      }
      if (caps && rBot > 0.001) {
        this.vert(cx, y0, cz, 0, -1, 0, col, em, mat);
        this.vert(bx0, y0, bz0, 0, -1, 0, col, em, mat);
        this.vert(bx1, y0, bz1, 0, -1, 0, col, em, mat);
      }
    }
  }
  /** Cylinder transformed by matrix m (along local Y, centered at origin, height h, radius rBot..rTop). */
  cylM(m: M4, rBot: number, rTop: number, h: number, segs: number, col: [number, number, number], mat = 0, em = 0, caps = true) {
    this.grow(segs * 12 * FLOATS);
    const y0 = -h / 2, y1 = h / 2;
    const slope = (rBot - rTop) / (h || 1);
    const ny = slope / Math.hypot(1, slope);
    const nr = 1 / Math.hypot(1, slope);
    const cTop = xf(m, 0, y1, 0), cBot = xf(m, 0, y0, 0);
    const nUp = xfn(m, [0, 1, 0]), nDn = xfn(m, [0, -1, 0]);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0 = xf(m, c0 * rBot, y0, s0 * rBot), b1 = xf(m, c1 * rBot, y0, s1 * rBot);
      const t0 = xf(m, c0 * rTop, y1, s0 * rTop), t1 = xf(m, c1 * rTop, y1, s1 * rTop);
      const n0 = xfn(m, [c0 * nr, ny, s0 * nr]), n1 = xfn(m, [c1 * nr, ny, s1 * nr]);
      this.vert(b1[0], b1[1], b1[2], n1[0], n1[1], n1[2], col, em, mat);
      this.vert(b0[0], b0[1], b0[2], n0[0], n0[1], n0[2], col, em, mat);
      this.vert(t0[0], t0[1], t0[2], n0[0], n0[1], n0[2], col, em, mat);
      this.vert(b1[0], b1[1], b1[2], n1[0], n1[1], n1[2], col, em, mat);
      this.vert(t0[0], t0[1], t0[2], n0[0], n0[1], n0[2], col, em, mat);
      this.vert(t1[0], t1[1], t1[2], n1[0], n1[1], n1[2], col, em, mat);
      if (caps && rTop > 0.001) {
        this.vert(cTop[0], cTop[1], cTop[2], nUp[0], nUp[1], nUp[2], col, em, mat);
        this.vert(t1[0], t1[1], t1[2], nUp[0], nUp[1], nUp[2], col, em, mat);
        this.vert(t0[0], t0[1], t0[2], nUp[0], nUp[1], nUp[2], col, em, mat);
      }
      if (caps && rBot > 0.001) {
        this.vert(cBot[0], cBot[1], cBot[2], nDn[0], nDn[1], nDn[2], col, em, mat);
        this.vert(b0[0], b0[1], b0[2], nDn[0], nDn[1], nDn[2], col, em, mat);
        this.vert(b1[0], b1[1], b1[2], nDn[0], nDn[1], nDn[2], col, em, mat);
      }
    }
  }
  /** Faceted crystal octahedron transformed by m (radius rx, ry, rz). */
  crystalM(m: M4, rx: number, ry: number, rz: number, col: [number, number, number], mat = MAT.glow, em = 1.0) {
    this.grow(24 * FLOATS);
    const top = xf(m, 0, ry, 0), bot = xf(m, 0, -ry, 0);
    const ring = [xf(m, rx, 0, 0), xf(m, 0, 0, -rz), xf(m, -rx, 0, 0), xf(m, 0, 0, rz)];
    const tri = (a: number[], b: number[], c: number[]) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      this.vert(a[0], a[1], a[2], nx, ny, nz, col, em, mat);
      this.vert(b[0], b[1], b[2], nx, ny, nz, col, em, mat);
      this.vert(c[0], c[1], c[2], nx, ny, nz, col, em, mat);
    };
    for (let i = 0; i < 4; i++) {
      const p0 = ring[i], p1 = ring[(i + 1) & 3];
      tri(p0, p1, top);
      tri(p1, p0, bot);
    }
  }
  /** Flat circular ring on XZ plane (great for portal shockwaves, blade danger rings, landing bursts). */
  ring(cx: number, y: number, cz: number, rIn: number, rOut: number, segs: number, col: [number, number, number], em = 1, mat = MAT.glow) {
    this.grow(segs * 6 * FLOATS);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const i0 = [cx + c0 * rIn, y, cz + s0 * rIn], i1 = [cx + c1 * rIn, y, cz + s1 * rIn];
      const o0 = [cx + c0 * rOut, y, cz + s0 * rOut], o1 = [cx + c1 * rOut, y, cz + s1 * rOut];
      this.quad(o0, i0, i1, o1, [0, 1, 0], col, em, mat);
    }
  }
  /** Smooth UV ellipsoid transformed by matrix m (radii rx, ry, rz) with outward smooth normals. */
  ellipsoidM(m: M4, rx: number, ry: number, rz: number, segs: number, rings: number, col: [number, number, number], mat = 0, em = 0) {
    this.grow(segs * rings * 6 * FLOATS);
    const pt = (lat: number, lon: number) => {
      const cl = Math.cos(lat), sl = Math.sin(lat), co = Math.cos(lon), so = Math.sin(lon);
      const p = xf(m, cl * co * rx, sl * ry, cl * so * rz);
      const n = xfn(m, [cl * co / (rx || 1), sl / (ry || 1), cl * so / (rz || 1)]);
      return { p, n };
    };
    for (let r = 0; r < rings; r++) {
      const la0 = -Math.PI / 2 + (r / rings) * Math.PI;
      const la1 = -Math.PI / 2 + ((r + 1) / rings) * Math.PI;
      for (let s = 0; s < segs; s++) {
        const lo0 = (s / segs) * Math.PI * 2;
        const lo1 = ((s + 1) / segs) * Math.PI * 2;
        const a = pt(la0, lo0), b = pt(la0, lo1), c = pt(la1, lo1), d = pt(la1, lo0);
        // Outward CCW (lon increases +X -> +Z which is CW from +Y, so swap b/a)
        this.vert(b.p[0], b.p[1], b.p[2], b.n[0], b.n[1], b.n[2], col, em, mat);
        this.vert(a.p[0], a.p[1], a.p[2], a.n[0], a.n[1], a.n[2], col, em, mat);
        this.vert(d.p[0], d.p[1], d.p[2], d.n[0], d.n[1], d.n[2], col, em, mat);
        this.vert(b.p[0], b.p[1], b.p[2], b.n[0], b.n[1], b.n[2], col, em, mat);
        this.vert(d.p[0], d.p[1], d.p[2], d.n[0], d.n[1], d.n[2], col, em, mat);
        this.vert(c.p[0], c.p[1], c.p[2], c.n[0], c.n[1], c.n[2], col, em, mat);
      }
    }
  }
  /** Volumetric light cone with smooth outward cone normals (for silky Fresnel edge falloff) and apex->base fade in aEm. */
  lightCone(ax: number, ay: number, az: number, bx: number, by: number, bz: number, rA: number, rB: number, segs: number, col: [number, number, number], intensity = 1) {
    this.grow(segs * 6 * FLOATS);
    // build orthonormal basis perpendicular to cone axis (A -> B)
    let dx = bx - ax, dy = by - ay, dz = bz - az;
    const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    const ux = Math.abs(dy) < 0.9 ? 0 : 1, uy = Math.abs(dy) < 0.9 ? 1 : 0, uz = 0;
    let rx = dy * uz - dz * uy, ry = dz * ux - dx * uz, rz = dx * uy - dy * ux;
    const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const fx = dy * rz - dz * ry, fy = dz * rx - dx * rz, fz = dx * ry - dy * rx;
    const slope = (rB - rA) / L;
    const nLen = Math.hypot(1, slope) || 1;
    const nr = 1 / nLen, na = -slope / nLen;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const d0x = rx * c0 + fx * s0, d0y = ry * c0 + fy * s0, d0z = rz * c0 + fz * s0;
      const d1x = rx * c1 + fx * s1, d1y = ry * c1 + fy * s1, d1z = rz * c1 + fz * s1;
      const n0x = d0x * nr + dx * na, n0y = d0y * nr + dy * na, n0z = d0z * nr + dz * na;
      const n1x = d1x * nr + dx * na, n1y = d1y * nr + dy * na, n1z = d1z * nr + dz * na;
      const pA0 = [ax + d0x * rA, ay + d0y * rA, az + d0z * rA];
      const pA1 = [ax + d1x * rA, ay + d1y * rA, az + d1z * rA];
      const pB0 = [bx + d0x * rB, by + d0y * rB, bz + d0z * rB];
      const pB1 = [bx + d1x * rB, by + d1y * rB, bz + d1z * rB];
      this.vert(pA0[0], pA0[1], pA0[2], n0x, n0y, n0z, col, intensity, MAT.beam);
      this.vert(pB0[0], pB0[1], pB0[2], n0x, n0y, n0z, col, 0, MAT.beam);
      this.vert(pB1[0], pB1[1], pB1[2], n1x, n1y, n1z, col, 0, MAT.beam);
      this.vert(pA0[0], pA0[1], pA0[2], n0x, n0y, n0z, col, intensity, MAT.beam);
      this.vert(pB1[0], pB1[1], pB1[2], n1x, n1y, n1z, col, 0, MAT.beam);
      this.vert(pA1[0], pA1[1], pA1[2], n1x, n1y, n1z, col, intensity, MAT.beam);
    }
  }
}
function xf(m: M4, x: number, y: number, z: number) {
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}
function xfn(m: M4, n: [number, number, number]): [number, number, number] {
  const x = m[0] * n[0] + m[4] * n[1] + m[8] * n[2], y = m[1] * n[0] + m[5] * n[1] + m[9] * n[2], z = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
  const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l];
}
