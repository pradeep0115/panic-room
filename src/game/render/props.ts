// Set-dressing and environment art for the isometric renderer. Everything is procedural
// (no external assets). Wall/floor art is drawn in "face space" or "floor space": a canvas
// transform that maps unit coordinates onto the iso plane, so designs are authored flat.
import { RAISED_H, WALL_H } from '../engine/sim';
import type { Deco } from '../levels/types';
import { noise, rr, shade } from './util';

export interface Gfx {
  ctx: CanvasRenderingContext2D;
  readonly tw: number;
  readonly th: number;
  readonly zh: number;
  P(x: number, y: number, z: number): [number, number];
  box(x: number, y: number, z0: number, z1: number, top: string, left: string, right: string, edge?: string, w?: number, h?: number): void;
  tint(sprite: HTMLCanvasElement, color: string): HTMLCanvasElement;
  glow: HTMLCanvasElement;
  fog: HTMLCanvasElement;
}

// ------------------------------------------------------------------ spaces
/** Draw in the plane of a wall face. u: 0..1 left→right along the face, v: 0..WALL_H up. */
function withFace(g: Gfx, x: number, y: number, face: 'x' | 'y', fn: () => void) {
  const o = face === 'y' ? g.P(x, y + 1, 0) : g.P(x + 1, y + 1, 0);
  const uy = face === 'y' ? g.th / 2 : -g.th / 2;
  g.ctx.save();
  g.ctx.transform(g.tw / 2, uy, 0, -g.zh, o[0], o[1]);
  fn();
  g.ctx.restore();
}
/** Draw flat on the floor at height z, in ABSOLUTE tile coordinates (u = x, v = y). */
function withFloor(g: Gfx, z: number, fn: () => void) {
  const o = g.P(0, 0, z);
  g.ctx.save();
  g.ctx.transform(g.tw / 2, g.th / 2, -g.tw / 2, g.th / 2, o[0], o[1]);
  fn();
  g.ctx.restore();
}
function text(g: Gfx, s: string, cx: number, cy: number, size: number, color: string, weight = 'bold') {
  const c = g.ctx;
  c.save(); c.translate(cx, cy); c.scale(0.01, -0.01);
  c.font = `${weight} ${size * 100}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color;
  c.fillText(s, 0, 0); c.restore();
}
const line = (c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };

// Static wall detail (grime gradient, seams, rivets, streaks) never animates, so it is pre-rendered
// once into a handful of sprite variants and stamped onto each wall face.
const wallSprites: HTMLCanvasElement[] = [];
const SPR = 96;
function wallSprite(i: number): HTMLCanvasElement {
  let cv = wallSprites[i];
  if (cv) return cv;
  cv = document.createElement('canvas'); cv.width = SPR; cv.height = Math.round(SPR * WALL_H);
  const c = cv.getContext('2d')!;
  c.setTransform(SPR, 0, 0, -SPR, 0, cv.height); // face space: u right, v up
  const gr = c.createLinearGradient(0, 0, 0, WALL_H);
  gr.addColorStop(0, 'rgba(0,0,0,0.38)'); gr.addColorStop(0.35, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.05)');
  c.fillStyle = gr; c.fillRect(0, 0, 1, WALL_H);
  c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(0, WALL_H - 0.05, 1, 0.05);
  c.strokeStyle = 'rgba(0,0,0,0.30)'; c.lineWidth = 0.018;
  line(c, 0.5, 0, 0.5, WALL_H); line(c, 0, 0.9, 1, 0.9); line(c, 0, 1.45, 1, 1.45);
  c.fillStyle = 'rgba(255,255,255,0.16)';
  for (const [u, v] of [[0.06, 0.96], [0.94, 0.96], [0.06, 1.5], [0.94, 1.5], [0.44, 0.96], [0.56, 0.96]]) { c.beginPath(); c.arc(u, v, 0.016, 0, 7); c.fill(); }
  if (i >= 1) { // streaks: 1-2 dirt, 3-5 rust
    const rust = i >= 3; const u = 0.15 + ((i * 0.37) % 0.7);
    const sg = c.createLinearGradient(0, WALL_H, 0, 0.2);
    sg.addColorStop(0, rust ? 'rgba(120,70,35,0.28)' : 'rgba(0,0,0,0.22)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg; c.fillRect(u, 0.2, 0.06 + (i % 2) * 0.03, WALL_H - 0.2);
  }
  wallSprites[i] = cv;
  return cv;
}

// ------------------------------------------------------------------ wall detail (every wall)
export function drawWallDetail(g: Gfx, x: number, y: number, now: number) {
  const c = g.ctx;
  for (const face of ['y', 'x'] as const) {
    const h = noise(x * 12.9 + y * 78.2 + (face === 'x' ? 3.3 : 0));
    const variant = h > 0.8 ? 3 + Math.floor(noise(x * 3 + y * 7) * 3) : h > 0.55 ? 1 + Math.floor(noise(x * 5 + y) * 2) : 0;
    const spr = wallSprite(variant);
    withFace(g, x, y, face, () => { c.scale(1, -1); c.drawImage(spr, 0, -WALL_H, 1, WALL_H); });
  }
  void now;
}

// ------------------------------------------------------------------ wall-mounted decos
const SIGNS: [string, string, string][] = [
  ['CAUTION', '#d4a521', '#111'], ['NO ENTRY', '#7a1620', '#ffe8e8'], ['LAB 03', '#16303a', '#7ff0e3'],
  ['SECTOR 7', '#2a323c', '#e6edf3'], ['BIOHAZARD', '#c9a227', '#111'], ['LEVEL B2', '#1e2a36', '#9fb3c8'], ['STAFF ONLY', '#3a1a1a', '#ffb3ba'],
];
export function drawWallDeco(g: Gfx, d: Deco, now: number, panic: boolean) {
  const c = g.ctx; const x = Math.floor(d.x), y = Math.floor(d.y);
  const v = d.v ?? 0;
  withFace(g, x, y, d.f ?? 'y', () => {
    switch (d.k) {
      case 'sign': {
        const [label, bg, fg] = SIGNS[v % SIGNS.length];
        c.fillStyle = 'rgba(0,0,0,0.5)'; rr(c, 0.15, 0.78, 0.7, 0.5, 0.03); c.fill();
        c.fillStyle = bg; rr(c, 0.17, 0.8, 0.66, 0.46, 0.03); c.fill();
        if (label === 'CAUTION' || label === 'BIOHAZARD') { // hazard stripes along the bottom
          c.save(); c.beginPath(); c.rect(0.17, 0.8, 0.66, 0.08); c.clip();
          for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#111' : bg; c.fillRect(0.17 + i * 0.06, 0.8, 0.04, 0.08); }
          c.restore();
        }
        text(g, label, 0.5, 1.05, 0.12, fg);
        break;
      }
      case 'vent': {
        const cy = v === 2 ? 0.55 : 1.0;
        c.fillStyle = '#10151b'; rr(c, 0.22, cy - 0.28, 0.56, 0.56, 0.04); c.fill();
        c.strokeStyle = '#4a5663'; c.lineWidth = 0.03; rr(c, 0.22, cy - 0.28, 0.56, 0.56, 0.04); c.stroke();
        if (v === 1) { // spinning fan
          c.fillStyle = '#05070a'; c.beginPath(); c.arc(0.5, cy, 0.23, 0, 7); c.fill();
          c.strokeStyle = '#6b7886'; c.lineWidth = 0.05; c.lineCap = 'round';
          const a0 = now * 7; for (let i = 0; i < 4; i++) { const a = a0 + i * Math.PI / 2; line(c, 0.5, cy, 0.5 + Math.cos(a) * 0.2, cy + Math.sin(a) * 0.2); }
          c.lineCap = 'butt';
        } else {
          c.strokeStyle = '#3c4753'; c.lineWidth = 0.035;
          for (let i = 0; i < 5; i++) line(c, 0.27, cy - 0.2 + i * 0.1, 0.73, cy - 0.2 + i * 0.1);
        }
        break;
      }
      case 'pipe': {
        const hv = d.v != null && d.v > 2 ? d.v / 10 : 1.3; // v>2 => explicit height*10
        const col = ['#5a6674', '#7a4a2e', '#2d6f73'][Math.min(2, v)];
        for (const dv of [0, 0.17]) {
          c.fillStyle = shade(col, 0.7); c.fillRect(0, hv + dv - 0.07, 1, 0.14);
          c.fillStyle = shade(col, 1.0); c.fillRect(0, hv + dv - 0.05, 1, 0.07);
          c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(0, hv + dv - 0.01, 1, 0.025);
        }
        c.fillStyle = shade(col, 0.55); for (const u of [0.04, 0.5, 0.96]) c.fillRect(u - 0.025, hv - 0.1, 0.05, 0.37);
        break;
      }
      case 'monitor': {
        c.fillStyle = '#0b0f14'; rr(c, 0.14, 0.74, 0.72, 0.62, 0.03); c.fill();
        const f = noise(Math.floor(now * 10) + x * 3) > 0.93 ? 0.4 : 1;
        const kind = Math.floor(noise(x * 5 + y * 9) * 3);
        c.fillStyle = kind === 2 ? `rgba(255,80,90,${0.25 * f})` : `rgba(80,255,200,${0.18 * f})`;
        c.fillRect(0.18, 0.78, 0.64, 0.54);
        c.strokeStyle = kind === 2 ? `rgba(255,120,130,${0.9 * f})` : `rgba(120,255,220,${0.9 * f})`; c.lineWidth = 0.02;
        if (kind === 0) { c.beginPath(); for (let i = 0; i <= 16; i++) { const u = 0.2 + i * 0.038, vv = 1.05 + Math.sin(now * 3 + i * 0.7) * 0.1 + Math.sin(i * 1.9) * 0.05; i ? c.lineTo(u, vv) : c.moveTo(u, vv); } c.stroke(); }
        else if (kind === 1) { for (let i = 0; i < 5; i++) { const w = 0.1 + noise(i * 3 + Math.floor(now * 2)) * 0.4; c.fillStyle = `rgba(120,255,220,${0.55 * f})`; c.fillRect(0.2, 0.85 + i * 0.09, w, 0.05); } }
        else { text(g, 'ERR 0x7F', 0.5, 1.05, 0.1, `rgba(255,140,150,${f})`); }
        c.fillStyle = 'rgba(255,255,255,0.06)'; const sy = 0.78 + ((now * 0.4) % 1) * 0.54; c.fillRect(0.18, sy, 0.64, 0.03);
        break;
      }
      case 'locker': {
        for (let i = 0; i < 2; i++) {
          const u0 = 0.05 + i * 0.47;
          c.fillStyle = '#3d4b59'; c.fillRect(u0, 0.06, 0.43, 1.5);
          c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 0.02; c.strokeRect(u0, 0.06, 0.43, 1.5);
          c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 0.025; for (let k = 0; k < 4; k++) line(c, u0 + 0.08, 1.38 - k * 0.06, u0 + 0.35, 1.38 - k * 0.06);
          c.fillStyle = '#9aa8b6'; c.fillRect(u0 + 0.33, 0.78, 0.04, 0.16);
          if (v === 1 && i === 1) { c.fillStyle = '#05070a'; c.beginPath(); c.moveTo(u0, 0.06); c.lineTo(u0 + 0.43, 0.06); c.lineTo(u0 + 0.43, 1.56); c.lineTo(u0, 1.56); c.closePath(); c.fill(); c.fillStyle = '#3d4b59'; c.beginPath(); c.moveTo(u0 + 0.43, 0.06); c.lineTo(u0 + 0.62, 0.14); c.lineTo(u0 + 0.62, 1.46); c.lineTo(u0 + 0.43, 1.56); c.closePath(); c.fill(); }
        }
        break;
      }
      case 'door': {
        c.fillStyle = '#1b222a'; c.fillRect(0.1, 0, 0.8, 1.55);
        c.fillStyle = '#3a4652'; c.fillRect(0.15, 0, 0.7, 1.48);
        c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 0.02; line(c, 0.5, 0, 0.5, 1.48);
        c.fillStyle = '#0a1a1f'; c.fillRect(0.28, 0.9, 0.16, 0.34); c.fillRect(0.56, 0.9, 0.16, 0.34);
        c.fillStyle = 'rgba(80,255,220,0.22)'; c.fillRect(0.28, 0.9, 0.16, 0.34); c.fillRect(0.56, 0.9, 0.16, 0.34);
        text(g, 'LAB ' + String(3 + (v % 6)).padStart(2, '0'), 0.5, 1.38, 0.07, '#c8d4df');
        const on = Math.floor(now * 1.5 + x) % 2 === 0;
        c.fillStyle = on ? '#ff3b4a' : '#4a1016'; c.beginPath(); c.arc(0.78, 0.7, 0.03, 0, 7); c.fill();
        c.fillStyle = '#9aa8b6'; c.fillRect(0.42, 0.55, 0.16, 0.03);
        break;
      }
      case 'panel': {
        c.fillStyle = '#10151b'; rr(c, 0.22, 0.55, 0.56, 0.6, 0.03); c.fill();
        c.strokeStyle = '#4a5663'; c.lineWidth = 0.02; rr(c, 0.22, 0.55, 0.56, 0.6, 0.03); c.stroke();
        for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) {
          const on = noise(r * 7 + k * 3 + Math.floor(now * (1 + (r + k) % 3)) + x) > 0.45;
          c.fillStyle = on ? ['#7bd96b', '#ffb02e', '#4fe0d0', '#ff3b4a'][(r + k) % 4] : '#1c242d';
          c.fillRect(0.3 + k * 0.12, 0.66 + r * 0.1, 0.04, 0.04);
        }
        c.strokeStyle = '#0a0d11'; c.lineWidth = 0.025;
        for (const u of [0.35, 0.5, 0.65]) { c.beginPath(); c.moveTo(u, 0.55); c.quadraticCurveTo(u + 0.05 * Math.sin(now + u * 9), 0.3, u - 0.04, 0.08); c.stroke(); }
        break;
      }
      case 'lamp': {
        const f = panic ? 0.55 + 0.45 * Math.sin(now * 9) : 0.55 + 0.45 * noise(Math.floor(now * 5) + x * 3);
        const gr = c.createRadialGradient(0.5, 1.45, 0, 0.5, 1.45, 0.75);
        gr.addColorStop(0, `rgba(255,60,70,${0.5 * f})`); gr.addColorStop(1, 'rgba(255,60,70,0)');
        c.fillStyle = gr; c.fillRect(-0.3, 0.7, 1.6, 1.1);
        c.fillStyle = '#1a1f26'; c.fillRect(0.4, 1.3, 0.2, 0.06); c.fillRect(0.46, 1.36, 0.08, 0.04);
        c.fillStyle = `rgba(255,${60 + 100 * f},${70 + 80 * f},1)`; c.beginPath(); c.arc(0.5, 1.5, 0.09, 0, Math.PI * 2); c.fill();
        break;
      }
    }
  });
}

// ------------------------------------------------------------------ floor
/** Extra variation on plain floor tiles: gratings, bolted plates, hairline cracks. */
export function drawFloorDetail(g: Gfx, x: number, y: number, z: number) {
  const h = noise(x * 9.1 + y * 3.7 + 1.3);
  if (h > 0.34) return;
  const c = g.ctx;
  withFloor(g, z + 0.002, () => {
    if (h < 0.1) { // drain grating
      c.fillStyle = 'rgba(8,10,14,0.55)'; c.fillRect(x + 0.12, y + 0.12, 0.76, 0.76);
      c.strokeStyle = 'rgba(120,135,150,0.35)'; c.lineWidth = 0.025;
      for (let i = 1; i < 6; i++) { line(c, x + 0.12 + i * 0.127, y + 0.12, x + 0.12 + i * 0.127, y + 0.88); }
      c.strokeRect(x + 0.12, y + 0.12, 0.76, 0.76);
    } else if (h < 0.22) { // bolted plate
      c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 0.03; c.strokeRect(x + 0.08, y + 0.08, 0.84, 0.84);
      c.fillStyle = 'rgba(255,255,255,0.22)';
      for (const [u, v] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]]) { c.beginPath(); c.arc(x + u, y + v, 0.03, 0, 7); c.fill(); }
    } else { // hairline crack
      c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.018; c.beginPath();
      const a = noise(x * 5 + y * 2), b = noise(x + y * 11);
      c.moveTo(x + 0.1 + a * 0.2, y + 0.15); c.lineTo(x + 0.45, y + 0.45 + b * 0.1); c.lineTo(x + 0.6 + b * 0.2, y + 0.62); c.lineTo(x + 0.9, y + 0.88); c.stroke();
    }
  });
}

/** Dark underside + hanging details where a floor tile meets the void (south / east edges). */
export function drawSkirt(g: Gfx, x: number, y: number, z0: number, south: boolean, east: boolean) {
  const c = g.ctx; const depth = -1.9;
  const quad = (p: [number, number][]) => {
    const gr = c.createLinearGradient(0, p[0][1], 0, p[3][1]);
    gr.addColorStop(0, 'rgba(14,18,24,0.95)'); gr.addColorStop(1, 'rgba(6,8,11,0)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(p[0][0], p[0][1]); for (let i = 1; i < 4; i++) c.lineTo(p[i][0], p[i][1]); c.closePath(); c.fill();
  };
  if (south) quad([g.P(x, y + 1, z0), g.P(x + 1, y + 1, z0), g.P(x + 1, y + 1, depth), g.P(x, y + 1, depth)]);
  if (east) quad([g.P(x + 1, y + 1, z0), g.P(x + 1, y, z0), g.P(x + 1, y, depth), g.P(x + 1, y + 1, depth)]);
  const h = noise(x * 4.3 + y * 9.7);
  if ((south || east) && h > 0.6) { // dangling cable / chain
    const [sx, sy] = south ? g.P(x + 0.5, y + 1, z0) : g.P(x + 1, y + 0.5, z0);
    c.strokeStyle = 'rgba(20,26,34,0.9)'; c.lineWidth = Math.max(1.5, g.tw * 0.03);
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + (h - 0.8) * 8, sy + g.zh * (0.7 + h * 0.6)); c.stroke();
  }
}

function floorDeco(g: Gfx, d: Deco, now: number) {
  const c = g.ctx; const v = d.v; const ax = d.f ?? 'x';
  withFloor(g, 0.004, () => {
    switch (d.k) {
      case 'stripe': {
        const len = v ?? 1; const n = Math.round(len / 0.1);
        c.globalAlpha = 0.88;
        for (let i = 0; i < n; i++) {
          c.fillStyle = i % 2 ? '#14161a' : '#d9b02a';
          if (ax === 'x') c.fillRect(d.x + i * 0.1, d.y - 0.08, 0.1, 0.16); else c.fillRect(d.x - 0.08, d.y + i * 0.1, 0.16, 0.1);
        }
        c.globalAlpha = 1; break;
      }
      case 'arrow': {
        const dir = (v ?? 1) < 0 ? -1 : 1; const pulse = 0.45 + 0.35 * Math.sin(now * 3);
        c.strokeStyle = `rgba(79,224,208,${pulse})`; c.lineWidth = 0.06; c.lineCap = 'round'; c.lineJoin = 'round';
        for (let i = 0; i < 3; i++) {
          const o = (i - 1) * 0.3 * dir; c.beginPath();
          if (ax === 'x') { c.moveTo(d.x + o - 0.1 * dir, d.y - 0.18); c.lineTo(d.x + o + 0.1 * dir, d.y); c.lineTo(d.x + o - 0.1 * dir, d.y + 0.18); }
          else { c.moveTo(d.x - 0.18, d.y + o - 0.1 * dir); c.lineTo(d.x, d.y + o + 0.1 * dir); c.lineTo(d.x + 0.18, d.y + o - 0.1 * dir); }
          c.stroke();
        }
        c.lineCap = 'butt'; break;
      }
      case 'drain': {
        c.fillStyle = '#0a0d11'; rr(c, d.x - 0.22, d.y - 0.22, 0.44, 0.44, 0.05); c.fill();
        c.strokeStyle = 'rgba(130,145,160,0.4)'; c.lineWidth = 0.025;
        for (let i = -2; i <= 2; i++) line(c, d.x - 0.18, d.y + i * 0.07, d.x + 0.18, d.y + i * 0.07);
        break;
      }
      case 'puddle': {
        const r = v ?? 0.4;
        c.fillStyle = 'rgba(70,120,150,0.30)'; c.beginPath(); c.ellipse(d.x, d.y, r, r * 0.75, 0.4, 0, 7); c.fill();
        c.strokeStyle = 'rgba(200,235,255,0.25)'; c.lineWidth = 0.025; c.beginPath(); c.ellipse(d.x, d.y, r * 0.8, r * 0.55, 0.4, 3.6, 5.4); c.stroke();
        const t = (now * 0.5 + noise(d.x * 9 + d.y)) % 1;
        c.strokeStyle = `rgba(200,235,255,${0.3 * (1 - t)})`; c.beginPath(); c.ellipse(d.x, d.y, r * 0.8 * t, r * 0.6 * t, 0.4, 0, 7); c.stroke();
        break;
      }
      case 'debris': {
        for (let i = 0; i < 6; i++) {
          const a = noise(d.x * 17 + d.y * 5 + i), b = noise(d.x * 3 + d.y * 29 + i * 2), s = 0.04 + noise(i * 5 + d.x) * 0.07;
          c.fillStyle = i % 3 === 0 ? '#59606b' : '#2f353d';
          c.beginPath(); c.moveTo(d.x + (a - 0.5) * 0.7, d.y + (b - 0.5) * 0.7); c.lineTo(d.x + (a - 0.5) * 0.7 + s, d.y + (b - 0.5) * 0.7 + s * 0.3); c.lineTo(d.x + (a - 0.5) * 0.7 + s * 0.4, d.y + (b - 0.5) * 0.7 + s); c.closePath(); c.fill();
        }
        break;
      }
      case 'cable': {
        const len = v ?? 2;
        c.lineCap = 'round';
        for (const [w, col] of [[0.07, '#0b0e12'], [0.025, '#34414f']] as [number, string][]) {
          c.strokeStyle = col; c.lineWidth = w; c.beginPath();
          for (let i = 0; i <= 12; i++) {
            const t = i / 12, off = Math.sin(t * 6 + d.x * 3) * 0.12;
            const px = ax === 'x' ? d.x + t * len : d.x + off, py = ax === 'x' ? d.y + off : d.y + t * len;
            i ? c.lineTo(px, py) : c.moveTo(px, py);
          }
          c.stroke();
        }
        c.lineCap = 'butt'; break;
      }
      case 'stain': {
        const r = v ?? 0.35;
        c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(d.x, d.y, r, r * 0.8, 0.7, 0, 7); c.fill();
        c.strokeStyle = 'rgba(120,70,35,0.25)'; c.lineWidth = 0.03; c.beginPath(); c.ellipse(d.x, d.y, r * 0.7, r * 0.55, 0.7, 0, 7); c.stroke();
        break;
      }
      case 'grate': {
        c.fillStyle = '#080b0e'; c.fillRect(d.x - 0.32, d.y - 0.32, 0.64, 0.64);
        c.strokeStyle = 'rgba(140,155,170,0.4)'; c.lineWidth = 0.025;
        for (let i = -2; i <= 2; i++) { line(c, d.x + i * 0.12, d.y - 0.32, d.x + i * 0.12, d.y + 0.32); line(c, d.x - 0.32, d.y + i * 0.12, d.x + 0.32, d.y + i * 0.12); }
        c.strokeRect(d.x - 0.32, d.y - 0.32, 0.64, 0.64);
        break;
      }
    }
  });
}
/** The cell at which a flat floor deco should be painted (its far end, so neighbours can't cover it). */
export function floorDecoCell(d: Deco): [number, number] {
  const len = d.k === 'stripe' ? d.v ?? 1 : d.k === 'cable' ? d.v ?? 2 : 0;
  const ax = d.f ?? 'x';
  return [Math.floor(d.x + (ax === 'x' ? Math.max(0, len - 0.01) : 0)), Math.floor(d.y + (ax === 'y' ? Math.max(0, len - 0.01) : 0))];
}
export const drawFloorDeco = floorDeco;

// ------------------------------------------------------------------ solid props: crates & machines
export function drawCrate(g: Gfx, x: number, y: number, now: number) {
  const c = g.ctx; const kind = Math.floor(noise(x * 7.7 + y * 3.1) * 3); // 0 wood, 1 steel, 2 hazard
  const T = RAISED_H;
  const pal = [['#9a7646', '#6f5230', '#543e24'], ['#5d7387', '#415363', '#2f3d49'], ['#c98a2b', '#8f6119', '#6b4811']][kind];
  g.box(x, y, -0.5, T, pal[0], pal[1], pal[2], 'rgba(0,0,0,0.45)');
  for (const face of ['y', 'x'] as const) {
    withFace(g, x, y, face, () => {
      c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.025;
      if (kind === 0) { for (const v of [0.25, 0.5, 0.75]) line(c, 0, v, 1, v); c.lineWidth = 0.05; c.strokeRect(0.04, 0.04, 0.92, 0.92); c.lineWidth = 0.04; line(c, 0.06, 0.06, 0.94, 0.94); line(c, 0.94, 0.06, 0.06, 0.94); }
      else if (kind === 1) { for (let i = 1; i < 7; i++) line(c, i / 7, 0.02, i / 7, 0.98); c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 0.04; c.strokeRect(0.02, 0.02, 0.96, 0.96); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0.3, 0.4, 0.4, 0.2); text(g, 'C-' + (10 + Math.floor(noise(x + y * 3) * 80)), 0.5, 0.5, 0.11, '#c8d4df'); }
      else { for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#14161a' : 'rgba(0,0,0,0)'; c.fillRect(0, i * 0.12 - 0.04, 1, 0.08); } c.strokeStyle = '#14161a'; c.lineWidth = 0.05; c.strokeRect(0.04, 0.04, 0.92, 0.92); text(g, '⚠', 0.5, 0.5, 0.3, '#14161a'); }
    });
  }
  withFloor(g, T + 0.002, () => {
    c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 0.03;
    if (kind === 0) { for (const t of [0.33, 0.66]) line(c, x + t, y, x + t, y + 1); c.strokeRect(x + 0.04, y + 0.04, 0.92, 0.92); }
    else c.strokeRect(x + 0.1, y + 0.1, 0.8, 0.8);
  });
  void now;
}

export function drawMachine(g: Gfx, x: number, y: number, now: number) {
  const c = g.ctx; const kind = Math.floor(noise(x * 5.3 + y * 8.9) * 3);
  g.box(x, y, -0.5, WALL_H, '#46515f', '#29323d', '#1b222b', 'rgba(0,0,0,0.5)');
  for (const face of ['y', 'x'] as const) {
    withFace(g, x, y, face, () => {
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0.08, 0.1, 0.84, 1.6);
      c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 0.02; c.strokeRect(0.08, 0.1, 0.84, 1.6);
      if (kind === 0) { // server rack
        for (let r = 0; r < 9; r++) {
          const v = 0.2 + r * 0.17;
          c.fillStyle = '#10151b'; c.fillRect(0.14, v, 0.72, 0.12);
          for (let k = 0; k < 3; k++) {
            const on = noise(r * 11 + k * 5 + Math.floor(now * (2 + (r % 3))) + x * 3 + (face === 'x' ? 7 : 0)) > 0.4;
            c.fillStyle = on ? ['#7bd96b', '#ffb02e', '#4fe0d0'][(r + k) % 3] : '#222b34';
            c.fillRect(0.2 + k * 0.08, v + 0.04, 0.04, 0.04);
          }
          c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 0.02; for (let k = 0; k < 4; k++) line(c, 0.55 + k * 0.07, v + 0.03, 0.55 + k * 0.07, v + 0.09);
        }
      } else if (kind === 1) { // coolant tank
        for (let i = 1; i < 6; i++) { c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.03; line(c, 0.08 + i * 0.14, 0.1, 0.08 + i * 0.14, 1.7); }
        c.fillStyle = '#05181c'; c.beginPath(); c.arc(0.5, 1.05, 0.3, 0, 7); c.fill();
        const gr = c.createRadialGradient(0.5, 1.05, 0, 0.5, 1.05, 0.3); gr.addColorStop(0, 'rgba(79,224,208,0.7)'); gr.addColorStop(1, 'rgba(20,90,100,0.4)');
        c.fillStyle = gr; c.beginPath(); c.arc(0.5, 1.05, 0.27, 0, 7); c.fill();
        c.fillStyle = 'rgba(220,255,250,0.65)';
        for (let i = 0; i < 3; i++) { const t = (now * 0.35 + i * 0.33 + noise(x + i)) % 1; c.beginPath(); c.arc(0.4 + i * 0.1, 0.8 + t * 0.5, 0.025, 0, 7); c.fill(); }
        c.strokeStyle = '#9aa8b6'; c.lineWidth = 0.05; c.beginPath(); c.arc(0.5, 1.05, 0.3, 0, 7); c.stroke();
        c.fillStyle = '#d9b02a'; c.fillRect(0.3, 0.3, 0.4, 0.08); text(g, 'COOLANT', 0.5, 0.34, 0.06, '#14161a');
      } else { // control console
        const f = noise(Math.floor(now * 8) + x) > 0.94 ? 0.4 : 1;
        c.fillStyle = '#05080b'; c.fillRect(0.15, 0.95, 0.7, 0.6);
        c.fillStyle = `rgba(80,255,200,${0.2 * f})`; c.fillRect(0.18, 0.98, 0.64, 0.54);
        c.strokeStyle = `rgba(120,255,220,${0.9 * f})`; c.lineWidth = 0.02; c.beginPath();
        for (let i = 0; i <= 14; i++) { const u = 0.2 + i * 0.043, vv = 1.25 + Math.sin(now * 2.5 + i * 0.9 + x) * 0.14; i ? c.lineTo(u, vv) : c.moveTo(u, vv); } c.stroke();
        for (let r = 0; r < 2; r++) for (let k = 0; k < 5; k++) { c.fillStyle = (r + k) % 3 === 0 ? '#ff3b4a' : (r + k) % 3 === 1 ? '#ffb02e' : '#4fe0d0'; c.beginPath(); c.arc(0.22 + k * 0.14, 0.7 - r * 0.18, 0.04, 0, 7); c.fill(); }
      }
    });
  }
  withFloor(g, WALL_H + 0.002, () => {
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(x + 0.3, y + 0.5, 0.14, 0, 7); c.fill(); c.beginPath(); c.arc(x + 0.7, y + 0.5, 0.14, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 0.025; c.beginPath(); c.arc(x + 0.3, y + 0.5, 0.14, 0, 7); c.stroke(); c.beginPath(); c.arc(x + 0.7, y + 0.5, 0.14, 0, 7); c.stroke();
  });
}

// ------------------------------------------------------------------ emitters (depth-sorted with entities)
export function drawEmitter(g: Gfx, d: Deco, now: number, effects: number) {
  const c = g.ctx; const seed = noise(d.x * 9.1 + d.y * 4.7);
  if (d.k === 'steam') {
    if (effects < 1) return;
    const n = effects >= 2 ? 6 : 4;
    for (let i = 0; i < n; i++) {
      const t = (now * 0.45 + i / n + seed) % 1;
      const [sx, sy] = g.P(d.x + Math.sin(t * 5 + i) * 0.08, d.y, 0.15 + t * 1.7);
      const r = g.tw * (0.12 + t * 0.34);
      c.globalAlpha = (1 - t) * 0.34; c.drawImage(g.fog, sx - r, sy - r, r * 2, r * 2);
    }
    c.globalAlpha = 1;
  } else if (d.k === 'spark') {
    const period = 2.6 + seed * 2.2; const k = Math.floor((now + seed * 7) / period); const ph = (now + seed * 7) % period;
    if (ph > 0.32) return;
    const z = d.v ?? 1.1; const [sx, sy] = g.P(d.x, d.y, z);
    if (ph < 0.09) { c.globalAlpha = 0.6; c.drawImage(g.tint(g.glow, '#ffe9a0'), sx - g.tw * 0.35, sy - g.tw * 0.35, g.tw * 0.7, g.tw * 0.7); c.globalAlpha = 1; }
    c.strokeStyle = '#ffe9a0'; c.lineWidth = Math.max(1, g.tw * 0.02); c.lineCap = 'round';
    const n = effects >= 1 ? 8 : 4;
    for (let i = 0; i < n; i++) {
      const a = noise(i * 3.1 + k * 13) * Math.PI * 2, sp = 0.5 + noise(i + k) * 0.9;
      const px = sx + Math.cos(a) * ph * sp * g.tw * 1.2, py = sy + Math.sin(a) * ph * sp * g.tw * 0.7 + ph * ph * g.tw * 3;
      c.globalAlpha = 1 - ph / 0.32; line(c, px, py, px - Math.cos(a) * 3, py - Math.sin(a) * 2);
    }
    c.globalAlpha = 1; c.lineCap = 'butt';
  } else if (d.k === 'drip') {
    const period = 1.7 + seed * 0.8; const t = (now + seed * 5) % period;
    if (t < 0.55) {
      const z = 2.3 * (1 - (t / 0.55) ** 2); const [sx, sy] = g.P(d.x, d.y, z);
      c.strokeStyle = 'rgba(190,225,245,0.85)'; c.lineWidth = Math.max(1.5, g.tw * 0.025); line(c, sx, sy, sx, sy + g.tw * 0.07);
    } else if (t < 1.4) {
      const q = (t - 0.55) / 0.85; const [sx, sy] = g.P(d.x, d.y, 0.01);
      c.strokeStyle = `rgba(190,225,245,${0.5 * (1 - q)})`; c.lineWidth = 1.2; c.beginPath(); c.ellipse(sx, sy, g.tw * 0.2 * q, g.th * 0.2 * q, 0, 0, 7); c.stroke();
    }
  }
}

// ------------------------------------------------------------------ lights (overlay, additive)
export function drawLight(g: Gfx, d: Deco, now: number, effects: number, reduced: boolean, panic: boolean) {
  if (effects < 1) return;
  const c = g.ctx; const mode = d.v ?? 0;
  let f = 1;
  if (!reduced) {
    if (mode === 1) f = noise(Math.floor(now * 9) + d.x * 7) > 0.84 ? 0.25 : 0.92;
    if (mode === 2) f = noise(Math.floor(now * 17) + d.x * 3) > 0.55 ? 1 : 0.1;
  } else if (mode > 0) f = 0.75;
  const red = mode === 3;
  if (red) f = panic ? (reduced ? 0.8 : 0.5 + 0.5 * Math.sin(now * 8)) : 0.45;
  const rgb = red ? '255,60,70' : '205,232,255';
  const T = g.P(d.x, d.y, 3.3), L = g.P(d.x - 1.1, d.y + 1.1, 0), R = g.P(d.x + 1.1, d.y - 1.1, 0);
  c.save(); c.globalCompositeOperation = 'lighter';
  // volumetric cone
  const cg = c.createLinearGradient(0, T[1], 0, L[1]);
  cg.addColorStop(0, `rgba(${rgb},${0.0})`); cg.addColorStop(0.15, `rgba(${rgb},${0.05 * f})`); cg.addColorStop(1, `rgba(${rgb},${0.11 * f})`);
  c.fillStyle = cg; c.beginPath(); c.moveTo(T[0] - 3, T[1]); c.lineTo(T[0] + 3, T[1]); c.lineTo(R[0], R[1]); c.lineTo(L[0], L[1]); c.closePath(); c.fill();
  // floor pool
  withFloor(g, 0.01, () => {
    c.globalAlpha = 0.5 * f;
    c.drawImage(g.tint(g.glow, red ? '#ff3c46' : '#cde8ff'), d.x - 1.9, d.y - 1.9, 3.8, 3.8);
  });
  c.restore();
}

// ------------------------------------------------------------------ distant backdrop (seen through the void)
export function drawBackdrop(g: Gfx, W: number, H: number, ox: number, oy: number, now: number, fog: string, effects: number) {
  const c = g.ctx;
  const layers = effects >= 1 ? 3 : 2;
  const period = 1500;
  for (let L = 0; L < layers; L++) {
    const f = [0.10, 0.22, 0.4][L], base = H * [0.56, 0.66, 0.8][L] - oy * f * 0.25, col = shade(fog, [1.5, 2.0, 2.8][L]);
    for (let i = 0; i < 16; i++) {
      const s = noise(i * 13.3 + L * 101);
      const bw = 70 + s * 150, bh = (90 + noise(i * 7 + L * 31) * 260) * (1 + L * 0.35);
      let bx = ((i * 97 + L * 57) % period) + ox * f; bx = ((bx % period) + period) % period - 300;
      if (bx > W + 50 || bx + bw < -50) continue;
      c.fillStyle = col; c.fillRect(bx, base - bh, bw, bh + H);
      c.fillStyle = shade(fog, [1.9, 2.5, 3.4][L]); c.fillRect(bx, base - bh, bw, 3);
      if (L < 2 && i % 3 === 0) { c.fillRect(bx + bw * 0.45, base - bh - 40, 4, 40); c.fillStyle = Math.floor(now * 1.3 + i) % 2 ? '#ff3b4a' : '#4a1016'; c.fillRect(bx + bw * 0.45 - 2, base - bh - 44, 8, 5); }
      if (effects >= 1 && L === 1) {
        for (let r = 0; r < 5; r++) for (let k = 0; k < Math.floor(bw / 22); k++) {
          if (noise(i * 31 + r * 7 + k * 3 + L) > 0.7) { c.fillStyle = noise(i + r + k) > 0.5 ? 'rgba(79,224,208,0.35)' : 'rgba(255,176,46,0.28)'; c.fillRect(bx + 8 + k * 22, base - bh + 14 + r * 26, 9, 6); }
        }
      }
      if (i % 4 === 1) { c.fillStyle = shade(fog, [1.7, 2.3, 3.1][L]); c.fillRect(bx - 80, base - bh * 0.5, bw + 160, 6); }
    }
  }
  const hz = c.createLinearGradient(0, H * 0.55, 0, H);
  hz.addColorStop(0, 'rgba(20,32,44,0)'); hz.addColorStop(1, 'rgba(26,40,54,0.55)');
  c.fillStyle = hz; c.fillRect(0, H * 0.55, W, H * 0.45);
}
