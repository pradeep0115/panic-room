// Unified keyboard + touch input. Screen-space intent is converted to world-space
// for the isometric camera (screen-up == world (-x,-y)), so movement feels identical
// on desktop and mobile.
import type { Input } from '../engine/sim';

class InputState {
  private keys = new Set<string>();
  /** touch joystick in screen space, -1..1 (x right, y down) */
  joy = { x: 0, y: 0 };
  touchJump = false;
  private interactQueued = false;
  private jumpQueued = false; // latches taps shorter than one frame
  onPause: (() => void) | null = null;
  onRestart: (() => void) | null = null;
  joySens = 1;
  /** 'screen': W = up on screen (default). 'grid': keys follow the tile grid (D = +x, S = +y). Keyboard only. */
  moveMode: 'screen' | 'grid' = 'screen';
  attached = false;
  /** camera: 'classic'/'iso' keep the screen mapping; others steer relative to the camera yaw */
  camMode: 'classic' | 'iso' | 'third' | 'first' | 'visitor' = 'classic';
  yaw = (225 * Math.PI) / 180; // sim-space look direction: forward = (cos yaw, sin yaw)
  pitch = 0.3;
  camSens = 1;
  onCamera: (() => void) | null = null;
  onMap: (() => void) | null = null;
  lookBy(dx: number, dy: number) {
    this.yaw += dx * 0.006 * this.camSens;
    const lim = this.camMode === 'first' ? 1.25 : 1.1;
    const lo = this.camMode === 'first' ? -1.25 : 0.05;
    this.pitch = Math.max(lo, Math.min(lim, this.pitch + (this.camMode === 'first' ? -dy : dy) * 0.005 * this.camSens));
  }

  attach() {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
    window.addEventListener('blur', this.clear);
  }
  detach() {
    this.attached = false;
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    window.removeEventListener('blur', this.clear);
    this.clear();
  }
  clear = () => { this.keys.clear(); this.joy = { x: 0, y: 0 }; this.touchJump = false; this.interactQueued = false; this.jumpQueued = false; };
  private consumeJump() { const j = this.jumpQueued; this.jumpQueued = false; return j; }
  private consumeInteract() { const j = this.interactQueued; this.interactQueued = false; return j; }
  queueJump() { this.jumpQueued = true; }
  queueInteract() { this.interactQueued = true; }

  private kd = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (e.repeat) { this.keys.add(k); return; }
    this.keys.add(k);
    if (k === ' ' || k === 'spacebar') this.jumpQueued = true;
    if (k === 'escape' || k === 'p') this.onPause?.();
    if (k === 'r') this.onRestart?.();
    if (k === 'c') this.onCamera?.();
    if (k === 'm') this.onMap?.();
    if (k === 'enter' || k === 'e') this.interactQueued = true;
  };
  private ku = (e: KeyboardEvent) => { this.keys.delete(e.key.toLowerCase()); };

  /** Read the current input as a world-space Input. */
  read(dt = 1 / 60): Input {
    const k = this.keys;
    let sx = 0, sy = 0;
    let kb = false;
    if (k.has('a') || k.has('arrowleft')) sx -= 1;
    if (k.has('d') || k.has('arrowright')) sx += 1;
    if (k.has('w') || k.has('arrowup')) sy -= 1;
    if (k.has('s') || k.has('arrowdown')) sy += 1;
    if (sx !== 0 || sy !== 0) kb = true;
    if (sx === 0 && sy === 0) {
      const m = Math.hypot(this.joy.x, this.joy.y);
      const dz = 0.12;
      if (m > dz) {
        const sc = Math.min(1, ((m - dz) / (1 - dz)) * this.joySens);
        sx = (this.joy.x / m) * sc;
        sy = (this.joy.y / m) * sc;
      }
    }
    const turn = 3.0 * Math.max(0, Math.min(dt, 0.05)) * this.camSens;
    if (this.keys.has('q')) this.yaw -= turn;
    if (this.keys.has('x')) this.yaw += turn;
    // screen -> iso world
    let wx = sx + sy, wy = -sx + sy;
    if (this.camMode === 'third' || this.camMode === 'first' || this.camMode === 'visitor') {
      const f = -sy, c = Math.cos(this.yaw), s2 = Math.sin(this.yaw);
      wx = c * f - s2 * sx; wy = s2 * f + c * sx;
      const m2 = Math.hypot(wx, wy), sm = Math.min(1, Math.hypot(sx, sy));
      if (m2 > 0) { wx = (wx / m2) * sm; wy = (wy / m2) * sm; }
      return { mx: wx, my: wy, jump: k.has(' ') || k.has('spacebar') || this.touchJump || this.consumeJump(), interact: this.consumeInteract() };
    }
    if (kb && this.moveMode === 'grid') { wx = sx; wy = sy; }
    const mag = Math.hypot(wx, wy);
    const smag = Math.hypot(sx, sy);
    if (mag > 0) { wx = (wx / mag) * Math.min(1, smag); wy = (wy / mag) * Math.min(1, smag); }
    const interact = this.interactQueued;
    this.interactQueued = false;
    const jump = k.has(' ') || k.has('spacebar') || this.touchJump || this.jumpQueued;
    this.jumpQueued = false;
    return { mx: wx, my: wy, jump, interact };
  }
}

export const input = new InputState();
