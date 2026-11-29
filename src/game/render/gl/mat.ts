// Minimal column-major 4x4 matrix helpers (no dependencies).
export type M4 = Float32Array;
export const ident = (): M4 => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
export function mul(a: M4, b: M4, out: M4 = new Float32Array(16)): M4 {
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return out;
}
export function perspective(fovy: number, aspect: number, near: number, far: number): M4 {
  const f = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
  m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = (2 * far * near) / (near - far);
  return m;
}
export function ortho(l: number, r: number, b: number, t: number, n: number, f: number): M4 {
  const m = new Float32Array(16);
  m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n);
  m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n); m[15] = 1;
  return m;
}
export function lookAt(ex: number, ey: number, ez: number, tx: number, ty: number, tz: number, ux = 0, uy = 1, uz = 0): M4 {
  let zx = ex - tx, zy = ey - ty, zz = ez - tz; let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx; l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  const m = new Float32Array(16);
  m[0] = xx; m[1] = yx; m[2] = zx; m[4] = xy; m[5] = yy; m[6] = zy; m[8] = xz; m[9] = yz; m[10] = zz;
  m[12] = -(xx * ex + xy * ey + xz * ez); m[13] = -(yx * ex + yy * ey + yz * ez); m[14] = -(zx * ex + zy * ey + zz * ez); m[15] = 1;
  return m;
}
export const translate = (x: number, y: number, z: number): M4 => { const m = ident(); m[12] = x; m[13] = y; m[14] = z; return m; };
export const scale = (x: number, y: number, z: number): M4 => { const m = ident(); m[0] = x; m[5] = y; m[10] = z; return m; };
export function rotX(a: number): M4 { const m = ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
export function rotY(a: number): M4 { const m = ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
export function rotZ(a: number): M4 { const m = ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }

/** tiny CPU matrix stack used to pose articulated characters (allocation-free: pooled matrices, in-place ops) */
export class Stack {
  private pool: M4[] = Array.from({ length: 24 }, () => ident());
  private d = 0;
  get m(): M4 { return this.pool[this.d]; }
  push() { this.pool[this.d + 1].set(this.pool[this.d]); this.d++; return this; }
  pop() { this.d--; return this; }
  reset() { this.d = 0; this.pool[0].set(ident()); return this; }
  T(x: number, y: number, z: number) { const m = this.m; m[12] += m[0] * x + m[4] * y + m[8] * z; m[13] += m[1] * x + m[5] * y + m[9] * z; m[14] += m[2] * x + m[6] * y + m[10] * z; return this; }
  S(x: number, y: number, z: number) { const m = this.m; for (let i = 0; i < 4; i++) { m[i] *= x; m[4 + i] *= y; m[8 + i] *= z; } return this; }
  private rot(a0: number, a1: number, ang: number) { // columns a0,a1 rotate by ang
    const m = this.m, c = Math.cos(ang), s = Math.sin(ang);
    for (let i = 0; i < 4; i++) { const u = m[a0 * 4 + i], v = m[a1 * 4 + i]; m[a0 * 4 + i] = u * c + v * s; m[a1 * 4 + i] = -u * s + v * c; }
    return this;
  }
  RX(a: number) { return this.rot(1, 2, a); }
  RY(a: number) { return this.rot(2, 0, a); }
  RZ(a: number) { return this.rot(0, 1, a); }
  apply(t: M4) { const r = mul(this.m, t); this.m.set(r); return this; }
}
