// Articulated low-poly human (male / female) built from boxes, posed on the CPU each frame.
import { Batch, MAT, rgb, mulc, mix } from './batch';
import { Stack, type M4 } from './mat';

export type Sex = 'male' | 'female';
export interface HumanPose {
  x: number; y: number; z: number; // sim coords (z = up)
  face: number; // sim angle of travel (atan2(vy,vx))
  sex: Sex;
  body: string; accent: string; // outfit colours (from the selected skin)
  anim: number; speed: number; grounded: boolean; vz: number; landT: number;
  react: 'none' | 'surprise' | 'fear'; dying: number; won: boolean; now: number;
  lookYaw?: number; // optional head turn (first/third person)
  ghost?: boolean; // glowing translucent-looking replay figure
  hideHead?: boolean; // first person: don't draw the head/hair around the camera
}

const SKIN_TONES = ['#f1c9a5', '#e0ac86', '#c68b63', '#8d5a3b'];
const HAIR = ['#2b1d14', '#5a3a22', '#161616', '#8a5a2a'];
/** scale: whole character height in world units */
export const HUMAN_H = 0.98;

export function drawHuman(b: Batch, o: HumanPose, seed = 0) {
  const bx = (m: M4, w: number, h: number, d: number, c: [number, number, number], mat = 0, em = 0) => (o.ghost ? b.boxM(m, w, h, d, c, MAT.glow, 0.55) : b.boxM(m, w, h, d, c, mat, em));
  const female = o.sex === 'female';
  const skin = rgb(SKIN_TONES[seed % SKIN_TONES.length]);
  const hair = rgb(HAIR[(seed + (female ? 1 : 0)) % HAIR.length]);
  const shirt = rgb(o.body);
  const trim = rgb(o.accent);
  const pants = female ? mulc(mix(rgb('#2a3350'), shirt, 0.12), 1) : mulc(mix(rgb('#2d3340'), trim, 0.25), 1);
  const shoe = mulc(trim, 0.7);

  const moving = o.grounded && o.speed > 0.8;
  const run = Math.min(1, o.speed / 4.4);
  const ph = o.anim * 13;
  const sw = moving ? Math.sin(ph) * (0.75 * run) : 0; // leg/arm swing
  const bob = moving ? Math.abs(Math.sin(ph)) * 0.03 * run : Math.sin(o.anim * 2.2) * 0.004;
  const air = !o.grounded;
  const squash = o.landT > 0 ? o.landT / 0.18 : 0;

  const S = new Stack();
  S.T(o.x, o.z + bob - squash * 0.04, o.y);
  S.RY(Math.PI / 2 - o.face);
  const k = HUMAN_H / 0.98; // currently 1

  // death: topple backwards, sink
  if (o.dying > 0) { const q = Math.min(1, o.dying * 1.6); S.T(0, 0.1 * q, -0.1 * q); S.RX(-q * 1.45); }
  // forward lean while running
  S.push();
  if (moving) S.RX(0.12 * run);
  if (air) S.RX(o.vz > 0 ? -0.05 : 0.1);

  const hipY = 0.46 * k, thigh = 0.22 * k, shin = 0.22 * k;
  const hipW = female ? 0.075 : 0.065;
  const shW = female ? 0.135 : 0.175; // shoulder half-width
  const torsoH = 0.31 * k, torsoD = female ? 0.12 : 0.15;

  // legs
  for (const side of [-1, 1]) {
    const a = air ? (side > 0 ? 0.6 : -0.25) * (o.vz > 0 ? 1 : 0.6) : sw * side;
    const knee = air ? 0.8 : moving ? Math.max(0, -Math.sin(ph) * side) * 0.9 * run + 0.08 : 0.04;
    S.push().T(side * hipW, hipY, 0).RX(a);
    S.push().T(0, -thigh / 2, 0); bx(S.m, female ? 0.095 : 0.11, thigh, 0.11, pants, MAT.cloth); S.pop();
    S.T(0, -thigh, 0).RX(-knee);
    S.push().T(0, -shin / 2, 0); bx(S.m, 0.085, shin, 0.095, pants, MAT.cloth); S.pop();
    S.push().T(0, -shin + 0.02, 0.035); bx(S.m, 0.095, 0.05, 0.17, shoe, MAT.cloth); S.pop();
    S.pop();
  }
  // pelvis
  S.push().T(0, hipY + 0.02, 0); bx(S.m, hipW * 2 + (female ? 0.13 : 0.1), 0.09, torsoD, pants, MAT.cloth);
  S.pop();
  if (female) { S.push().T(0, hipY - 0.04, 0); bx(S.m, 0.26, 0.1, 0.15, shirt, MAT.cloth); S.pop(); } // jacket hem / flare

  // torso (breathing)
  const breathe = Math.sin(o.now * (o.react === 'fear' ? 11 : 2.2)) * 0.006;
  S.T(0, hipY + 0.06, 0);
  if (o.react === 'fear') S.RX(0.12);
  S.push().T(0, torsoH / 2, 0); bx(S.m, shW * 2 + 0.02 + breathe, torsoH, torsoD, shirt, MAT.cloth);
  // jacket stripe / collar accent
  S.push().T(0, 0, torsoD / 2 + 0.004); bx(S.m, 0.035, torsoH * 0.96, 0.006, trim, MAT.cloth); S.pop();
  S.pop();
  // backpack with glowing tension lantern is added by the renderer (tension colour)
  S.push().T(0, torsoH * 0.55, -torsoD / 2 - 0.045); bx(S.m, female ? 0.16 : 0.2, 0.2, 0.08, mulc(trim, 1.1), MAT.cloth); S.pop();

  // arms
  const surprised = o.react === 'surprise' || o.won;
  const afraid = o.react === 'fear';
  for (const side of [-1, 1]) {
    let a = moving ? -sw * side * 1.0 : Math.sin(o.now * 1.6 + side) * 0.03;
    let spread = 0.08;
    let elbow = moving ? 0.5 + Math.max(0, Math.sin(ph) * side) * 0.4 : 0.1;
    if (air) { a = -0.9 * (o.vz > 0 ? 1.4 : 0.8); spread = 0.5; elbow = 0.3; }
    if (surprised) { a = -2.7; spread = 0.35; elbow = 0.15; }
    if (afraid) { a = -1.4; spread = -0.15; elbow = 1.7; }
    S.push().T(side * (shW + 0.03), torsoH - 0.03, 0).RZ(-side * spread).RX(a);
    const ua = 0.17 * k, fa = 0.16 * k;
    S.push().T(0, -ua / 2, 0); bx(S.m, 0.07, ua, 0.075, shirt, MAT.cloth); S.pop();
    S.T(0, -ua, 0).RX(-elbow);
    S.push().T(0, -fa / 2, 0); bx(S.m, 0.062, fa, 0.065, female ? skin : shirt, female ? MAT.skin : MAT.cloth); S.pop();
    S.push().T(0, -fa - 0.02, 0); bx(S.m, 0.06, 0.06, 0.06, skin, MAT.skin); S.pop();
    S.pop();
  }

  // head
  if (!o.hideHead) {
    S.T(0, torsoH + 0.035, 0);
    if (o.lookYaw) S.RY(o.lookYaw);
    if (surprised) S.RX(-0.25); else if (afraid) S.RX(0.15); else if (o.dying > 0) S.RX(-0.3);
    S.push().T(0, 0.025, 0); bx(S.m, 0.055, 0.05, 0.055, skin, MAT.skin); S.pop(); // neck
    S.T(0, 0.12, 0);
    const hs = female ? 0.15 : 0.165;
    bx(S.m, hs, hs * 1.08, hs * 1.02, skin, MAT.skin);
    // face: eyes + brows + mouth (front = +Z)
    const eyeY = 0.012, ez = hs * 0.51;
    const open = o.dying > 0 ? 0.01 : (Math.floor(o.now * 1.3 + seed) % 5 === 0 && (o.now * 1.3) % 1 < 0.1) ? 0.006 : surprised ? 0.034 : afraid ? 0.03 : 0.022;
    for (const side of [-1, 1]) {
      S.push().T(side * 0.036, eyeY, ez); bx(S.m, 0.03, open + 0.004, 0.006, rgb('#f6f6f6'), MAT.glow, 0.2);
      S.T(0, 0, 0.004); bx(S.m, 0.014, Math.min(open, 0.02), 0.006, rgb('#1a1410'), MAT.glow, 0.0); S.pop();
      S.push().T(side * 0.036, eyeY + 0.03 + (afraid || surprised ? 0.012 : 0), ez);
      S.RZ(afraid ? -side * 0.35 : 0); bx(S.m, 0.036, 0.007, 0.006, hair, MAT.glow); S.pop();
    }
    S.push().T(0, -0.045, ez); bx(S.m, surprised ? 0.026 : afraid ? 0.04 : 0.036, surprised ? 0.03 : 0.008, 0.006, rgb(female ? '#a8434d' : '#6a3a34'), MAT.glow); S.pop();
    // hair
    S.push().T(0, hs * 0.5, -0.004); bx(S.m, hs * 1.06, hs * 0.26, hs * 1.08, hair, MAT.cloth); S.pop();
    if (female) {
      S.push().T(0, -0.01, -hs * 0.5 - 0.01); bx(S.m, hs * 1.04, hs * 1.0, 0.04, hair, MAT.cloth); S.pop();
      const sway = Math.sin(o.now * 3 + o.anim * 6) * 0.3 * (moving ? 1 : 0.2);
      S.push().T(0, -0.01, -hs * 0.55).RX(0.4 + (moving ? 0.5 * run : 0) + sway * 0.2).RY(sway * 0.5);
      S.T(0, -0.07, -0.01); bx(S.m, 0.05, 0.16, 0.05, hair, MAT.cloth); S.pop();
    } else {
      S.push().T(0, hs * 0.1, -hs * 0.5 + 0.005); bx(S.m, hs * 1.04, hs * 0.5, 0.03, hair, MAT.cloth); S.pop();
      for (const side of [-1, 1]) { S.push().T(side * hs * 0.51, hs * 0.18, 0); bx(S.m, 0.014, hs * 0.4, hs * 0.7, hair, MAT.cloth); S.pop(); }
    }
  }
  S.pop();
}
