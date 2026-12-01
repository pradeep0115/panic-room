// Best-run ghost: a compact recording of the player's path, replayed translucent next to the current run.
// Purely cosmetic (never touches the simulation) so it cannot affect fairness or tests of the sim.
export interface GhostPose { x: number; y: number; z: number; face: number }
const DT = 0.1; // seconds per sample
const MAX_SAMPLES = 2400; // 4 minutes

export class GhostRecorder {
  private s: number[] = [];
  private lastIdx = -1;
  /** one sample per DT of sim time; frames that skip an interval repeat the pose so playback stays on the clock */
  sample(t: number, p: GhostPose) {
    const idx = Math.floor(t / DT + 1e-6);
    if (idx < this.lastIdx) { this.s = []; this.lastIdx = -1; } // attempt restarted
    if (idx <= this.lastIdx) return;
    const row = [Math.round(p.x * 40), Math.round(p.y * 40), Math.round((p.z + 4) * 40), Math.round(p.face * 10)];
    for (let i = this.lastIdx + 1; i <= idx; i++) { if (this.s.length >= MAX_SAMPLES * 4) return; this.s.push(...row); }
    this.lastIdx = idx;
  }
  reset() { this.s = []; this.lastIdx = -1; }
  encode(): string { return this.s.map((n) => n.toString(36)).join(','); }
}

export function decodeGhost(str: string | undefined | null): number[] | null {
  if (!str || str.length > 60000) return null;
  const a = str.split(',').map((x) => parseInt(x, 36));
  if (a.length < 8 || a.length % 4 !== 0 || a.some((n) => !Number.isFinite(n))) return null;
  return a;
}

/** Pose at time t (seconds), or null once the recorded run has ended. */
export function ghostAt(g: number[], t: number): (GhostPose & { speed: number }) | null {
  const n = g.length / 4; const f = t / DT; const i = Math.floor(f);
  if (i < 0 || i >= n - 1) return null;
  const k = f - i; const o = i * 4, q = o + 4;
  const x0 = g[o] / 40, y0 = g[o + 1] / 40, z0 = g[o + 2] / 40 - 4, x1 = g[q] / 40, y1 = g[q + 1] / 40, z1 = g[q + 2] / 40 - 4;
  const dx = x1 - x0, dy = y1 - y0;
  return { x: x0 + dx * k, y: y0 + dy * k, z: z0 + (z1 - z0) * k, face: g[o + 3] / 10, speed: Math.hypot(dx, dy) / DT };
}
