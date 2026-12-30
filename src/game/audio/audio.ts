// Procedural WebAudio engine: every sound is synthesised at runtime, so there are no
// third-party or copyrighted audio assets. Starts only after a user gesture (autoplay rules).
import type { Settings } from '../../systems/save/save';

type Bus = 'sfx' | 'music' | 'ambient';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private bus!: Record<Bus, GainNode>;
  private space!: GainNode; // chamber echo + convolution reverb bus
  private lockerLPF: BiquadFilterNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private rainBed: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private ambient: { osc: OscillatorNode[]; gain: GainNode; filt: BiquadFilterNode } | null = null;
  private music: { gain: GainNode; pulse: GainNode; pad: GainNode[]; timer: number; step: number } | null = null;
  private s: Pick<Settings, 'master' | 'music' | 'sfx' | 'ambient' | 'mute'> = { master: 0.8, music: 0.6, sfx: 0.9, ambient: 0.7, mute: false };
  private tension = 0;
  private lastStep = 0;
  private theme = 0; // per-world base frequency shift
  private biome = 'lab';
  private hiding = false;

  /** Build a lush 1.9s stereo algorithmic dark-concrete / corridor impulse response for real spatial reverb. */
  private createReverbIR(c: AudioContext): AudioBuffer {
    const dur = 1.9;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 2.75) * (i < 420 ? i / 420 : 1);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.68 + white * 0.32;
        data[i] = lp * env * 0.72;
      }
    }
    return buf;
  }

  /** Must be called from a user gesture (click/touch/key). Safe to call repeatedly. */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.lockerLPF = this.ctx.createBiquadFilter();
        this.lockerLPF.type = 'lowpass';
        this.lockerLPF.frequency.value = 18000;
        this.lockerLPF.Q.value = 0.7;
        this.lockerLPF.connect(this.master);
        this.master.connect(this.ctx.destination);
        // Dark concrete chamber feedback delay + stereo convolution reverb for rich horror spatial acoustics
        this.space = this.ctx.createGain();
        this.space.gain.value = 0.28;
        const dly = this.ctx.createDelay(0.6); dly.delayTime.value = 0.21;
        const fb = this.ctx.createGain(); fb.gain.value = 0.32;
        const df = this.ctx.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 1650;
        this.space.connect(dly); dly.connect(df); df.connect(fb); fb.connect(dly); df.connect(this.lockerLPF);
        try {
          const conv = this.ctx.createConvolver();
          conv.buffer = this.createReverbIR(this.ctx);
          const convG = this.ctx.createGain();
          convG.gain.value = 0.34;
          this.space.connect(conv);
          conv.connect(convG);
          convG.connect(this.lockerLPF);
        } catch { /* fallback to delay-only if Convolver unavailable */ }

        this.bus = { sfx: this.ctx.createGain(), music: this.ctx.createGain(), ambient: this.ctx.createGain() };
        (Object.keys(this.bus) as Bus[]).forEach((k) => this.bus[k].connect(this.lockerLPF!));
        this.bus.sfx.connect(this.space);
        this.bus.music.connect(this.space);
        const len = this.ctx.sampleRate * 2;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.apply();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch { /* audio is optional */ }
  }
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  /** Configure biome-specific footstep Foley + optional continuous rain ambience bed. */
  setBiomeAudio(biomeId: string, rain = false) {
    this.biome = biomeId;
    const c = this.ctx;
    if (!c || !this.noiseBuf) return;
    if (rain && !this.rainBed) {
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1850; bp.Q.value = 0.55;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200;
      const g = c.createGain(); g.gain.value = 0.0001; g.gain.setTargetAtTime(0.085, c.currentTime, 0.9);
      src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(this.bus.ambient);
      src.start();
      this.rainBed = { src, gain: g };
    } else if (!rain && this.rainBed) {
      const rb = this.rainBed;
      this.rainBed = null;
      rb.gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.35);
      setTimeout(() => { try { rb.src.stop(); } catch { /* */ } }, 900);
    }
  }

  /** Muffle outside acoustics while hiding inside an armored Safe Locker. */
  setHidingAudio(hiding: boolean) {
    if (this.hiding === hiding) return;
    this.hiding = hiding;
    if (!this.ctx || !this.lockerLPF) return;
    const t = this.ctx.currentTime;
    this.lockerLPF.frequency.setTargetAtTime(hiding ? 680 : 18000, t, 0.14);
  }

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
  private destNode(bus: Bus, pan?: number, gainScale?: number): AudioNode {
    const c = this.ctx!;
    let target: AudioNode = this.bus[bus];
    if (gainScale !== undefined && gainScale !== 1) {
      const g = c.createGain();
      g.gain.value = Math.max(0.02, Math.min(2, gainScale));
      g.connect(target);
      target = g;
    }
    if (pan !== undefined && Math.abs(pan) > 0.02 && typeof c.createStereoPanner === 'function') {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-0.95, Math.min(0.95, pan));
      p.connect(target);
      target = p;
    }
    return target;
  }
  private tone(freq: number, dur: number, type: OscillatorType, vol: number, opts: { slide?: number; delay?: number; bus?: Bus; pan?: number; scale?: number } = {}) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t = c.currentTime + (opts.delay ?? 0);
    const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0005, vol), t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.destNode(opts.bus ?? 'sfx', opts.pan, opts.scale)); o.start(t); o.stop(t + dur + 0.05);
  }
  private noise(dur: number, vol: number, f0: number, f1: number, q = 1, type: BiquadFilterType = 'bandpass', delay = 0, pan?: number, scale?: number) {
    const c = this.ctx; if (!c || c.state !== 'running' || !this.noiseBuf) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0005, vol), t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.destNode('sfx', pan, scale)); src.start(t); src.stop(t + dur + 0.05);
  }

  /** Play any SFX with 3D stereo panning (-1 left .. +1 right) and distance gain scaling (0..1.4). */
  playSpatial(name: string, pan = 0, scale = 1) {
    this.play(name, pan, scale);
  }

  // ---------------------------------------------------------------- named sfx
  play(name: string, pan?: number, scale?: number) {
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
      else if (this.biome === 'library' || this.biome === 'mansion' || this.biome === 'classroom') {
        // Hardwood heel thump + occasional eerie floorboard creak!
        this.tone(135 + Math.random() * 30, 0.065, 'triangle', 0.095, { slide: 75 });
        this.noise(0.05, 0.07, 680, 260, 1.8);
        if (Math.random() < 0.18) this.tone(290 + Math.random() * 90, 0.16, 'sawtooth', 0.022, { delay: 0.02, slide: 210 });
      } else if (this.biome === 'park' || this.biome === 'courtyard') {
        // Wet gravel crunch + rainwater splash!
        this.noise(0.075, 0.11, 2200 + Math.random() * 700, 750, 1.3);
        this.noise(0.05, 0.055, 4800, 2100, 2.2, 'highpass', 0.015);
      } else if (this.biome === 'hospital' || this.biome === 'supermarket' || this.biome === 'lab' || this.biome === 'subway') {
        // Crisp echoing linoleum / ceramic tile step
        this.tone(540 + Math.random() * 140, 0.032, 'triangle', 0.045, { slide: 220 });
        this.noise(0.045, 0.085, 1650 + Math.random() * 350, 520, 2.1);
      } else if (this.biome === 'armory' || this.biome === 'storeroom') {
        // Steel industrial deck plate
        this.tone(310 + Math.random() * 70, 0.06, 'square', 0.035, { slide: 180 });
        this.noise(0.06, 0.08, 2400, 1100, 2.6);
      } else this.noise(0.06, 0.095, 480 + Math.random() * 220, 210, 1.4);
      return;
    }
    switch (name) {
      case 'heartbeat': this.tone(52, 0.14, 'sine', 0.5, { slide: 38 }); this.tone(48, 0.16, 'sine', 0.4, { delay: 0.17, slide: 34 }); break;
      case 'whisper': this.noise(1.1, 0.07, 1800, 3200, 9, 'bandpass'); this.noise(0.9, 0.05, 2600, 1400, 12, 'bandpass', 0.25); this.tone(190, 1.0, 'sine', 0.03, { slide: 150 }); break;
      case 'scare': this.noise(0.5, 0.5, 5000, 800, 1.5, 'highpass'); this.tone(90, 0.6, 'sawtooth', 0.3, { slide: 40 }); this.tone(1200, 0.35, 'square', 0.12, { slide: 300 }); this.tone(1260, 0.35, 'square', 0.1, { slide: 320 }); break;
      case 'jump': this.tone(260, 0.16, 'triangle', 0.16, { slide: 520 }); break;
      case 'dash': this.noise(0.16, 0.24, 3200, 500, 1.8, 'bandpass'); this.tone(440, 0.14, 'sawtooth', 0.08, { slide: 180 }); break;
      case 'emp':
        // Massive sci-fi bass drop + rising capacitor discharge + electric crackle
        this.tone(180, 0.42, 'sine', 0.44, { slide: 34 });
        this.tone(860, 0.22, 'sawtooth', 0.14, { slide: 140 });
        this.tone(1420, 0.18, 'triangle', 0.12, { delay: 0.05, slide: 420 });
        this.noise(0.38, 0.28, 4800, 620, 1.4, 'bandpass');
        break;
      case 'stalker-stun':
        this.tone(540, 0.48, 'sawtooth', 0.16, { slide: 68 });
        this.tone(290, 0.42, 'square', 0.09, { delay: 0.06, slide: 55 });
        this.noise(0.32, 0.18, 3600, 900, 3.2, 'bandpass', 0.08);
        break;
      case 'stalker-step':
        this.tone(70, 0.13, 'sine', 0.28, { slide: 36, pan, scale });
        this.noise(0.09, 0.14, 980, 240, 2.0, 'lowpass', 0, pan, scale);
        this.tone(320 + Math.random() * 60, 0.05, 'sawtooth', 0.04, { delay: 0.02, slide: 140, pan, scale });
        break;
      case 'breath':
        // Muffled tense trembling exhale inside a Safe Locker
        this.noise(0.52, 0.085, 580, 420, 3.8, 'bandpass', 0, pan, scale);
        this.noise(0.45, 0.055, 1450, 980, 5.2, 'bandpass', 0.05, pan, scale);
        break;
      case 'pipe-clang':
        // Distant hollow industrial metal pipe echo
        this.tone(612, 0.72, 'triangle', 0.085, { slide: 585, pan, scale });
        this.tone(1340, 0.55, 'sine', 0.055, { slide: 1290, pan, scale });
        this.noise(0.18, 0.07, 2600, 900, 4.5, 'bandpass', 0, pan, scale);
        break;
      case 'fuse-flip':
        // Heavy breaker clunk + rising electrical surge chime
        this.tone(110, 0.14, 'square', 0.22, { slide: 62 });
        this.noise(0.12, 0.2, 1600, 320, 2.0);
        this.tone(220, 0.42, 'sawtooth', 0.09, { delay: 0.1, slide: 660 });
        this.tone(660, 0.28, 'sine', 0.14, { delay: 0.22, slide: 990 });
        break;
      case 'boss-intro':
        // Cinematic horror Braaam horn + tense dissonant swell
        this.tone(55, 1.35, 'sawtooth', 0.32, { slide: 46 });
        this.tone(58.5, 1.35, 'sawtooth', 0.26, { slide: 48 });
        this.tone(110, 1.15, 'triangle', 0.18, { delay: 0.06, slide: 82 });
        this.noise(0.95, 0.18, 1200, 180, 1.4, 'lowpass');
        break;
      case 'boss-sonar':
        // Blind Screamer echolocation click-burst + eerie resonant sonar sweep
        for (let i = 0; i < 4; i++) this.noise(0.03, 0.15, 3600 - i * 320, 1600, 5.5, 'bandpass', i * 0.042, pan, scale);
        this.tone(1480, 0.45, 'sine', 0.13, { delay: 0.12, slide: 940, pan, scale });
        this.tone(2960, 0.32, 'triangle', 0.06, { delay: 0.14, slide: 1880, pan, scale });
        break;
      case 'boss-phase':
        // Phantom Wraith reality phase-blink shimmer
        this.tone(280, 0.48, 'sawtooth', 0.14, { slide: 1240, pan, scale });
        this.tone(1240, 0.36, 'sine', 0.12, { delay: 0.22, slide: 190, pan, scale });
        this.noise(0.55, 0.18, 4400, 520, 2.2, 'bandpass', 0, pan, scale);
        break;
      case 'drone-alert':
        this.tone(1680, 0.09, 'square', 0.14, { slide: 2120, pan, scale });
        this.tone(1680, 0.12, 'square', 0.14, { delay: 0.11, slide: 2240, pan, scale });
        break;
      case 'streak-claim':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.15, { delay: i * 0.075 }));
        break;
      case 'overseer':
        // Tactical radio squelch + low formant robotic intercom cadence
        this.noise(0.07, 0.11, 2800, 1400, 3.5, 'bandpass');
        this.tone(210, 0.09, 'sawtooth', 0.055, { delay: 0.04, slide: 175 });
        this.tone(165, 0.11, 'sawtooth', 0.05, { delay: 0.14, slide: 145 });
        this.noise(0.05, 0.07, 3400, 2100, 4.0, 'bandpass', 0.26);
        break;
      case 'jumppad':
        this.tone(180, 0.26, 'sine', 0.24, { slide: 840 });
        this.tone(360, 0.22, 'triangle', 0.14, { delay: 0.03, slide: 1120 });
        this.noise(0.18, 0.14, 1200, 3800, 2.0, 'bandpass');
        break;
      case 'boost':
        this.noise(0.32, 0.22, 600, 4400, 1.5, 'bandpass');
        this.tone(240, 0.28, 'sawtooth', 0.11, { slide: 780 });
        break;
      case 'warp':
        this.tone(980, 0.22, 'sine', 0.18, { slide: 280 });
        this.tone(320, 0.28, 'triangle', 0.18, { delay: 0.08, slide: 1420 });
        this.noise(0.24, 0.16, 4200, 900, 2.4, 'bandpass');
        break;
      case 'warp-trap':
        // Horrifying reverse-suction reality tear + dissonant horror screech!
        this.tone(1680, 0.32, 'sawtooth', 0.16, { slide: 110 });
        this.tone(1745, 0.32, 'sawtooth', 0.13, { slide: 95 });
        this.tone(68, 0.52, 'sine', 0.42, { delay: 0.06, slide: 28 });
        this.noise(0.42, 0.32, 5200, 400, 1.4, 'bandpass');
        break;
      case 'thunder':
        this.tone(62, 1.35, 'sine', 0.36, { slide: 24 });
        this.noise(1.5, 0.34, 460, 75, 0.7, 'lowpass');
        this.noise(0.32, 0.22, 2400, 500, 1.6, 'bandpass');
        break;
      case 'creak':
        this.tone(240, 0.48, 'sawtooth', 0.045, { slide: 155 });
        this.noise(0.35, 0.055, 1100, 420, 5.5, 'bandpass');
        break;
      case 'locker-in':
        // Heavy steel locker hinge creak + solid deadbolt latch!
        this.tone(190, 0.22, 'sawtooth', 0.06, { slide: 120 });
        this.noise(0.14, 0.16, 1400, 420, 3.2, 'bandpass');
        this.tone(92, 0.14, 'square', 0.18, { delay: 0.14, slide: 48 });
        this.noise(0.12, 0.24, 900, 180, 1.4, 'lowpass');
        break;
      case 'locker-out':
        this.tone(320, 0.08, 'square', 0.12, { slide: 480 });
        this.tone(180, 0.20, 'sawtooth', 0.05, { delay: 0.05, slide: 260 });
        this.noise(0.16, 0.12, 1600, 600, 3.0, 'bandpass');
        break;
      case 'screech':
        // Chilling horror violin / bowed-metal sting
        this.tone(1520, 0.46, 'sawtooth', 0.13, { slide: 1840 });
        this.tone(1585, 0.46, 'sawtooth', 0.11, { slide: 1920 });
        this.noise(0.28, 0.18, 4200, 1800, 2.5, 'highpass');
        break;
      case 'mine-arm':
        this.tone(1480, 0.055, 'square', 0.14, { slide: 1620 });
        break;
      case 'mine-boom':
        this.tone(110, 0.52, 'sine', 0.52, { slide: 26 });
        this.tone(82, 0.45, 'sawtooth', 0.24, { slide: 28 });
        this.noise(0.55, 0.42, 1600, 90, 0.8, 'lowpass');
        break;
      case 'overdrive':
        [330, 440, 659, 880].forEach((f, i) => this.tone(f, 0.34, 'sawtooth', 0.11, { delay: i * 0.045 }));
        this.noise(0.28, 0.16, 1800, 4800, 1.8, 'bandpass');
        break;
      case 'anomaly':
        this.tone(420, 0.45, 'sawtooth', 0.14, { slide: 140 });
        this.tone(150, 0.42, 'sawtooth', 0.14, { delay: 0.18, slide: 620 });
        this.noise(0.45, 0.16, 3600, 700, 2.5, 'bandpass');
        break;
      case 'elevator':
        this.tone(58, 0.95, 'sawtooth', 0.16, { slide: 76 });
        this.noise(0.85, 0.14, 480, 180, 1.2, 'lowpass');
        this.tone(784, 0.32, 'sine', 0.18, { delay: 0.95 });
        this.tone(1046, 0.42, 'sine', 0.14, { delay: 1.06 });
        break;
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
    const pulse = c.createGain(); pulse.gain.value = 1; pulse.connect(mg);
    const state = { gain: mg, pulse, pad, timer: 0, step: 0 };
    const arpNotes = [chord[0], chord[1], chord[2], chord[1] + 12, chord[2], chord[0] + 12, chord[1], chord[0] + 7];
    const tick = () => {
      if (this.music !== state) return;
      const t = this.tension;
      const st = state.step++;
      const stepMs = mode === 'menu' ? 360 : t >= 4 ? 145 : t >= 3 ? 175 : t >= 2 ? 215 : t >= 1 ? 265 : 340;
      if (this.ready) {
        const now = c.currentTime;
        // 1. Sub-bass industrial pulse on downbeats
        if (st % 4 === 0 && (mode === 'menu' || t >= 1)) {
          const o = c.createOscillator(); o.type = 'sine';
          const g = c.createGain();
          o.frequency.setValueAtTime(base * 2, now);
          o.frequency.exponentialRampToValueAtTime(base, now + 0.09);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(mode === 'menu' ? 0.14 : 0.16 + t * 0.075, now + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
          o.connect(g); g.connect(pulse); o.start(now); o.stop(now + 0.26);
        }
        // 2. Haunting dark-synth arpeggio (menu & tension >= 1)
        if ((mode === 'menu' && st % 2 === 0) || t >= 1) {
          const semi = arpNotes[st % arpNotes.length];
          const freq = base * (t >= 3 ? 4 : 2) * Math.pow(2, semi / 12);
          const o = c.createOscillator(); o.type = t >= 3 ? 'sawtooth' : 'triangle';
          const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = mode === 'menu' ? 680 : 520 + t * 380;
          const g = c.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(mode === 'menu' ? 0.055 : 0.05 + t * 0.024, now + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, now + stepMs / 1000 * 0.92);
          o.frequency.value = freq;
          o.connect(f); f.connect(g); g.connect(pulse); o.start(now); o.stop(now + stepMs / 1000 + 0.05);
        }
        // 3. Industrial metallic percussion (hats + punchy snare at Tension >= 2)
        if (t >= 2 && this.noiseBuf) {
          const isSnare = st % 4 === 2;
          const src = c.createBufferSource(); src.buffer = this.noiseBuf;
          const flt = c.createBiquadFilter(); flt.type = isSnare ? 'bandpass' : 'highpass';
          flt.frequency.value = isSnare ? 1450 : 5200;
          const g = c.createGain();
          const v = isSnare ? 0.06 + t * 0.022 : 0.025 + t * 0.012;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(v, now + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, now + (isSnare ? 0.13 : 0.045));
          src.connect(flt); flt.connect(g); g.connect(pulse); src.start(now); src.stop(now + 0.18);
        }
      }
      state.timer = window.setTimeout(tick, stepMs);
    };
    state.timer = window.setTimeout(tick, 320);
    this.music = state;
  }
  stopBed() {
    const c = this.ctx;
    this.setHidingAudio(false);
    this.setBiomeAudio(this.biome, false);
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
