// Procedural WebAudio engine: every sound is synthesised at runtime, so there are no
// third-party or copyrighted audio assets. Starts only after a user gesture (autoplay rules).
import type { Settings } from '../../systems/save/save';

type Bus = 'sfx' | 'music' | 'ambient';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private bus!: Record<Bus, GainNode>;
  private noiseBuf: AudioBuffer | null = null;
  private ambient: { osc: OscillatorNode[]; gain: GainNode; filt: BiquadFilterNode } | null = null;
  private music: { gain: GainNode; pulse: GainNode; pad: GainNode[]; timer: number } | null = null;
  private s: Pick<Settings, 'master' | 'music' | 'sfx' | 'ambient' | 'mute'> = { master: 0.8, music: 0.6, sfx: 0.9, ambient: 0.7, mute: false };
  private tension = 0;
  private lastStep = 0;
  private theme = 0; // per-world base frequency shift

  /** Must be called from a user gesture (click/touch/key). Safe to call repeatedly. */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.bus = { sfx: this.ctx.createGain(), music: this.ctx.createGain(), ambient: this.ctx.createGain() };
        (Object.keys(this.bus) as Bus[]).forEach((k) => this.bus[k].connect(this.master));
        const len = this.ctx.sampleRate * 1;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.apply();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch { /* audio is optional */ }
  }
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  configure(s: Settings) {
    this.s = { master: s.master, music: s.music, sfx: s.sfx, ambient: s.ambient, mute: s.mute };
    this.apply();
  }
  private apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.s.mute ? 0 : this.s.master, t, 0.03);
    this.bus.sfx.gain.setTargetAtTime(this.s.sfx, t, 0.03);
    this.bus.music.gain.setTargetAtTime(this.s.music, t, 0.03);
    this.bus.ambient.gain.setTargetAtTime(this.s.ambient, t, 0.03);
  }
  /** Pause everything when the tab/app is backgrounded (audio focus handling). */
  suspend() { if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume(); }

  // ---------------------------------------------------------------- primitives
  private tone(freq: number, dur: number, type: OscillatorType, vol: number, opts: { slide?: number; delay?: number; bus?: Bus } = {}) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t = c.currentTime + (opts.delay ?? 0);
    const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.bus[opts.bus ?? 'sfx']); o.start(t); o.stop(t + dur + 0.05);
  }
  private noise(dur: number, vol: number, f0: number, f1: number, q = 1, type: BiquadFilterType = 'bandpass', delay = 0) {
    const c = this.ctx; if (!c || c.state !== 'running' || !this.noiseBuf) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.bus.sfx); src.start(t); src.stop(t + dur + 0.05);
  }

  // ---------------------------------------------------------------- named sfx
  play(name: string) {
    if (!this.ready) return;
    const now = this.ctx!.currentTime;
    if (name.startsWith('step:')) {
      if (now - this.lastStep < 0.05) return;
      this.lastStep = now;
      const surf = name.slice(5);
      if (surf === 'metal') { this.tone(420 + Math.random() * 80, 0.07, 'square', 0.045); this.noise(0.06, 0.08, 3000, 1800, 3); }
      else if (surf === 'hollow') { this.tone(175 + Math.random() * 35, 0.08, 'triangle', 0.11, { slide: 110 }); this.noise(0.055, 0.08, 950, 320, 2.2); }
      else if (surf === 'glitch') { this.tone(760 + Math.random() * 520, 0.045, 'square', 0.045, { slide: 280 }); this.noise(0.05, 0.07, 4200, 1400, 3, 'highpass'); }
      else if (surf === 'raised') this.noise(0.07, 0.12, 700, 300, 1.2);
      else this.noise(0.06, 0.095, 480 + Math.random() * 220, 210, 1.4);
      return;
    }
    switch (name) {
      case 'heartbeat': this.tone(52, 0.14, 'sine', 0.5, { slide: 38 }); this.tone(48, 0.16, 'sine', 0.4, { delay: 0.17, slide: 34 }); break;
      case 'whisper': this.noise(1.1, 0.07, 1800, 3200, 9, 'bandpass'); this.noise(0.9, 0.05, 2600, 1400, 12, 'bandpass', 0.25); this.tone(190, 1.0, 'sine', 0.03, { slide: 150 }); break;
      case 'scare': this.noise(0.5, 0.5, 5000, 800, 1.5, 'highpass'); this.tone(90, 0.6, 'sawtooth', 0.3, { slide: 40 }); this.tone(1200, 0.35, 'square', 0.12, { slide: 300 }); this.tone(1260, 0.35, 'square', 0.1, { slide: 320 }); break;
      case 'jump': this.tone(260, 0.16, 'triangle', 0.16, { slide: 520 }); break;
      case 'dash': this.noise(0.16, 0.24, 3200, 500, 1.8, 'bandpass'); this.tone(440, 0.14, 'sawtooth', 0.08, { slide: 180 }); break;
      case 'nearmiss': this.tone(740, 0.09, 'triangle', 0.15, { slide: 1180 }); this.tone(1180, 0.14, 'sine', 0.13, { delay: 0.05, slide: 1560 }); break;
      case 'stalker-alert': this.tone(110, 0.55, 'sawtooth', 0.24, { slide: 75 }); this.tone(116, 0.55, 'sawtooth', 0.2, { slide: 72 }); this.noise(0.3, 0.16, 1800, 300, 2); break;
      case 'cam-alert': this.tone(1320, 0.08, 'square', 0.12); this.tone(1320, 0.1, 'square', 0.12, { delay: 0.11 }); break;
      case 'land': this.noise(0.09, 0.2, 400, 150, 1); break;
      case 'crack': this.noise(0.18, 0.18, 2400, 700, 4); this.tone(90, 0.2, 'sawtooth', 0.05, { slide: 60 }); break;
      case 'collapse': this.noise(0.7, 0.4, 900, 80, 0.8, 'lowpass'); this.tone(70, 0.6, 'sawtooth', 0.15, { slide: 30 }); break;
      case 'plate': this.tone(900, 0.05, 'square', 0.12); this.tone(600, 0.08, 'square', 0.1, { delay: 0.06 }); break;
      case 'whoosh': this.noise(0.55, 0.18, 300, 2400, 1.5, 'bandpass'); break;
      case 'impact': this.noise(0.4, 0.5, 600, 60, 0.7, 'lowpass'); this.tone(55, 0.35, 'sine', 0.4, { slide: 30 }); break;
      case 'glitch': for (let i = 0; i < 5; i++) this.tone(200 + Math.random() * 1800, 0.05, 'square', 0.07, { delay: i * 0.04 }); this.noise(0.25, 0.1, 6000, 1000, 2, 'highpass'); break;
      case 'prank': this.tone(330, 0.12, 'square', 0.12, { slide: 220 }); this.tone(220, 0.25, 'square', 0.12, { delay: 0.12, slide: 110 }); break;
      case 'restore': this.tone(440, 0.12, 'triangle', 0.14); this.tone(660, 0.18, 'triangle', 0.14, { delay: 0.1 }); break;
      case 'door-open': this.noise(0.8, 0.12, 300, 900, 6); this.tone(110, 0.8, 'sawtooth', 0.05, { slide: 160 }); break;
      case 'fakewin': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.16, { delay: i * 0.11 })); this.tone(120, 0.5, 'sawtooth', 0.1, { delay: 0.6, slide: 50 }); break;
      case 'chime': this.tone(988, 0.4, 'sine', 0.14); this.tone(1319, 0.5, 'sine', 0.1, { delay: 0.1 }); break;
      case 'buzz': this.tone(110, 0.35, 'sawtooth', 0.14); this.tone(104, 0.35, 'sawtooth', 0.12); break;
      case 'slam': this.noise(0.3, 0.45, 500, 50, 0.7, 'lowpass'); this.tone(60, 0.3, 'square', 0.25, { slide: 35 }); break;
      case 'collect': this.tone(880, 0.1, 'sine', 0.16); this.tone(1320, 0.18, 'sine', 0.14, { delay: 0.07 }); break;
      case 'victory': [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.18, { delay: i * 0.12 })); break;
      case 'alarm': for (let i = 0; i < 4; i++) { this.tone(880, 0.22, 'square', 0.12, { delay: i * 0.3 }); this.tone(660, 0.22, 'square', 0.12, { delay: i * 0.3 + 0.15 }); } break;
      case 'death': this.tone(300, 0.5, 'sawtooth', 0.18, { slide: 50 }); this.noise(0.3, 0.2, 1500, 100, 1, 'lowpass'); break;
      case 'respawn': this.tone(300, 0.25, 'sine', 0.12, { slide: 700 }); break;
      case 'beep': this.tone(1000, 0.08, 'square', 0.1); break;
      case 'ui-click': this.tone(700, 0.04, 'triangle', 0.1); break;
      case 'ui-back': this.tone(420, 0.06, 'triangle', 0.1); break;
      case 'ui-unlock': this.tone(660, 0.1, 'triangle', 0.14); this.tone(990, 0.2, 'triangle', 0.14, { delay: 0.09 }); break;
      case 'ui-achieve': [523, 659, 784].forEach((f, i) => this.tone(f, 0.22, 'sine', 0.15, { delay: i * 0.09 })); break;
      case 'ui-rank': [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.15, { delay: i * 0.1 })); break;
      case 'logo': this.tone(55, 1.2, 'sawtooth', 0.12, { slide: 110 }); this.noise(0.9, 0.08, 200, 1500, 2); break;
    }
  }

  // ---------------------------------------------------------------- ambient + music
  /** mode: 'menu' | 'game'. Layers: drone (ambient bus) + pad/pulse (music bus). */
  startBed(mode: 'menu' | 'game', worldTheme = 0) {
    const c = this.ctx; if (!c) return;
    this.stopBed();
    this.theme = worldTheme;
    // Per-world musical root & chord voicing for distinct atmospheres across all 11 worlds
    const ROOTS = [55, 49, 46.25, 61.74, 58.27, 51.91, 43.65, 65.41, 41.2, 48.99, 55];
    const CHORDS: [number, number, number][] = [
      [0, 3, 7],   // Facility: cold A minor
      [0, 3, 6],   // Mansion: haunted diminished
      [0, 1, 7],   // Sewers: phrygian dark
      [0, 5, 7],   // Frost: icy suspended
      [0, 3, 10],  // Neon: dark synth minor 7th
      [0, 1, 6],   // Temple: desert tritone
      [0, 2, 7],   // Reactor: industrial sus2
      [0, 4, 8],   // Carnival: eerie augmented
      [0, 6, 11],  // Void: abyssal dissonant
      [0, 1, 5],   // Inferno: deep rumbling
      [0, 3, 9],   // Silent Ward: clinical hollow
    ];
    const wIdx = Math.abs(worldTheme) % ROOTS.length;
    const base = mode === 'menu' ? 49 : ROOTS[wIdx];
    const chord = mode === 'menu' ? [0, 3, 7] : CHORDS[wIdx];
    // ambient: electrical hum + low drone through a filter
    const gain = c.createGain(); gain.gain.value = 0.0001; gain.gain.setTargetAtTime(0.22, c.currentTime, 1.5);
    const filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 380;
    const osc = [base, base * 1.5, 120].map((f, i) => { const o = c.createOscillator(); o.type = i === 2 ? 'sine' : 'sawtooth'; o.frequency.value = f; const og = c.createGain(); og.gain.value = i === 2 ? 0.045 : 0.48; o.connect(og); og.connect(filt); o.start(); return o; });
    filt.connect(gain); gain.connect(this.bus.ambient);
    this.ambient = { osc, gain, filt };
    // music: slow world-tuned pad + dynamic tension-driven pulse
    const mg = c.createGain(); mg.gain.value = 0.0001; mg.gain.setTargetAtTime(mode === 'menu' ? 0.25 : 0.12, c.currentTime, 2);
    mg.connect(this.bus.music);
    const pad = chord.map((semi) => { const g = c.createGain(); g.gain.value = 0.28; const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = base * 2 * Math.pow(2, semi / 12); o.connect(g); g.connect(mg); o.start(); this.ambient!.osc.push(o); return g; });
    const pulse = c.createGain(); pulse.gain.value = 0; pulse.connect(mg);
    const state = { gain: mg, pulse, pad, timer: 0 };
    const tick = () => {
      if (this.music !== state) return;
      const t = this.tension;
      const delayMs = t >= 4 ? 330 : t >= 3 ? 470 : t >= 2 ? 680 : 920;
      if (this.ready && t >= 1) {
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = base; const g = c.createGain();
        const now = c.currentTime; g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.14 + t * 0.075, now + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        o.connect(g); g.connect(pulse); pulse.gain.value = 1; o.start(now); o.stop(now + 0.25);
        if (t >= 3) this.tone(920 + wIdx * 30, 0.045, 'square', 0.045, { bus: 'music', delay: delayMs / 2000 });
      }
      state.timer = window.setTimeout(tick, delayMs);
    };
    state.timer = window.setTimeout(tick, 700);
    this.music = state;
  }
  stopBed() {
    const c = this.ctx;
    if (this.music) { clearTimeout(this.music.timer); this.music.gain.gain.setTargetAtTime(0.0001, c!.currentTime, 0.2); this.music = null; }
    if (this.ambient) { const a = this.ambient; a.gain.gain.setTargetAtTime(0.0001, c!.currentTime, 0.2); setTimeout(() => a.osc.forEach((o) => { try { o.stop(); } catch { /* */ } }), 800); this.ambient = null; }
  }
  /** 0..4 tension: opens the filter, raises the drone, quickens the pulse. */
  setTension(level: number) {
    this.tension = level;
    if (!this.ctx || !this.ambient) return;
    const t = this.ctx.currentTime;
    this.ambient.filt.frequency.setTargetAtTime(300 + level * 450, t, 0.4);
    this.ambient.gain.gain.setTargetAtTime(level === 0 ? 0.12 : 0.18 + level * 0.06, t, 0.5);
    this.music?.gain.gain.setTargetAtTime(0.1 + level * 0.07, t, 0.6);
  }
}

export const audio = new AudioEngine();
