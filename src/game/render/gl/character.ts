// Stylized articulated 3D human survivor (male / female) with smooth sculpted proportions,
// seamless ellipsoid joints, layered tactical jacket/armor, handheld flashlight, and natural procedural animation.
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
  lookYaw?: number;
  turnBank?: number; // subtle lean into turns
  flashlight?: boolean; // draw tactical flashlight in right hand
  tensionCol?: [number, number, number]; // diegetic backpack status strip color
  dashT?: number; // forward aerodynamic dash-lunge pose
  ghost?: boolean;
  ghostAlpha?: number;
  hideHead?: boolean;
}

const SKIN_TONES = ['#e8ba94', '#d8a078', '#be825c', '#8b5738'];
const HAIR = ['#241812', '#472d18', '#15161b', '#6d4520'];
export const HUMAN_H = 0.98;

export function drawHuman(b: Batch, o: HumanPose, seed = 0) {
  const ga = o.ghostAlpha ?? 0.7;
  const bx = (m: M4, w: number, h: number, d: number, c: [number, number, number], mat = 0, em = 0) =>
    o.ghost ? b.boxM(m, w, h, d, c, MAT.glow, ga) : b.boxM(m, w, h, d, c, mat, em);
  const cy = (m: M4, rB: number, rT: number, h: number, segs: number, c: [number, number, number], mat = 0, em = 0) =>
    o.ghost ? b.cylM(m, rB, rT, h, segs, c, MAT.glow, ga) : b.cylM(m, rB, rT, h, segs, c, mat, em);
  const el = (m: M4, rx: number, ry: number, rz: number, segs: number, rings: number, c: [number, number, number], mat = 0, em = 0) =>
    o.ghost ? b.ellipsoidM(m, rx, ry, rz, segs, rings, c, MAT.glow, ga) : b.ellipsoidM(m, rx, ry, rz, segs, rings, c, mat, em);

  const female = o.sex === 'female';
  const skin = rgb(SKIN_TONES[seed % SKIN_TONES.length]);
  const hair = rgb(HAIR[(seed + (female ? 1 : 0)) % HAIR.length]);
  const rawBody = rgb(o.body);
  const rawAcc = rgb(o.accent);
  // Ground the outfit colors into rich, cinematic PBR tactical fabrics (never flat glowing pastel!)
  const jacket = mix(rawBody, rgb('#18212c'), 0.42);
  const sleeve = mix(rawBody, rgb('#121822'), 0.52);
  const trim = mix(rawAcc, rgb('#0e141c'), 0.18);
  const vest = mix(rgb('#161c25'), rawAcc, 0.16);
  const packCol = rgb('#1b222c');
  const pants = female ? mix(rgb('#1e2638'), rawBody, 0.12) : mix(rgb('#1c222d'), rawAcc, 0.14);
  const boot = rgb('#11161d');
  const glove = rgb('#151b23');
  const coreCol: [number, number, number] = o.tensionCol ?? [0.31, 0.88, 0.82];

  const moving = o.grounded && o.speed > 0.6;
  const run = Math.min(1, o.speed / 4.4);
  const ph = o.anim * 13.5;
  const sw = moving ? Math.sin(ph) * (0.82 * run) : 0;
  const bob = moving ? Math.abs(Math.sin(ph)) * 0.034 * run : Math.sin(o.now * 2.2) * 0.005;
  const air = !o.grounded;
  const squash = o.landT > 0 ? Math.sin((o.landT / 0.18) * Math.PI) : 0;

  const S = new Stack();
  S.T(o.x, o.z + bob - squash * 0.045, o.y);
  S.RY(Math.PI / 2 - o.face);
  const k = HUMAN_H / 0.98;

  // Death topple
  if (o.dying > 0) { const q = Math.min(1, o.dying * 1.6); S.T(0, 0.08 * q, -0.1 * q); S.RX(-q * 1.48); }

  // Athletic lean into sprint, dramatic aerodynamic lunge during Dash & bank into turns
  S.push();
  if (o.turnBank) S.RZ(Math.max(-0.22, Math.min(0.22, o.turnBank)));
  if (o.dashT && o.dashT > 0) S.RX(0.42);
  else if (moving) S.RX(0.16 * run);
  if (air) S.RX(o.vz > 0 ? -0.08 : 0.14);
  if (squash > 0) S.RX(squash * 0.12);

  const hipY = 0.46 * k, thigh = 0.22 * k, shin = 0.22 * k;
  const hipW = female ? 0.072 : 0.068;
  const shW = female ? 0.132 : 0.158;
  const torsoH = 0.31 * k, torsoD = female ? 0.128 : 0.152;

  // ---- Articulated legs with rounded knee joints, tactical guards & treaded boots
  for (const side of [-1, 1]) {
    const a = air ? (side > 0 ? 0.65 : -0.32) * (o.vz > 0 ? 1 : 0.65) : sw * side;
    const knee = air ? 0.85 : moving ? Math.max(0, -Math.sin(ph) * side) * 0.95 * run + 0.1 : 0.06;
    S.push().T(side * hipW, hipY, 0).RX(a);
    S.push().T(0, -thigh / 2, 0); cy(S.m, female ? 0.046 : 0.052, female ? 0.056 : 0.062, thigh, 10, pants, MAT.cloth); S.pop();
    // Rounded knee joint + armored pad
    S.T(0, -thigh, 0);
    el(S.m, 0.046, 0.044, 0.048, 8, 5, pants, MAT.cloth);
    S.push().T(0, 0, 0.036); el(S.m, 0.036, 0.034, 0.022, 8, 4, vest, MAT.metal); S.pop();
    S.RX(-knee);
    S.push().T(0, -shin / 2, 0); cy(S.m, 0.038, 0.046, shin, 10, pants, MAT.cloth); S.pop();
    // Sculpted combat boot + ankle collar + accent tread
    S.push().T(0, -shin + 0.035, 0.01); cy(S.m, 0.045, 0.044, 0.075, 10, boot, MAT.metal); S.pop();
    S.push().T(0, -shin + 0.02, 0.044); el(S.m, 0.046, 0.028, 0.082, 8, 5, boot, MAT.metal); S.pop();
    S.push().T(0, -shin + 0.005, 0.042); bx(S.m, 0.09, 0.016, 0.155, rgb('#232c38'), MAT.cloth); S.pop();
    S.pop();
  }

  // ---- Pelvis, jacket hem & utility belt
  S.push().T(0, hipY + 0.02, 0);
  cy(S.m, female ? 0.12 : 0.118, female ? 0.108 : 0.122, 0.10, 12, pants, MAT.cloth);
  // Tactical belt + pouches + metallic buckle
  S.push().T(0, 0.034, 0); cy(S.m, female ? 0.116 : 0.126, female ? 0.116 : 0.126, 0.034, 12, vest, MAT.metal); S.pop();
  S.push().T(0, 0.034, torsoD * 0.54); bx(S.m, 0.048, 0.036, 0.02, rgb('#8fa2b6'), MAT.metal); S.pop();
  for (const sd of [-1, 1]) {
    S.push().T(sd * 0.115, 0.022, -0.015); bx(S.m, 0.038, 0.056, 0.068, packCol, MAT.cloth); S.pop();
  }
  S.pop();
  if (female) {
    S.push().T(0, hipY - 0.02, 0); cy(S.m, 0.138, 0.112, 0.10, 12, jacket, MAT.cloth); S.pop();
  }

  // ---- Sculpted torso + layered tactical jacket & shoulder yoke
  const breathe = Math.sin(o.now * (o.react === 'fear' ? 11 : 2.2)) * 0.004;
  S.T(0, hipY + 0.06, 0);
  if (o.react === 'fear') S.RX(0.14);
  if (moving) S.RY(Math.sin(ph) * 0.08 * run); // natural athletic torso counter-twist
  S.push().T(0, torsoH / 2, 0);
  // Tapered athletic torso
  cy(S.m, female ? 0.106 : 0.12, female ? 0.136 : 0.162 + breathe, torsoH, 12, jacket, MAT.cloth);
  // Broad sculpted shoulder yoke bridging torso seamlessly into deltoids (eliminates gaps!)
  S.push().T(0, torsoH * 0.36, 0); el(S.m, shW + 0.018, 0.068, torsoD * 0.54, 12, 6, jacket, MAT.cloth); S.pop();
  // Tailored curved tactical vest hugging the torso seamlessly (zero flat-box clipping!)
  S.push().T(0, -0.005, 0);
  cy(S.m, female ? 0.114 : 0.128, female ? 0.140 : 0.164, torsoH * 0.64, 12, vest, MAT.metal);
  S.push().T(0, 0.015, female ? 0.132 : 0.156).RX(female ? 0.08 : 0.11);
  bx(S.m, 0.024, torsoH * 0.56, 0.014, trim, MAT.cloth);
  S.push().T(0, 0.045, 0.006); bx(S.m, 0.052, 0.014, 0.010, coreCol, MAT.glow, 1.0); S.pop();
  S.pop();
  S.pop();
  // Standing tactical jacket collar
  S.push().T(0, torsoH / 2 + 0.012, -0.008); cy(S.m, 0.086, 0.092, 0.05, 12, vest, MAT.cloth); S.pop();
  S.pop();

  // ---- Low-profile matte-carbon tactical backpack + subtle diegetic tension status LED bar
  S.push().T(0, torsoH * 0.52, -torsoD * 0.52 - 0.042);
  bx(S.m, female ? 0.175 : 0.205, 0.22, 0.082, packCol, MAT.cloth);
  S.push().T(0, 0.095, 0); el(S.m, female ? 0.086 : 0.10, 0.036, 0.04, 10, 5, packCol, MAT.cloth); S.pop();
  S.push().T(0, -0.045, -0.044); bx(S.m, female ? 0.13 : 0.155, 0.085, 0.022, vest, MAT.metal); S.pop();
  // Sleek recessed horizontal LED tension indicator bar (tasteful glow, no oversized white blob!)
  S.push().T(0, 0.048, -0.043); bx(S.m, 0.11, 0.026, 0.012, rgb('#0b0f14'), MAT.metal); S.pop();
  S.push().T(0, 0.048, -0.049); bx(S.m, 0.088, 0.014, 0.008, coreCol, MAT.glow, 1.15); S.pop();
  // Shoulder harness straps wrapping cleanly over the yoke
  for (const sd of [-1, 1]) {
    S.push().T(sd * 0.068, 0.105, 0.062); bx(S.m, 0.028, 0.028, 0.13, rgb('#10151c'), MAT.cloth); S.pop();
  }
  S.pop();

  // ---- Seamless articulated arms with ellipsoid deltoids, elbows, cuffs & handheld flashlight
  const surprised = o.react === 'surprise' || o.won;
  const afraid = o.react === 'fear';
  for (const side of [-1, 1]) {
    const holdsLight = !!o.flashlight && side === -1 && !surprised && !afraid && o.dying <= 0 && !(o.dashT && o.dashT > 0);
    let a = o.dashT && o.dashT > 0 ? 0.92 : holdsLight ? -0.78 : (moving ? -sw * side * 1.02 : Math.sin(o.now * 1.6 + side) * 0.035);
    let spread = o.dashT && o.dashT > 0 ? 0.24 : holdsLight ? 0.05 : 0.08;
    let elbow = o.dashT && o.dashT > 0 ? 0.25 : holdsLight ? 0.68 : (moving ? 0.55 + Math.max(0, Math.sin(ph) * side) * 0.45 : 0.22);
    if (air && !holdsLight) { a = -0.92 * (o.vz > 0 ? 1.3 : 0.8); spread = 0.45; elbow = 0.34; }
    if (surprised) { a = -2.65; spread = 0.34; elbow = 0.15; }
    if (afraid) { a = -1.45; spread = -0.14; elbow = 1.72; }
    // Anchor inside the shoulder yoke so zero gap is visible from any angle!
    S.push().T(side * (shW - 0.006), torsoH - 0.032, 0).RZ(-side * spread).RX(a);
    // Smooth rounded deltoid shoulder pad
    el(S.m, 0.052, 0.052, 0.052, 10, 6, vest, MAT.cloth);
    const ua = 0.17 * k, fa = 0.16 * k;
    S.push().T(0, -ua / 2, 0); cy(S.m, 0.036, 0.044, ua, 10, sleeve, MAT.cloth); S.pop();
    // Accent arm-band stripe
    S.push().T(0, -ua * 0.38, 0); cy(S.m, 0.042, 0.043, 0.028, 10, trim, MAT.cloth); S.pop();
    // Smooth elbow joint
    S.T(0, -ua, 0);
    el(S.m, 0.035, 0.035, 0.035, 8, 5, sleeve, MAT.cloth);
    S.RX(-elbow);
    S.push().T(0, -fa / 2, 0); cy(S.m, 0.030, 0.035, fa, 10, female ? skin : sleeve, female ? MAT.skin : MAT.cloth); S.pop();
    // Sculpted gloved hand
    S.push().T(0, -fa - 0.022, 0.006); el(S.m, 0.029, 0.036, 0.032, 8, 5, glove, MAT.cloth); S.pop();
    // Handheld tactical flashlight with metallic bezel & warm bright lens
    if (holdsLight && !o.ghost) {
      S.push().T(0, -fa - 0.026, 0.058).RX(Math.PI / 2);
      b.cylM(S.m, 0.017, 0.023, 0.135, 10, rgb('#182028'), MAT.metal);
      S.T(0, 0.072, 0);
      b.cylM(S.m, 0.021, 0.021, 0.014, 10, [1.0, 0.95, 0.82], MAT.glow, 1.9);
      S.pop();
    }
    S.pop();
  }

  // ---- Smooth sculpted human head (ellipsoid cranium + jaw + contoured layered hair)
  if (!o.hideHead) {
    S.T(0, torsoH + 0.032, 0);
    if (o.lookYaw) S.RY(o.lookYaw);
    if (surprised) S.RX(-0.22); else if (afraid) S.RX(0.15); else if (o.dying > 0) S.RX(-0.3);
    // Neck
    S.push().T(0, 0.028, 0); cy(S.m, 0.036, 0.033, 0.058, 10, skin, MAT.skin); S.pop();
    S.T(0, 0.128, 0.004);
    const hs = female ? 0.146 : 0.158;
    // Smooth organic cranium & chin (UV ellipsoid — zero blocky corners!)
    el(S.m, hs * 0.50, hs * 0.58, hs * 0.54, 12, 8, skin, MAT.skin);
    // Ears
    for (const sd of [-1, 1]) {
      S.push().T(sd * hs * 0.49, -0.005, -0.005); el(S.m, 0.014, 0.024, 0.018, 6, 4, skin, MAT.skin); S.pop();
    }
    // Expressive face features contoured cleanly into cranium (front = +Z)
    const eyeY = 0.008, ez = hs * 0.49;
    const open = o.dying > 0 ? 0.007 : (Math.floor(o.now * 1.3 + seed) % 5 === 0 && (o.now * 1.3) % 1 < 0.1) ? 0.005 : surprised ? 0.024 : afraid ? 0.022 : 0.016;
    // Subtle nose bridge
    S.push().T(0, -0.010, hs * 0.54); el(S.m, 0.011, 0.017, 0.012, 6, 4, skin, MAT.skin); S.pop();
    for (const side of [-1, 1]) {
      S.push().T(side * 0.028, eyeY, ez); el(S.m, 0.014, open * 0.6 + 0.004, 0.007, 6, 4, rgb('#eef3fa'), MAT.glow, 0.15);
      S.T(0, 0, 0.005); el(S.m, 0.008, Math.min(open * 0.52, 0.009), 0.005, 6, 4, rgb('#141820'), MAT.generic, 0); S.pop();
      S.push().T(side * 0.028, eyeY + 0.021 + (afraid || surprised ? 0.008 : 0), ez + 0.004);
      S.RZ(afraid ? -side * 0.34 : 0); bx(S.m, 0.028, 0.006, 0.007, hair, MAT.cloth); S.pop();
    }
    S.push().T(0, -0.038, ez * 0.96); bx(S.m, surprised ? 0.018 : afraid ? 0.030 : 0.024, surprised ? 0.018 : 0.006, 0.007, rgb(female ? '#a4444d' : '#6c3e36'), MAT.cloth); S.pop();
    // Contoured rounded hair crown + back volume (looks super natural from 3rd-person behind!)
    S.push().T(0, hs * 0.18, -hs * 0.08); el(S.m, hs * 0.54, hs * 0.48, hs * 0.56, 12, 7, hair, MAT.cloth); S.pop();
    S.push().T(0, hs * 0.34, hs * 0.06); el(S.m, hs * 0.48, hs * 0.26, hs * 0.44, 10, 5, hair, MAT.cloth); S.pop();
    if (female) {
      S.push().T(0, -0.015, -hs * 0.34); el(S.m, hs * 0.48, hs * 0.42, hs * 0.26, 10, 6, hair, MAT.cloth); S.pop();
      const sway = Math.sin(o.now * 3.2 + o.anim * 6.5) * 0.28 * (moving ? 1 : 0.2);
      S.push().T(0, 0.0, -hs * 0.54).RX(0.38 + (moving ? 0.55 * run : 0) + sway * 0.2).RY(sway * 0.45);
      S.T(0, -0.09, -0.015); cy(S.m, 0.018, 0.038, 0.20, 10, hair, MAT.cloth); S.pop();
    } else {
      S.push().T(0, 0.01, -hs * 0.30); el(S.m, hs * 0.50, hs * 0.34, hs * 0.28, 10, 5, hair, MAT.cloth); S.pop();
    }
  }
  S.pop();
}

/** Towering biomechanical Cyber-Stalker Hunter & 4 Boss Archetype 3D Silhouettes. */
export function drawStalker(
  b: Batch,
  o: {
    x: number; y: number; z: number; yaw: number; anim: number;
    state: 'patrol' | 'alert' | 'chase' | 'search';
    stunT: number; now: number;
    bossKind?: 'none' | 'screamer' | 'wraith' | 'warden' | 'apex';
    phaseT?: number;
  },
) {
  const bk = o.bossKind ?? 'none';
  const stunned = o.stunT > 0;
  const phasing = (o.phaseT ?? 0) > 0;
  const chasing = o.state === 'chase' && !stunned;
  const searching = o.state === 'search' && !stunned;
  const spd = stunned ? 0 : chasing ? 1.0 : searching ? 0.72 : o.state === 'alert' ? 0.15 : 0.55;
  const ph = o.anim * (chasing ? 13 : searching ? 10 : 8.5);
  const sw = Math.sin(ph) * 0.72 * spd;
  const jitter = stunned ? Math.sin(o.now * 55) * 0.045 : phasing ? Math.sin(o.now * 68) * 0.075 : 0;

  // Per-archetype chassis palette & glowing core signatures!
  const obsidian = bk === 'screamer' ? rgb('#8d8678') : bk === 'wraith' ? rgb('#10081c') : bk === 'apex' ? rgb('#141016') : rgb('#0b0e14');
  const armor = bk === 'screamer' ? rgb('#cfc6b4') : bk === 'wraith' ? rgb('#271242') : bk === 'warden' ? rgb('#2a151a') : bk === 'apex' ? rgb('#362814') : rgb('#1b222e');
  const darkMetal = bk === 'screamer' ? rgb('#4b453c') : bk === 'wraith' ? rgb('#170b2a') : bk === 'apex' ? rgb('#1c150c') : rgb('#121720');
  const trimGold = rgb('#ffd452');
  const core: [number, number, number] = stunned
    ? [0.28, 1.85, 2.4]
    : bk === 'screamer'
      ? (chasing ? [2.6, 0.85, 0.18] : [2.1, 1.35, 0.35])
      : bk === 'wraith'
        ? (chasing ? [2.4, 0.32, 2.55] : [1.65, 0.42, 2.35])
        : bk === 'apex'
          ? (chasing ? [2.7, 0.25, 0.22] : [2.5, 1.85, 0.32])
          : chasing ? [2.5, 0.16, 0.22] : searching ? [2.2, 0.55, 0.18] : [1.65, 0.16, 0.22];

  const sc = bk === 'apex' ? 1.24 : bk === 'warden' ? 1.18 : bk === 'screamer' ? 1.12 : 1.0;
  const hoverZ = bk === 'wraith' ? 0.22 + Math.sin(o.now * 3.4) * 0.09 : 0;

  const S = new Stack();
  S.T(o.x + jitter, o.z + hoverZ + (chasing ? Math.abs(Math.sin(ph)) * 0.05 : 0), o.y);
  S.RY(Math.PI / 2 - o.yaw);
  if (sc !== 1) S.S(sc, sc, sc);

  // Legs (Phantom Wraith floats with tattered shadow cloak tendrils instead of heavy feet!)
  const hipY = 0.62;
  if (bk === 'wraith') {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + o.now * 1.4;
      S.push().T(Math.cos(a) * 0.12, hipY - 0.26 + Math.sin(o.now * 5 + k) * 0.04, Math.sin(a) * 0.12).RX(Math.sin(o.now * 4 + k) * 0.24);
      b.cylM(S.m, 0.015, 0.055, 0.52, 6, armor, MAT.cloth);
      S.pop();
    }
  } else {
    for (const side of [-1, 1]) {
      S.push().T(side * 0.105, hipY, 0).RX(sw * side + (stunned ? side * 0.12 : 0));
      S.push().T(0, -0.16, 0); b.cylM(S.m, 0.046, 0.064, 0.32, 8, armor, MAT.metal); S.pop();
      S.T(0, -0.32, 0).RX(-0.42 - Math.max(0, -sw * side) * 0.45);
      b.ellipsoidM(S.m, 0.05, 0.05, 0.05, 8, 5, obsidian, MAT.metal);
      S.push().T(0, -0.16, 0); b.cylM(S.m, 0.034, 0.048, 0.32, 8, darkMetal, MAT.metal); S.pop();
      S.push().T(0, -0.31, 0.045); b.boxM(S.m, 0.09, 0.046, 0.17, armor, MAT.metal); S.pop();
      S.pop();
    }
  }

  // Hunched armored torso + glowing reactor core + boss-specific back rigging
  S.T(0, hipY + 0.04, 0);
  S.RX(stunned ? -0.22 + Math.sin(o.now * 38) * 0.12 : chasing ? 0.34 : 0.18);
  S.push().T(0, 0.21, 0);
  b.cylM(S.m, 0.11, 0.19, 0.42, 10, obsidian, MAT.metal);
  b.boxM(S.m, bk === 'warden' ? 0.34 : 0.28, 0.24, 0.23, armor, MAT.metal);
  S.push().T(0, 0.02, 0.12); b.boxM(S.m, 0.15, 0.085, 0.028, core, MAT.glow, stunned ? 2.2 : 2.1); S.pop();
  for (let r = 0; r < 3; r++) {
    S.push().T(0, -0.08 + r * 0.09, -0.13).RX(-0.45);
    b.boxM(S.m, 0.055, 0.11, 0.045, bk === 'apex' ? trimGold : armor, MAT.metal);
    S.pop();
  }
  // Twin Warden shoulder searchlight turrets OR Apex Sovereign glowing wing fins!
  if (bk === 'warden' || bk === 'apex') {
    for (const side of [-1, 1]) {
      S.push().T(side * 0.24, 0.18, -0.04).RZ(-side * 0.25);
      b.boxM(S.m, 0.12, 0.18, 0.16, bk === 'apex' ? trimGold : armor, MAT.metal);
      S.push().T(0, 0.03, 0.09); b.cylM(S.m, 0.045, 0.045, 0.04, 8, core, MAT.glow, 2.2); S.pop();
      S.pop();
    }
  }
  S.pop();

  // Long clawed cyber-arms with spiked shoulder pauldrons
  const armLen = bk === 'screamer' ? 0.38 : 0.32;
  for (const side of [-1, 1]) {
    const reach = stunned ? -0.35 + Math.sin(o.now * 42 + side) * 0.25 : chasing ? -1.18 - sw * side * 0.55 : -0.35 - sw * side * 0.45;
    S.push().T(side * (bk === 'warden' ? 0.25 : 0.21), 0.36, 0).RZ(-side * 0.18).RX(reach);
    b.ellipsoidM(S.m, 0.082, 0.072, 0.082, 8, 5, armor, MAT.metal);
    S.push().T(0, -armLen * 0.5, 0); b.cylM(S.m, 0.036, 0.048, armLen, 8, obsidian, MAT.metal); S.pop();
    S.T(0, -armLen, 0).RX(chasing ? -0.55 : -0.28);
    S.push().T(0, -0.15, 0); b.cylM(S.m, 0.026, 0.036, 0.30, 8, darkMetal, MAT.metal); S.pop();
    S.push().T(0, -0.33, 0.03); b.boxM(S.m, 0.03, 0.19, 0.058, core, MAT.glow, 1.55); S.pop();
    S.pop();
  }

  // Head / Boss Crown silhouette!
  S.T(0, 0.48, 0.06);
  if (stunned) S.RY(Math.sin(o.now * 32) * 0.45);
  if (bk === 'screamer') {
    // Blind Screamer: pale bone skull + flared acoustic echolocation horn-dish!
    b.ellipsoidM(S.m, 0.10, 0.12, 0.12, 10, 6, armor, MAT.metal);
    S.push().T(0, 0.02, 0.10).RX(Math.PI / 2);
    b.cylM(S.m, 0.04, 0.17, 0.14, 10, darkMetal, MAT.metal);
    b.cylM(S.m, 0.03, 0.12, 0.04, 10, core, MAT.glow, 2.5);
    S.pop();
  } else if (bk === 'wraith') {
    // Phantom Wraith: horned obsidian mask + 3 glowing violet eyes
    b.ellipsoidM(S.m, 0.11, 0.14, 0.12, 10, 6, obsidian, MAT.metal);
    for (const [ex, ey] of [[-0.045, 0.01], [0.045, 0.01], [0, 0.055]]) {
      S.push().T(ex, ey, 0.115); b.ellipsoidM(S.m, 0.02, 0.018, 0.016, 6, 4, core, MAT.glow, 2.6); S.pop();
    }
    for (const side of [-1, 1]) {
      S.push().T(side * 0.08, 0.13, -0.02).RZ(-side * 0.35);
      b.cylM(S.m, 0.025, 0.004, 0.18, 6, armor, MAT.metal);
      S.pop();
    }
  } else if (bk === 'apex') {
    // Floor 100 Apex Overseer: gilded-obsidian crown + spinning sovereign halo!
    b.ellipsoidM(S.m, 0.115, 0.135, 0.13, 10, 6, obsidian, MAT.metal);
    S.push().T(0, 0.015, 0.12); b.boxM(S.m, 0.155, 0.038, 0.03, core, MAT.glow, 2.6); S.pop();
    S.push().T(0, 0.20, -0.02).RY(o.now * 2.6);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      S.push().T(Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18);
      b.boxM(S.m, 0.055, 0.024, 0.024, trimGold, MAT.glow, 2.1);
      S.pop();
    }
    S.pop();
  } else {
    b.ellipsoidM(S.m, 0.105, 0.125, 0.13, 10, 6, obsidian, MAT.metal);
    S.push().T(0, 0.01, 0.115); b.boxM(S.m, 0.135, 0.032, 0.028, core, MAT.glow, 2.4); S.pop();
  }
  S.pop();
}

/** Hovering Armored Recon Hunter Drone accompanying Twin Warden & Floor 100 Apex Bosses. */
export function drawBossDrone(
  b: Batch,
  o: { x: number; y: number; z: number; yaw: number; anim: number; alert: number; stunT: number; now: number },
) {
  const stunned = o.stunT > 0;
  const hot = !stunned && o.alert > 0.25;
  const bob = stunned ? -0.35 + Math.sin(o.now * 45) * 0.03 : Math.sin(o.now * 4.5) * 0.09;
  const eyeCol: [number, number, number] = stunned ? [0.28, 1.85, 2.4] : hot ? [2.6, 0.18, 0.22] : [2.2, 0.95, 0.22];
  const S = new Stack();
  S.T(o.x, o.z + 1.32 + bob, o.y).RY(Math.PI / 2 - o.yaw).RX(stunned ? 0.35 : 0.12);
  // Central armored saucer body + red optical lens
  b.ellipsoidM(S.m, 0.24, 0.12, 0.24, 10, 6, rgb('#18202c'), MAT.metal);
  b.cylM(S.m, 0.28, 0.24, 0.05, 10, rgb('#2a3444'), MAT.metal);
  S.push().T(0, -0.02, 0.21); b.ellipsoidM(S.m, 0.075, 0.065, 0.05, 8, 5, eyeCol, MAT.glow, 2.4); S.pop();
  // Twin side rotor booms with spinning blades
  for (const side of [-1, 1]) {
    S.push().T(side * 0.30, 0.04, 0);
    b.boxM(S.m, 0.18, 0.035, 0.04, rgb('#141a24'), MAT.metal);
    S.push().T(side * 0.08, 0.04, 0).RY(o.now * (stunned ? 2 : 24) * side);
    b.boxM(S.m, 0.26, 0.012, 0.035, rgb('#6a7b8e'), MAT.metal);
    b.boxM(S.m, 0.035, 0.012, 0.26, rgb('#6a7b8e'), MAT.metal);
    S.pop();
    S.pop();
  }
  S.pop();
}
