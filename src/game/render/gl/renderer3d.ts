// Dependency-free WebGL2 renderer: lit/fogged/shadowed 3D world, articulated human characters,
// multiple camera modes, darkness + flashlight and a cosmetic "watcher" horror layer.
import type { Sim } from '../../engine/sim';
import { supportTop } from '../../engine/sim';
import type { WorldDef } from '../../levels/types';
import type { Settings } from '../../../systems/save/save';
import { input } from '../../input/input';
import { Batch, FLOATS, MAT, rgb, mulc } from './batch';
import { ortho, perspective, lookAt, mul, Stack } from './mat';
import { MAIN_VS, MAIN_FS, DEPTH_VS, DEPTH_FS, FX_FS, NPL } from './shaders';
import { buildStatic, emitCell, WALL_H, type LightDef, type WorldMesh } from './world3d';
import { drawHuman, type Sex } from './character';
import { newCam, updateCamera, type CamMode, type CamState } from './camera';

export interface Focus { x: number; y: number; until: number }
export interface DrawArgs {
  sim: Sim; world: WorldDef; settings: Settings; focus: Focus | null;
  skin: { body: string; accent: string }; now: number; dt: number; mode: CamMode; sex: Sex; ghost?: { x: number; y: number; z: number; face: number; speed: number } | null;
}
const noise = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const TCOL = ['#4fe0d0', '#ffe066', '#ffa133', '#ff4455', '#ff2a66'];

export function webglSupported(): boolean {
  try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch { return false; }
}

export class Renderer3D {
  private gl: WebGL2RenderingContext;
  private fx: CanvasRenderingContext2D;
  private pMain!: WebGLProgram; private pDepth!: WebGLProgram; private pFx!: WebGLProgram;
  private vaoS: WebGLVertexArrayObject; private vboS: WebGLBuffer; private nS = 0;
  private vaoC: WebGLVertexArrayObject; private vboC: WebGLBuffer; private nC = 0;
  private vaoD: WebGLVertexArrayObject; private vboD: WebGLBuffer;
  private vaoF: WebGLVertexArrayObject; private vboF: WebGLBuffer;
  private shadowTex: WebGLTexture; private shadowFbo: WebGLFramebuffer; private shadowSize = 0;
  private cssW = 1; private cssH = 1; private pxW = 1; private pxH = 1;
  private dyn = new Batch(20000); private fxb = new Batch(12000); private shb = new Batch(2000);
  private vaoH!: WebGLVertexArrayObject; private vboH!: WebGLBuffer;
  private mesh: WorldMesh | null = null; private meshSim: Sim | null = null; private sig = '';
  private cam: CamState = newCam(); private snap = true; private lastMode: CamMode | '' = '';
  private uni = new Map<string, WebGLUniformLocation | null>();
  private uniD = new Map<string, WebGLUniformLocation | null>();
  private uniF = new Map<string, WebGLUniformLocation | null>();
  private flYaw = 0; private flPitch = 0; private visFace = 0;
  private watcher = { on: false, x: 0, y: 0, t: 0, seen: 0, kind: 0, until: 0 };
  private nextWatch = 8; private lastScare = -99; private scareFlash = 0; private rng = 1; private eyes: { x: number; y: number; z: number; ph: number }[] = [];
  onScare: ((kind: 'watch' | 'jump') => void) | null = null;
  /** 0 normal, 1 = horror level (mild), 2 = horror level (full): more frequent watchers, blackouts, early jump scares */
  fear = 0;
  private blackout = 0; private nextBlackout = 0;
  public lost = false;
  private ghostAnim = 0;
  private onCtxLost: (e: Event) => void;

  constructor(private canvas: HTMLCanvasElement, fxCanvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl; this.fx = fxCanvas.getContext('2d')!;
    this.onCtxLost = (e: Event) => { e.preventDefault(); this.lost = true; };
    canvas.addEventListener('webglcontextlost', this.onCtxLost);
    this.pMain = this.program(MAIN_VS, MAIN_FS); this.pDepth = this.program(DEPTH_VS, DEPTH_FS); this.pFx = this.program(MAIN_VS, FX_FS);
    const mk = () => {
      const vao = gl.createVertexArray()!; const vbo = gl.createBuffer()!;
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const st = FLOATS * 4; const at = (i: number, n: number, o: number) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st, o * 4); };
      at(0, 3, 0); at(1, 3, 3); at(2, 3, 6); at(3, 1, 9); at(4, 1, 10);
      return [vao, vbo] as const;
    };
    [this.vaoS, this.vboS] = mk(); [this.vaoC, this.vboC] = mk(); [this.vaoD, this.vboD] = mk(); [this.vaoF, this.vboF] = mk(); [this.vaoH, this.vboH] = mk();
    this.shadowTex = gl.createTexture()!; this.shadowFbo = gl.createFramebuffer()!;
    gl.bindVertexArray(null);
  }

  /** Cleanly releases GPU resources (and optionally the WebGL2 context on unmount) to prevent context leaks across level transitions. */
  dispose(releaseContext = false) {
    this.canvas.removeEventListener('webglcontextlost', this.onCtxLost);
    if (this.lost) return;
    const gl = this.gl;
    for (const v of [this.vaoS, this.vaoC, this.vaoD, this.vaoF, this.vaoH]) gl.deleteVertexArray(v);
    for (const b of [this.vboS, this.vboC, this.vboD, this.vboF, this.vboH]) gl.deleteBuffer(b);
    for (const p of [this.pMain, this.pDepth, this.pFx]) gl.deleteProgram(p);
    gl.deleteTexture(this.shadowTex);
    gl.deleteFramebuffer(this.shadowFbo);
    if (releaseContext) gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.lost = true;
  }

  private program(vs: string, fs: string) {
    const gl = this.gl; const p = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    return p;
  }
  private U(m: Map<string, WebGLUniformLocation | null>, p: WebGLProgram, n: string) { let l = m.get(n); if (l === undefined) { l = this.gl.getUniformLocation(p, n); m.set(n, l); } return l; }

  resize(cssW: number, cssH: number, dpr: number, res: number) {
    this.cssW = cssW; this.cssH = cssH;
    const s = Math.min(2, dpr) * Math.max(0.4, res);
    this.pxW = Math.max(2, Math.round(cssW * s)); this.pxH = Math.max(2, Math.round(cssH * s));
    this.canvas.width = this.pxW; this.canvas.height = this.pxH;
    const fc = this.fx.canvas; fc.width = Math.round(cssW * Math.min(2, dpr)); fc.height = Math.round(cssH * Math.min(2, dpr));
    this.fx.setTransform(Math.min(2, dpr), 0, 0, Math.min(2, dpr), 0, 0);
  }
  snapCamera() { this.snap = true; }

  private setShadowSize(n: number) {
    if (n === this.shadowSize) return; const gl = this.gl; this.shadowSize = n;
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, n || 1, n || 1, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---------------------------------------------------------------------------------------------
  private rand() { this.rng = (this.rng * 1664525 + 1013904223) >>> 0; return this.rng / 4294967296; }

  private rebuildIfNeeded(sim: Sim, world: WorldDef) {
    const gl = this.gl;
    let sig = '';
    let nonOk = 0, closed = 0;
    for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) { const c = sim.cells[y][x]; if (c.st !== 'ok') nonOk += 1 + ((x * 31 + y * 17) % 97) / 100; if (c.closed) closed += 1 + ((x * 7 + y * 3) % 89) / 100; }
    sig = nonOk.toFixed(2) + '|' + closed.toFixed(2) + '|' + world.palette.floor + world.palette.wall + world.palette.accent;
    if (this.meshSim === sim && sig === this.sig) return;
    if (this.meshSim !== sim) {
      this.cam = newCam(); this.snap = true; this.visFace = sim.player.face; this.watcher.on = false; this.nextWatch = 7; this.lastScare = -99; this.nextBlackout = 0; this.blackout = 0;
      let h = 7; for (const ch of sim.level.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; this.rng = h || 1;
      // eyes that watch from the abyss (cosmetic)
      this.eyes = [];
      for (let i = 0; i < 40 && this.eyes.length < 7; i++) {
        const x = Math.floor(this.rand() * sim.w), y = Math.floor(this.rand() * sim.h);
        const c = sim.cells[y]?.[x]; if (!c || c.kind !== 'void') continue;
        let near = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = sim.cells[y + dy]?.[x + dx]; if (n && n.kind === 'floor') near = true; }
        if (near) this.eyes.push({ x: x + 0.5, y: y + 0.5, z: 0.3 + this.rand() * 0.6, ph: this.rand() * 20 });
      }
    }
    this.meshSim = sim; this.sig = sig;
    this.mesh = buildStatic(sim, world.palette);
    gl.bindVertexArray(this.vaoS); gl.bindBuffer(gl.ARRAY_BUFFER, this.vboS);
    gl.bufferData(gl.ARRAY_BUFFER, this.mesh.batch.data.subarray(0, this.mesh.batch.n), gl.STATIC_DRAW);
    this.nS = this.mesh.batch.verts;
    gl.bindVertexArray(this.vaoC); gl.bindBuffer(gl.ARRAY_BUFFER, this.vboC);
    gl.bufferData(gl.ARRAY_BUFFER, this.mesh.ceil.data.subarray(0, this.mesh.ceil.n), gl.STATIC_DRAW);
    this.nC = this.mesh.ceil.verts;
  }

  draw(a: DrawArgs) {
    if (this.lost) return;
    const { sim, world, settings: S, now, dt, mode } = a;
    const gl = this.gl;
    this.rebuildIfNeeded(sim, world);
    const p = sim.player;
    const aspect = this.cssW / this.cssH;
    if (mode !== this.lastMode) { if (mode === 'iso' || mode === 'classic') this.cam.yaw = (225 * Math.PI) / 180; else if (this.lastMode === 'iso' || this.lastMode === 'classic' || this.lastMode === '') this.cam.yaw = p.face || this.cam.yaw; this.lastMode = mode; this.snap = true; }
    // player-controlled look comes from the input singleton
    this.cam.yaw = input.yaw; this.cam.pitch = mode === 'first' ? input.pitch : mode === 'visitor' ? input.pitch * 0.5 : input.pitch;
    if (mode === 'iso' || mode === 'classic') this.cam.yaw = (225 * Math.PI) / 180;
    const shakeAmt = S.reducedShake ? 0 : sim.shake;
    const activeFocus = a.focus && now < a.focus.until ? { x: a.focus.x, y: a.focus.y } : null;
    updateCamera(this.cam, mode, sim, dt, this.snap, aspect, shakeAmt, activeFocus, S.reducedShake); this.snap = false;
    const cs = this.cam;
    const proj = perspective(cs.fov, aspect, 0.08, 120);
    const view = lookAt(cs.ex, cs.ey, cs.ez, cs.tx, cs.ty, cs.tz);
    const vp = mul(proj, view);
    // camera basis for billboards
    const rx = view[0], ry = view[4], rz = view[8], ux = view[1], uy = view[5], uz = view[9];

    const horror = this.fear > 0 ? 2 : (S.horror ?? 1);
    const tl = sim.tensionLevel;
    const pal = world.palette;
    const dyn = this.dyn, fxb = this.fxb, shb = this.shb; dyn.clear(); fxb.clear(); shb.clear();
    const lights: LightDef[] = [];
    const fog = mulc(rgb(pal.fog), 0.5);
    const dark = S.reducedFlash;

    // ---- dynamic cells (shaking / falling floors)
    const fA = rgb(pal.floor), fB = rgb(pal.floor2), wC = rgb(pal.wall);
    for (let y = Math.max(0, Math.floor(p.y) - 16); y < Math.min(sim.h, Math.floor(p.y) + 17); y++) for (let x = Math.max(0, Math.floor(p.x) - 16); x < Math.min(sim.w, Math.floor(p.x) + 17); x++) {
      const c = sim.cells[y][x];
      if (c.st === 'ok' || c.st === 'gone' || c.kind === 'void') {
        if (c.ch === 'T' && c.st === 'ok') {
          for (let i = 0; i < 4; i++) { const t = (now * 0.9 + i / 4) % 1; const col: [number, number, number] = i % 2 ? [1, 0.3, 0.85] : [0.3, 1, 0.95]; fxb.box(x + t - 0.02, c.top + 0.01, y, 0.04, 0.004, 1, col, MAT.glow, 0.7); }
        }
        continue;
      }
      let zoff = 0, shrink = 0;
      if (c.st === 'shake') zoff = (Math.random() - 0.5) * 0.06;
      else { zoff = -c.t * c.t * 14; shrink = Math.min(0.45, c.t * 0.5); }
      emitCell(dyn, sim, c, x, y, zoff, fA, fB, wC, shrink);
      if (c.st === 'shake') fxb.box(x, c.top + zoff + 0.01, y, 1, 0.01, 1, [1, 0.15, 0.15], MAT.glow, 0.35);
    }

    // ---- exits, fakes, flags (e.x/f.x are ALREADY tile-centered: ix + 0.5, iy + 0.5)
    const c0 = (ix: number, iy: number) => sim.cells[iy]?.[ix]?.top ?? 0;
    const walkable = (ix: number, iy: number) => { const c = sim.cells[iy]?.[ix]; return !!c && c.kind === 'floor' && !c.closed; };
    const doorFace = (ix: number, iy: number) => {
      // Face index maps to ang [0 (+Z/south), +PI/2 (+X/east), PI (-Z/north), -PI/2 (-X/west)]
      const o: [number, number, number][] = [[0, 1, 0], [1, 0, 1], [0, -1, 2], [-1, 0, 3]];
      // Prefer backing directly against a wall with open floor in front
      for (const [dx, dy, i] of o) if (walkable(ix + dx, iy + dy) && !walkable(ix - dx, iy - dy)) return i;
      // Otherwise face away from the closest nearby wall (2 tiles away) or toward the player's start
      for (const [dx, dy, i] of o) if (walkable(ix + dx, iy + dy) && !walkable(ix - dx * 2, iy - dy * 2)) return i;
      const sx = sim.start.x - (ix + 0.5), sy = sim.start.y - (iy + 0.5);
      if (Math.abs(sx) >= Math.abs(sy)) return sx < 0 ? 3 : 1;
      return sy < 0 ? 2 : 0;
    };
    const door = (cx: number, cy: number, kind: 'real' | 'locked' | 'fake' | 'fakewin', state: number, t: number) => {
      const ix = Math.floor(cx), iy = Math.floor(cy);
      const base = c0(ix, iy);
      const real = kind === 'real', locked = kind === 'locked';
      const glow = real ? '#4fe0d0' : locked ? '#ff3b4a' : kind === 'fakewin' ? '#46d6c8' : '#ffb347';
      let flick = 1;
      if (kind === 'fake') flick = state === 0 ? (noise(Math.floor(now * 9)) > 0.35 ? 1 : 0.35) : 1;
      if (kind === 'fakewin') flick = state === 0 ? (noise(Math.floor(now * 5) + 7) > 0.15 ? 0.85 : 0.5) : 1;
      if (dark) flick = Math.max(flick, 0.7);
      if (locked) flick = 0.55 + 0.45 * Math.sin(now * 4) * (dark ? 0.3 : 1);
      const f = doorFace(ix, iy); const ang = [0, Math.PI / 2, Math.PI, -Math.PI / 2][f];
      const S2 = new Stack(); S2.T(cx, base, cy).RY(ang).T(0, 0, -0.36);
      const slide = kind === 'fake' && state === 2 ? Math.min(1, t * 2) * 1.2 : 0;
      const gcol = rgb(glow);
      if (kind === 'fake' && state === 2) { S2.push().T(0, 0.85, 0.02); dyn.boxM(S2.m, 0.9, 1.7, 0.1, rgb('#242b34'), MAT.wall); S2.pop(); }
      else if (!(kind === 'fakewin' && state === 2)) {
        S2.push().T(slide, 0, 0);
        const open = kind === 'fake' && state >= 1;
        for (const sd of [-1, 1]) { S2.push().T(sd * 0.44, 0.82, 0); dyn.boxM(S2.m, 0.11, 1.64, 0.18, rgb('#10151c'), MAT.metal); S2.pop(); }
        S2.push().T(0, 1.68, 0); dyn.boxM(S2.m, 1.0, 0.14, 0.2, rgb('#10151c'), MAT.metal); S2.pop();
        // Glowing sign strip on lintel
        S2.push().T(0, 1.68, 0.105); dyn.boxM(S2.m, 0.58, 0.06, 0.02, gcol, MAT.glow, 1.3 * flick); S2.pop();
        S2.push().T(0, 0.8, 0.0); const pc = open ? rgb('#fff1c8') : gcol; dyn.boxM(S2.m, 0.78, 1.54, 0.06, pc, MAT.glow, 1.25 * flick); S2.pop();
        // Crossbar lock indicator when exit is locked
        if (locked) {
          S2.push().T(0, 0.82, 0.06); dyn.boxM(S2.m, 0.84, 0.1, 0.06, rgb('#10151c'), MAT.metal); S2.pop();
          S2.push().T(0, 0.82, 0.095); dyn.boxM(S2.m, 0.16, 0.16, 0.04, rgb('#ff3b4a'), MAT.glow, 1.4); S2.pop();
        }
        S2.pop();
        lights.push({ x: cx, y: base + 1.1, z: cy, r: 4.8, col: [gcol[0] * 1.35 * flick, gcol[1] * 1.35 * flick, gcol[2] * 1.35 * flick], mode: 0, kind: 'exit' });
        // glow disc on the floor and rising rings for the real exit (centered on tile!)
        fxb.box(cx - 0.4, base + 0.012, cy - 0.4, 0.8, 0.004, 0.8, [gcol[0] * 0.5 * flick, gcol[1] * 0.5 * flick, gcol[2] * 0.5 * flick], MAT.glow, 0.55);
        if (real) for (let i = 0; i < 3; i++) { const ph = (now * 0.8 + i / 3) % 1; const r = 0.15 + ph * 0.42; fxb.box(cx - r, base + 0.02 + ph * 0.9, cy - r, r * 2, 0.01, r * 2, [0.31 * (1 - ph), 0.88 * (1 - ph), 0.82 * (1 - ph)], MAT.glow, 0.8); }
      }
    };
    for (const e of sim.exits) door(e.x, e.y, sim.exitLocked ? 'locked' : 'real', 0, 0);
    for (const f of sim.fakes) {
      if (f.ch === 'X') {
        const rise = f.state === 0 ? 0.25 : f.state === 1 ? Math.min(1, 0.25 + f.t * 1.5) : 1;
        const base = c0(Math.floor(f.x), Math.floor(f.y));
        dyn.box(f.x - 0.018, base, f.y - 0.018, 0.036, 1.15, 0.036, rgb('#cfd6e0'), MAT.metal);
        const col = f.state === 2 ? rgb('#ff3b4a') : f.state === 1 ? rgb('#4fe0a0') : rgb('#4fb0e0');
        const fy = base + 0.95 * (0.35 + 0.65 * rise);
        dyn.box(f.x, fy - 0.1, f.y - 0.012, 0.42 + Math.sin(now * 5) * 0.02, 0.22, 0.024, col, MAT.glow, 0.65);
        dyn.box(f.x - 0.18, base, f.y - 0.18, 0.36, 0.045, 0.36, rgb('#10151c'), MAT.metal);
        lights.push({ x: f.x, y: base + 0.9, z: f.y, r: 2.6, col: [col[0], col[1], col[2]], mode: 0, kind: 'misc' });
      } else door(f.x, f.y, f.ch === 'F' ? 'fake' : 'fakewin', f.state, f.t);
    }
    // ---- shards
    for (const k of sim.shards) if (!k.got) {
      const base = c0(Math.floor(k.x), Math.floor(k.y));
      const s2 = new Stack(); s2.T(k.x, base + 0.5 + Math.sin(now * 3 + k.x) * 0.07, k.y).RY(now * 2.2).RX(0.6);
      dyn.boxM(s2.m, 0.17, 0.17, 0.17, rgb('#e8b800'), MAT.glow, 0.25); s2.RZ(0.8); dyn.boxM(s2.m, 0.12, 0.12, 0.12, rgb('#ffd84a'), MAT.glow, 0.5);
      fxb.billboard(k.x, base + 0.5, k.y, 0.28 + 0.04 * Math.sin(now * 5), rx, ry, rz, ux, uy, uz, [0.45, 0.35, 0.05], 1);
      lights.push({ x: k.x, y: base + 0.55, z: k.y, r: 2.6, col: [1.0, 0.8, 0.2], mode: 0, kind: 'misc' });
    }
    // ---- clue signs
    for (const c of sim.clues) {
      const base = c0(Math.floor(c.x), Math.floor(c.y)); const near = sim.clueText === c.text;
      dyn.box(c.x - 0.02, base, c.y - 0.02, 0.04, 0.8, 0.04, rgb('#222'), MAT.metal);
      const col = near ? rgb('#ffd24a') : rgb('#c79a1d');
      dyn.box(c.x - 0.2, base + 0.62, c.y - 0.03, 0.4, 0.3, 0.06, col, MAT.glow, near ? 0.9 : 0.35);
      dyn.box(c.x - 0.025, base + 0.72, c.y - 0.04, 0.05, 0.14, 0.02, rgb('#2a1c00'), MAT.glow, 0);
      dyn.box(c.x - 0.025, base + 0.67, c.y - 0.04, 0.05, 0.04, 0.02, rgb('#2a1c00'), MAT.glow, 0);
      if (near) lights.push({ x: c.x, y: base + 0.8, z: c.y, r: 2.6, col: [1.0, 0.8, 0.3], mode: 0, kind: 'misc' });
    }
    // ---- alarm panels
    for (const pn of sim.panels) {
      const on = sim.panic.active; const base = c0(Math.floor(pn.x), Math.floor(pn.y));
      dyn.box(pn.x - 0.28, base, pn.y - 0.2, 0.56, 0.6, 0.4, rgb('#5a6677'), MAT.metal);
      const sc = on ? (Math.floor(now * 6) % 2 ? rgb('#ff3b4a') : rgb('#5a1016')) : rgb('#4fe0d0');
      dyn.box(pn.x - 0.22, base + 0.38, pn.y + 0.2, 0.44, 0.14, 0.02, sc, MAT.glow, 0.9);
      const st = new Stack(); st.T(pn.x, base + 0.62, pn.y + 0.05).RZ(on ? -0.6 : 0.6); st.push().T(0, 0.14, 0); dyn.boxM(st.m, 0.04, 0.28, 0.04, rgb('#d9b02a'), MAT.metal); st.pop(); st.T(0, 0.3, 0); dyn.boxM(st.m, 0.1, 0.1, 0.1, rgb('#ff3b4a'), MAT.glow, 0.6);
      lights.push({ x: pn.x, y: base + 0.8, z: pn.y, r: 3.2, col: on ? [1.2, 0.2, 0.25] : [0.2, 0.9, 0.85], mode: 0, kind: 'misc' });
    }
    // ---- plates / falling blocks
    for (const pl of sim.plates) {
      const [tx, ty] = pl.def.target;
      if (pl.state !== 'idle') {
        const prog = pl.state === 'armed' ? pl.t / pl.def.delay : 1; const b0 = c0(tx, ty) + 0.015;
        const r = 0.15 + prog * 0.35;
        fxb.box(tx + 0.5 - r, b0, ty + 0.5 - r, r * 2, 0.004, r * 2, [0.9 * (0.3 + 0.7 * prog), 0.1, 0.12], MAT.glow, 0.7);
        if (pl.state === 'drop') { dyn.box(tx + 0.08, pl.dropZ, ty + 0.08, 0.84, 0.9, 0.84, rgb('#8a96a8'), MAT.metal); }
        lights.push({ x: tx + 0.5, y: 0.5, z: ty + 0.5, r: 3.4, col: [1.0 * prog + 0.2, 0.1, 0.12], mode: 0, kind: 'misc' });
      }
      if (pl.state !== 'idle') dyn.box(pl.def.x + 0.2, c0(pl.def.x, pl.def.y) - 0.02, pl.def.y + 0.2, 0.6, 0.03, 0.6, rgb('#7a6414'), MAT.metal);
    }
    // ---- lasers
    for (const l of sim.lasers) {
      const live = !l.def.dormant || sim.panic.active;
      const off = Math.sin(l.ang) * l.def.range, ax = l.def.axis, half = l.def.span / 2;
      const bx = ax === 'x' ? l.def.x + off : l.def.x, by = ax === 'y' ? l.def.y + off : l.def.y;
      const x0 = ax === 'x' ? bx : l.def.x - half, z0 = ax === 'x' ? l.def.y - half : by;
      const x1 = ax === 'x' ? bx : l.def.x + half, z1 = ax === 'x' ? l.def.y + half : by;
      const flick = live ? (dark ? 1 : 0.85 + 0.15 * Math.sin(now * 40)) : 0;
      // learnable rails on the floor
      const rc: [number, number, number] = live ? [0.5, 0.1, 0.12] : [0.18, 0.2, 0.23];
      if (ax === 'x') { fxb.box(l.def.x - l.def.range, 0.012, l.def.y - half - 0.02, l.def.range * 2, 0.004, 0.04, rc, MAT.glow, 0.6); fxb.box(l.def.x - l.def.range, 0.012, l.def.y + half - 0.02, l.def.range * 2, 0.004, 0.04, rc, MAT.glow, 0.6); }
      else { fxb.box(l.def.x - half - 0.02, 0.012, l.def.y - l.def.range, 0.04, 0.004, l.def.range * 2, rc, MAT.glow, 0.6); fxb.box(l.def.x + half - 0.02, 0.012, l.def.y - l.def.range, 0.04, 0.004, l.def.range * 2, rc, MAT.glow, 0.6); }
      for (const [px, pz] of [[x0, z0], [x1, z1]]) { dyn.box(px - 0.05, 0, pz - 0.05, 0.1, 1.0, 0.1, rgb('#2a323d'), MAT.metal); dyn.box(px - 0.06, 0.92, pz - 0.06, 0.12, 0.12, 0.12, live ? rgb('#ff3b4a') : rgb('#555e6b'), MAT.glow, live ? 1 : 0.1); }
      if (live) {
        const w = 0.05; const dxn = z1 - z0, dzn = -(x1 - x0); const ln = Math.hypot(dxn, dzn) || 1;
        for (const yy of [0.12, 0.5, 0.88]) {
          const c: [number, number, number] = yy === 0.5 ? [1.4 * flick, 0.25 * flick, 0.3 * flick] : [1.0 * flick, 0.15 * flick, 0.22 * flick];
          fxb.box(Math.min(x0, x1) - (ax === 'y' ? 0 : w / 2), yy, Math.min(z0, z1) - (ax === 'x' ? 0 : w / 2), Math.abs(x1 - x0) + (ax === 'x' ? w : 0), 0.025, Math.abs(z1 - z0) + (ax === 'y' ? w : 0), c, MAT.glow, 1);
        }
        // translucent curtain
        fxb.box(Math.min(x0, x1) - (ax === 'y' ? 0 : 0.02), 0.1, Math.min(z0, z1) - (ax === 'x' ? 0 : 0.02), Math.abs(x1 - x0) + (ax === 'x' ? 0.04 : 0), 0.78, Math.abs(z1 - z0) + (ax === 'y' ? 0.04 : 0), [0.3 * flick, 0.04, 0.07], MAT.glow, 0.7);
        if (S.colorblind) fxb.box(Math.min(x0, x1), 0.9, Math.min(z0, z1), Math.abs(x1 - x0) + 0.04, 0.03, Math.abs(z1 - z0) + 0.04, [1, 1, 1], MAT.glow, 1);
        void ln; void dxn; void dzn;
        lights.push({ x: (x0 + x1) / 2, y: 0.5, z: (z0 + z1) / 2, r: 3.6, col: [1.3, 0.2, 0.28], mode: 0, kind: 'misc' });
      }
    }
    // ---- blades
    for (const bl of sim.blades) {
      const st = new Stack(); st.T(bl.def.x, 0, bl.def.y);
      dyn.boxM(new Stack().T(bl.def.x, 0.3, bl.def.y).m, 0.12, 0.6, 0.12, rgb('#2d3540'), MAT.metal);
      st.T(0, 0.45, 0).RY(-bl.ang);
      dyn.boxM(st.m, bl.def.len * 2, 0.05, 0.09, rgb('#b6c2d2'), MAT.metal);
      dyn.boxM(new Stack().T(bl.def.x, 0.45, bl.def.y).RY(-bl.ang).m, bl.def.len * 2 + 0.02, 0.012, 0.03, rgb('#ff3b4a'), MAT.glow, 0.8);
      for (const sd of [-1, 1]) { const s3 = new Stack(); s3.T(bl.def.x + Math.cos(bl.ang) * bl.def.len * sd, 0.45, bl.def.y + Math.sin(bl.ang) * bl.def.len * sd); dyn.boxM(s3.m, 0.16, 0.16, 0.16, rgb('#c4ccd8'), MAT.metal); }
      fxb.box(bl.def.x - bl.def.len, 0.012, bl.def.y - bl.def.len, bl.def.len * 2, 0.004, bl.def.len * 2, [0.12, 0.03, 0.04], MAT.glow, 0.5);
      lights.push({ x: bl.def.x, y: 0.7, z: bl.def.y, r: 2.4, col: [0.5, 0.08, 0.1], mode: 0, kind: 'misc' });
    }
    // ---- ambient emitters: steam, sparks, drips (already centered at d.x, d.y)
    for (const d of sim.level.deco ?? []) {
      if (d.k !== 'steam' && d.k !== 'spark' && d.k !== 'drip') continue;
      if (Math.abs(d.x - p.x) > 18 || Math.abs(d.y - p.y) > 18) continue;
      const seed = noise(d.x * 3.1 + d.y * 7.7);
      const ex = Number.isInteger(d.x) ? d.x + 0.5 : d.x;
      const ez = Number.isInteger(d.y) ? d.y + 0.5 : d.y;
      const base = c0(Math.floor(ex), Math.floor(ez));
      if (d.k === 'steam' && S.effects >= 1) for (let i = 0; i < 5; i++) { const t = ((now * 0.35 + i / 5 + seed) % 1); const g = 0.16 * (1 - t); fxb.billboard(ex + Math.sin(i * 2 + now) * 0.08, base + 0.2 + t * 1.5, ez, 0.12 + t * 0.3, rx, ry, rz, ux, uy, uz, [g, g * 1.05, g * 1.1], 1); }
      if (d.k === 'spark') { const per = 2.6 + seed * 2.2; const k = Math.floor((now + seed * 7) / per), ph = (now + seed * 7) % per; if (ph < 0.32) { const z = base + (d.v ?? 1.1); if (ph < 0.09) lights.push({ x: ex, y: z, z: ez, r: 3.5, col: [1.4, 1.2, 0.7], mode: 0, kind: 'misc' }); for (let i = 0; i < 6; i++) { const an = noise(i * 3.1 + k * 13) * 6.28, sp = 0.5 + noise(i + k) * 0.9; fxb.billboard(ex + Math.cos(an) * ph * sp, z - ph * ph * 3, ez + Math.sin(an) * ph * sp, 0.022, rx, ry, rz, ux, uy, uz, [1.2 * (1 - ph / 0.32), 1.0 * (1 - ph / 0.32), 0.5], 1); } } }
      if (d.k === 'drip') { const per = 1.7 + seed * 0.8; const t = (now + seed * 5) % per; if (t < 0.55) fxb.billboard(ex, base + 2.3 * (1 - (t / 0.55) ** 2), ez, 0.025, rx, ry, rz, ux, uy, uz, [0.5, 0.65, 0.78], 1); }
    }
    // ---- particles
    for (const pt of sim.particles) { const al = Math.max(0, Math.min(1, pt.life / 0.5)); const c = rgb(pt.color.length === 4 || pt.color.length === 7 ? pt.color : '#ffffff'); fxb.billboard(pt.x, pt.z, pt.y, pt.size * 0.012 + 0.012, rx, ry, rz, ux, uy, uz, [c[0] * al, c[1] * al, c[2] * al], 1); }

    // ---- best-run ghost
    if (a.ghost) { const g = a.ghost; const gs = this.ghostAnim = (this.ghostAnim ?? 0) + dt * Math.min(1, g.speed / 4.4); drawHuman(dyn, { x: g.x, y: g.y, z: g.z, face: g.face, sex: a.sex, body: '#8fe8ff', accent: '#d8fbff', anim: gs, speed: g.speed, grounded: g.z < (sim.cells[Math.floor(g.y)]?.[Math.floor(g.x)]?.top ?? 0) + 0.08, vz: 0, landT: 0, react: 'none', dying: 0, won: false, now, ghost: true }, 3); fxb.billboard(g.x, g.z + 0.55, g.y, 0.55, rx, ry, rz, ux, uy, uz, [0.05, 0.16, 0.2], 1); }
    // ---- the player (smooth visual facing interpolation)
    const df = ((p.face - this.visFace + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.visFace += df * (dt > 0 ? Math.min(1, dt * 16) : 1);
    const dying = sim.phase === 'dying', resp = sim.phase === 'respawning', won = sim.phase === 'won';
    const speed = Math.hypot(p.vx, p.vy);
    const hidePlayer = mode === 'first';
    const support = supportTop(sim, p.x, p.y, p.z + 0.4);
    if (!hidePlayer && !(resp && Math.floor(sim.phaseT * 14) % 2) && !(dying && sim.phaseT > 0.9)) {
      drawHuman(dyn, { x: p.x, y: p.y, z: p.z, face: this.visFace, sex: a.sex, body: a.skin.body, accent: a.skin.accent, anim: p.anim, speed, grounded: p.grounded, vz: p.vz, landT: p.landT, react: p.react, dying: dying ? sim.phaseT : 0, won, now }, 1);
      const tcol = rgb(TCOL[tl]);
      // lantern on the backpack, tinted by tension
      const lx = p.x - Math.cos(this.visFace) * 0.14, lz = p.y - Math.sin(this.visFace) * 0.14;
      dyn.box(lx - 0.035, p.z + 0.62, lz - 0.035, 0.07, 0.07, 0.07, tcol, MAT.glow, 1.3);
      fxb.billboard(lx, p.z + 0.65, lz, 0.2 + 0.03 * Math.sin(now * 6), rx, ry, rz, ux, uy, uz, [tcol[0] * 0.28, tcol[1] * 0.28, tcol[2] * 0.28], 1);
    }
    if (!dying && mode !== 'first' && !(resp)) { const h = Math.max(0, p.z - support); shb.shade(p.x, support + 0.014, p.y, 0.3 + Math.min(0.25, h * 0.12), Math.max(0.15, 0.6 - h * 0.25)); }
    for (const k of sim.shards) if (!k.got) { const sb = c0(Math.floor(k.x), Math.floor(k.y)); shb.shade(k.x, sb + 0.014, k.y, 0.2, 0.4); }
    const tcol = rgb(TCOL[tl]);
    const pl2: LightDef = { x: p.x, y: p.z + 0.8, z: p.y, r: 3.4 + (3 - horror) * 1.2, col: [tcol[0] * 0.7 + 0.2, tcol[1] * 0.7 + 0.2, tcol[2] * 0.7 + 0.2], mode: 0, kind: 'misc' };

    // ---- horror layer (purely cosmetic: never changes gameplay)
    const w = this.watcher;
    let flickerK = 1;
    if (horror > 0 && !dark) { if (tl >= 3 && noise(Math.floor(now * 11) + 3) > 0.94) flickerK = 0.15; else if (tl >= 2 && noise(Math.floor(now * 9) + 11) > 0.97) flickerK = 0.4; }
    this.updateWatcher(sim, now, dt, horror, mode, p, tl);
    if (w.on && horror > 0) {
      const base = c0(Math.floor(w.x), Math.floor(w.y)); const vis = !(w.kind === 0 && noise(Math.floor(now * 14)) > 0.82 && !dark);
      if (vis) {
        const face = Math.atan2(p.y - w.y, p.x - w.x);
        drawHuman(dyn, { x: w.x, y: w.y, z: base, face, sex: 'male', body: '#050506', accent: '#050506', anim: 0, speed: 0, grounded: true, vz: 0, landT: 0, react: 'none', dying: 0, won: false, now: 0 }, 2);
        const ex = Math.cos(face) * 0.07, ez = Math.sin(face) * 0.07;
        for (const sd of [-1, 1]) fxb.billboard(w.x + ex - Math.sin(face) * sd * 0.045, base + 0.82, w.y + ez + Math.cos(face) * sd * 0.045, 0.028, rx, ry, rz, ux, uy, uz, [2.2, 0.15, 0.1], 1);
      }
    }
    if (horror >= 2) for (const e of this.eyes) {
      if (Math.hypot(e.x - p.x, e.y - p.y) > 14) continue; const on = noise(Math.floor(now * 0.7 + e.ph)) > 0.3 && !(Math.floor(now * 3 + e.ph) % 11 === 0);
      if (!on) continue; const ang = Math.atan2(p.y - e.y, p.x - e.x);
      for (const sd of [-1, 1]) fxb.billboard(e.x - Math.sin(ang) * sd * 0.07, e.z, e.y + Math.cos(ang) * sd * 0.07, 0.025, rx, ry, rz, ux, uy, uz, [1.6, 0.12, 0.08], 1);
    }

    // ---- gather lights
    const all: LightDef[] = [pl2, ...this.mesh!.lights, ...lights];
    const near = all.slice(1).map((l) => ({ l, d: (l.x - p.x) ** 2 + (l.z - p.y) ** 2 })).sort((q, r) => q.d - r.d).slice(0, NPL - 1);
    const sel = [pl2, ...near.map((n) => n.l)];
    const plPos = new Float32Array(NPL * 4), plCol = new Float32Array(NPL * 3);
    sel.forEach((l, i) => {
      let f = 1;
      if (l.kind === 'light' || l.kind === 'lamp') {
        if (l.mode === 1) f = noise(Math.floor(now * 9) + l.x * 7) > 0.84 ? 0.25 : 0.92;
        else if (l.mode === 2) f = noise(Math.floor(now * 17) + l.x * 3) > 0.55 ? 1 : 0.1;
        else if (l.mode === 3) f = sim.panic.active ? (dark ? 0.8 : 0.5 + 0.5 * Math.sin(now * 8)) : 0.45;
        if (dark && l.mode > 0 && l.mode < 3) f = 0.75;
        f *= flickerK;
      } else if (l !== pl2) f = flickerK < 1 ? flickerK + 0.3 : 1;
      plPos[i * 4] = l.x; plPos[i * 4 + 1] = l.y; plPos[i * 4 + 2] = l.z; plPos[i * 4 + 3] = l.r;
      plCol[i * 3] = l.col[0] * f; plCol[i * 3 + 1] = l.col[1] * f; plCol[i * 3 + 2] = l.col[2] * f;
    });

    // ---- upload dynamic buffers
    gl.bindVertexArray(this.vaoD); gl.bindBuffer(gl.ARRAY_BUFFER, this.vboD); gl.bufferData(gl.ARRAY_BUFFER, dyn.data.subarray(0, dyn.n), gl.DYNAMIC_DRAW);
    gl.bindVertexArray(this.vaoF); gl.bindBuffer(gl.ARRAY_BUFFER, this.vboF); gl.bufferData(gl.ARRAY_BUFFER, fxb.data.subarray(0, fxb.n), gl.DYNAMIC_DRAW);

    gl.bindVertexArray(this.vaoH); gl.bindBuffer(gl.ARRAY_BUFFER, this.vboH); gl.bufferData(gl.ARRAY_BUFFER, shb.data.subarray(0, shb.n), gl.DYNAMIC_DRAW);

    // ---- shadow pass (single sun/ceiling-light shadow following the player)
    const shadowSize = S.shadows ? (S.quality === 'high' ? 2048 : S.quality === 'medium' ? 1024 : 512) : 0;
    this.setShadowSize(shadowSize);
    const sun = [0.38, 1.0, 0.26]; const sl = Math.hypot(sun[0], sun[1], sun[2]); const sd = sun.map((v) => v / sl);
    const HALF = mode === 'iso' || mode === 'visitor' || mode === 'classic' ? 16 : 11;
    const texel = (HALF * 2) / (shadowSize || 1);
    const scx = Math.round(p.x / texel) * texel, scz = Math.round(p.y / texel) * texel;
    const lview = lookAt(scx + sd[0] * 30, 0 + sd[1] * 30, scz + sd[2] * 30, scx, 0, scz);
    const lvp = mul(ortho(-HALF, HALF, -HALF, HALF, 1, 70), lview);
    if (shadowSize > 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo); gl.viewport(0, 0, shadowSize, shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.colorMask(false, false, false, false);
      gl.useProgram(this.pDepth); gl.uniformMatrix4fv(this.U(this.uniD, this.pDepth, 'uLVP'), false, lvp);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
      gl.bindVertexArray(this.vaoS); gl.drawArrays(gl.TRIANGLES, 0, this.nS);
      gl.bindVertexArray(this.vaoD); gl.drawArrays(gl.TRIANGLES, 0, dyn.verts);
      gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // ---- main pass
    gl.viewport(0, 0, this.pxW, this.pxH);
    gl.clearColor(fog[0], fog[1], fog[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.useProgram(this.pMain);
    const U = (n: string) => this.U(this.uni, this.pMain, n);
    gl.uniformMatrix4fv(U('uVP'), false, vp); gl.uniformMatrix4fv(U('uLVP'), false, lvp);
    gl.uniform3f(U('uCam'), cs.ex, cs.ey, cs.ez);
    gl.uniform3f(U('uTgt'), p.x, p.z + 0.65, p.y);
    gl.uniform1f(U('uOccR'), mode === 'visitor' ? 1.5 : mode === 'iso' || mode === 'classic' ? 1.15 : 0.7);
    gl.uniform1f(U('uOccOn'), mode === 'first' ? 0 : 1);
    const amb = [0.5, 0.22, 0.05][horror] * flickerK; const pulse = sim.panic.active ? (dark ? 0.15 : 0.1 + 0.1 * (0.5 + 0.5 * Math.sin(now * 7))) : 0;
    gl.uniform3f(U('uAmbUp'), amb * 0.78 + pulse * 1.6, amb * 0.9, amb * 1.08);
    gl.uniform3f(U('uAmbDn'), amb * 0.32 + pulse, amb * 0.34, amb * 0.42);
    const sunI = [0.85, 0.36, 0.07][horror] * flickerK;
    gl.uniform3f(U('uSunDir'), sd[0], sd[1], sd[2]); gl.uniform3f(U('uSunCol'), sunI * 0.95, sunI, sunI * 1.1);
    gl.uniform1f(U('uShadowOn'), shadowSize > 0 ? 1 : 0); gl.uniform1f(U('uShadowTexel'), 1 / (shadowSize || 1));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.uniform1i(U('uShadow'), 0);
    gl.uniform3f(U('uFog'), fog[0], fog[1], fog[2]);
    const fogD = [0.012, 0.022, 0.04][horror] * (S.effects === 0 ? 0.7 : 1) * (mode === 'iso' || mode === 'visitor' || mode === 'classic' ? 0.55 : 1);
    gl.uniform1f(U('uFogD'), fogD);
    gl.uniform4fv(U('uPL'), plPos); gl.uniform3fv(U('uPLC'), plCol); gl.uniform1i(U('uNPL'), sel.length);
    // flashlight
    let fyaw = p.face, fpit = -0.12;
    if (mode === 'first') { fyaw = cs.yaw; fpit = cs.pitch - 0.02; } else if (mode === 'third') { fyaw = cs.yaw; fpit = -0.05; }
    const dAng = ((fyaw - this.flYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; this.flYaw += dAng * Math.min(1, dt * 12); this.flPitch += (fpit - this.flPitch) * Math.min(1, dt * 12);
    const fdx = Math.cos(this.flYaw) * Math.cos(this.flPitch), fdy = Math.sin(this.flPitch), fdz = Math.sin(this.flYaw) * Math.cos(this.flPitch);
    const flick2 = horror > 0 && !dark ? (tl >= 3 && noise(Math.floor(now * 13)) > 0.9 ? 0.3 : 1) : 1;
    gl.uniform3f(U('uFlPos'), p.x + Math.cos(this.flYaw) * 0.12, p.z + 0.72, p.y + Math.sin(this.flYaw) * 0.12);
    gl.uniform3f(U('uFlDir'), fdx, fdy, fdz); gl.uniform3f(U('uFlCol'), 1.9, 1.8, 1.55); gl.uniform1f(U('uFlCos'), Math.cos(0.5));
    gl.uniform1f(U('uFlOn'), horror > 0 ? flick2 * (horror === 2 ? 1.1 : 0.8) : 0);
    gl.uniform1f(U('uTime'), now); gl.uniform3f(U('uPlayer'), p.x, p.z, p.y);
    const camFar = mode === 'iso' || mode === 'classic' ? 1.7 : mode === 'visitor' ? 2.2 : 1;
    gl.uniform1f(U('uSight'), horror === 0 ? 99 : [0, 12, 8.5][horror] * camFar * (1 - tl * 0.05)); gl.uniform1f(U('uFx'), horror > 0 ? 1 : 0);
    gl.uniform1f(U('uAlpha'), 1);
    gl.bindVertexArray(this.vaoS); gl.drawArrays(gl.TRIANGLES, 0, this.nS);
    if (this.nC > 0) { gl.bindVertexArray(this.vaoC); gl.drawArrays(gl.TRIANGLES, 0, this.nC); }
    gl.bindVertexArray(this.vaoD); gl.drawArrays(gl.TRIANGLES, 0, dyn.verts);
    // ---- contact shadows (multiplied in), then additive effects
    gl.disable(gl.CULL_FACE); gl.useProgram(this.pFx); gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); gl.depthMask(false);
    const UH = (n: string) => this.U(this.uniF, this.pFx, n);
    gl.uniformMatrix4fv(UH('uVP'), false, vp); gl.uniformMatrix4fv(UH('uLVP'), false, lvp);
    gl.uniform3f(UH('uCam'), cs.ex, cs.ey, cs.ez); gl.uniform3f(UH('uFog'), fog[0], fog[1], fog[2]); gl.uniform1f(UH('uFogD'), 0); gl.uniform1f(UH('uTime'), now);
    gl.bindVertexArray(this.vaoH); gl.drawArrays(gl.TRIANGLES, 0, shb.verts);
    gl.blendFunc(gl.ONE, gl.ONE);
    const UF = (n: string) => this.U(this.uniF, this.pFx, n);
    gl.uniformMatrix4fv(UF('uVP'), false, vp); gl.uniformMatrix4fv(UF('uLVP'), false, lvp);
    gl.uniform3f(UF('uCam'), cs.ex, cs.ey, cs.ez); gl.uniform3f(UF('uFog'), fog[0], fog[1], fog[2]); gl.uniform1f(UF('uFogD'), fogD * 0.8); gl.uniform1f(UF('uTime'), now);
    gl.bindVertexArray(this.vaoF); gl.drawArrays(gl.TRIANGLES, 0, fxb.verts);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);

    this.drawOverlay(sim, S, now, dt, horror, mode);
  }

  // The watcher: a cosmetic silhouette with glowing eyes that appears at the edge of the dark and vanishes when looked at.
  private updateWatcher(sim: Sim, now: number, dt: number, horror: number, mode: CamMode, p: Sim['player'], tl: number) {
    const w = this.watcher;
    if (horror === 0 || sim.phase !== 'playing') { if (sim.phase !== 'playing') w.on = false; return; }
    const lookYaw = mode === 'first' || mode === 'third' ? this.cam.yaw : p.face;
    if (w.on) {
      const dx = w.x - p.x, dy = w.y - p.y, d = Math.hypot(dx, dy);
      const ang = Math.abs(((Math.atan2(dy, dx) - lookYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (ang < 0.4 && d < 13) w.seen += dt; else w.seen = Math.max(0, w.seen - dt * 0.5);
      if (w.seen > (w.kind === 1 ? 0.25 : 0.7) || d < 3.2 || now > w.until) { w.on = false; this.nextWatch = now + (this.fear ? 4 + this.rand() * 5 : 9 + this.rand() * 10) - tl * 1.5; }
      return;
    }
    if (now < this.nextWatch || sim.time < (this.fear ? 3 : 6)) return;
    const jump = (this.fear === 2 ? (tl >= 1 && now - this.lastScare > 14 && this.rand() < 0.5) : (tl >= 3 && horror >= 2 && now - this.lastScare > 40 && this.rand() < 0.35)) && this.fear < 3 && (this.fear === 2 || horror >= 2);
    for (let i = 0; i < 30; i++) {
      const d = jump ? 4.2 : 8 + this.rand() * 5; const a = jump ? lookYaw + (this.rand() - 0.5) * 0.5 : this.rand() * Math.PI * 2;
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; const c = sim.cells[Math.floor(y)]?.[Math.floor(x)];
      if (!c || c.kind !== 'floor' || c.st !== 'ok' || c.top > 0.1 || c.ch === 'E') continue;
      // must be reachable by line of sight (no wall between)
      let blocked = false; for (let t = 0.1; t < 1; t += 0.1) { const q = sim.cells[Math.floor(p.y + (y - p.y) * t)]?.[Math.floor(p.x + (x - p.x) * t)]; if (!q || q.kind === 'wall' || q.ch === 'M' || q.closed) { blocked = true; break; } }
      if (blocked) continue;
      w.on = true; w.x = Math.floor(x) + 0.5; w.y = Math.floor(y) + 0.5; w.seen = 0; w.kind = jump ? 1 : 0; w.until = now + (jump ? 0.45 : 3.2);
      if (jump) { this.lastScare = now; this.scareFlash = 1; this.onScare?.('jump'); } else this.onScare?.('watch');
      return;
    }
    this.nextWatch = now + 3;
  }

  private drawOverlay(sim: Sim, S: Settings, now: number, dt: number, horror: number, mode: CamMode) {
    const ctx = this.fx; const W = this.cssW, H = this.cssH;
    ctx.clearRect(0, 0, W, H);
    const tl = sim.tensionLevel;
    if (horror > 0) { // vignette closes with tension
      const k = [0, 0.5, 0.72][horror] + tl * 0.05;
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (0.36 - tl * 0.02), W / 2, H / 2, Math.max(W, H) * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${Math.min(0.92, k)})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    }
    if (tl >= 3 && !S.reducedFlash) { // heartbeat pulse at the edges
      const hb = Math.pow(Math.max(0, Math.sin(now * (tl === 3 ? 7 : 9))), 6) * 0.22;
      const eg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
      eg.addColorStop(0, 'rgba(160,0,20,0)'); eg.addColorStop(1, `rgba(160,0,20,${hb})`); ctx.fillStyle = eg; ctx.fillRect(0, 0, W, H);
    }
    if (sim.panic.active) {
      const pulse = S.reducedFlash ? 0.1 : 0.06 + 0.07 * (0.5 + 0.5 * Math.sin(now * 7));
      ctx.fillStyle = `rgba(255,20,40,${pulse})`; ctx.fillRect(0, 0, W, H);
    }
    if (sim.rev.t > 0 || sim.rev.warn > 0) {
      ctx.fillStyle = 'rgba(180,60,255,0.08)'; ctx.fillRect(0, 0, W, H);
      const lines = S.reducedFlash ? 3 : 9;
      for (let i = 0; i < lines; i++) { const y = noise(Math.floor(now * 12) * 7 + i) * H; ctx.fillStyle = i % 2 ? 'rgba(80,255,240,0.14)' : 'rgba(255,80,220,0.14)'; ctx.fillRect(0, y, W, 2 + noise(i + Math.floor(now * 12)) * 5); }
    }
    if (this.fear > 0 && sim.phase === 'playing') {
      if (this.nextBlackout === 0) this.nextBlackout = now + 8; // horror levels: sudden blackouts with a pale shape in the dark
      if (now > this.nextBlackout && this.blackout <= 0) { this.blackout = this.fear === 2 ? 0.55 : 0.3; this.nextBlackout = now + (this.fear === 2 ? 9 : 16) + this.rand() * 9; if (this.fear === 2) this.onScare?.('watch'); }
      if (this.blackout > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(0.96, this.blackout * 2.2)})`; ctx.fillRect(0, 0, W, H); if (this.fear === 2 && this.blackout < 0.4 && !S.reducedFlash) { ctx.fillStyle = 'rgba(210,225,230,0.16)'; ctx.beginPath(); ctx.ellipse(W * (0.3 + 0.4 * noise(Math.floor(now * 3))), H * 0.55, W * 0.035, H * 0.2, 0, 0, 7); ctx.fill(); } this.blackout = Math.max(0, this.blackout - dt); }
    }
    if (this.scareFlash > 0) { if (!S.reducedFlash) { ctx.fillStyle = `rgba(255,255,255,${this.scareFlash * 0.35})`; ctx.fillRect(0, 0, W, H); } this.scareFlash = Math.max(0, this.scareFlash - dt * 7.2); }
    if (sim.phase === 'dying') {
      const q = Math.min(1, sim.phaseT / 0.9);
      ctx.fillStyle = `rgba(120,0,10,${0.4 * q})`; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(0,0,0,${0.8 * Math.max(0, (q - 0.4) / 0.6)})`; ctx.fillRect(0, 0, W, H);
    } else if (sim.phase === 'respawning') { ctx.fillStyle = `rgba(0,0,0,${0.8 * (1 - sim.phaseT / 0.55)})`; ctx.fillRect(0, 0, W, H); }
    if (mode === 'first') {
      ctx.fillStyle = sim.prompt ? 'rgba(79,224,208,0.85)' : 'rgba(255,255,255,0.45)';
      ctx.fillRect(W / 2 - 1.5, H / 2 - 1.5, 3, 3);
      if (sim.prompt) { ctx.strokeStyle = 'rgba(79,224,208,0.75)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(W / 2, H / 2, 9, 0, Math.PI * 2); ctx.stroke(); }
    }
  }
}
