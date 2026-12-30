// High-DPI WebGL2 PBR renderer with HDR Multi-Pass Bloom, ACES Filmic post-processing,
// volumetric light shafts, animated energy portals, articulated characters, and horror layer.
import type { Sim } from '../../engine/sim';
import { supportTop } from '../../engine/sim';
import type { WorldDef } from '../../levels/types';
import type { Settings } from '../../../systems/save/save';
import { input } from '../../input/input';
import { Batch, FLOATS, MAT, rgb, mulc } from './batch';
import { ortho, perspective, lookAt, mul, Stack } from './mat';
import { MAIN_VS, MAIN_FS, DEPTH_VS, DEPTH_FS, FX_FS, POST_VS, BLOOM_PRE_FS, BLUR_FS, POST_FS, NPL } from './shaders';
import { buildStatic, emitCell, CEIL_H, type LightDef, type WorldMesh } from './world3d';
import type { BiomeDef } from './biomes';
import { drawHuman, drawStalker, drawBossDrone, type Sex } from './character';
import { newCam, updateCamera, type CamMode, type CamState } from './camera';

export interface Focus { x: number; y: number; until: number }
export interface DrawArgs {
  sim: Sim; world: WorldDef; biome?: BiomeDef; settings: Settings; focus: Focus | null;
  skin: { body: string; accent: string }; beamCol?: [number, number, number];
  now: number; dt: number; mode: CamMode; sex: Sex; ghost?: { x: number; y: number; z: number; face: number; speed: number } | null;
}
const noise = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const TCOL = ['#4fe0d0', '#ffe066', '#ffa133', '#ff4455', '#ff2a66'];

let _glCached: boolean | null = null;
export function webglSupported(): boolean {
  if (_glCached !== null) return _glCached;
  try {
    const c = document.createElement('canvas');
    const g = c.getContext('webgl2');
    _glCached = !!g;
    g?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    _glCached = false;
  }
  return _glCached;
}

export class Renderer3D {
  private gl: WebGL2RenderingContext;
  private fx: CanvasRenderingContext2D;
  private pMain!: WebGLProgram; private pDepth!: WebGLProgram; private pFx!: WebGLProgram;
  private pBloomPre!: WebGLProgram; private pBlur!: WebGLProgram; private pPost!: WebGLProgram;
  private vaoS: WebGLVertexArrayObject; private vboS: WebGLBuffer; private nS = 0;
  private vaoC: WebGLVertexArrayObject; private vboC: WebGLBuffer; private nC = 0;
  private vaoD: WebGLVertexArrayObject; private vboD: WebGLBuffer;
  private vaoF: WebGLVertexArrayObject; private vboF: WebGLBuffer;
  private vaoH: WebGLVertexArrayObject; private vboH: WebGLBuffer;
  private vaoEmpty: WebGLVertexArrayObject;
  private shadowTex: WebGLTexture; private shadowFbo: WebGLFramebuffer; private shadowSize = 0;

  // Offscreen HDR scene + ping-pong half-res Bloom FBOs
  private hasFloat = false;
  private postReady = false;
  private postW = 0; private postH = 0;
  private sceneFbo: WebGLFramebuffer; private sceneTex: WebGLTexture; private sceneDepth: WebGLRenderbuffer;
  private bloomFboA: WebGLFramebuffer; private bloomTexA: WebGLTexture;
  private bloomFboB: WebGLFramebuffer; private bloomTexB: WebGLTexture;
  private bloomW = 2; private bloomH = 2;

  private cssW = 1; private cssH = 1; private pxW = 1; private pxH = 1;
  private dyn = new Batch(36000); private fxb = new Batch(24000); private shb = new Batch(2500);
  private mesh: WorldMesh | null = null; private meshSim: Sim | null = null; private sig = '';
  private cam: CamState = newCam(); private snap = true; private lastMode: CamMode | '' = '';
  private uni = new Map<string, WebGLUniformLocation | null>();
  private uniD = new Map<string, WebGLUniformLocation | null>();
  private uniF = new Map<string, WebGLUniformLocation | null>();
  private uniBP = new Map<string, WebGLUniformLocation | null>();
  private uniBL = new Map<string, WebGLUniformLocation | null>();
  private uniPO = new Map<string, WebGLUniformLocation | null>();
  private flYaw = 0; private flPitch = 0; private visFace = 0; private turnBank = 0;
  private watcher = { on: false, x: 0, y: 0, t: 0, seen: 0, kind: 0, until: 0 };
  private nextWatch = 6; private lastScare = -99; private scareFlash = 0; private scareFace = 0; private rng = 1; private eyes: { x: number; y: number; z: number; ph: number }[] = [];
  private lightning = 0; private nextLightning = 8;
  onScare: ((kind: 'watch' | 'jump') => void) | null = null;
  onLightning: (() => void) | null = null;
  fear = 0;
  triggerScare(face = true) { this.scareFlash = 1.0; if (face) this.scareFace = 0.24; }
  private blackout = 0; private nextBlackout = 0;
  public lost = false;
  get postOk() { return this.postReady; }
  get hdr() { return this.hasFloat; }
  private ghostAnim = 0;
  private onCtxLost: (e: Event) => void;

  constructor(private canvas: HTMLCanvasElement, fxCanvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl; this.fx = fxCanvas.getContext('2d')!;
    this.hasFloat = !!gl.getExtension('EXT_color_buffer_float');
    this.onCtxLost = (e: Event) => { e.preventDefault(); this.lost = true; };
    canvas.addEventListener('webglcontextlost', this.onCtxLost);

    this.pMain = this.program(MAIN_VS, MAIN_FS);
    this.pDepth = this.program(DEPTH_VS, DEPTH_FS);
    this.pFx = this.program(MAIN_VS, FX_FS);
    this.pBloomPre = this.program(POST_VS, BLOOM_PRE_FS);
    this.pBlur = this.program(POST_VS, BLUR_FS);
    this.pPost = this.program(POST_VS, POST_FS);

    const mk = () => {
      const vao = gl.createVertexArray()!; const vbo = gl.createBuffer()!;
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const st = FLOATS * 4; const at = (i: number, n: number, o: number) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st, o * 4); };
      at(0, 3, 0); at(1, 3, 3); at(2, 3, 6); at(3, 1, 9); at(4, 1, 10);
      return [vao, vbo] as const;
    };
    [this.vaoS, this.vboS] = mk(); [this.vaoC, this.vboC] = mk(); [this.vaoD, this.vboD] = mk(); [this.vaoF, this.vboF] = mk(); [this.vaoH, this.vboH] = mk();
    this.vaoEmpty = gl.createVertexArray()!;
    this.shadowTex = gl.createTexture()!; this.shadowFbo = gl.createFramebuffer()!;
    this.sceneFbo = gl.createFramebuffer()!; this.sceneTex = gl.createTexture()!; this.sceneDepth = gl.createRenderbuffer()!;
    this.bloomFboA = gl.createFramebuffer()!; this.bloomTexA = gl.createTexture()!;
    this.bloomFboB = gl.createFramebuffer()!; this.bloomTexB = gl.createTexture()!;
    gl.bindVertexArray(null);
  }

  dispose(releaseContext = false) {
    this.canvas.removeEventListener('webglcontextlost', this.onCtxLost);
    if (this.lost) return;
    const gl = this.gl;
    for (const v of [this.vaoS, this.vaoC, this.vaoD, this.vaoF, this.vaoH, this.vaoEmpty]) gl.deleteVertexArray(v);
    for (const b of [this.vboS, this.vboC, this.vboD, this.vboF, this.vboH]) gl.deleteBuffer(b);
    for (const p of [this.pMain, this.pDepth, this.pFx, this.pBloomPre, this.pBlur, this.pPost]) gl.deleteProgram(p);
    for (const t of [this.shadowTex, this.sceneTex, this.bloomTexA, this.bloomTexB]) gl.deleteTexture(t);
    for (const f of [this.shadowFbo, this.sceneFbo, this.bloomFboA, this.bloomFboB]) gl.deleteFramebuffer(f);
    gl.deleteRenderbuffer(this.sceneDepth);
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
    this.cssW = Math.max(1, cssW); this.cssH = Math.max(1, cssH);
    // Support crisp native HiDPI / 4K scaling (up to 3x DPR)
    const s = Math.min(3, dpr) * Math.max(0.4, res);
    this.pxW = Math.max(2, Math.round(this.cssW * s)); this.pxH = Math.max(2, Math.round(this.cssH * s));
    this.canvas.width = this.pxW; this.canvas.height = this.pxH;
    const fxDpr = Math.min(2, dpr);
    const fc = this.fx.canvas; fc.width = Math.round(this.cssW * fxDpr); fc.height = Math.round(this.cssH * fxDpr);
    this.fx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
  }
  snapCamera() { this.snap = true; }

  private ensurePostTargets() {
    if (this.postW === this.pxW && this.postH === this.pxH) return;
    const gl = this.gl;
    this.postW = this.pxW; this.postH = this.pxH;
    this.bloomW = Math.max(2, this.pxW >> 1);
    this.bloomH = Math.max(2, this.pxH >> 1);
    const setup = (useFloat: boolean): boolean => {
      const intFmt = useFloat ? gl.RGBA16F : gl.RGBA8;
      const typ = useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
      const initTex = (tex: WebGLTexture, w: number, h: number) => {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, intFmt, w, h, 0, gl.RGBA, typ, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      };
      initTex(this.sceneTex, this.pxW, this.pxH);
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.sceneDepth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, this.pxW, this.pxH);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.sceneDepth);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;

      initTex(this.bloomTexA, this.bloomW, this.bloomH);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bloomTexA, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;

      initTex(this.bloomTexB, this.bloomW, this.bloomH);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bloomTexB, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return true;
    };
    this.postReady = (this.hasFloat && setup(true)) || setup(false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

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

  private rand() { this.rng = (this.rng * 1664525 + 1013904223) >>> 0; return this.rng / 4294967296; }

  private rebuildIfNeeded(sim: Sim, world: WorldDef, biome?: BiomeDef) {
    const gl = this.gl;
    let nonOk = 0, closed = 0;
    for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) {
      const c = sim.cells[y][x];
      if (c.st !== 'ok') nonOk += 1 + ((x * 31 + y * 17) % 97) / 100;
      if (c.closed) closed += 1 + ((x * 7 + y * 3) % 89) / 100;
    }
    const sig = nonOk.toFixed(2) + '|' + closed.toFixed(2) + '|' + (biome?.id ?? '') + '|' + world.palette.floor + world.palette.wall + world.palette.accent;
    if (this.meshSim === sim && sig === this.sig) return;
    if (this.meshSim !== sim) {
      this.cam = newCam(); this.snap = true; this.visFace = sim.player.face; this.turnBank = 0;
      this.watcher.on = false; this.nextWatch = 5; this.lastScare = -99; this.nextBlackout = 0; this.blackout = 0;
      this.lightning = 0; this.nextLightning = 6;
      let h = 7; for (const ch of sim.level.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; this.rng = h || 1;
      this.eyes = [];
      for (let i = 0; i < 160 && this.eyes.length < 16; i++) {
        const x = Math.floor(this.rand() * sim.w), y = Math.floor(this.rand() * sim.h);
        const c = sim.cells[y]?.[x]; if (!c) continue;
        if (c.kind === 'void') {
          let near = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = sim.cells[y + dy]?.[x + dx]; if (n && n.kind === 'floor') near = true; }
          if (near) this.eyes.push({ x: x + 0.5, y: y + 0.5, z: 0.35 + this.rand() * 0.65, ph: this.rand() * 20 });
        } else if (c.kind === 'floor' && c.ch === '#' && Math.hypot(x + 0.5 - sim.start.x, y + 0.5 - sim.start.y) > 9) {
          // Dark room corners on big compounds also hide staring red eyes in the shadows!
          let walls = 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (sim.cells[y + dy]?.[x + dx]?.kind === 'wall') walls++; }
          if (walls >= 2 && this.eyes.every((e) => Math.hypot(e.x - (x + 0.5), e.y - (y + 0.5)) > 6.5)) {
            this.eyes.push({ x: x + 0.5, y: y + 0.5, z: 0.72 + this.rand() * 0.32, ph: this.rand() * 20 });
          }
        }
      }
    }
    this.meshSim = sim; this.sig = sig;
    this.mesh = buildStatic(sim, world.palette, biome);
    gl.bindVertexArray(this.vaoS); gl.bindBuffer(gl.ARRAY_BUFFER, this.vboS);
    gl.bufferData(gl.ARRAY_BUFFER, this.mesh.batch.data.subarray(0, this.mesh.batch.n), gl.STATIC_DRAW);
    this.nS = this.mesh.batch.verts;
    gl.bindVertexArray(this.vaoC); gl.bindBuffer(gl.ARRAY_BUFFER, this.vboC);
    gl.bufferData(gl.ARRAY_BUFFER, this.mesh.ceil.data.subarray(0, this.mesh.ceil.n), gl.STATIC_DRAW);
    this.nC = this.mesh.ceil.verts;
  }

  draw(a: DrawArgs) {
    if (this.lost) return;
    const { sim, world, biome, settings: S, now, dt, mode } = a;
    const gl = this.gl;
    this.rebuildIfNeeded(sim, world, biome);
    const p = sim.player;
    const aspect = this.cssW / this.cssH;
    if (mode !== this.lastMode) {
      if (mode === 'iso' || mode === 'classic') this.cam.yaw = (225 * Math.PI) / 180;
      else if (this.lastMode === 'iso' || this.lastMode === 'classic' || this.lastMode === '') this.cam.yaw = p.face || this.cam.yaw;
      this.lastMode = mode; this.snap = true;
    }
    this.cam.yaw = input.yaw; this.cam.pitch = mode === 'first' ? input.pitch : mode === 'visitor' ? input.pitch * 0.5 : input.pitch;
    if (mode === 'iso' || mode === 'classic') this.cam.yaw = (225 * Math.PI) / 180;
    const shakeAmt = S.reducedShake ? 0 : sim.shake;
    const activeFocus = a.focus && now < a.focus.until ? { x: a.focus.x, y: a.focus.y } : null;
    updateCamera(this.cam, mode, sim, dt, this.snap, aspect, shakeAmt, activeFocus, S.reducedShake); this.snap = false;
    const cs = this.cam;
    const proj = perspective(cs.fov, aspect, 0.08, 120);
    // Apply subtle strafe roll to camera up vector for visceral camera feel
    const roll = cs.roll;
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const rxC = -Math.sin(cs.yaw), rzC = Math.cos(cs.yaw);
    const view = lookAt(cs.ex, cs.ey, cs.ez, cs.tx, cs.ty, cs.tz, -sr * rxC, cr, -sr * rzC);
    const vp = mul(proj, view);
    const rx = view[0], ry = view[4], rz = view[8], ux = view[1], uy = view[5], uz = view[9];

    const horror = this.fear > 0 || sim.anomaly.kind === 'blackout' || sim.anomaly.kind === 'phantom' ? 2 : (S.horror ?? 1);
    const tl = sim.tensionLevel;
    const pal = world.palette;
    const dyn = this.dyn, fxb = this.fxb, shb = this.shb; dyn.clear(); fxb.clear(); shb.clear();
    const lights: LightDef[] = [];
    const fog = biome ? mulc(rgb(biome.fog), 0.72) : mulc(rgb(pal.fog), 0.52);
    const dark = S.reducedFlash;

    // ---- dynamic cells (shaking / falling floors & animated glitch tiles)
    const fA = biome ? rgb(biome.floorA) : rgb(pal.floor);
    const fB = biome ? rgb(biome.floorB) : rgb(pal.floor2);
    const wC = biome ? rgb(biome.wall) : rgb(pal.wall);
    for (let y = Math.max(0, Math.floor(p.y) - 16); y < Math.min(sim.h, Math.floor(p.y) + 17); y++) for (let x = Math.max(0, Math.floor(p.x) - 16); x < Math.min(sim.w, Math.floor(p.x) + 17); x++) {
      const c = sim.cells[y][x];
      if (c.st === 'ok' || c.st === 'gone' || c.kind === 'void') {
        if (c.ch === 'T' && c.st === 'ok') {
          for (let i = 0; i < 4; i++) {
            const t = (now * 0.9 + i / 4) % 1;
            const col: [number, number, number] = i % 2 ? [1.2, 0.3, 1.0] : [0.3, 1.15, 1.1];
            fxb.box(x + t - 0.02, c.top + 0.012, y, 0.04, 0.005, 1, col, MAT.glow, 0.85);
          }
        }
        continue;
      }
      let zoff = 0, shrink = 0;
      if (c.st === 'shake') zoff = (Math.random() - 0.5) * 0.065;
      else { zoff = -c.t * c.t * 14; shrink = Math.min(0.45, c.t * 0.5); }
      emitCell(dyn, sim, c, x, y, zoff, fA, fB, wC, shrink);
      if (c.st === 'shake') fxb.box(x, c.top + zoff + 0.014, y, 1, 0.012, 1, [1.4, 0.18, 0.2], MAT.glow, 0.55);
    }

    // ---- exits, fakes, flags (heavy beveled portals with swirling HDR energy shader!)
    const c0 = (ix: number, iy: number) => sim.cells[iy]?.[ix]?.top ?? 0;
    const walkable = (ix: number, iy: number) => { const c = sim.cells[iy]?.[ix]; return !!c && c.kind === 'floor' && !c.closed; };
    const doorFace = (ix: number, iy: number) => {
      const o: [number, number, number][] = [[0, 1, 0], [1, 0, 1], [0, -1, 2], [-1, 0, 3]];
      for (const [dx, dy, i] of o) if (walkable(ix + dx, iy + dy) && !walkable(ix - dx, iy - dy)) return i;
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
      const S2 = new Stack(); S2.T(cx, base, cy).RY(ang).T(0, 0, -0.34);
      const slide = kind === 'fake' && state === 2 ? Math.min(1, t * 2) * 1.2 : 0;
      const gcol = rgb(glow);
      if (kind === 'fake' && state === 2) {
        S2.push().T(0, 0.85, 0.02); dyn.boxM(S2.m, 0.92, 1.72, 0.12, rgb('#242b34'), MAT.wall); S2.pop();
      } else if (!(kind === 'fakewin' && state === 2)) {
        S2.push().T(slide, 0, 0);
        const open = kind === 'fake' && state >= 1;
        // Heavy armored industrial portal archway
        for (const sd of [-1, 1]) {
          S2.push().T(sd * 0.46, 0.84, 0); dyn.boxM(S2.m, 0.14, 1.68, 0.24, rgb('#18202a'), MAT.metal); S2.pop();
          S2.push().T(sd * 0.46, 0.84, 0.125); dyn.boxM(S2.m, 0.032, 1.4, 0.02, gcol, MAT.glow, 1.35 * flick); S2.pop();
          S2.push().T(sd * 0.46, 0.06, 0.04); dyn.boxM(S2.m, 0.2, 0.12, 0.3, rgb('#10151c'), MAT.metal); S2.pop();
        }
        // Threshold & armored lintel with glowing header beacon
        S2.push().T(0, 0.03, 0.04); dyn.boxM(S2.m, 1.06, 0.06, 0.3, rgb('#141a22'), MAT.metal); S2.pop();
        S2.push().T(0, 1.72, 0); dyn.boxM(S2.m, 1.08, 0.18, 0.26, rgb('#18202a'), MAT.metal); S2.pop();
        S2.push().T(0, 1.72, 0.135); dyn.boxM(S2.m, 0.68, 0.065, 0.025, gcol, MAT.glow, 1.65 * flick); S2.pop();
        // Animated swirling energy portal core + sliding armored Floor-Lift blast doors!
        S2.push().T(0, 0.84, 0.0); const pc = open ? rgb('#fff1c8') : gcol; dyn.boxM(S2.m, 0.78, 1.56, 0.07, pc, MAT.portal, 1.15 * flick); S2.pop();
        if (real) {
          const dExit = Math.hypot(p.x - cx, p.y - cy);
          const openAmt = Math.max(0, Math.min(1, (4.2 - dExit) / 2.2));
          for (const sd of [-1, 1]) {
            const dxDoor = sd * (0.19 + openAmt * 0.24);
            S2.push().T(dxDoor, 0.84, 0.07);
            dyn.boxM(S2.m, 0.36, 1.54, 0.055, rgb('#202a36'), MAT.metal);
            S2.push().T(-sd * 0.14, 0, 0.032); dyn.boxM(S2.m, 0.03, 1.38, 0.014, gcol, MAT.glow, 1.1); S2.pop();
            S2.pop();
          }
          // Overhead illuminated "▲ FLOOR LIFT" chevron strip
          S2.push().T(0, 1.92, 0.08); dyn.boxM(S2.m, 0.42, 0.09, 0.05, rgb('#141c26'), MAT.metal); S2.pop();
          S2.push().T(0, 1.92, 0.11); dyn.boxM(S2.m, 0.26, 0.045, 0.02, gcol, MAT.glow, 1.8 * flick); S2.pop();
        }
        if (locked) {
          S2.push().T(0, 0.84, 0.07); dyn.boxM(S2.m, 0.86, 0.11, 0.07, rgb('#161d26'), MAT.metal); S2.pop();
          S2.push().T(0, 0.84, 0.11); dyn.boxM(S2.m, 0.18, 0.18, 0.04, rgb('#ff3b4a'), MAT.glow, 1.8); S2.pop();
        }
        S2.pop();
        lights.push({ x: cx, y: base + 1.1, z: cy, r: 5.5, col: [gcol[0] * 1.45 * flick, gcol[1] * 1.45 * flick, gcol[2] * 1.45 * flick], mode: 0, kind: 'exit' });
        fxb.ring(cx, base + 0.015, cy, 0.05, 0.44, 16, [gcol[0] * 0.45 * flick, gcol[1] * 0.45 * flick, gcol[2] * 0.45 * flick], 0.8);
        if (real) {
          for (let i = 0; i < 3; i++) {
            const ph = (now * 0.75 + i / 3) % 1;
            const r = 0.18 + ph * 0.4;
            fxb.ring(cx, base + 0.03 + ph * 1.15, cy, r - 0.045, r, 16, [0.35 * (1 - ph), 1.05 * (1 - ph), 0.98 * (1 - ph)], 1.2);
          }
        }
      }
    };
    for (const e of sim.exits) door(e.x, e.y, sim.exitLocked ? 'locked' : 'real', 0, 0);
    for (const f of sim.fakes) {
      if (f.ch === 'X') {
        const rise = f.state === 0 ? 0.25 : f.state === 1 ? Math.min(1, 0.25 + f.t * 1.5) : 1;
        const base = c0(Math.floor(f.x), Math.floor(f.y));
        dyn.cyl(f.x, base, f.y, 0.2, 0.16, 0.06, 10, rgb('#1c242e'), MAT.metal);
        dyn.cyl(f.x, base + 0.05, f.y, 0.022, 0.022, 1.15, 8, rgb('#cfd6e0'), MAT.metal);
        const col = f.state === 2 ? rgb('#ff3b4a') : f.state === 1 ? rgb('#4fe0a0') : rgb('#4fb0e0');
        const fy = base + 0.95 * (0.35 + 0.65 * rise);
        dyn.box(f.x, fy - 0.1, f.y - 0.012, 0.42 + Math.sin(now * 5) * 0.02, 0.22, 0.024, col, MAT.glow, 1.1);
        lights.push({ x: f.x, y: base + 0.9, z: f.y, r: 2.8, col: [col[0], col[1], col[2]], mode: 0, kind: 'misc' });
      } else door(f.x, f.y, f.ch === 'F' ? 'fake' : 'fakewin', f.state, f.t);
    }

    // ---- Crazy Interactive Floor Gadgets: Anti-Grav Jump Pads, Turbo Boost Strips, Quantum Warps & Proximity Blast Mines!
    for (const jp of sim.jumpPads) {
      const base = c0(Math.floor(jp.x), Math.floor(jp.y));
      const pulse = 0.72 + 0.28 * Math.sin(now * 6.5 + jp.x);
      dyn.cyl(jp.x, base, jp.y, 0.42, 0.38, 0.045, 8, rgb('#18242c'), MAT.metal);
      dyn.cyl(jp.x, base + 0.038, jp.y, 0.28, 0.28, 0.018, 8, rgb('#3cff9d'), MAT.glow, 1.4 * pulse);
      for (let i = 0; i < 2; i++) {
        const ph = (now * 1.35 + i * 0.5) % 1;
        fxb.ring(jp.x, base + 0.06 + ph * 0.72, jp.y, 0.24 - ph * 0.05, 0.33 - ph * 0.05, 16, [0.22 * (1 - ph), 1.35 * (1 - ph), 0.65 * (1 - ph)], 1.35);
      }
      lights.push({ x: jp.x, y: base + 0.42, z: jp.y, r: 3.1, col: [0.22, 1.25, 0.65], mode: 0, kind: 'misc' });
    }
    for (const bp of sim.boosts) {
      const base = c0(Math.floor(bp.x), Math.floor(bp.y));
      const stB = new Stack(); stB.T(bp.x, base + 0.018, bp.y).RY(Math.PI / 2 - bp.yaw);
      dyn.boxM(stB.m, 0.64, 0.025, 0.88, rgb('#1a212b'), MAT.metal);
      for (let i = -1; i <= 1; i++) {
        const ph = ((now * 3.5 + i * 0.33) % 1);
        stB.push().T(0, 0.018, (ph - 0.5) * 0.74);
        dyn.boxM(stB.m, 0.44, 0.012, 0.09, rgb('#ffd84a'), MAT.glow, 1.65);
        stB.pop();
      }
      lights.push({ x: bp.x, y: base + 0.35, z: bp.y, r: 2.6, col: [1.3, 0.92, 0.22], mode: 0, kind: 'misc' });
    }
    for (const wp of sim.warps) {
      const base = c0(Math.floor(wp.x), Math.floor(wp.y));
      if (!wp.revealed) {
        // HIDDEN TRAP TELEPORTER: invisible until sprung! Only a whisper-faint distortion when standing right beside it.
        const dW = Math.hypot(wp.x - p.x, wp.y - p.y);
        if (dW < 2.2 && !dark) {
          const sh = 0.08 + 0.08 * Math.sin(now * 16 + wp.x * 5);
          fxb.ring(wp.x, base + 0.014, wp.y, 0.24, 0.29, 12, [0.45 * sh, 0.12 * sh, 0.6 * sh], 0.5);
        }
        continue;
      }
      // Once sprung: cracked smoldering crimson-violet floor scar so skilled players remember it
      const wc = rgb(wp.color);
      fxb.ring(wp.x, base + 0.025, wp.y, 0.22, 0.36, 16, [wc[0] * 1.15, wc[1] * 0.6, wc[2] * 1.15], 1.1);
      fxb.ring(wp.x, base + 0.18 + Math.sin(now * 5 + wp.x) * 0.05, wp.y, 0.14, 0.22, 12, [0.95, 0.2, 0.45], 0.9);
      lights.push({ x: wp.x, y: base + 0.35, z: wp.y, r: 2.6, col: [wc[0] * 0.85, wc[1] * 0.4, wc[2] * 0.85], mode: 0, kind: 'misc' });
    }
    for (const m of sim.mines) {
      if (m.state === 'blown') continue;
      const base = c0(Math.floor(m.x), Math.floor(m.y));
      const armed = m.state === 'armed';
      const lift = armed ? 0.12 + Math.sin(now * 28) * 0.03 : 0;
      const blink = armed ? (Math.floor(now * 16) % 2 ? 2.4 : 0.4) : (Math.sin(now * 4 + m.x) > 0.3 ? 1.5 : 0.25);
      dyn.cyl(m.x, base + lift, m.y, 0.24, 0.18, 0.075, 10, rgb('#1d222a'), MAT.metal);
      dyn.cyl(m.x, base + lift + 0.065, m.y, 0.10, 0.07, 0.045, 8, rgb('#ff3044'), MAT.glow, blink);
      if (armed) {
        const prog = Math.min(1, m.t / 0.85);
        fxb.ring(m.x, base + 0.02, m.y, 1.45, 1.58, 28, [1.9, 0.22, 0.16], 1.5);
        fxb.ring(m.x, base + 0.025, m.y, 0.08, 1.55 * prog, 24, [1.3 * prog, 0.15, 0.08], 1.1);
        lights.push({ x: m.x, y: base + 0.45, z: m.y, r: 4.5, col: [1.9 * blink * 0.5, 0.2, 0.14], mode: 0, kind: 'misc' });
      }
    }

    // ---- Armored Safe Hiding Lockers (emerald beacon refuge from the Cyber-Stalker!)
    for (const sp of sim.safeSpots) {
      if (Math.abs(sp.x - p.x) > 22 || Math.abs(sp.y - p.y) > 22) continue;
      const base = c0(Math.floor(sp.x), Math.floor(sp.y));
      const pulse = 0.72 + 0.28 * Math.sin(now * 3.8 + sp.id);
      const stL = new Stack();
      stL.T(sp.x, base, sp.y).RY(Math.PI / 2 - sp.yaw);
      // Heavy steel safe-locker enclosure (tucked back toward wall so front faces room)
      stL.push().T(0, 0.84, -0.14); dyn.boxM(stL.m, 0.78, 1.68, 0.56, rgb('#1c2a2e'), MAT.metal); stL.pop();
      // Top armored crown + glowing emerald SAFE status header bar
      stL.push().T(0, 1.72, -0.12); dyn.boxM(stL.m, 0.84, 0.10, 0.62, rgb('#121a1e'), MAT.metal); stL.pop();
      const beaconCol = sp.occupied ? rgb('#ffd84a') : rgb('#2aff9d');
      stL.push().T(0, 1.72, 0.20); dyn.boxM(stL.m, 0.54, 0.055, 0.03, beaconCol, MAT.glow, 1.75 * pulse); stL.pop();
      // Slatted front door (slightly ajar when inviting player in, latched tight when hiding!)
      if (!sp.occupied) {
        stL.push().T(-0.34, 0.84, 0.14).RY(-0.34).T(0.34, 0, 0);
        dyn.boxM(stL.m, 0.68, 1.56, 0.05, rgb('#273b42'), MAT.metal);
        for (let k = 0; k < 4; k++) {
          stL.push().T(0, 0.52 - k * 0.11, 0.03); dyn.boxM(stL.m, 0.44, 0.038, 0.015, rgb('#0b1115'), MAT.generic); stL.pop();
        }
        stL.push().T(0.24, 0.02, 0.045); dyn.boxM(stL.m, 0.045, 0.22, 0.04, rgb('#d6e2ec'), MAT.metal); stL.pop();
        stL.pop();
        fxb.ring(sp.x + Math.cos(sp.yaw) * 0.42, base + 0.022, sp.y + Math.sin(sp.yaw) * 0.42, 0.22, 0.34, 16, [0.16 * pulse, 1.15 * pulse, 0.62 * pulse], 0.95);
      }
      lights.push({ x: sp.x + Math.cos(sp.yaw) * 0.5, y: base + 1.4, z: sp.y + Math.sin(sp.yaw) * 0.5, r: 3.4, col: sp.occupied ? [1.0, 0.82, 0.2] : [0.18, 1.18, 0.68], mode: 0, kind: 'misc' });
    }

    // ---- collectible shards (spinning faceted golden diamond crystals + halo ring!)
    for (const k of sim.shards) if (!k.got) {
      const base = c0(Math.floor(k.x), Math.floor(k.y));
      const bob = Math.sin(now * 3.2 + k.x) * 0.08;
      const s2 = new Stack(); s2.T(k.x, base + 0.54 + bob, k.y).RY(now * 2.4).RX(0.25);
      dyn.crystalM(s2.m, 0.13, 0.22, 0.13, rgb('#ffd84a'), MAT.glow, 1.6);
      fxb.ring(k.x, base + 0.54 + bob, k.y, 0.2, 0.23, 14, [1.1, 0.85, 0.2], 0.85);
      fxb.billboard(k.x, base + 0.54 + bob, k.y, 0.34 + 0.05 * Math.sin(now * 5), rx, ry, rz, ux, uy, uz, [0.65, 0.48, 0.08], 1);
      lights.push({ x: k.x, y: base + 0.6, z: k.y, r: 3.2, col: [1.15, 0.88, 0.22], mode: 0, kind: 'misc' });
    }

    // ---- clue signs (holo-terminal pedestal)
    for (const c of sim.clues) {
      const base = c0(Math.floor(c.x), Math.floor(c.y)); const near = sim.clueText === c.text;
      dyn.cyl(c.x, base, c.y, 0.12, 0.09, 0.05, 8, rgb('#1c242e'), MAT.metal);
      dyn.cyl(c.x, base + 0.04, c.y, 0.025, 0.025, 0.72, 8, rgb('#364250'), MAT.metal);
      const col = near ? rgb('#ffe066') : rgb('#d4a521');
      dyn.box(c.x - 0.22, base + 0.64, c.y - 0.035, 0.44, 0.32, 0.07, rgb('#1a2028'), MAT.metal);
      dyn.box(c.x - 0.19, base + 0.67, c.y - 0.042, 0.38, 0.26, 0.084, col, MAT.glow, near ? 1.45 : 0.65);
      if (near) lights.push({ x: c.x, y: base + 0.85, z: c.y, r: 3.0, col: [1.1, 0.85, 0.28], mode: 0, kind: 'misc' });
    }

    // ---- Boss Floor High-Voltage Power Breakers (sparking industrial circuit box + rotating throw-lever!)
    for (const fz of sim.fuses) {
      const base = c0(Math.floor(fz.x), Math.floor(fz.y));
      const pulse = 0.72 + 0.28 * Math.sin(now * 6 + fz.id);
      const stF = new Stack();
      stF.T(fz.x, base, fz.y).RY(Math.PI / 2 - fz.yaw);
      // Heavy industrial hazard pedestal & steel breaker cabinet
      stF.push().T(0, 0.42, 0); dyn.boxM(stF.m, 0.44, 0.84, 0.34, rgb('#202833'), MAT.metal); stF.pop();
      stF.push().T(0, 0.94, 0); dyn.boxM(stF.m, 0.54, 0.54, 0.38, rgb('#2e3844'), MAT.metal); stF.pop();
      stF.push().T(0, 0.08, 0); dyn.boxM(stF.m, 0.58, 0.14, 0.46, rgb('#d9a828'), MAT.hazard); stF.pop();
      const lCol = fz.flipped ? rgb('#3cff9d') : rgb('#ffb838');
      // Glowing status indicator bar + pulsing power coil on top
      stF.push().T(0, 1.08, 0.20); dyn.boxM(stF.m, 0.36, 0.075, 0.025, lCol, MAT.glow, fz.flipped ? 1.8 : 2.1 * pulse); stF.pop();
      stF.push().T(0, 1.28, 0); dyn.cylM(stF.m, 0.08, 0.08, 0.18, 8, lCol, MAT.glow, fz.flipped ? 1.4 : 1.9 * pulse); stF.pop();
      // Physical circuit-breaker throw lever (rotates UP when flipped!)
      stF.push().T(0.18, 0.94, 0.18).RX(fz.flipped ? -0.78 : 0.72);
      stF.push().T(0, 0.11, 0); dyn.cylM(stF.m, 0.022, 0.022, 0.22, 6, rgb('#cfd8e2'), MAT.metal); stF.pop();
      stF.push().T(0, 0.22, 0); dyn.boxM(stF.m, 0.10, 0.045, 0.045, fz.flipped ? rgb('#3cff9d') : rgb('#ff3b4a'), MAT.glow, 1.5); stF.pop();
      stF.pop();
      if (!fz.flipped) {
        fxb.ring(fz.x, base + 0.03, fz.y, 0.52 + 0.08 * pulse, 0.62 + 0.08 * pulse, 18, [1.5, 0.95, 0.22], 1.15);
      }
      lights.push({ x: fz.x, y: base + 1.25, z: fz.y, r: fz.flipped ? 3.8 : 5.4, col: fz.flipped ? [0.25, 1.35, 0.75] : [1.65, 1.05, 0.24], mode: fz.flipped ? 0 : 1, kind: 'misc' });
    }

    // ---- alarm panels (industrial control console + lever)
    for (const pn of sim.panels) {
      const on = sim.panic.active; const base = c0(Math.floor(pn.x), Math.floor(pn.y));
      dyn.box(pn.x - 0.3, base, pn.y - 0.22, 0.6, 0.64, 0.44, rgb('#384454'), MAT.metal);
      dyn.box(pn.x - 0.32, base, pn.y - 0.24, 0.64, 0.08, 0.48, rgb('#1a2028'), MAT.metal);
      const sc = on ? (Math.floor(now * 6) % 2 ? rgb('#ff3b4a') : rgb('#5a1016')) : rgb('#4fe0d0');
      dyn.box(pn.x - 0.22, base + 0.4, pn.y + 0.22, 0.44, 0.16, 0.025, sc, MAT.glow, 1.5);
      const st = new Stack(); st.T(pn.x, base + 0.64, pn.y + 0.04).RZ(on ? -0.62 : 0.62);
      st.push().T(0, 0.15, 0); dyn.cylM(st.m, 0.022, 0.022, 0.3, 8, rgb('#d9b02a'), MAT.metal); st.pop();
      st.T(0, 0.32, 0); dyn.cylM(st.m, 0.055, 0.055, 0.09, 8, rgb('#ff3b4a'), MAT.glow, 1.4);
      lights.push({ x: pn.x, y: base + 0.85, z: pn.y, r: 3.6, col: on ? [1.4, 0.22, 0.26] : [0.22, 1.0, 0.92], mode: 0, kind: 'misc' });
    }

    // ---- pressure plates / falling crusher blocks
    for (const pl of sim.plates) {
      const [tx, ty] = pl.def.target;
      if (pl.state !== 'idle') {
        const prog = pl.state === 'armed' ? pl.t / pl.def.delay : 1; const b0 = c0(tx, ty) + 0.015;
        const r = 0.16 + prog * 0.36;
        fxb.ring(tx + 0.5, b0, ty + 0.5, r - 0.06, r, 16, [1.4 * (0.4 + 0.6 * prog), 0.12, 0.15], 1.2);
        fxb.ring(tx + 0.5, b0, ty + 0.5, 0.0, r * 0.85, 16, [0.55 * prog, 0.05, 0.07], 0.7);
        if (pl.state === 'drop') {
          dyn.box(tx + 0.06, pl.dropZ, ty + 0.06, 0.88, 0.94, 0.88, rgb('#6a7688'), MAT.metal);
          dyn.box(tx + 0.05, pl.dropZ + 0.04, ty + 0.05, 0.9, 0.16, 0.9, rgb('#d9b02a'), MAT.hazard);
        }
        lights.push({ x: tx + 0.5, y: 0.6, z: ty + 0.5, r: 3.6, col: [1.2 * prog + 0.2, 0.12, 0.14], mode: 0, kind: 'misc' });
      }
      if (pl.state !== 'idle') dyn.box(pl.def.x + 0.2, c0(pl.def.x, pl.def.y) - 0.01, pl.def.y + 0.2, 0.6, 0.03, 0.6, rgb('#7a6414'), MAT.metal);
    }

    // ---- lasers (round armored emitter pylons + HDR plasma beam + EMP jammed flicker!)
    for (const l of sim.lasers) {
      const jammed = l.jamT > 0;
      const live = (!l.def.dormant || sim.panic.active) && !jammed;
      const off = Math.sin(l.ang) * l.def.range, ax = l.def.axis, half = l.def.span / 2;
      const bx = ax === 'x' ? l.def.x + off : l.def.x, by = ax === 'y' ? l.def.y + off : l.def.y;
      const x0 = ax === 'x' ? bx : l.def.x - half, z0 = ax === 'x' ? l.def.y - half : by;
      const x1 = ax === 'x' ? bx : l.def.x + half, z1 = ax === 'x' ? l.def.y + half : by;
      const flick = live ? (dark ? 1 : 0.88 + 0.12 * Math.sin(now * 42)) : 0;
      const rc: [number, number, number] = jammed ? [0.18, 0.72, 0.92] : live ? [0.7, 0.12, 0.15] : [0.18, 0.2, 0.24];
      if (ax === 'x') {
        fxb.box(l.def.x - l.def.range, 0.012, l.def.y - half - 0.025, l.def.range * 2, 0.005, 0.05, rc, MAT.glow, 0.8);
        fxb.box(l.def.x - l.def.range, 0.012, l.def.y + half - 0.025, l.def.range * 2, 0.005, 0.05, rc, MAT.glow, 0.8);
      } else {
        fxb.box(l.def.x - half - 0.025, 0.012, l.def.y - l.def.range, 0.05, 0.005, l.def.range * 2, rc, MAT.glow, 0.8);
        fxb.box(l.def.x + half - 0.025, 0.012, l.def.y - l.def.range, 0.05, 0.005, l.def.range * 2, rc, MAT.glow, 0.8);
      }
      for (const [px, pz] of [[x0, z0], [x1, z1]]) {
        dyn.cyl(px, 0, pz, 0.085, 0.065, 0.12, 8, rgb('#181f28'), MAT.metal);
        dyn.cyl(px, 0.1, pz, 0.055, 0.048, 0.88, 8, rgb('#2e3744'), MAT.metal);
        dyn.cyl(px, 0.96, pz, 0.065, 0.055, 0.1, 8, jammed ? rgb('#47e8ff') : live ? rgb('#ff3b4a') : rgb('#555e6b'), MAT.glow, jammed ? 1.5 : live ? 1.8 : 0.1);
      }
      if (live) {
        const w = 0.042;
        for (const yy of [0.14, 0.5, 0.86]) {
          const core: [number, number, number] = yy === 0.5 ? [1.9 * flick, 0.45 * flick, 0.45 * flick] : [1.4 * flick, 0.2 * flick, 0.28 * flick];
          fxb.box(Math.min(x0, x1) - (ax === 'y' ? 0 : w / 2), yy, Math.min(z0, z1) - (ax === 'x' ? 0 : w / 2), Math.abs(x1 - x0) + (ax === 'x' ? w : 0), 0.026, Math.abs(z1 - z0) + (ax === 'y' ? w : 0), core, MAT.glow, 1.35);
        }
        fxb.box(Math.min(x0, x1) - (ax === 'y' ? 0 : 0.02), 0.12, Math.min(z0, z1) - (ax === 'x' ? 0 : 0.02), Math.abs(x1 - x0) + (ax === 'x' ? 0.04 : 0), 0.76, Math.abs(z1 - z0) + (ax === 'y' ? 0.04 : 0), [0.42 * flick, 0.05, 0.09], MAT.glow, 0.85);
        if (S.colorblind) fxb.box(Math.min(x0, x1), 0.92, Math.min(z0, z1), Math.abs(x1 - x0) + 0.04, 0.03, Math.abs(z1 - z0) + 0.04, [1.4, 1.4, 1.4], MAT.glow, 1.2);
        lights.push({ x: (x0 + x1) / 2, y: 0.52, z: (z0 + z1) / 2, r: 4.2, col: [1.5, 0.22, 0.3], mode: 0, kind: 'misc' });
      }
    }

    // ---- spinning blades (cylindrical rotor hub + glowing perimeter danger ring + EMP electric freeze!)
    for (const bl of sim.blades) {
      const jammed = bl.jamT > 0;
      dyn.cyl(bl.def.x, 0, bl.def.y, 0.16, 0.12, 0.62, 10, rgb('#252d38'), MAT.metal);
      dyn.cyl(bl.def.x, 0.62, bl.def.y, 0.1, 0.06, 0.08, 10, jammed ? rgb('#47e8ff') : rgb('#ff3b4a'), MAT.glow, 1.6);
      const st = new Stack(); st.T(bl.def.x, 0.45, bl.def.y).RY(-bl.ang);
      dyn.boxM(st.m, bl.def.len * 2, 0.048, 0.11, rgb('#b6c4d6'), MAT.metal);
      const edgeCol = jammed ? rgb('#47e8ff') : rgb('#ff4055');
      st.push().T(0, 0, 0.06); dyn.boxM(st.m, bl.def.len * 2 + 0.04, 0.016, 0.025, edgeCol, MAT.glow, jammed ? 0.9 : 1.6); st.pop();
      st.push().T(0, 0, -0.06); dyn.boxM(st.m, bl.def.len * 2 + 0.04, 0.016, 0.025, edgeCol, MAT.glow, jammed ? 0.9 : 1.6); st.pop();
      for (const sd of [-1, 1]) {
        const bx = bl.def.x + Math.cos(bl.ang) * bl.def.len * sd, bz = bl.def.y + Math.sin(bl.ang) * bl.def.len * sd;
        dyn.cyl(bx, 0.38, bz, 0.11, 0.11, 0.14, 8, rgb('#d0dae6'), MAT.metal);
      }
      fxb.ring(bl.def.x, 0.014, bl.def.y, bl.def.len - 0.06, bl.def.len + 0.02, 24, jammed ? [0.18, 0.78, 0.95] : [0.42, 0.06, 0.08], 0.9);
      lights.push({ x: bl.def.x, y: 0.72, z: bl.def.y, r: 2.8, col: jammed ? [0.22, 0.85, 1.1] : [0.65, 0.1, 0.12], mode: 0, kind: 'misc' });
    }

    // ---- ambient emitters: steam, sparks, drips
    for (const d of sim.level.deco ?? []) {
      if (d.k !== 'steam' && d.k !== 'spark' && d.k !== 'drip') continue;
      if (Math.abs(d.x - p.x) > 18 || Math.abs(d.y - p.y) > 18) continue;
      const seed = noise(d.x * 3.1 + d.y * 7.7);
      const ex = Number.isInteger(d.x) ? d.x + 0.5 : d.x;
      const ez = Number.isInteger(d.y) ? d.y + 0.5 : d.y;
      const base = c0(Math.floor(ex), Math.floor(ez));
      if (d.k === 'steam' && S.effects >= 1) for (let i = 0; i < 6; i++) { const t = ((now * 0.35 + i / 6 + seed) % 1); const g = 0.15 * (1 - t); fxb.billboard(ex + Math.sin(i * 2 + now) * 0.1, base + 0.18 + t * 1.65, ez, 0.14 + t * 0.34, rx, ry, rz, ux, uy, uz, [g, g * 1.06, g * 1.12], 1); }
      if (d.k === 'spark') { const per = 2.6 + seed * 2.2; const k = Math.floor((now + seed * 7) / per), ph = (now + seed * 7) % per; if (ph < 0.34) { const z = base + (d.v ?? 1.1); if (ph < 0.1) lights.push({ x: ex, y: z, z: ez, r: 3.8, col: [1.8, 1.4, 0.75], mode: 0, kind: 'misc' }); for (let i = 0; i < 8; i++) { const an = noise(i * 3.1 + k * 13) * 6.28, sp = 0.55 + noise(i + k) * 0.95; fxb.billboard(ex + Math.cos(an) * ph * sp, z - ph * ph * 3, ez + Math.sin(an) * ph * sp, 0.026, rx, ry, rz, ux, uy, uz, [1.8 * (1 - ph / 0.34), 1.35 * (1 - ph / 0.34), 0.55], 1.3); } } }
      if (d.k === 'drip') { const per = 1.7 + seed * 0.8; const t = (now + seed * 5) % per; if (t < 0.55) fxb.billboard(ex, base + 2.35 * (1 - (t / 0.55) ** 2), ez, 0.025, rx, ry, rz, ux, uy, uz, [0.55, 0.75, 0.9], 1); }
    }

    // ---- Outdoor Midnight Sky Full Moon, Falling 3D Rain & Storm Lightning!
    if (biome?.outdoor) {
      if (!dark && sim.phase === 'playing') {
        if (now > this.nextLightning) {
          this.lightning = 1.0;
          this.nextLightning = now + 9 + this.rand() * 11;
          this.onLightning?.();
        }
        if (this.lightning > 0) this.lightning = Math.max(0, this.lightning - dt * 4.5);
      }
      // Pale glowing Full Moon (turns BLOOD CRIMSON during Blood Moon Hunt anomaly!)
      const bm = sim.anomaly.kind === 'bloodmoon';
      fxb.billboard(p.x + 14, 15.5, p.y - 22, bm ? 2.7 : 2.2, rx, ry, rz, ux, uy, uz, bm ? [1.65, 0.2, 0.22] : [0.85, 0.92, 1.15], 1.45);
      fxb.billboard(p.x + 14, 15.5, p.y - 22, bm ? 5.6 : 4.4, rx, ry, rz, ux, uy, uz, bm ? [0.68, 0.08, 0.1] : [0.22, 0.32, 0.52], 0.95);
      if (biome.rain && S.effects >= 1) {
        const drops = S.effects >= 2 ? 56 : 28;
        for (let i = 0; i < drops; i++) {
          const s1 = noise(i * 9.7 + 1.3), s2 = noise(i * 5.3 + 4.9);
          const rxp = p.x + ((s1 * 12 + now * 0.6) % 12) - 6;
          const rzp = p.y + ((s2 * 12) % 12) - 6;
          const ryp = 4.2 - ((now * 8.5 + i * 0.37) % 4.2);
          fxb.box(rxp, ryp, rzp, 0.014, 0.28, 0.014, [0.42, 0.64, 0.82], MAT.glow, 0.85);
        }
      }
    }

    // ---- 3D floating atmospheric dust motes drifting through light shafts
    if (S.effects >= 1) {
      const moteCount = S.effects >= 2 ? 32 : 16;
      const acc = rgb(pal.accent);
      for (let i = 0; i < moteCount; i++) {
        const s1 = noise(i * 11.3 + 1.7), s2 = noise(i * 7.9 + 4.1), s3 = noise(i * 5.3 + 9.2);
        const mx = p.x + ((s1 * 14 + now * (0.18 + s3 * 0.14)) % 14) - 7;
        const mz = p.y + ((s2 * 14 + Math.sin(now * 0.4 + i) * 0.6) % 14) - 7;
        const my = 0.25 + ((s3 * 2.1 + now * 0.08) % 2.1);
        const pulse = 0.45 + 0.55 * Math.sin(now * 1.8 + i * 2.3);
        const br = (0.12 + 0.1 * pulse) * (horror >= 2 ? 0.7 : 1.0);
        fxb.billboard(mx, my, mz, 0.018 + s1 * 0.014, rx, ry, rz, ux, uy, uz, [br * (0.8 + acc[0] * 0.3), br * (0.85 + acc[1] * 0.3), br * (0.9 + acc[2] * 0.3)], 1);
      }
    }

    // ---- particles
    for (const pt of sim.particles) {
      const al = Math.max(0, Math.min(1, pt.life / 0.5));
      const c = rgb(pt.color.length === 4 || pt.color.length === 7 ? pt.color : '#ffffff');
      fxb.billboard(pt.x, pt.z, pt.y, pt.size * 0.014 + 0.014, rx, ry, rz, ux, uy, uz, [c[0] * al * 1.4, c[1] * al * 1.4, c[2] * al * 1.4], 1.2);
    }

    // ---- 3D Dash Hologram Afterimages + Expanding Floor Shockwave Rings + EMP Pulse Dome!
    for (const ai of sim.afterimages) {
      const k = Math.max(0, ai.t / ai.maxT);
      const col = sim.trailColor !== '#9aa4b2' ? sim.trailColor : '#4fe0d0';
      drawHuman(fxb, {
        x: ai.x, y: ai.y, z: ai.z, face: ai.face, sex: a.sex, body: col, accent: col,
        anim: ai.anim, speed: 6, grounded: true, vz: 0, landT: 0, react: 'none', dying: 0, won: false, now, dashT: 0.1, ghost: true, ghostAlpha: 0.24 * k * k,
      }, 1);
      fxb.billboard(ai.x, ai.z + 0.5, ai.y, 0.28 * k, rx, ry, rz, ux, uy, uz, mulc(rgb(col), 0.22 * k), 1.0);
    }
    for (const rg of sim.rings) {
      const pr = Math.min(1, rg.t / rg.dur);
      const rad = 0.16 + pr * rg.maxR;
      const fade = (1 - pr) * (1 - pr);
      const rc = mulc(rgb(rg.col), fade * 1.35);
      fxb.ring(rg.x, rg.z, rg.y, Math.max(0.05, rad - 0.18), rad, 28, rc, 1.35);
    }
    if (sim.empWave.active) {
      const ew = sim.empWave;
      const pr = Math.min(1, ew.t / ew.dur);
      const rad = 0.35 + pr * ew.maxR;
      const fade = (1 - pr);
      const eCol: [number, number, number] = [0.28 * fade * 2.2, 0.92 * fade * 2.2, 1.15 * fade * 2.2];
      fxb.ring(ew.x, ew.z + 0.35, ew.y, Math.max(0.1, rad - 0.34), rad, 32, eCol, 1.8);
      fxb.ring(ew.x, ew.z + 0.85, ew.y, Math.max(0.1, rad * 0.82 - 0.2), rad * 0.82, 28, eCol, 1.4);
      lights.push({ x: ew.x, y: ew.z + 0.8, z: ew.y, r: ew.maxR + 3, col: [0.45 * fade * 2.6, 1.65 * fade * 2.6, 2.2 * fade * 2.6], mode: 0, kind: 'misc' });
    }

    // ---- best-run ghost
    if (a.ghost) {
      const g = a.ghost; const gs = this.ghostAnim = (this.ghostAnim ?? 0) + dt * Math.min(1, g.speed / 4.4);
      drawHuman(dyn, { x: g.x, y: g.y, z: g.z, face: g.face, sex: a.sex, body: '#8fe8ff', accent: '#d8fbff', anim: gs, speed: g.speed, grounded: g.z < (sim.cells[Math.floor(g.y)]?.[Math.floor(g.x)]?.top ?? 0) + 0.08, vz: 0, landT: 0, react: 'none', dying: 0, won: false, now, ghost: true }, 3);
      fxb.billboard(g.x, g.z + 0.55, g.y, 0.6, rx, ry, rz, ux, uy, uz, [0.06, 0.22, 0.28], 1);
    }

    // ---- the player (smooth facing + athletic turn banking + handheld flashlight!)
    const df = ((p.face - this.visFace + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const prevVis = this.visFace;
    this.visFace += df * (dt > 0 ? Math.min(1, dt * 16) : 1);
    const turnRate = dt > 0.001 ? ((this.visFace - prevVis) / dt) : 0;
    this.turnBank += (Math.max(-0.22, Math.min(0.22, turnRate * 0.04)) - this.turnBank) * (dt > 0 ? Math.min(1, dt * 10) : 1);
    const dying = sim.phase === 'dying', resp = sim.phase === 'respawning', won = sim.phase === 'won';
    const speed = Math.hypot(p.vx, p.vy);
    const hidePlayer = mode === 'first' || p.hiding;
    const support = supportTop(sim, p.x, p.y, p.z + 0.4);
    const tcol = rgb(TCOL[tl]);
    if (!hidePlayer && !(resp && Math.floor(sim.phaseT * 14) % 2) && !(dying && sim.phaseT > 0.9)) {
      drawHuman(dyn, {
        x: p.x, y: p.y, z: p.z, face: this.visFace, sex: a.sex, body: a.skin.body, accent: a.skin.accent,
        anim: p.anim, speed, grounded: p.grounded, vz: p.vz, landT: p.landT, react: p.react,
        dying: dying ? sim.phaseT : 0, won, now, turnBank: this.turnBank, flashlight: horror > 0, tensionCol: tcol, dashT: p.dashT,
      }, 1);
      if (sim.overdriveT > 0) {
        fxb.ring(p.x, p.z + 0.08, p.y, 0.34, 0.46, 20, [1.8, 1.25, 0.22], 1.55);
        fxb.ring(p.x, p.z + 0.55 + Math.sin(now * 10) * 0.12, p.y, 0.32, 0.38, 18, [1.6, 0.9, 0.18], 1.3);
        lights.push({ x: p.x, y: p.z + 0.75, z: p.y, r: 4.4, col: [1.75, 1.15, 0.25], mode: 0, kind: 'misc' });
      }
      const lx = p.x - Math.cos(this.visFace) * 0.16, lz = p.y - Math.sin(this.visFace) * 0.16;
      fxb.billboard(lx, p.z + 0.68, lz, 0.14 + 0.02 * Math.sin(now * 6), rx, ry, rz, ux, uy, uz, [tcol[0] * 0.24, tcol[1] * 0.24, tcol[2] * 0.24], 1.0);
    }
    if (!dying && !hidePlayer && !resp) {
      const h = Math.max(0, p.z - support);
      shb.shade(p.x, support + 0.014, p.y, 0.32 + Math.min(0.24, h * 0.12), Math.max(0.18, 0.62 - h * 0.25));
    }
    for (const k of sim.shards) if (!k.got) { const sb = c0(Math.floor(k.x), Math.floor(k.y)); shb.shade(k.x, sb + 0.014, k.y, 0.22, 0.42); }

    const pl2: LightDef = { x: p.x, y: p.z + 0.85, z: p.y, r: 3.6 + (3 - horror) * 1.25, col: [tcol[0] * 0.65 + 0.22, tcol[1] * 0.65 + 0.22, tcol[2] * 0.65 + 0.22], mode: 0, kind: 'misc' };

    // ---- sweeping security cameras (wall-mounted housing + volumetric amber/red sweep beam + EMP jammed droop!)
    for (const cam of sim.cams) {
      const cy = 1.56;
      const jammed = cam.jamT > 0;
      const stC = new Stack();
      stC.T(cam.x, cy, cam.y).RY(Math.PI / 2 - cam.yaw).RX(jammed ? 0.45 : 0);
      dyn.boxM(stC.m, 0.16, 0.14, 0.24, rgb('#1d2530'), MAT.metal);
      const hot = !jammed && cam.alert > 0.15;
      const lCol: [number, number, number] = jammed ? [0.22, 0.95, 1.3] : hot ? [1.9, 0.2, 0.25] : [1.35, 0.92, 0.22];
      stC.push().T(0, -0.02, 0.13); dyn.cylM(stC.m, 0.042, 0.042, 0.04, 8, lCol, MAT.glow, jammed ? 0.8 : 1.8); stC.pop();
      if (!jammed) {
        const bx = cam.x + Math.cos(cam.yaw) * 3.8;
        const bz = cam.y + Math.sin(cam.yaw) * 3.8;
        if (S.effects >= 1) {
          fxb.lightCone(cam.x, cy - 0.04, cam.y, bx, 0.04, bz, 0.05, 1.15, 12, hot ? [1.2, 0.16, 0.2] : [0.95, 0.7, 0.18], hot ? 0.12 : 0.065);
        }
        if (hot) lights.push({ x: bx * 0.5 + cam.x * 0.5, y: 0.9, z: bz * 0.5 + cam.y * 0.5, r: 3.4, col: [1.5, 0.2, 0.24], mode: 0, kind: 'misc' });
      }
    }

    // ---- patrolling Cyber-Stalker Hunter AI (towering armored predator + crimson scanner beam + EMP electric stun!)
    let stalkerProx = 0;
    if (sim.stalker) {
      const st = sim.stalker;
      const base = c0(Math.floor(st.x), Math.floor(st.y));
      const stunned = st.stunT > 0;
      const chasing = st.state === 'chase' && !stunned;
      const searching = st.state === 'search' && !stunned;
      const alerting = st.state === 'alert' && !stunned;
      const dSt = Math.hypot(st.x - p.x, st.y - p.y);
      if (!stunned && dSt < 7.0) stalkerProx = Math.max(0, Math.min(1, (7.0 - dSt) / 5.5));
      drawStalker(dyn, { x: st.x, y: st.y, z: base, yaw: st.yaw, anim: st.anim, state: st.state, stunT: st.stunT, now, bossKind: st.bossKind, phaseT: st.phaseT });
      shb.shade(st.x, base + 0.015, st.y, st.bossKind === 'apex' ? 0.58 : 0.44, 0.72);
      const vx = Math.cos(st.yaw), vz = Math.sin(st.yaw);
      const ex = st.x + vx * 0.16, ez = st.y + vz * 0.16;
      const eyeCol: [number, number, number] = stunned
        ? [0.35, 1.9, 2.5]
        : st.bossKind === 'wraith'
          ? [2.1, 0.35, 2.5]
          : st.bossKind === 'screamer'
            ? [2.4, 1.15, 0.24]
            : st.bossKind === 'apex'
              ? [2.6, 1.75, 0.28]
              : searching ? [2.4, 0.72, 0.16] : [2.4, 0.14, 0.18];
      fxb.billboard(ex, base + 1.16, ez, chasing ? 0.18 : 0.12, rx, ry, rz, ux, uy, uz, eyeCol, 1.7);
      if (S.effects >= 1 && !stunned) {
        const bx = ex + vx * (chasing ? 5.6 : searching ? 5.0 : 4.4), bz = ez + vz * (chasing ? 5.6 : searching ? 5.0 : 4.4);
        const coneCol: [number, number, number] = st.bossKind === 'wraith' ? [1.35, 0.26, 1.75] : st.bossKind === 'screamer' ? [1.65, 0.92, 0.22] : searching ? [1.75, 0.55, 0.14] : [1.65, 0.14, 0.18];
        fxb.lightCone(ex, base + 1.14, ez, bx, base + 0.14, bz, 0.08, chasing ? 1.48 : 1.15, 14, coneCol, chasing ? 0.15 : 0.095);
      }
      // Phantom Wraith / Apex phase-blink destination vortex ring!
      if (st.phaseT > 0) {
        const pb = c0(Math.floor(st.phaseX), Math.floor(st.phaseY));
        fxb.ring(st.phaseX, pb + 0.18, st.phaseY, 0.45, 0.85, 20, [1.55, 0.35, 2.25], 1.75);
        lights.push({ x: st.phaseX, y: pb + 0.9, z: st.phaseY, r: 4.5, col: [1.3, 0.3, 2.0], mode: 0, kind: 'misc' });
      }
      if (stunned) {
        fxb.ring(st.x, base + 0.65 + Math.sin(now * 14) * 0.25, st.y, 0.34, 0.44, 16, [0.35, 1.5, 2.2], 1.5);
      } else if (alerting || chasing || searching) {
        const alS = new Stack(); alS.T(st.x, base + 1.62 + Math.sin(now * 10) * 0.04, st.y).RY(now * 4);
        dyn.crystalM(alS.m, 0.08, 0.14, 0.08, searching ? rgb('#ff9f2e') : rgb('#ff2e44'), MAT.glow, 2.0);
      }
      lights.push({ x: st.x + vx * 0.5, y: base + 1.2, z: st.y + vz * 0.5, r: stunned ? 4.4 : chasing ? 5.8 : 4.4, col: stunned ? [0.3, 1.4, 2.1] : st.bossKind === 'wraith' ? [1.25, 0.32, 1.85] : searching ? [1.5, 0.55, 0.15] : [1.65, 0.16, 0.2], mode: 0, kind: 'misc' });
    }

    // ---- Boss Recon Hunter Drone (Twin Warden & Floor 100 Apex Overseer)
    if (sim.bossDrone) {
      const dr = sim.bossDrone;
      const base = c0(Math.floor(dr.x), Math.floor(dr.y));
      const dStun = dr.stunT > 0;
      const dHot = !dStun && dr.alert > 0.25;
      drawBossDrone(dyn, { x: dr.x, y: dr.y, z: base, yaw: dr.yaw, anim: dr.anim, alert: dr.alert, stunT: dr.stunT, now });
      shb.shade(dr.x, base + 0.015, dr.y, 0.36, 0.55);
      if (!dStun && S.effects >= 1) {
        const dx = dr.x + Math.cos(dr.yaw) * 3.8, dz = dr.y + Math.sin(dr.yaw) * 3.8;
        fxb.lightCone(dr.x, base + 1.28, dr.y, dx, base + 0.06, dz, 0.06, 1.25, 14, dHot ? [1.75, 0.18, 0.22] : [1.45, 0.85, 0.2], dHot ? 0.15 : 0.09);
      } else if (dStun) {
        fxb.ring(dr.x, base + 1.0, dr.y, 0.28, 0.38, 14, [0.35, 1.5, 2.2], 1.4);
      }
      lights.push({ x: dr.x, y: base + 1.35, z: dr.y, r: 4.0, col: dStun ? [0.28, 1.4, 2.1] : dHot ? [1.7, 0.2, 0.24] : [1.35, 0.78, 0.22], mode: 0, kind: 'misc' });
    }
    // Rotating red emergency alarm beacon during Lockdown Panic, Camera Alarm, or Stalker Chase
    const redAlert = sim.panic.active || sim.stalker?.state === 'chase' || sim.cams.some((c) => c.alert >= 0.8);
    if (redAlert && !dark) {
      const ang = now * 4.2;
      lights.push({ x: p.x + Math.cos(ang) * 3.2, y: 2.15, z: p.y + Math.sin(ang) * 3.2, r: 7.5, col: [1.55, 0.12, 0.16], mode: 0, kind: 'misc' });
    }

    // ---- horror layer (purely cosmetic)
    const w = this.watcher;
    let flickerK = 1;
    if (horror > 0 && !dark) { if (tl >= 3 && noise(Math.floor(now * 11) + 3) > 0.94) flickerK = 0.15; else if (tl >= 2 && noise(Math.floor(now * 9) + 11) > 0.97) flickerK = 0.4; }
    this.updateWatcher(sim, now, dt, horror, mode, p, tl);
    if (w.on && horror > 0) {
      const base = c0(Math.floor(w.x), Math.floor(w.y)); const vis = !(w.kind === 0 && noise(Math.floor(now * 14)) > 0.82 && !dark);
      if (vis) {
        const face = Math.atan2(p.y - w.y, p.x - w.x);
        drawHuman(dyn, { x: w.x, y: w.y, z: base, face, sex: 'male', body: '#040406', accent: '#040406', anim: 0, speed: 0, grounded: true, vz: 0, landT: 0, react: 'none', dying: 0, won: false, now: 0 }, 2);
        const ex = Math.cos(face) * 0.07, ez = Math.sin(face) * 0.07;
        for (const sd of [-1, 1]) fxb.billboard(w.x + ex - Math.sin(face) * sd * 0.045, base + 0.82, w.y + ez + Math.cos(face) * sd * 0.045, 0.032, rx, ry, rz, ux, uy, uz, [2.6, 0.15, 0.1], 1.4);
      }
    }
    if (horror >= 1) for (const e of this.eyes) {
      if (Math.hypot(e.x - p.x, e.y - p.y) > 15) continue; const on = noise(Math.floor(now * 0.7 + e.ph)) > 0.25 && !(Math.floor(now * 3 + e.ph) % 11 === 0);
      if (!on) continue; const ang = Math.atan2(p.y - e.y, p.x - e.x);
      for (const sd of [-1, 1]) fxb.billboard(e.x - Math.sin(ang) * sd * 0.07, e.z, e.y + Math.cos(ang) * sd * 0.07, 0.030, rx, ry, rz, ux, uy, uz, [2.2, 0.12, 0.08], 1.45);
    }

    // ---- gather lights & emit volumetric ceiling light shafts!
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
        // Volumetric light shaft descending from overhead lamps (soft Fresnel edges, 3rd/1st person only)
        if (l.kind === 'light' && S.effects >= 1 && (mode === 'third' || mode === 'first')) {
          const vInt = (S.effects >= 2 ? 0.095 : 0.065) * f;
          fxb.lightCone(l.x, CEIL_H - 0.05, l.z, l.x, 0.02, l.z, 0.24, 1.55, 16, l.col, vInt);
        }
      } else if (l !== pl2) f = flickerK < 1 ? flickerK + 0.3 : 1;
      plPos[i * 4] = l.x; plPos[i * 4 + 1] = l.y; plPos[i * 4 + 2] = l.z; plPos[i * 4 + 3] = l.r;
      plCol[i * 3] = l.col[0] * f; plCol[i * 3 + 1] = l.col[1] * f; plCol[i * 3 + 2] = l.col[2] * f;
    });

    // ---- flashlight math + volumetric beam cone
    let fyaw = p.face, fpit = -0.1;
    if (mode === 'first') { fyaw = cs.yaw; fpit = cs.pitch - 0.02; } else if (mode === 'third') { fyaw = cs.yaw; fpit = -0.05; }
    const dAng = ((fyaw - this.flYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.flYaw += dAng * Math.min(1, dt * 12);
    this.flPitch += (fpit - this.flPitch) * Math.min(1, dt * 12);
    const fdx = Math.cos(this.flYaw) * Math.cos(this.flPitch), fdy = Math.sin(this.flPitch), fdz = Math.sin(this.flYaw) * Math.cos(this.flPitch);
    const flick2 = horror > 0 && !dark ? (tl >= 3 && noise(Math.floor(now * 13)) > 0.9 ? 0.3 : 1) : 1;
    const flOriginX = p.x + Math.cos(this.flYaw) * 0.18;
    const flOriginY = p.z + 0.68;
    const flOriginZ = p.y + Math.sin(this.flYaw) * 0.18;
    const flRgb: [number, number, number] = a.beamCol ?? [2.1, 1.98, 1.72];
    if (horror > 0 && S.effects >= 1 && mode === 'third' && !dying) {
      // Soft volumetric flashlight cone tinted by player's equipped Beam cosmetic!
      const bx = flOriginX + fdx * 4.5, by = flOriginY + fdy * 4.5, bz = flOriginZ + fdz * 4.5;
      fxb.lightCone(flOriginX, flOriginY, flOriginZ, bx, by, bz, 0.06, 1.15, 16, [flRgb[0] * 0.5, flRgb[1] * 0.5, flRgb[2] * 0.5], (horror === 2 ? 0.11 : 0.065) * flick2);
    }

    // ---- upload dynamic buffers
    gl.bindVertexArray(this.vaoD); gl.bindBuffer(gl.ARRAY_BUFFER, this.vboD); gl.bufferData(gl.ARRAY_BUFFER, dyn.data.subarray(0, dyn.n), gl.DYNAMIC_DRAW);
    gl.bindVertexArray(this.vaoF); gl.bindBuffer(gl.ARRAY_BUFFER, this.vboF); gl.bufferData(gl.ARRAY_BUFFER, fxb.data.subarray(0, fxb.n), gl.DYNAMIC_DRAW);
    gl.bindVertexArray(this.vaoH); gl.bindBuffer(gl.ARRAY_BUFFER, this.vboH); gl.bufferData(gl.ARRAY_BUFFER, shb.data.subarray(0, shb.n), gl.DYNAMIC_DRAW);

    // ---- shadow pass
    const shadowSize = S.shadows ? (S.quality === 'high' ? 2048 : S.quality === 'medium' ? 1024 : 512) : 0;
    this.setShadowSize(shadowSize);
    const sun = [0.38, 1.0, 0.26]; const sl = Math.hypot(sun[0], sun[1], sun[2]); const sd = sun.map((v) => v / sl);
    const HALF = mode === 'iso' || mode === 'visitor' || mode === 'classic' ? 16 : 11;
    const texel = (HALF * 2) / (shadowSize || 1);
    const scx = Math.round(p.x / texel) * texel, scz = Math.round(p.y / texel) * texel;
    const lview = lookAt(scx + sd[0] * 30, sd[1] * 30, scz + sd[2] * 30, scx, 0, scz);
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

    // ---- main 3D scene pass (into HDR offscreen target when post-processing is enabled)
    const usePost = S.effects >= 1;
    if (usePost) this.ensurePostTargets();
    const hdrOn = usePost && this.postReady;
    gl.bindFramebuffer(gl.FRAMEBUFFER, hdrOn ? this.sceneFbo : null);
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
    const darkK = biome ? biome.darkness : 0.85;
    const stormBoost = biome?.outdoor ? this.lightning * 0.95 : 0;
    const bm = sim.anomaly.kind === 'bloodmoon' ? 1 : 0;
    const amb = [0.46, 0.19, 0.055][horror] * flickerK * darkK + stormBoost * 0.45;
    const pulse = (sim.panic.active ? (dark ? 0.16 : 0.1 + 0.11 * (0.5 + 0.5 * Math.sin(now * 7))) : 0) + bm * 0.14;
    gl.uniform3f(U('uAmbUp'), amb * 0.8 + pulse * 1.65, amb * (bm ? 0.42 : 0.92), amb * (bm ? 0.45 : 1.15));
    gl.uniform3f(U('uAmbDn'), amb * 0.3 + pulse, amb * (bm ? 0.18 : 0.34), amb * (bm ? 0.22 : 0.42));
    const sunI = [0.78, 0.30, 0.075][horror] * flickerK * darkK + stormBoost * 1.1;
    gl.uniform3f(U('uSunDir'), sd[0], sd[1], sd[2]); gl.uniform3f(U('uSunCol'), sunI * 0.94, sunI, sunI * 1.16);
    gl.uniform1f(U('uShadowOn'), shadowSize > 0 ? 1 : 0); gl.uniform1f(U('uShadowTexel'), 1 / (shadowSize || 1));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.uniform1i(U('uShadow'), 0);
    gl.uniform3f(U('uFog'), fog[0] + stormBoost * 0.15, fog[1] + stormBoost * 0.18, fog[2] + stormBoost * 0.25);
    const fogD = [0.015, 0.028, 0.044][horror] * (biome?.outdoor ? 1.15 : 1) * (S.effects === 0 ? 0.7 : 1) * (mode === 'iso' || mode === 'visitor' || mode === 'classic' ? 0.52 : 1);
    gl.uniform1f(U('uFogD'), fogD);
    gl.uniform4fv(U('uPL'), plPos); gl.uniform3fv(U('uPLC'), plCol); gl.uniform1i(U('uNPL'), sel.length);
    gl.uniform3f(U('uFlPos'), flOriginX, flOriginY, flOriginZ);
    gl.uniform3f(U('uFlDir'), fdx, fdy, fdz); gl.uniform3f(U('uFlCol'), flRgb[0], flRgb[1], flRgb[2]); gl.uniform1f(U('uFlCos'), Math.cos(0.48));
    gl.uniform1f(U('uFlOn'), horror > 0 ? flick2 * (horror === 2 ? 1.2 : 0.88) : 0);
    gl.uniform1f(U('uTime'), now); gl.uniform3f(U('uPlayer'), p.x, p.z, p.y);
    const camFar = mode === 'iso' || mode === 'classic' ? 1.75 : mode === 'visitor' ? 2.2 : 1;
    gl.uniform1f(U('uSight'), horror === 0 ? 99 : [0, 12.5, 8.8][horror] * camFar * (1 - tl * 0.05));
    gl.uniform1f(U('uFx'), horror > 0 ? 1 : 0);
    gl.uniform1f(U('uAlpha'), 1);
    gl.uniform1f(U('uHdr'), hdrOn ? 1 : 0);

    gl.bindVertexArray(this.vaoS); gl.drawArrays(gl.TRIANGLES, 0, this.nS);
    if (this.nC > 0 && (mode === 'first' || mode === 'third')) { gl.bindVertexArray(this.vaoC); gl.drawArrays(gl.TRIANGLES, 0, this.nC); }
    gl.bindVertexArray(this.vaoD); gl.drawArrays(gl.TRIANGLES, 0, dyn.verts);

    // ---- contact shadows (multiplied), then additive volumetric FX & glows
    gl.disable(gl.CULL_FACE); gl.useProgram(this.pFx); gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); gl.depthMask(false);
    const UF = (n: string) => this.U(this.uniF, this.pFx, n);
    gl.uniformMatrix4fv(UF('uVP'), false, vp); gl.uniformMatrix4fv(UF('uLVP'), false, lvp);
    gl.uniform3f(UF('uCam'), cs.ex, cs.ey, cs.ez); gl.uniform3f(UF('uFog'), fog[0], fog[1], fog[2]); gl.uniform1f(UF('uFogD'), 0); gl.uniform1f(UF('uTime'), now);
    gl.bindVertexArray(this.vaoH); gl.drawArrays(gl.TRIANGLES, 0, shb.verts);

    gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform1f(UF('uFogD'), fogD * 0.75);
    gl.bindVertexArray(this.vaoF); gl.drawArrays(gl.TRIANGLES, 0, fxb.verts);
    gl.depthMask(true); gl.disable(gl.BLEND);

    // ---- Multi-Pass HDR Bloom + Filmic Post-Process Composite
    if (hdrOn) {
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(this.vaoEmpty);
      // 1. Bright-pass extract -> bloomFboA
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
      gl.viewport(0, 0, this.bloomW, this.bloomH);
      gl.useProgram(this.pBloomPre);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
      gl.uniform1i(this.U(this.uniBP, this.pBloomPre, 'uTex'), 0);
      gl.uniform1f(this.U(this.uniBP, this.pBloomPre, 'uThresh'), this.hasFloat ? 0.92 : 0.72);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // 2. Separable Gaussian blur (2 passes for wide soft cinematic bloom)
      gl.useProgram(this.pBlur);
      const uBlurTex = this.U(this.uniBL, this.pBlur, 'uTex');
      const uBlurDir = this.U(this.uniBL, this.pBlur, 'uDir');
      gl.uniform1i(uBlurTex, 0);
      const blurIters = S.effects >= 2 ? 2 : 1;
      for (let k = 0; k < blurIters; k++) {
        const sp = 1.0 + k * 0.85;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
        gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
        gl.uniform2f(uBlurDir, sp / this.bloomW, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
        gl.bindTexture(gl.TEXTURE_2D, this.bloomTexB);
        gl.uniform2f(uBlurDir, 0, sp / this.bloomH);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      // 3. Final ACES Filmic Composite + Color Grading + Chromatic Aberration + Grain
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.pxW, this.pxH);
      gl.useProgram(this.pPost);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
      gl.uniform1i(this.U(this.uniPO, this.pPost, 'uScene'), 0);
      gl.uniform1i(this.U(this.uniPO, this.pPost, 'uBloom'), 1);
      gl.uniform1f(this.U(this.uniPO, this.pPost, 'uBloomI'), S.effects >= 2 ? 0.50 : 0.34);
      const glitchAmt = Math.max(sim.rev.t > 0 ? 1.0 : sim.rev.warn > 0 ? 0.45 : 0.0, stalkerProx * 0.65, sim.anomaly.kind === 'glitch' ? 0.85 : 0.0);
      const chromaAmt = S.reducedFlash ? 0.0 : (0.0009 + tl * 0.0008 + (sim.panic.active ? 0.0025 : 0) + glitchAmt * 0.005 + (sim.empWave.active ? 0.004 : 0) + (sim.overdriveT > 0 ? 0.0022 : 0));
      gl.uniform1f(this.U(this.uniPO, this.pPost, 'uChroma'), chromaAmt);
      gl.uniform1f(this.U(this.uniPO, this.pPost, 'uGrain'), S.reducedFlash ? 0.0 : (horror > 0 ? 0.022 : 0.012));
      gl.uniform1f(this.U(this.uniPO, this.pPost, 'uTime'), now);
      gl.uniform1f(this.U(this.uniPO, this.pPost, 'uTension'), tl);
      gl.uniform1f(this.U(this.uniPO, this.pPost, 'uGlitch'), S.reducedFlash ? 0.0 : glitchAmt);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
    }
    gl.bindVertexArray(null);

    this.drawOverlay(sim, S, now, dt, horror, mode);
  }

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
    if (now < this.nextWatch || sim.time < (this.fear ? 2.5 : 4.5)) return;
    const jump = (this.fear === 2 ? (tl >= 1 && now - this.lastScare > 12 && this.rand() < 0.55) : (tl >= 2 && horror >= 1 && now - this.lastScare > 26 && this.rand() < 0.42));
    for (let i = 0; i < 30; i++) {
      const d = jump ? 4.0 : 7.5 + this.rand() * 5; const a = jump ? lookYaw + (this.rand() - 0.5) * 0.5 : this.rand() * Math.PI * 2;
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; const c = sim.cells[Math.floor(y)]?.[Math.floor(x)];
      if (!c || c.kind !== 'floor' || c.st !== 'ok' || c.top > 0.1 || c.ch === 'E') continue;
      let blocked = false; for (let t = 0.1; t < 1; t += 0.1) { const q = sim.cells[Math.floor(p.y + (y - p.y) * t)]?.[Math.floor(p.x + (x - p.x) * t)]; if (!q || q.kind === 'wall' || q.ch === 'M' || q.closed) { blocked = true; break; } }
      if (blocked) continue;
      w.on = true; w.x = Math.floor(x) + 0.5; w.y = Math.floor(y) + 0.5; w.seen = 0; w.kind = jump ? 1 : 0; w.until = now + (jump ? 0.5 : 3.5);
      if (jump) { this.lastScare = now; this.scareFlash = 1; this.scareFace = 0.22; this.onScare?.('jump'); } else this.onScare?.('watch');
      return;
    }
    this.nextWatch = now + 3;
  }

  private drawOverlay(sim: Sim, S: Settings, now: number, dt: number, horror: number, mode: CamMode) {
    const ctx = this.fx; const W = this.cssW, H = this.cssH;
    ctx.clearRect(0, 0, W, H);
    const tl = sim.tensionLevel;
    if (horror > 0) {
      const k = [0, 0.42, 0.68][horror] + tl * 0.05;
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (0.38 - tl * 0.02), W / 2, H / 2, Math.max(W, H) * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${Math.min(0.9, k)})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    }
    if (tl >= 3 && !S.reducedFlash) {
      const hb = Math.pow(Math.max(0, Math.sin(now * (tl === 3 ? 7 : 9))), 6) * 0.24;
      const eg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
      eg.addColorStop(0, 'rgba(160,0,20,0)'); eg.addColorStop(1, `rgba(160,0,20,${hb})`); ctx.fillStyle = eg; ctx.fillRect(0, 0, W, H);
    }
    if (sim.player.dashT > 0 && !S.reducedFlash) {
      // Crisp radial speed-lines around viewport edges during Tactical Dash!
      const k = Math.min(1, sim.player.dashT / 0.17);
      ctx.save();
      ctx.strokeStyle = `rgba(120,245,235,${0.26 * k})`;
      ctx.lineWidth = 2;
      const cx = W / 2, cy = H / 2, r0 = Math.min(W, H) * 0.34, r1 = Math.max(W, H) * 0.65;
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + now * 2.5;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1); ctx.stroke();
      }
      ctx.restore();
    }
    if (sim.overdriveT > 0 && !S.reducedFlash) {
      const og = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.max(W, H) * 0.75);
      og.addColorStop(0, 'rgba(255,195,40,0)'); og.addColorStop(1, `rgba(255,180,30,${0.18 + 0.08 * Math.sin(now * 10)})`);
      ctx.fillStyle = og; ctx.fillRect(0, 0, W, H);
    }
    if (sim.anomaly.kind === 'lowgrav' && !S.reducedFlash) {
      const lg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      lg.addColorStop(0, 'rgba(170,80,255,0)'); lg.addColorStop(1, 'rgba(155,75,255,0.16)');
      ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
    }
    if (sim.anomaly.kind === 'bloodmoon' && !S.reducedFlash) {
      const bg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.76);
      bg.addColorStop(0, 'rgba(160,10,20,0)'); bg.addColorStop(1, `rgba(185,12,26,${0.24 + 0.08 * Math.sin(now * 6)})`);
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    }
    if (sim.player.hiding) {
      // Claustrophobic Safe-Locker metal vent slats overlay! Peek outside while holding your breath!
      const stNear = sim.stalker && sim.stalker.stunT <= 0 && Math.hypot(sim.stalker.x - sim.player.x, sim.stalker.y - sim.player.y) < 6.0;
      const hb = stNear && !S.reducedFlash ? Math.pow(Math.max(0, Math.sin(now * 9)), 4) * 0.26 : 0;
      ctx.save();
      // Heavy steel locker bezel around edges
      ctx.fillStyle = 'rgba(4,8,10,0.86)';
      const sideW = W * 0.14;
      const topH = H * 0.15;
      ctx.fillRect(0, 0, sideW, H);
      ctx.fillRect(W - sideW, 0, sideW, H);
      ctx.fillRect(0, 0, W, topH);
      ctx.fillRect(0, H - topH, W, topH);
      // Horizontal vented steel louver bars across the peek window
      const slats = 7;
      const winH = H - topH * 2;
      const stepY = winH / slats;
      for (let i = 0; i < slats; i++) {
        const sy = topH + i * stepY;
        ctx.fillStyle = 'rgba(7,12,15,0.74)';
        ctx.fillRect(sideW, sy, W - sideW * 2, stepY * 0.44);
        ctx.fillStyle = 'rgba(52,96,92,0.22)';
        ctx.fillRect(sideW, sy + stepY * 0.44, W - sideW * 2, 2);
      }
      // Subtle emerald SAFE indicator glow OR frantic crimson Stalker proximity throb!
      const lg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.22, W / 2, H / 2, Math.max(W, H) * 0.72);
      lg.addColorStop(0, 'rgba(0,0,0,0)');
      lg.addColorStop(1, stNear ? `rgba(180,15,28,${0.35 + hb})` : 'rgba(18,120,76,0.24)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (sim.empWave.active && !S.reducedFlash) {
      const k = Math.max(0, 1 - sim.empWave.t / sim.empWave.dur);
      const eg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.22, W / 2, H / 2, Math.max(W, H) * 0.72);
      eg.addColorStop(0, 'rgba(71,232,255,0)');
      eg.addColorStop(1, `rgba(71,232,255,${0.26 * k})`);
      ctx.fillStyle = eg; ctx.fillRect(0, 0, W, H);
    }
    if (sim.slowMo > 0 && !S.reducedFlash) {
      const k = Math.min(1, sim.slowMo / 0.14) * 0.22;
      const sg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.36, W / 2, H / 2, Math.max(W, H) * 0.72);
      sg.addColorStop(0, 'rgba(255,216,74,0)'); sg.addColorStop(1, `rgba(255,216,74,${k})`);
      ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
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
      if (this.nextBlackout === 0) this.nextBlackout = now + 8;
      if (now > this.nextBlackout && this.blackout <= 0) { this.blackout = this.fear === 2 ? 0.55 : 0.3; this.nextBlackout = now + (this.fear === 2 ? 9 : 16) + this.rand() * 9; if (this.fear === 2) this.onScare?.('watch'); }
      if (this.blackout > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(0.96, this.blackout * 2.2)})`; ctx.fillRect(0, 0, W, H); if (this.fear === 2 && this.blackout < 0.4 && !S.reducedFlash) { ctx.fillStyle = 'rgba(210,225,230,0.16)'; ctx.beginPath(); ctx.ellipse(W * (0.3 + 0.4 * noise(Math.floor(now * 3))), H * 0.55, W * 0.035, H * 0.2, 0, 0, 7); ctx.fill(); } this.blackout = Math.max(0, this.blackout - dt); }
    }
    if (this.scareFace > 0) {
      if (!S.reducedFlash) {
        // Bone-chilling 220ms distorted phantom apparition flash with hollow glowing eyes & VHS static tear!
        const a = Math.min(1, this.scareFace * 5.2);
        ctx.save();
        ctx.fillStyle = `rgba(18,0,4,${0.55 * a})`;
        ctx.fillRect(0, 0, W, H);
        const jx = (noise(Math.floor(now * 60)) - 0.5) * 28;
        const jy = (noise(Math.floor(now * 60) + 9) - 0.5) * 18;
        const cx = W / 2 + jx, cy = H * 0.46 + jy, sc = Math.min(W, H) * 0.24;
        // Distorted gaunt phantom head silhouette
        ctx.fillStyle = `rgba(4,2,5,${0.86 * a})`;
        ctx.beginPath(); ctx.ellipse(cx, cy, sc * 0.68, sc * 0.94, 0, 0, Math.PI * 2); ctx.fill();
        // Hollow staring crimson-white eyes + wide screaming shadow maw
        for (const sd of [-1, 1]) {
          ctx.fillStyle = `rgba(255,38,56,${0.92 * a})`;
          ctx.beginPath(); ctx.ellipse(cx + sd * sc * 0.26, cy - sc * 0.14, sc * 0.14, sc * 0.10, sd * 0.15, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = `rgba(255,245,245,${0.95 * a})`;
          ctx.beginPath(); ctx.arc(cx + sd * sc * 0.26, cy - sc * 0.14, sc * 0.036, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = `rgba(190,10,28,${0.82 * a})`;
        ctx.beginPath(); ctx.ellipse(cx, cy + sc * 0.36, sc * 0.24, sc * 0.34, 0, 0, Math.PI * 2); ctx.fill();
        // Horizontal red static scan tears
        for (let i = 0; i < 12; i++) {
          const sy = noise(i * 13 + Math.floor(now * 45)) * H;
          ctx.fillStyle = `rgba(255,40,60,${0.32 * a})`;
          ctx.fillRect(0, sy, W, 2 + (i % 4) * 2);
        }
        ctx.restore();
      }
      this.scareFace = Math.max(0, this.scareFace - dt);
    }
    if (this.scareFlash > 0) { if (!S.reducedFlash) { ctx.fillStyle = `rgba(255,255,255,${this.scareFlash * 0.35})`; ctx.fillRect(0, 0, W, H); } this.scareFlash = Math.max(0, this.scareFlash - dt * 7.2); }
    if (sim.phase === 'dying') {
      const q = Math.min(1, sim.phaseT / 0.9);
      ctx.fillStyle = `rgba(120,0,10,${0.4 * q})`; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(0,0,0,${0.8 * Math.max(0, (q - 0.4) / 0.6)})`; ctx.fillRect(0, 0, W, H);
    } else if (sim.phase === 'respawning') { ctx.fillStyle = `rgba(0,0,0,${0.8 * (1 - sim.phaseT / 0.55)})`; ctx.fillRect(0, 0, W, H); }
    if (mode === 'first') {
      ctx.fillStyle = sim.prompt ? 'rgba(79,224,208,0.9)' : 'rgba(255,255,255,0.48)';
      ctx.fillRect(W / 2 - 1.5, H / 2 - 1.5, 3, 3);
      if (sim.prompt) { ctx.strokeStyle = 'rgba(79,224,208,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(W / 2, H / 2, 10, 0, Math.PI * 2); ctx.stroke(); }
    }
  }
}
