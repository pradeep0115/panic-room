import type { Sim } from '../../engine/sim';
import { WALL_H } from './world3d';

export type CamMode = 'classic' | 'iso' | 'third' | 'first' | 'visitor';
export const CAM_ORDER: CamMode[] = ['third', 'first', 'iso', 'visitor', 'classic'];
export const CAM_NAMES: Record<CamMode, string> = {
  classic: 'CLASSIC 2.5D', iso: 'ISOMETRIC 3D', third: 'THIRD PERSON', first: 'FIRST PERSON', visitor: 'VISITOR (SPECTATOR)',
};
export const ISO_YAW = (225 * Math.PI) / 180;

export interface CamState {
  yaw: number; pitch: number; // player-controlled (sim-space yaw: forward = (cos yaw, sin yaw))
  ex: number; ey: number; ez: number; tx: number; ty: number; tz: number; fov: number; dist: number; useDist: number; roll: number; init: boolean;
  orbit: number; // visitor auto-orbit
}
export const newCam = (): CamState => ({ yaw: ISO_YAW, pitch: 0.3, ex: 0, ey: 5, ez: 0, tx: 0, ty: 0, tz: 0, fov: 0.9, dist: 3.3, useDist: 3.3, roll: 0, init: false, orbit: 0 });

function wallBlocks(sim: Sim, x: number, y: number, h: number) {
  const c = sim.cells[Math.floor(y)]?.[Math.floor(x)];
  if (!c) return false;
  return (c.kind === 'wall' || c.closed || c.ch === 'M') && h < WALL_H;
}

/** Writes eye/target/fov for the chosen mode. Everything is in GL space (x, y-up, z = sim y). */
export function updateCamera(
  cs: CamState, mode: CamMode, sim: Sim, dt: number, snap: boolean, aspect: number, shake: number,
  focus?: { x: number; y: number } | null, reducedBob = false,
) {
  const p = sim.player;
  const lerp = (a: number, b: number, k: number) => a + (b - a) * (snap ? 1 : 1 - Math.exp(-k * dt));
  const speed = Math.hypot(p.vx, p.vy);
  const panicBoost = sim.panic.active && !reducedBob ? 0.08 : 0;
  const dashBoost = p.dashT > 0 && !reducedBob ? 0.10 : 0;
  const speedFov = !reducedBob ? Math.min(0.06, (speed / 4.4) * 0.045) + panicBoost + dashBoost : 0;
  // Subtle look-ahead in movement direction in third-person for responsive game feel
  const lead = mode === 'third' && !focus ? 0.22 : 0;
  const px = focus ? p.x * 0.45 + focus.x * 0.55 : p.x + (p.vx / 4.4) * lead;
  const pz = focus ? p.y * 0.45 + focus.y * 0.55 : p.y + (p.vy / 4.4) * lead;
  const py = p.z;
  let ex = cs.ex, ey = cs.ey, ez = cs.ez, tx = cs.tx, ty = cs.ty, tz = cs.tz, fov = cs.fov;
  if (p.hiding) {
    // Tense inside-locker peek camera looking out through the slatted metal vent door!
    const hyaw = p.face;
    const hEx = p.x + Math.cos(hyaw) * 0.26;
    const hEz = p.y + Math.sin(hyaw) * 0.26;
    const hEy = py + 0.96 + Math.sin(p.anim * 2.8) * 0.009;
    ex = lerp(ex, hEx, 14); ey = lerp(ey, hEy, 14); ez = lerp(ez, hEz, 14);
    tx = lerp(tx, hEx + Math.cos(hyaw) * 3.2, 14);
    ty = lerp(ty, hEy - 0.06, 14);
    tz = lerp(tz, hEz + Math.sin(hyaw) * 3.2, 14);
    fov = lerp(fov, 1.02, 10);
    cs.roll = lerp(cs.roll, 0, 10);
  } else if (mode === 'iso' || mode === 'classic') {
    const yaw = ISO_YAW; const pitch = 0.92; const d = aspect < 1 ? 17 : 13;
    tx = lerp(tx, px, 6); ty = lerp(ty, py + 0.4, 6); tz = lerp(tz, pz, 6);
    ex = tx - Math.cos(yaw) * Math.cos(pitch) * d; ez = tz - Math.sin(yaw) * Math.cos(pitch) * d; ey = ty + Math.sin(pitch) * d;
    fov = lerp(fov, 0.55, 5);
    cs.roll = lerp(cs.roll, 0, 8);
  } else if (mode === 'third') {
    const d = cs.dist; const pitch = cs.pitch;
    tx = lerp(tx, px, focus ? 6 : 12); ty = lerp(ty, py + 0.66, 10); tz = lerp(tz, pz, focus ? 6 : 12);
    let ddx = -Math.cos(cs.yaw) * Math.cos(pitch), ddz = -Math.sin(cs.yaw) * Math.cos(pitch), ddy = Math.sin(pitch);
    // Smooth spring-damped wall collision pull-in (fast pull-in, smooth ease-out)
    let wantUse = d;
    for (let t = 0.3; t <= d; t += 0.14) { if (wallBlocks(sim, tx + ddx * t, tz + ddz * t, ty + ddy * t)) { wantUse = Math.max(0.65, t - 0.25); break; } }
    cs.useDist = lerp(cs.useDist, wantUse, wantUse < cs.useDist ? 22 : 7);
    const use = cs.useDist;
    // Shoulder offset (right vector) + subtle strafe roll
    const rx = -Math.sin(cs.yaw), rz = Math.cos(cs.yaw);
    const strafe = (p.vx * rx + p.vy * rz) / 4.4;
    cs.roll = lerp(cs.roll, reducedBob ? 0 : -strafe * 0.025, 8);
    ex = tx + ddx * use + rx * 0.24; ez = tz + ddz * use + rz * 0.24; ey = ty + ddy * use;
    fov = lerp(fov, 0.94 + speedFov, 6);
  } else if (mode === 'first') {
    const bob = p.grounded && !reducedBob ? Math.sin(p.anim * 13.5) * 0.016 * Math.min(1, speed / 4) : 0;
    const sway = p.grounded && !reducedBob ? Math.cos(p.anim * 6.75) * 0.008 * Math.min(1, speed / 4) : 0;
    const rx = -Math.sin(cs.yaw), rz = Math.cos(cs.yaw);
    const strafe = (p.vx * rx + p.vy * rz) / 4.4;
    cs.roll = lerp(cs.roll, reducedBob ? 0 : -strafe * 0.032, 10);
    ex = p.x + Math.cos(cs.yaw) * 0.06 + rx * sway; ez = p.y + Math.sin(cs.yaw) * 0.06 + rz * sway; ey = py + 0.85 + bob;
    const cp = Math.cos(cs.pitch);
    tx = ex + Math.cos(cs.yaw) * cp; tz = ez + Math.sin(cs.yaw) * cp; ty = ey + Math.sin(cs.pitch) * 1.0;
    fov = lerp(fov, 1.24 + speedFov * 1.2, 8);
  } else { // visitor: a floating spectator high above, slowly drifting, looks at the player
    cs.orbit += dt * 0.06;
    const d = 9 + 4 * Math.sin(cs.orbit * 0.7); const pitch = 0.95 + cs.pitch * 0.4;
    tx = lerp(tx, px, 2.5); ty = lerp(ty, py + 0.3, 3); tz = lerp(tz, pz, 2.5);
    const yaw = cs.yaw;
    ex = tx - Math.cos(yaw) * Math.cos(pitch) * d; ez = tz - Math.sin(yaw) * Math.cos(pitch) * d; ey = ty + Math.sin(pitch) * d;
    fov = lerp(fov, 0.85, 4);
    cs.roll = lerp(cs.roll, 0, 8);
  }
  if (shake > 0) {
    ex += (Math.random() - 0.5) * shake * 0.14;
    ey += (Math.random() - 0.5) * shake * 0.14;
    ez += (Math.random() - 0.5) * shake * 0.1;
  }
  cs.ex = ex; cs.ey = ey; cs.ez = ez; cs.tx = tx; cs.ty = ty; cs.tz = tz; cs.fov = fov; cs.init = true;
}
