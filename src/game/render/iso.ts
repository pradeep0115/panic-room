// Isometric Canvas renderer for the PANIC ROOM MVP.
//
// NOTE: This is a procedural 2.5D projection (boxes + sprites drawn with Canvas 2D),
// not Three.js. Three.js / React Three Fiber / Rapier could not be installed in the build
// sandbox (no registry access). The simulation in ../engine/sim.ts is renderer-agnostic, so a
// Three.js renderer can replace this file without touching gameplay. All art here is
// procedural and original (see docs/ASSET_CREDITS.md).
import { RAISED_H, WALL_H, supportTop, type Sim, type Cell } from '../engine/sim';
import type { Deco, WorldDef } from '../levels/types';
import type { Settings } from '../../systems/save/save';

export interface Focus { x: number; y: number; until: number }
export interface DrawArgs {
  ghost?: { x: number; y: number; z: number; face: number; speed: number } | null;
  sim: Sim;
  world: WorldDef;
  settings: Settings;
  focus: Focus | null;
  skin: { body: string; accent: string };
  now: number; // seconds
  dt: number;
  showHintArrows?: boolean;
}

import { shade, noise, rr } from './util';
import { drawBackdrop, drawCrate, drawEmitter, drawFloorDeco, drawLight, drawMachine, drawWallDeco, drawWallDetail, drawSkirt, drawFloorDetail, floorDecoCell, type Gfx } from './props';

export class IsoRenderer {
  private ctx: CanvasRenderingContext2D;
  private cssW = 1;
  private cssH = 1;
  private cam = { x: 0, y: 0, init: false };
  private fogSprite: HTMLCanvasElement;
  private glowSprite: HTMLCanvasElement;
  private tw = 64;
  private th = 32;
  private zh = 36;
  private ox = 0;
  private oy = 0;
  private shakeX = 0;
  private shakeY = 0;
  private g!: Gfx;
  private decoLevel = '';
  private wallDeco = new Map<string, Deco[]>();
  private floorDecos = new Map<string, Deco[]>();
  private fade = new Map<number, number>();
  private emitters: Deco[] = [];
  private lights: Deco[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.fogSprite = makeBlob(256, 'rgba(160,190,210,0.55)', 'rgba(160,190,210,0)');
    this.glowSprite = makeBlob(128, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0)');
    const self = this;
    this.g = {
      ctx: this.ctx,
      get tw() { return self.tw; }, get th() { return self.th; }, get zh() { return self.zh; },
      P: (x, y, z) => self.P(x, y, z),
      box: (x, y, z0, z1, t, l, r, e, w, h) => self.box(x, y, z0, z1, t, l, r, e, w, h),
      tint: (sp, col) => self.tint(sp, col),
      glow: this.glowSprite, fog: this.fogSprite,
    };
  }

  /** Opacity for a tall block that stands between the camera and the player (smoothly fades out). */
  private occl(a: DrawArgs, x: number, y: number, reach: number, minA: number): number {
    const p = a.sim.player;
    const dd = x + y + 1 - (p.x + p.y); // how far in front of the player (diagonal depth)
    const dx = x - y - (p.x - p.y); // screen-x offset in tiles
    const target = dd > 0.2 && dd < reach && Math.abs(dx) < 1.4 ? minA : 1;
    const k = y * 1000 + x;
    const cur = this.fade.get(k) ?? 1;
    const next = cur + (target - cur) * Math.min(1, a.dt * 9 + (a.dt === 0 ? 1 : 0));
    this.fade.set(k, next);
    return next;
  }

  /** Index a level's set-dressing by tile once per level. */
  private indexDeco(a: DrawArgs) {
    const lvl = a.sim.level;
    if (this.decoLevel === lvl.id) return;
    this.decoLevel = lvl.id;
    this.fade.clear(); this.wallDeco.clear(); this.floorDecos.clear(); this.emitters = []; this.lights = [];
    const push = (m: Map<string, Deco[]>, k: string, d: Deco) => { const l = m.get(k); if (l) l.push(d); else m.set(k, [d]); };
    for (const d of lvl.deco ?? []) {
      if (d.k === 'steam' || d.k === 'spark' || d.k === 'drip') this.emitters.push(d);
      else if (d.k === 'light') this.lights.push(d);
      else if (['sign', 'vent', 'pipe', 'monitor', 'locker', 'door', 'panel', 'lamp'].includes(d.k)) push(this.wallDeco, `${Math.floor(d.x)},${Math.floor(d.y)}`, d);
      else { const [cx, cy] = floorDecoCell(d); push(this.floorDecos, `${cx},${cy}`, d); }
    }
  }

  resize(cssW: number, cssH: number, dpr: number, res: number) {
    this.cssW = Math.max(1, cssW);
    this.cssH = Math.max(1, cssH);
    const k = Math.min(dpr, 2) * res;
    this.canvas.width = Math.max(1, Math.round(this.cssW * k));
    this.canvas.height = Math.max(1, Math.round(this.cssH * k));
    this.canvas.style.width = this.cssW + 'px';
    this.canvas.style.height = this.cssH + 'px';
    this.ctx.setTransform(k, 0, 0, k, 0, 0);
  }

  snapCamera() { this.cam.init = false; }

  // world -> screen
  private P(x: number, y: number, z: number): [number, number] {
    return [this.ox + (x - y) * this.tw * 0.5, this.oy + (x + y) * this.th * 0.5 - z * this.zh];
  }

  draw(a: DrawArgs) {
    const { sim, settings: S } = a;
    const ctx = this.ctx;
    const W = this.cssW, H = this.cssH;
    const pal = a.world.palette;
    const p = sim.player;

    // ---- camera
    this.tw = Math.max(46, Math.min(96, W / 8.2));
    this.th = this.tw / 2;
    this.zh = this.tw * 0.56;
    let tx = p.x, ty = p.y;
    if (a.focus && a.now < a.focus.until) { tx = a.focus.x; ty = a.focus.y; }
    const minX = Math.min(sim.w / 2, 5), maxX = Math.max(sim.w / 2, sim.w - 5);
    const minY = Math.min(sim.h / 2, 4), maxY = Math.max(sim.h / 2, sim.h - 4);
    tx = Math.max(minX, Math.min(maxX, tx));
    ty = Math.max(minY, Math.min(maxY, ty));
    if (!this.cam.init) { this.cam.x = tx; this.cam.y = ty; this.cam.init = true; }
    const k = 1 - Math.exp(-a.dt * 5.5 * S.camSens * (a.focus && a.now < a.focus.until ? 0.55 : 1));
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;

    const shakeAmt = sim.shake * (S.reducedShake ? 0.15 : 1) * 7;
    this.shakeX = shakeAmt ? (Math.random() - 0.5) * shakeAmt : 0;
    this.shakeY = shakeAmt ? (Math.random() - 0.5) * shakeAmt : 0;
    this.ox = W / 2 - (this.cam.x - this.cam.y) * this.tw * 0.5 + this.shakeX;
    this.oy = H * 0.52 - (this.cam.x + this.cam.y) * this.th * 0.5 + this.shakeY;

    // ---- background
    const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
    bg.addColorStop(0, shade(pal.fog, 1.9));
    bg.addColorStop(1, shade(pal.fog, 0.5));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    this.indexDeco(a);
    drawBackdrop(this.g, W, H, this.ox, this.oy, a.now, pal.fog, S.effects);

    // ---- build entity buckets by diagonal
    const buckets = new Map<number, { k: number; fn: () => void }[]>();
    const add = (x: number, y: number, fn: () => void) => {
      const d = Math.max(0, Math.min(sim.w + sim.h, Math.floor(x) + Math.floor(y)));
      let b = buckets.get(d);
      if (!b) { b = []; buckets.set(d, b); }
      b.push({ k: x + y, fn });
    };
    this.collectEntities(a, add);

    // ---- diagonal sweep
    const hw = this.tw / 2;
    for (let d = 0; d <= sim.w + sim.h - 2; d++) {
      for (let x = Math.max(0, d - (sim.h - 1)); x <= Math.min(sim.w - 1, d); x++) {
        const y = d - x;
        const sx = this.ox + (x - y) * hw;
        const sy = this.oy + (x + y) * this.th * 0.5;
        if (sx < -this.tw * 2 || sx > W + this.tw * 2 || sy < -this.zh * 3 || sy > H + this.zh * 3) continue;
        this.drawCell(a, sim.cells[y][x], x, y);
      }
      const b = buckets.get(d);
      if (b) { b.sort((m, n) => m.k - n.k); for (const e of b) e.fn(); }
    }

    // ---- overlays
    this.drawOverlays(a);
  }

  // ---------------------------------------------------------------- cells
  private poly(pts: [number, number][], fill: string, stroke?: string) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
  }

  private box(x: number, y: number, z0: number, z1: number, top: string, left: string, right: string, edge?: string, w = 1, h = 1) {
    const A = this.P(x, y, z1), B = this.P(x + w, y, z1), C = this.P(x + w, y + h, z1), D = this.P(x, y + h, z1);
    const Dl = this.P(x, y + h, z0), Cl = this.P(x + w, y + h, z0), Bl = this.P(x + w, y, z0);
    this.poly([D, C, Cl, Dl], left, edge); // y = y+h face
    this.poly([B, C, Cl, Bl], right, edge); // x = x+w face
    this.poly([A, B, C, D], top, edge);
  }

  private drawCell(a: DrawArgs, c: Cell, x: number, y: number) {
    const sim = a.sim;
    const pal = a.world.palette;
    const ctx = this.ctx;
    if (c.kind === 'void') return;
    const par = (x + y) & 1;
    let zoff = 0;
    let alpha = 1;
    if (c.ch === 'M' || c.kind === 'wall') alpha = this.occl(a, x, y, 4.3, 0.28);
    else if (c.ch === 'B') alpha = this.occl(a, x, y, 2.3, 0.55);
    if (c.st === 'shake') zoff = (Math.random() - 0.5) * 0.07;
    if (c.st === 'fall') { zoff = -c.t * c.t * 14; alpha = Math.max(0, 1 - c.t * 1.3); }
    if (c.st === 'gone') return;
    if (alpha < 1) ctx.globalAlpha = alpha;

    if (c.ch === 'M') { drawMachine(this.g, x, y, a.now); ctx.globalAlpha = 1; return; }
    if (c.ch === 'B') {
      const sN = sim.cells[y + 1]?.[x], eN = sim.cells[y]?.[x + 1];
      drawSkirt(this.g, x, y, -0.5, !sN || sN.kind === 'void', !eN || eN.kind === 'void');
      drawCrate(this.g, x, y, a.now); ctx.globalAlpha = 1; return;
    }
    if (c.kind === 'wall') {
      const base = pal.wall;
      this.box(x, y, -0.7, WALL_H, shade(base, 1.35), shade(base, 0.95), shade(base, 0.72), 'rgba(0,0,0,0.35)');
      drawWallDetail(this.g, x, y, a.now);
      // hazard stripe band + emergency lamp
      const top = WALL_H;
      const wd = this.wallDeco.get(`${x},${y}`);
      const bandA = this.P(x, y + 1, 0.35), bandB = this.P(x + 1, y + 1, 0.35), bandC = this.P(x + 1, y + 1, 0.55), bandD = this.P(x, y + 1, 0.55);
      this.poly([bandA, bandB, bandC, bandD], (x + y) & 1 ? '#c9a227' : '#2a2a2a');
      if (!wd && (x * 7 + y * 3) % 11 === 0) {
        const [lx, ly] = this.P(x + 0.5, y + 1, top - 0.45);
        const fl = a.sim.panic.active ? 1 : 0.55 + 0.45 * noise(Math.floor(a.now * 6) + x);
        ctx.fillStyle = shade(pal.danger, 0.9, 0.9 * fl);
        ctx.beginPath(); ctx.arc(lx, ly, this.tw * 0.045, 0, Math.PI * 2); ctx.fill();
        if (a.settings.effects >= 1) { ctx.globalAlpha = 0.35 * fl; ctx.drawImage(this.tint(this.glowSprite, pal.danger), lx - this.tw * 0.5, ly - this.tw * 0.5, this.tw, this.tw); ctx.globalAlpha = alpha; }
      } else if (!wd && (x * 5 + y) % 13 === 0) {
        // security camera that slowly pans
        const [cx, cy] = this.P(x + 0.5, y + 1.0, top - 0.5);
        const sway = Math.sin(a.now * 0.8 + x) * this.tw * 0.04;
        ctx.fillStyle = '#10151c';
        rr(ctx, cx - this.tw * 0.09 + sway, cy - this.tw * 0.04, this.tw * 0.18, this.tw * 0.08, 2); ctx.fill();
        ctx.fillStyle = Math.floor(a.now * 2) % 2 ? '#ff3b4a' : '#4a1016';
        ctx.beginPath(); ctx.arc(cx + sway + this.tw * 0.05, cy, this.tw * 0.014, 0, Math.PI * 2); ctx.fill();
      }
      if (wd) for (const d of wd) drawWallDeco(this.g, d, a.now, sim.panic.active);
      ctx.globalAlpha = 1;
      return;
    }

    const topH = c.closed ? WALL_H : c.top;
    const z = topH + zoff;
    let base = par ? pal.floor : pal.floor2;
    if (c.ch === 'H' || c.ch === 'D' || c.ch === 'A') base = '#5b6574';
    if (c.ch === 'T') base = '#3a2d5c';
    if (c.ch === 'C') base = par ? '#57514c' : '#4e4843';
    if (c.ch === 'R') base = par ? '#4f5560' : '#474d58';
    if (c.closed) base = '#6b3a2a';
    const edge = 'rgba(0,0,0,0.28)';
    if (c.st === 'ok') {
      const sN = sim.cells[y + 1]?.[x], eN = sim.cells[y]?.[x + 1];
      const gone = (q: Cell | undefined) => !q || q.kind === 'void' || q.st === 'gone';
      if (gone(sN) || gone(eN)) drawSkirt(this.g, x, y, -0.5, gone(sN), gone(eN));
    }
    this.box(x, y, -0.5, z, shade(base, 1.0), shade(base, 0.68), shade(base, 0.5), edge);

    // surface detail
    const A = this.P(x, y, z), B = this.P(x + 1, y, z), C2 = this.P(x + 1, y + 1, z), D = this.P(x, y + 1, z);
    if (c.ch === 'T') {
      // glitch floor: animated stripes (also a visible clue for the reverse-control prank)
      ctx.save();
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(C2[0], C2[1]); ctx.lineTo(D[0], D[1]); ctx.closePath(); ctx.clip();
      for (let i = 0; i < 6; i++) {
        const t = ((a.now * 0.9 + i / 6) % 1);
        const [px, py] = this.P(x + t, y, z);
        const [qx, qy] = this.P(x + t, y + 1, z);
        ctx.strokeStyle = i % 2 ? 'rgba(255,80,220,0.55)' : 'rgba(80,255,240,0.45)';
        ctx.lineWidth = Math.max(1, this.tw * 0.025);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(qx, qy); ctx.stroke();
      }
      ctx.restore();
    } else if (c.ch === 'C' || (c.ch === 'R' && c.st !== 'ok')) {
      // cracks: faint when intact, obvious when shaking
      const strong = c.st === 'shake' ? 1 : a.settings.colorblind ? 0.8 : 0.28;
      ctx.strokeStyle = `rgba(10,10,10,${0.55 * strong + 0.1})`;
      ctx.lineWidth = Math.max(1, this.tw * (c.st === 'shake' ? 0.03 : 0.018));
      ctx.beginPath();
      const m = this.P(x + 0.5, y + 0.5, z);
      const n1 = noise(x * 31 + y * 17), n2 = noise(x * 13 + y * 29);
      ctx.moveTo(m[0], m[1]);
      ctx.lineTo(m[0] + (n1 - 0.5) * this.tw * 0.7, m[1] + (n2 - 0.5) * this.th * 0.9);
      ctx.moveTo(m[0], m[1]);
      ctx.lineTo(m[0] + (n2 - 0.5) * this.tw * 0.6, m[1] - (n1 - 0.2) * this.th * 0.6);
      if (c.st === 'shake') { ctx.moveTo(m[0], m[1]); ctx.lineTo(m[0] + this.tw * 0.25, m[1] + this.th * 0.2); ctx.moveTo(m[0], m[1]); ctx.lineTo(m[0] - this.tw * 0.28, m[1] + this.th * 0.12); }
      ctx.stroke();
      if (c.st === 'shake') { ctx.fillStyle = 'rgba(255,60,60,0.12)'; this.poly([A, B, C2, D], 'rgba(255,60,60,0.14)'); }
    } else if (c.ch === 'H') {
      // yellow hazard trim on the top edge
      ctx.strokeStyle = '#d9b02a'; ctx.lineWidth = Math.max(1.5, this.tw * 0.03);
      ctx.beginPath(); ctx.moveTo(D[0], D[1]); ctx.lineTo(C2[0], C2[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    } else if (c.ch === 'D') {
      const m = this.P(x + 0.5, y + 0.5, z);
      ctx.fillStyle = c.closed ? '#a33' : 'rgba(217,176,42,0.6)';
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(m[0] + i * this.tw * 0.14, m[1], this.tw * 0.03, 0, Math.PI * 2); ctx.fill(); }
    } else {
      // concrete seams + occasional stains
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(D[0], D[1]); ctx.lineTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
      if (noise(x * 3 + y * 5) > 0.82) {
        const m = this.P(x + 0.5, y + 0.5, z);
        ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.ellipse(m[0], m[1], this.tw * 0.18, this.th * 0.18, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (a.settings.colorblind && (c.ch === 'C' || c.ch === 'T')) {
      // colour-friendly hazard marker: white corner ticks
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(C2[0], C2[1]); ctx.lineTo(D[0], D[1]); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
    }

    if (c.ch === '#' && c.st === 'ok') drawFloorDetail(this.g, x, y, z);
    const fd = this.floorDecos.get(`${x},${y}`);
    if (fd && c.st === 'ok') for (const d of fd) drawFloorDeco(this.g, d, a.now);

    // pressure plate
    if (c.ch === 'P') {
      const pl = sim.plates.find((q) => q.def.x === x && q.def.y === y);
      const pressed = pl && pl.state !== 'idle';
      const m = this.P(x + 0.5, y + 0.5, z + (pressed ? 0.01 : 0.06));
      ctx.fillStyle = pressed ? '#7a6414' : '#e0b92c';
      ctx.beginPath(); ctx.ellipse(m[0], m[1], this.tw * 0.3, this.th * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2a2208'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#2a2208'; ctx.font = `bold ${Math.round(this.tw * 0.2)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('▼', m[0], m[1] + 1);
    }
    ctx.globalAlpha = 1;
  }

  private tinted = new Map<string, HTMLCanvasElement>();
  private tint(sprite: HTMLCanvasElement, color: string): HTMLCanvasElement {
    const k = color + sprite.width;
    let t = this.tinted.get(k);
    if (!t) {
      t = document.createElement('canvas'); t.width = sprite.width; t.height = sprite.height;
      const c = t.getContext('2d')!;
      c.drawImage(sprite, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, t.width, t.height);
      this.tinted.set(k, t);
    }
    return t;
  }

  // ---------------------------------------------------------------- entities
  private collectEntities(a: DrawArgs, add: (x: number, y: number, fn: () => void) => void) {
    const { sim, now } = a;
    const ctx = this.ctx;
    const pal = a.world.palette;
    const u = this.tw / 64;

    for (const d of this.emitters) add(d.x, d.y, () => drawEmitter(this.g, d, now, a.settings.effects));
    // exits
    for (const e of sim.exits) add(e.x, e.y, () => this.drawDoor(a, e.x, e.y, sim.exitLocked ? 'locked' : 'real', 0));
    for (const f of sim.fakes) {
      if (f.ch === 'X') add(f.x, f.y, () => this.drawFlag(a, f.x, f.y, f.state, f.t));
      else add(f.x, f.y, () => this.drawDoor(a, f.x, f.y, f.ch === 'F' ? 'fake' : 'fakewin', f.state, f.t));
    }
    // shards
    for (const k of sim.shards) if (!k.got) add(k.x, k.y, () => {
      const [sx, sy] = this.P(k.x, k.y, 0.55 + Math.sin(now * 3 + k.x) * 0.08);
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.PI / 4);
      const s = 9 * u * (0.85 + 0.15 * Math.sin(now * 5));
      ctx.fillStyle = '#ffe066'; ctx.strokeStyle = '#7a5a00'; ctx.lineWidth = 1.5; ctx.fillRect(-s / 2, -s / 2, s, s); ctx.strokeRect(-s / 2, -s / 2, s, s);
      ctx.restore();
      if (a.settings.effects >= 1) { ctx.globalAlpha = 0.5; ctx.drawImage(this.tint(this.glowSprite, '#ffe066'), sx - 18 * u, sy - 18 * u, 36 * u, 36 * u); ctx.globalAlpha = 1; }
    });
    // clue signs
    for (const c of sim.clues) add(c.x, c.y, () => {
      const [sx, sy] = this.P(c.x, c.y, 0);
      const [tx, ty] = this.P(c.x, c.y, 0.9);
      ctx.strokeStyle = '#222'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();
      const near = sim.clueText === c.text;
      ctx.fillStyle = near ? '#ffd24a' : '#c79a1d';
      rr(ctx, tx - 10 * u, ty - 14 * u, 20 * u, 18 * u, 3); ctx.fill();
      ctx.fillStyle = '#2a1c00'; ctx.font = `bold ${Math.round(13 * u)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', tx, ty - 5 * u);
    });
    // panel
    for (const pn of sim.panels) add(pn.x, pn.y, () => {
      const on = sim.panic.active;
      this.box(pn.x - 0.3, pn.y - 0.3, 0, 0.8, '#6c7788', '#434c5a', '#333a46', 'rgba(0,0,0,0.4)', 0.6, 0.6);
      const [sx, sy] = this.P(pn.x, pn.y + 0.3, 0.55);
      ctx.fillStyle = on ? (Math.floor(now * 6) % 2 ? '#ff3b4a' : '#5a1016') : '#4fe0d0';
      ctx.fillRect(sx - 10 * u, sy - 6 * u, 20 * u, 10 * u);
      // lever
      const [lx, ly] = this.P(pn.x, pn.y, 0.8);
      ctx.strokeStyle = '#d9b02a'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + (on ? 10 : -10) * u, ly - 14 * u); ctx.stroke();
      ctx.fillStyle = '#ff3b4a'; ctx.beginPath(); ctx.arc(lx + (on ? 10 : -10) * u, ly - 14 * u, 4 * u, 0, Math.PI * 2); ctx.fill();
      if (sim.prompt && !on) { ctx.fillStyle = 'rgba(79,224,208,' + (0.5 + 0.5 * Math.sin(now * 6)) + ')'; ctx.beginPath(); ctx.arc(lx, ly - 30 * u, 5 * u, 0, Math.PI * 2); ctx.fill(); }
    });

    // plate shadow + falling block
    for (const pl of sim.plates) {
      const [tx, ty] = pl.def.target;
      if (pl.state === 'armed' || pl.state === 'drop' || pl.state === 'done') {
        add(tx + 0.5, ty + 0.5, () => {
          const prog = pl.state === 'armed' ? pl.t / pl.def.delay : 1;
          const m = this.P(tx + 0.5, ty + 0.5, 0.02);
          ctx.fillStyle = `rgba(255,40,50,${0.12 + 0.35 * prog})`;
          ctx.beginPath(); ctx.ellipse(m[0], m[1], this.tw * (0.15 + 0.3 * prog), this.th * (0.15 + 0.3 * prog), 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = `rgba(255,70,80,${0.4 + 0.5 * prog})`; ctx.lineWidth = 2; ctx.stroke();
          if (pl.state === 'drop') {
            this.box(tx + 0.1, ty + 0.1, pl.dropZ, pl.dropZ + 0.9, '#8a96a8', '#586374', '#434c5a', 'rgba(0,0,0,0.5)', 0.8, 0.8);
          } else if (pl.state === 'done' && pl.t < 0.25) {
            ctx.fillStyle = `rgba(180,190,205,${0.6 - pl.t * 2.4})`; ctx.beginPath(); ctx.ellipse(m[0], m[1] - 6 * u, this.tw * 0.5, this.th * 0.5, 0, 0, Math.PI * 2); ctx.fill();
          }
        });
      }
    }
    // lasers
    for (const l of sim.lasers) {
      const live = !l.def.dormant || sim.panic.active;
      const off = Math.sin(l.ang) * l.def.range;
      const ax = l.def.axis;
      const bx = ax === 'x' ? l.def.x + off : l.def.x;
      const by = ax === 'y' ? l.def.y + off : l.def.y;
      const half = l.def.span / 2;
      const p0 = ax === 'x' ? { x: bx, y: l.def.y - half } : { x: l.def.x - half, y: by };
      const p1 = ax === 'x' ? { x: bx, y: l.def.y + half } : { x: l.def.x + half, y: by };
      add((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, () => {
        // rail on the floor shows the travel range (learnable)
        const r0 = ax === 'x' ? this.P(l.def.x - l.def.range, l.def.y - half, 0.02) : this.P(l.def.x - half, l.def.y - l.def.range, 0.02);
        const r1 = ax === 'x' ? this.P(l.def.x + l.def.range, l.def.y - half, 0.02) : this.P(l.def.x - half, l.def.y + l.def.range, 0.02);
        const r2 = ax === 'x' ? this.P(l.def.x - l.def.range, l.def.y + half, 0.02) : this.P(l.def.x + half, l.def.y - l.def.range, 0.02);
        const r3 = ax === 'x' ? this.P(l.def.x + l.def.range, l.def.y + half, 0.02) : this.P(l.def.x + half, l.def.y + l.def.range, 0.02);
        ctx.strokeStyle = live ? 'rgba(255,60,70,0.25)' : 'rgba(150,160,175,0.18)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(r0[0], r0[1]); ctx.lineTo(r1[0], r1[1]); ctx.moveTo(r2[0], r2[1]); ctx.lineTo(r3[0], r3[1]); ctx.stroke();
        const lo = this.P(p0.x, p0.y, 0.08), lo2 = this.P(p1.x, p1.y, 0.08), hi = this.P(p0.x, p0.y, 0.85), hi2 = this.P(p1.x, p1.y, 0.85);
        if (live) {
          const flick = a.settings.reducedFlash ? 1 : 0.85 + 0.15 * Math.sin(now * 40);
          this.poly([lo, lo2, hi2, hi], `rgba(255,50,70,${0.22 * flick})`);
          ctx.strokeStyle = `rgba(255,120,130,${0.95 * flick})`; ctx.lineWidth = Math.max(2, this.tw * 0.04);
          ctx.beginPath(); ctx.moveTo(hi[0], hi[1]); ctx.lineTo(hi2[0], hi2[1]); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,40,60,0.8)'; ctx.lineWidth = Math.max(1, this.tw * 0.02);
          ctx.beginPath(); ctx.moveTo(lo[0], lo[1]); ctx.lineTo(lo2[0], lo2[1]); ctx.stroke();
          if (a.settings.colorblind) { ctx.setLineDash([6, 4]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(hi[0], hi[1] - 3); ctx.lineTo(hi2[0], hi2[1] - 3); ctx.stroke(); ctx.setLineDash([]); }
        }
        // emitter posts
        for (const [pp, hp] of [[lo, hi], [lo2, hi2]] as [[number, number], [number, number]][]) {
          ctx.strokeStyle = '#2a323d'; ctx.lineWidth = Math.max(3, this.tw * 0.07); ctx.beginPath(); ctx.moveTo(pp[0], pp[1]); ctx.lineTo(hp[0], hp[1] - 8 * u); ctx.stroke();
          ctx.fillStyle = live ? '#ff3b4a' : '#555e6b'; ctx.beginPath(); ctx.arc(hp[0], hp[1] - 8 * u, 4 * u, 0, Math.PI * 2); ctx.fill();
        }
      });
    }
    // blades
    for (const b of sim.blades) add(b.def.x, b.def.y, () => {
      const dx = Math.cos(b.ang) * b.def.len, dy = Math.sin(b.ang) * b.def.len;
      const e1 = this.P(b.def.x - dx, b.def.y - dy, 0.45), e2 = this.P(b.def.x + dx, b.def.y + dy, 0.45);
      const g1 = this.P(b.def.x - dx, b.def.y - dy, 0.02), g2 = this.P(b.def.x + dx, b.def.y + dy, 0.02);
      const hubB = this.P(b.def.x, b.def.y, 0), hubT = this.P(b.def.x, b.def.y, 0.6);
      if (a.settings.shadows) { ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 6 * u; ctx.beginPath(); ctx.moveTo(g1[0], g1[1]); ctx.lineTo(g2[0], g2[1]); ctx.stroke(); }
      ctx.strokeStyle = '#2d3540'; ctx.lineWidth = 7 * u; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(hubB[0], hubB[1]); ctx.lineTo(hubT[0], hubT[1]); ctx.stroke();
      ctx.strokeStyle = '#9aa7b8'; ctx.lineWidth = 6 * u; ctx.beginPath(); ctx.moveTo(e1[0], e1[1]); ctx.lineTo(e2[0], e2[1]); ctx.stroke();
      ctx.strokeStyle = '#ff3b4a'; ctx.lineWidth = 2 * u; ctx.setLineDash([5 * u, 5 * u]); ctx.beginPath(); ctx.moveTo(e1[0], e1[1]); ctx.lineTo(e2[0], e2[1]); ctx.stroke(); ctx.setLineDash([]);
      for (const e of [e1, e2]) { ctx.fillStyle = '#c4ccd8'; ctx.beginPath(); ctx.arc(e[0], e[1], 7 * u, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#ff3b4a'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.fillStyle = '#2d3540'; ctx.beginPath(); ctx.arc(hubT[0], hubT[1], 6 * u, 0, Math.PI * 2); ctx.fill();
      ctx.lineCap = 'butt';
    });

    // particles
    for (const pt of sim.particles) add(pt.x, pt.y, () => {
      const [sx, sy] = this.P(pt.x, pt.y, pt.z);
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / 0.5));
      ctx.fillStyle = pt.color; const s = pt.size * u;
      ctx.fillRect(sx - s / 2, sy - s / 2, s, s);
      ctx.globalAlpha = 1;
    });

    // player
    if (a.ghost) { const g = a.ghost; add(g.x, g.y + 0.005, () => this.drawGhost(g)); }
    add(sim.player.x, sim.player.y + 0.01, () => this.drawPlayer(a));
  }

  private drawDoor(a: DrawArgs, x: number, y: number, kind: 'real' | 'locked' | 'fake' | 'fakewin', state: number, t = 0) {
    const ctx = this.ctx;
    const u = this.tw / 64;
    const [sx, sy] = this.P(x, y, 0);
    const w = 40 * u, h = 74 * u;
    const now = a.now;
    const real = kind === 'real', locked = kind === 'locked';
    let glow = real ? '#4fe0d0' : locked ? '#ff3b4a' : kind === 'fakewin' ? '#46d6c8' : '#ffb347';
    let flick = 1;
    if (kind === 'fake') flick = state === 0 ? (noise(Math.floor(now * 9)) > 0.35 ? 1 : 0.35) : 1;
    if (kind === 'fakewin') flick = state === 0 ? (noise(Math.floor(now * 5) + 7) > 0.15 ? 0.85 : 0.5) : 1;
    if (a.settings.reducedFlash) flick = Math.max(flick, 0.7);
    if (locked) flick = 0.55 + 0.45 * Math.sin(now * 4) * (a.settings.reducedFlash ? 0.3 : 1);
    ctx.save();
    ctx.translate(sx, sy);
    if (kind === 'fake') ctx.rotate(0.03);
    const slide = kind === 'fake' && state === 2 ? Math.min(1, t * 2) * 80 * u + 1 : kind === 'fake' && state === 1 ? 0 : 0;
    if ((kind === 'fake' || kind === 'fakewin') && state === 2 && kind === 'fake') {
      // wall where the door was
      ctx.fillStyle = '#242b34'; rr(ctx, -w / 2, -h, w, h, 4); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.font = `bold ${Math.round(11 * u)}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('NOPE', 0, -h / 2);
    }
    ctx.translate(slide, 0);
    if (!(kind === 'fakewin' && state === 2)) {
      ctx.fillStyle = '#10151c'; rr(ctx, -w / 2 - 5 * u, -h - 5 * u, w + 10 * u, h + 5 * u, 5 * u); ctx.fill();
      const g = ctx.createLinearGradient(0, -h, 0, 0);
      const open = kind === 'fake' && state >= 1;
      g.addColorStop(0, shade(open ? '#ffffff' : glow, 1, 0.95 * flick));
      g.addColorStop(1, shade(open ? '#ffe9b0' : glow, 0.45, 0.85 * flick));
      ctx.fillStyle = g; rr(ctx, -w / 2, -h, w, h, 3 * u); ctx.fill();
      ctx.strokeStyle = glow; ctx.lineWidth = 2; ctx.stroke();
      if (locked) { ctx.fillStyle = '#10151c'; ctx.fillRect(-w / 2, -h / 2 - 3 * u, w, 6 * u); ctx.fillStyle = '#ff3b4a'; ctx.font = `bold ${Math.round(10 * u)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('LOCKED', 0, -h / 2); }
      else { ctx.fillStyle = '#10151c'; ctx.font = `bold ${Math.round(10 * u)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(kind === 'fake' ? 'EXIT?' : 'EXIT', 0, -h + 11 * u); }
    }
    ctx.restore();
    if (a.settings.effects >= 1 && !(kind === 'fake' && state === 2) && !(kind === 'fakewin' && state === 2)) {
      ctx.globalAlpha = 0.55 * flick * (real ? 0.8 + 0.2 * Math.sin(now * 3) : 1);
      ctx.drawImage(this.tint(this.glowSprite, glow), sx - 70 * u, sy - h - 20 * u, 140 * u, 140 * u);
      ctx.globalAlpha = 1;
    }
    if (real && a.settings.effects >= 1) {
      // humming ring particles (the audible/visible cue for the real exit)
      for (let i = 0; i < 3; i++) {
        const ph = (now * 0.8 + i / 3) % 1;
        ctx.strokeStyle = `rgba(79,224,208,${0.5 * (1 - ph)})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(sx, sy - 2 * u, (14 + ph * 30) * u, (7 + ph * 15) * u, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  private drawFlag(a: DrawArgs, x: number, y: number, state: number, t: number) {
    const ctx = this.ctx;
    const u = this.tw / 64;
    const [sx, sy] = this.P(x, y, 0);
    const rise = state === 0 ? 0.25 : state === 1 ? Math.min(1, 0.25 + t * 1.5) : 1;
    ctx.strokeStyle = '#cfd6e0'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 56 * u); ctx.stroke();
    const fy = sy - 52 * u + (1 - rise) * 30 * u;
    ctx.fillStyle = state === 2 ? '#ff3b4a' : state === 1 ? '#4fe0a0' : '#4fb0e0';
    ctx.beginPath(); ctx.moveTo(sx, fy); ctx.lineTo(sx + 26 * u, fy + 9 * u + Math.sin(a.now * 5) * 1.5); ctx.lineTo(sx, fy + 18 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#10151c'; ctx.font = `bold ${Math.round(9 * u)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(state === 2 ? '✕' : '✓', sx + 10 * u, fy + 9 * u);
    ctx.fillStyle = '#10151c'; ctx.beginPath(); ctx.ellipse(sx, sy, 6 * u, 3 * u, 0, 0, Math.PI * 2); ctx.fill();
  }

  private drawGhost(g: { x: number; y: number; z: number }) {
    const ctx = this.ctx, u = this.tw / 64; const [px, py] = this.P(g.x, g.y, g.z);
    ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#8fe8ff'; ctx.shadowColor = '#8fe8ff'; ctx.shadowBlur = 10 * u;
    ctx.beginPath(); ctx.ellipse(px, py - 14 * u, 7 * u, 12 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px, py - 29 * u, 5.5 * u, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }

  private drawPlayer(a: DrawArgs) {
    const { sim, now } = a;
    const p = sim.player;
    const ctx = this.ctx;
    const u = this.tw / 64;
    const dying = sim.phase === 'dying';
    const resp = sim.phase === 'respawning';
    const won = sim.phase === 'won';
    // shadow on the surface below
    const support = supportTop(sim, p.x, p.y, p.z + 0.4);
    if (a.settings.shadows && support > -Infinity && !dying) {
      const h = Math.max(0, p.z - support);
      const [gx, gy] = this.P(p.x, p.y, support + 0.01);
      const s = Math.max(0.45, 1 - h * 0.25);
      ctx.fillStyle = `rgba(0,0,0,${0.35 * s})`;
      ctx.beginPath(); ctx.ellipse(gx, gy, 13 * u * s, 6.5 * u * s, 0, 0, Math.PI * 2); ctx.fill();
    }
    let [px, py] = this.P(p.x, p.y, p.z);
    const speed = Math.hypot(p.vx, p.vy);
    const moving = p.grounded && speed > 0.8;
    const bob = moving ? Math.abs(Math.sin(p.anim * 13)) * 3.2 * u : Math.sin(p.anim * 2.2) * 0.8 * u;
    let sy = 1, sxs = 1;
    if (!p.grounded) { const st = Math.min(0.14, Math.abs(p.vz) * 0.014); sy = 1 + st; sxs = 1 - st * 0.7; }
    if (p.landT > 0) { const q = p.landT / 0.18; sy = 1 - 0.16 * q; sxs = 1 + 0.12 * q; }
    let alpha = 1;
    let rot = 0;
    if (dying) { rot = Math.min(1, sim.phaseT * 1.6) * 1.2; sy *= Math.max(0.1, 1 - sim.phaseT * 0.9); alpha = Math.max(0, 1 - sim.phaseT * 0.9); }
    if (resp) alpha = Math.floor(sim.phaseT * 14) % 2 ? 0.35 : 0.9;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(px, py - bob);
    // feet
    const stepPh = Math.sin(p.anim * 14);
    ctx.fillStyle = shade(a.skin.accent, 1.8);
    const fo = moving ? stepPh * 6 * u : 0;
    ctx.beginPath(); ctx.ellipse(-6 * u, -1 * u + (fo > 0 ? -fo * 0.4 : 0), 5 * u, 3 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6 * u, -1 * u + (fo < 0 ? fo * 0.4 : 0), 5 * u, 3 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(rot + (moving ? Math.sin(p.anim * 13) * 0.04 : 0));
    ctx.scale(sxs, sy);
    // body capsule
    const bw = 25 * u, bh = 33 * u;
    const g = ctx.createLinearGradient(-bw / 2, -bh, bw / 2, 0);
    g.addColorStop(0, shade(a.skin.body, 1.15)); g.addColorStop(1, shade(a.skin.body, 0.72));
    ctx.fillStyle = g; rr(ctx, -bw / 2, -bh - 2 * u, bw, bh, bw / 2); ctx.fill();
    ctx.strokeStyle = shade(a.skin.accent, 1); ctx.lineWidth = 2 * u; ctx.stroke();
    // face plate
    const fw = 19 * u, fh = 12 * u;
    ctx.fillStyle = a.skin.accent; rr(ctx, -fw / 2, -bh + 4 * u, fw, fh, 5 * u); ctx.fill();
    // eyes look toward travel direction
    const fx = Math.cos(p.face) - Math.sin(p.face), fy = (Math.cos(p.face) + Math.sin(p.face)) * 0.5;
    const ex = fx * 1.6 * u, ey = fy * 0.8 * u;
    const blink = Math.floor(now * 1.3 + p.x) % 5 === 0 && (now * 1.3) % 1 < 0.1;
    const react = p.react;
    const ew = (react === 'surprise' ? 3.6 : react === 'fear' ? 3.2 : 2.5) * u;
    const eh = blink ? 0.6 * u : (react === 'surprise' ? 4.6 : react === 'fear' ? 4 : 3.4) * u;
    ctx.fillStyle = '#f4fbff';
    if (dying) {
      ctx.strokeStyle = '#f4fbff'; ctx.lineWidth = 1.6 * u;
      for (const dx of [-4.5, 4.5]) { ctx.beginPath(); ctx.moveTo((dx - 2) * u, -bh + 7 * u); ctx.lineTo((dx + 2) * u, -bh + 13 * u); ctx.moveTo((dx + 2) * u, -bh + 7 * u); ctx.lineTo((dx - 2) * u, -bh + 13 * u); ctx.stroke(); }
    } else {
      ctx.beginPath(); ctx.ellipse(-4.5 * u + ex, -bh + 10 * u + ey, ew, eh, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(4.5 * u + ex, -bh + 10 * u + ey, ew, eh, 0, 0, Math.PI * 2); ctx.fill();
    }
    // arms
    ctx.fillStyle = shade(a.skin.body, 0.8);
    const armUp = won || react === 'surprise';
    const sw = moving ? Math.sin(p.anim * 13) * 4 * u : 0;
    ctx.beginPath(); ctx.arc(-bw / 2 - 1 * u, armUp ? -bh - 2 * u : -bh * 0.4 + sw, 3.6 * u, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(bw / 2 + 1 * u, armUp ? -bh - 2 * u : -bh * 0.4 - sw, 3.6 * u, 0, Math.PI * 2); ctx.fill();
    // lantern antenna whose colour follows the tension level
    const tcol = ['#4fe0d0', '#ffe066', '#ffa133', '#ff4455', '#ff2a66'][sim.tensionLevel];
    ctx.strokeStyle = '#2a323d'; ctx.lineWidth = 1.8 * u; ctx.beginPath(); ctx.moveTo(0, -bh - 2 * u); ctx.quadraticCurveTo(3 * u, -bh - 10 * u, 0, -bh - 13 * u + Math.sin(now * 6) * 0.8 * u); ctx.stroke();
    ctx.fillStyle = tcol; ctx.beginPath(); ctx.arc(0, -bh - 14 * u, 3.4 * u, 0, Math.PI * 2); ctx.fill();
    if (a.settings.effects >= 1) { ctx.globalAlpha = 0.6 * alpha; ctx.drawImage(this.tint(this.glowSprite, tcol), -16 * u, -bh - 30 * u, 32 * u, 32 * u); }
    ctx.restore();
    // reaction marks
    if (p.react === 'surprise' && !dying) { ctx.fillStyle = '#ffe066'; ctx.font = `bold ${Math.round(20 * u)}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('!', px, py - 58 * u); }
    if (p.react === 'fear' && !dying) { ctx.fillStyle = '#9fd8ff'; ctx.beginPath(); ctx.ellipse(px + 13 * u, py - 36 * u + (now * 20 % 8) * u, 2 * u, 3 * u, 0, 0, Math.PI * 2); ctx.fill(); }
  }

  // ---------------------------------------------------------------- overlays
  private drawOverlays(a: DrawArgs) {
    const { sim, settings: S, now } = a;
    const ctx = this.ctx;
    const W = this.cssW, H = this.cssH;
    const pal = a.world.palette;
    const p = sim.player;
    const [px, py] = this.P(p.x, p.y, p.z + 0.5);

    for (const d of this.lights) drawLight(this.g, d, now, S.effects, S.reducedFlash, sim.panic.active);
    // fog
    if (S.effects >= 1) {
      const n = S.effects === 2 ? 5 : 3;
      ctx.globalAlpha = 0.06 + sim.tensionLevel * 0.012;
      for (let i = 0; i < n; i++) {
        const fx = ((now * (6 + i * 3) + i * 300) % (W + 500)) - 250;
        const fy = H * (0.25 + 0.5 * ((i * 0.37) % 1)) + Math.sin(now * 0.3 + i) * 20;
        ctx.drawImage(this.fogSprite, fx, fy, 420, 220);
      }
      ctx.globalAlpha = 1;
    }
    // drifting dust motes
    if (S.effects >= 2) {
      ctx.fillStyle = 'rgba(200,225,240,0.35)';
      for (let i = 0; i < 28; i++) {
        const x = ((noise(i) * W + now * (4 + noise(i + 9) * 8)) % W);
        const y = ((noise(i + 3) * H - now * (3 + noise(i + 5) * 5)) % H + H) % H;
        ctx.fillRect(x, y, 1.6, 1.6);
      }
    }
    // darkness around the player (dim lantern); tightens when danger rises or on HORROR levels
    const lvl = sim.tensionLevel;
    const horrorLvl = sim.level.horror && S.horrorLevels > 0 ? S.horrorLevels : 0;
    const flickerOn = (lvl >= 1 || horrorLvl > 0) && !S.reducedFlash;
    const fl = flickerOn ? 1 + (noise(Math.floor(now * 14)) - 0.5) * 0.18 * Math.max(lvl, horrorLvl) * 0.5 : 1;
    const r = Math.min(W, H) * (0.62 - lvl * 0.035 - horrorLvl * 0.12) * fl;
    const dark = Math.min(0.94, [0.5, 0.58, 0.66, 0.6, 0.55][lvl] + horrorLvl * 0.16);
    const vg = ctx.createRadialGradient(px, py, r * 0.35, px, py, Math.max(W, H) * 0.85);
    vg.addColorStop(0, 'rgba(2,4,8,0)');
    vg.addColorStop(Math.min(0.95, r / (Math.max(W, H) * 0.85)), 'rgba(2,4,8,' + dark * 0.45 + ')');
    vg.addColorStop(1, 'rgba(2,4,8,' + dark + ')');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    // panic: red pulse
    if (sim.panic.active) {
      const pulse = S.reducedFlash ? 0.1 : 0.08 + 0.08 * (0.5 + 0.5 * Math.sin(now * 7));
      ctx.fillStyle = `rgba(255,20,40,${pulse})`; ctx.fillRect(0, 0, W, H);
      const eg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      eg.addColorStop(0, 'rgba(255,0,30,0)'); eg.addColorStop(1, `rgba(255,0,30,${S.reducedFlash ? 0.25 : 0.25 + 0.15 * Math.sin(now * 7)})`);
      ctx.fillStyle = eg; ctx.fillRect(0, 0, W, H);
    }
    // reversed-controls glitch
    if (sim.rev.t > 0 || sim.rev.warn > 0) {
      ctx.fillStyle = 'rgba(180,60,255,0.07)'; ctx.fillRect(0, 0, W, H);
      const lines = S.reducedFlash ? 3 : 9;
      for (let i = 0; i < lines; i++) {
        const y = noise(Math.floor(now * 12) * 7 + i) * H;
        ctx.fillStyle = i % 2 ? 'rgba(80,255,240,0.12)' : 'rgba(255,80,220,0.12)';
        ctx.fillRect(0, y, W, 2 + noise(i + Math.floor(now * 12)) * 5);
      }
    }
    // death / respawn fades
    if (sim.phase === 'dying') {
      const q = Math.min(1, sim.phaseT / 0.9);
      ctx.fillStyle = `rgba(120,0,10,${0.35 * q})`; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(0,0,0,${0.75 * Math.max(0, (q - 0.4) / 0.6)})`; ctx.fillRect(0, 0, W, H);
    } else if (sim.phase === 'respawning') {
      ctx.fillStyle = `rgba(0,0,0,${0.75 * (1 - sim.phaseT / 0.55)})`; ctx.fillRect(0, 0, W, H);
    }
    void pal;
  }
}

function makeBlob(size: number, c0: string, c1: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, c0); gr.addColorStop(1, c1);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return c;
}

export { RAISED_H };
