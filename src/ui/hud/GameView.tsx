import { useEffect, useRef, useState } from 'react';
import { audio } from '../../game/audio/audio';
import { vibrate } from '../../game/audio/haptics';
import { bestStartYaw, createSim, step, TENSION_NAMES, type Sim } from '../../game/engine/sim';
import { input } from '../../game/input/input';
import { WORLDS, getLevel, getWorld, nextLevelId } from '../../game/levels';
import { getTheme } from '../../game/levels/themes';
import { spendToken, useWallet, fmtMs, RESPAWNS_PER_TOKEN, MAX_TOKENS, claimDailyBonus, refillTokens, DAILY_BONUS_TOKENS } from '../../systems/wallet/wallet';
import { IsoRenderer, type Focus } from '../../game/render/iso';
import { GhostRecorder, decodeGhost, ghostAt, type GhostPose } from '../../game/engine/ghost';
import { Renderer3D, webglSupported } from '../../game/render/gl/renderer3d';
import { CAM_ORDER, CAM_NAMES, type CamMode } from '../../game/render/gl/camera';
import { scoreRun, type RunResult } from '../../game/scoring/scoring';
import { ACHIEVEMENTS, SKINS, evaluate } from '../../systems/achievements/achievements';
import { rankInfo, rankPoints } from '../../systems/rankings/rankings';
import { emptyRecord, getSave, updateSave, useSave } from '../../systems/save/save';
import { Btn, Stars, fmtTime } from '../components/ui';
import { SettingsView } from '../screens/Settings';
import { TouchControls } from './Touch';
import { Minimap } from './Minimap';

const isTouch = () => typeof window !== 'undefined' && ('ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0);

interface Hud { time: number; deaths: number; got: number; total: number; tension: number; panic: number; clue: string; prompt: string; phase: string; fakeWin: boolean; alarm: boolean; rev: boolean; revWarn: boolean; locked: boolean }
const H0: Hud = { time: 0, deaths: 0, got: 0, total: 0, tension: 0, panic: -1, clue: '', prompt: '', phase: 'ready', fakeWin: false, alarm: false, rev: false, revWarn: false, locked: false };

interface Done { res: RunResult; newBest: boolean; ach: string[]; promoted: string | null }

export function GameView({ levelId, onExit, onLevel }: { key?: string; levelId: string; onExit: () => void; onLevel: (id: string) => void }) {
  const save = useSave();
  const level = getLevel(levelId)!; const baseWorld = getWorld(level.world)!;
  const worldIdx = Math.max(0, WORLDS.findIndex((w) => w.id === level.world));
  const th = getTheme(save.settings.theme); const world = th.palette ? { ...baseWorld, palette: th.palette } : baseWorld;
  const worldRef = useRef(world); worldRef.current = world;
  const cvRef = useRef(null as HTMLCanvasElement | null);
  const glRef = useRef(null as HTMLCanvasElement | null);
  const fxRef = useRef(null as HTMLCanvasElement | null);
  const wrapRef = useRef(null as HTMLDivElement | null);
  const r3Ref = useRef(null as Renderer3D | null);
  const rdRef = useRef(null as IsoRenderer | null);
  const settingsRef = useRef(save.settings); settingsRef.current = save.settings;
  const skinRef = useRef(SKINS[0]); skinRef.current = SKINS.find((k: any) => k.id === save.character) ?? SKINS[0];
  const pausedRef = useRef(false);
  const outLivesRef = useRef(false);
  const blockedRef = useRef(false);
  const showSettingsRef = useRef(false);
  const simRef = useRef(null as Sim | null);
  const ghostRef = useRef(null as (GhostPose & { speed: number }) | null);
  const yawRef = useRef(0);
  const [hud, setHud] = useState(H0);
  const [paused, setPaused] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [banner, setBanner] = useState(null as { text: string; sub?: string; tone: string } | null);
  const [subs, setSubs] = useState([] as { id: number; t: string }[]);
  const [dying, setDying] = useState('');
  const [done, setDone] = useState(null as Done | null);
  const [runKey, setRunKey] = useState(0);
  const [intro, setIntro] = useState(true);
  const wal = useWallet();
  const paidRef = useRef('');
  const livesRef = useRef(RESPAWNS_PER_TOKEN);
  const [lives, setLives] = useState(RESPAWNS_PER_TOKEN);
  const [blocked, setBlocked] = useState(false);
  const [outLives, setOutLives] = useState(false);
  const burnRef = useRef(() => {});

  const setSettingsOpen = (v: boolean) => { showSettingsRef.current = v; setShowSettings(v); };
  const setPause = (p: boolean) => {
    if (outLivesRef.current || blockedRef.current) return;
    pausedRef.current = p;
    setPaused(p);
    if (!p) setSettingsOpen(false);
    if (p) { input.clear(); audio.suspend(); } else audio.resume();
  };

  // Release WebGL2 context cleanly on unmount so multi-level sessions never exhaust browser GL contexts.
  useEffect(() => () => { r3Ref.current?.dispose(true); r3Ref.current = null; rdRef.current = null; }, []);

  useEffect(() => {
    const cv = cvRef.current!; const wrap = wrapRef.current!;
    // one token per level run (start, restart, replay, next level); 6 respawns per token
    const payKey = `${levelId}:${runKey}`;
    if (paidRef.current !== payKey) {
      if (!spendToken()) { blockedRef.current = true; setBlocked(true); return; }
      paidRef.current = payKey;
    }
    blockedRef.current = false; outLivesRef.current = false; pausedRef.current = false; setSettingsOpen(false);
    setBlocked(false); setOutLives(false); setPaused(false);
    livesRef.current = RESPAWNS_PER_TOKEN; setLives(RESPAWNS_PER_TOKEN);
    const sim = createSim(level); simRef.current = sim;
    const startYaw = bestStartYaw(sim);
    sim.player.face = startYaw;
    if (!rdRef.current) rdRef.current = new IsoRenderer(cv);
    const rd = rdRef.current;
    if (!r3Ref.current && webglSupported()) { try { r3Ref.current = new Renderer3D(glRef.current!, fxRef.current!); } catch { r3Ref.current = null; } }
    const r3 = r3Ref.current && !r3Ref.current.lost ? r3Ref.current : null;
    const modeNow = (): CamMode => { const m = settingsRef.current.camera as CamMode; return !r3 && m !== 'classic' ? 'classic' : m; };
    let shownMode: CamMode | '' = '';
    const fit = () => { const S = settingsRef.current; rd.resize(wrap.clientWidth, wrap.clientHeight, devicePixelRatio || 1, S.resScale); rd.snapCamera(); r3?.resize(wrap.clientWidth, wrap.clientHeight, devicePixelRatio || 1, S.resScale); r3?.snapCamera(); };
    const applyMode = () => {
      const m = modeNow(); input.camMode = m; input.camSens = settingsRef.current.camSens;
      if (m !== shownMode) {
        const was3 = shownMode !== '' && shownMode !== 'classic';
        shownMode = m;
        cv.style.display = m === 'classic' ? 'block' : 'none'; glRef.current!.style.display = m === 'classic' ? 'none' : 'block'; fxRef.current!.style.display = m === 'classic' ? 'none' : 'block';
        if (m === 'iso' || m === 'classic') input.yaw = (225 * Math.PI) / 180; else if (!was3) input.yaw = sim.player.face;
        input.pitch = m === 'first' ? 0 : m === 'visitor' ? 0.2 : 0.32;
        if (m !== 'first' && document.pointerLockElement) document.exitPointerLock?.();
        fit();
      }
    };
    if (r3) r3.fear = level.horror ? settingsRef.current.horrorLevels : 0;
    if (r3) r3.onScare = (k: 'watch' | 'jump') => { audio.play(k === 'jump' ? 'scare' : 'whisper'); if (k === 'jump') vibrate([40, 30, 80], settingsRef.current.haptics, settingsRef.current.hapticIntensity); };
    let focus: Focus | null = null; let raf = 0; let last = 0; let hudT = 0; let over = false; let introGone = false; let subId = 0; let bannerTimer = 0;
    const showBanner = (text: string, sub: string | undefined, tone: string, ms: number) => {
      setBanner({ text, sub, tone });
      clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => setBanner(null), ms);
    };
    input.onCamera = () => {
      if (over || outLivesRef.current || blockedRef.current || pausedRef.current) return;
      const cur = modeNow(); const avail = CAM_ORDER.filter((m) => r3 || m === 'classic'); const nx = avail[(avail.indexOf(cur) + 1) % avail.length];
      updateSave((d) => { d.settings.camera = nx; });
      showBanner(CAM_NAMES[nx], nx === 'first' ? 'Mouse / drag to look · click to capture the mouse' : nx === 'classic' ? 'Original 2.5D view · C changes view' : nx === 'iso' ? 'Fixed isometric 3D view · C changes view' : 'Mouse / drag or Q·X to turn the camera · C changes view', 'info', 1800);
    };
    input.onMap = () => {
      if (over || outLivesRef.current || blockedRef.current || pausedRef.current) return;
      const nextMap = !settingsRef.current.minimap;
      updateSave((d) => { d.settings.minimap = nextMap; });
      showBanner(nextMap ? 'TACTICAL MAP ON' : 'TACTICAL MAP OFF', 'Press M to toggle', 'info', 1200);
    };
    setDone(null); setDying(''); setBanner(null); setIntro(true); setHud(H0); setSubs([]);
    updateSave((d) => { const r = d.levels[level.id] ?? emptyRecord(); r.attempts++; d.levels[level.id] = r; });
    audio.configure(settingsRef.current); audio.startBed('game', worldIdx); input.attach();
    input.onPause = () => {
      if (over || outLivesRef.current || blockedRef.current) return;
      if (showSettingsRef.current) { setSettingsOpen(false); return; }
      setPause(!pausedRef.current);
    };
    input.onRestart = () => { if (!over && !outLivesRef.current && !blockedRef.current) setPause(true); }; // R opens the pause menu: restarting costs a token, never by accident
    burnRef.current = () => {
      if (!spendToken()) return;
      livesRef.current = RESPAWNS_PER_TOKEN; setLives(RESPAWNS_PER_TOKEN);
      outLivesRef.current = false; setOutLives(false);
      pausedRef.current = false; audio.resume();
    };

    // Initialize active camera mode & canvas size immediately before the first frame.
    applyMode();
    // look controls: drag (mouse or touch) anywhere that is not a control; pointer-lock in first person
    let lookId = -1, lx = 0, ly = 0;
    const onDown = (e: PointerEvent) => { if (pausedRef.current || outLivesRef.current || over || input.camMode === 'classic' || input.camMode === 'iso') return; if ((e.target as HTMLElement).closest('button, .joyZone, .overlay, .intro, .minimap')) return; lookId = e.pointerId; lx = e.clientX; ly = e.clientY; if (input.camMode === 'first' && e.pointerType === 'mouse' && !document.pointerLockElement) wrap.requestPointerLock?.(); };
    const onMove = (e: PointerEvent) => { if (pausedRef.current || outLivesRef.current || over) return; if (document.pointerLockElement === wrap) { input.lookBy(e.movementX, e.movementY); return; } if (e.pointerId !== lookId) return; input.lookBy(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; };
    const onUp = (e: PointerEvent) => { if (e.pointerId === lookId) lookId = -1; };
    wrap.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    fit(); const ro = new ResizeObserver(fit); ro.observe(wrap);
    let lastRes = settingsRef.current.resScale;
    let wakeLock: any = null;
    const reqWake = () => { try { (navigator as any).wakeLock?.request?.('screen').then((w: any) => { wakeLock = w; }).catch(() => {}); } catch { /* unsupported */ } };
    reqWake();
    const onVis = () => {
      if (document.hidden) {
        if (!over && !outLivesRef.current && !blockedRef.current) setPause(true);
      } else {
        reqWake();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    const onBackEvt = () => {
      if (over || outLivesRef.current || blockedRef.current) { onExit(); return; }
      if (showSettingsRef.current) { setSettingsOpen(false); return; }
      setPause(!pausedRef.current);
    };
    window.addEventListener('panic:back', onBackEvt);
    const onBlur = () => input.clear(); addEventListener('blur', onBlur);

    const subtitle = (t: string) => { const id = ++subId; setSubs((s: any[]) => [...s.slice(-2), { id, t }]); setTimeout(() => setSubs((s: any[]) => s.filter((x) => x.id !== id)), 1800); };

    const handle = () => {
      const S = settingsRef.current;
      for (const e of sim.events) {
        if (e.t === 'sfx') {
          audio.play(e.name);
          if (e.haptic) vibrate(e.haptic, S.haptics, S.hapticIntensity);
          if (e.sub && S.subtitles) subtitle(e.sub);
        } else if (e.t === 'focus') focus = { x: e.x, y: e.y, until: performance.now() / 1000 + e.ms / 1000 };
        else if (e.t === 'banner') { showBanner(e.text, e.sub, e.tone, e.ms); }
        else if (e.t === 'died') {
          setDying(e.cause); setTimeout(() => setDying(''), 1100);
          if (livesRef.current > 0) {
            livesRef.current--; setLives(livesRef.current);
            if (livesRef.current === 0) showBanner('LAST RESPAWN', 'The next death costs a token to continue', 'warn', 2600);
          } else {
            outLivesRef.current = true; pausedRef.current = true; input.clear(); audio.suspend(); setOutLives(true);
          }
          updateSave((d) => { d.stats.totalDeaths++; d.stats.longestSurvival = Math.max(d.stats.longestSurvival, sim.survivalBest); });
        } else if (e.t === 'panic') { audio.play('alarm'); }
        else if (e.t === 'won') {
          over = true; input.clear(); clearTimeout(bannerTimer); setBanner(null);
          const got = sim.shards.filter((k: any) => k.got).length;
          const res = scoreRun(level, sim.time, sim.deaths, got, sim.shards.length);
          const before = getSave(); const prev = before.levels[level.id]; const rpBefore = rankInfo(rankPoints(before)).name;
          const newBest = !prev?.cleared || prev.bestScore < res.score;
          const beatBest = !!prev?.cleared && prev.bestTime != null && res.time < prev.bestTime;
          let ach: string[] = [];
          updateSave((d) => {
            const r = d.levels[level.id] ?? emptyRecord();
            r.cleared = true;
            if (r.bestTime == null || res.time < r.bestTime) { rec.sample(sim.time, { x: sim.player.x, y: sim.player.y, z: sim.player.z, face: sim.player.face }); const enc = rec.encode(); if (enc.length > 7 && enc.length < 60000) r.ghost = enc; }
            r.bestTime = r.bestTime == null ? res.time : Math.min(r.bestTime, res.time);
            r.bestScore = Math.max(r.bestScore, res.score);
            r.bestStars = Math.max(r.bestStars, res.stars) as 1 | 2 | 3;
            r.fewestDeaths = r.fewestDeaths == null ? res.deaths : Math.min(r.fewestDeaths, res.deaths);
            r.bestShards = Math.max(r.bestShards, res.shards);
            d.levels[level.id] = r; d.stats.totalClears++; if (level.panic) d.stats.panicClears++;
            d.stats.longestSurvival = Math.max(d.stats.longestSurvival, sim.survivalBest);
            ach = evaluate(d, res, { horrorFull: !!level.horror && S.horrorLevels === 2, beatBest });
            ach.forEach((id: string) => { d.achievements[id] = Date.now(); });
          });
          const rpAfter = rankInfo(rankPoints(getSave())).name;
          const nextId = nextLevelId(level.id);
          const nextLvl = nextId ? getLevel(nextId) : null;
          if (!nextLvl || nextLvl.world !== level.world) refillTokens();
          setTimeout(() => { setDone({ res, newBest, ach, promoted: rpAfter !== rpBefore ? rpAfter : null }); audio.play(ach.length ? 'ui-achieve' : 'ui-unlock'); if (rpAfter !== rpBefore) setTimeout(() => audio.play('ui-rank'), 500); }, 1100);
        }
      }
      sim.events.length = 0;
    };

    // Adaptive quality: only ever steps DOWN, at most once per 3s window, and tells the player.
    const rec = new GhostRecorder(); const bestGhost = decodeGhost(getSave().levels[level.id]?.ghost);
    let hb = 0; let perfSum = 0, perfN = 0, perfStart = performance.now(), downgrades = 0;
    const perfCheck = (dtMs: number) => {
      const S = settingsRef.current;
      if (!S.autoQuality || pausedRef.current || dtMs <= 0 || dtMs > 1500) return; // ignore pauses / tab switches
      perfSum += dtMs; perfN++;
      if (performance.now() - perfStart < 3000) return;
      const avg = perfSum / perfN; perfSum = 0; perfN = 0; perfStart = performance.now();
      const limit = S.fps === 30 ? 45 : 31; // ms per frame we consider "can't keep up"
      if (avg <= limit || downgrades >= 3) return;
      downgrades++;
      let change: Partial<typeof S> | null = null;
      if (S.effects >= 2) change = { effects: 1, quality: 'medium', shadows: shownMode === 'classic' ? S.shadows : false };
      else if (S.resScale > 0.75) change = { resScale: 0.75 };
      else if (S.effects >= 1) change = { effects: 0, shadows: false, quality: 'low' };
      else if (S.resScale > 0.5) change = { resScale: 0.5 };
      if (change) {
        updateSave((d) => { Object.assign(d.settings, change); });
        showBanner('PERFORMANCE MODE', 'Graphics lowered to keep the game smooth (Settings → Auto-adjust)', 'info', 2600);
      }
    };

    const frame = (ms: number) => {
      raf = requestAnimationFrame(frame);
      const S = settingsRef.current;
      if (last === 0) last = ms - 16.67;
      const rawMs = ms - last;
      if (S.fps === 30 && rawMs < 30) return;
      perfCheck(rawMs);
      const dt = Math.max(0, Math.min(0.05, rawMs / 1000)); last = ms;
      if (S.resScale !== lastRes) { lastRes = S.resScale; fit(); }
      applyMode();
      if (r3) r3.fear = level.horror ? S.horrorLevels : 0;
      if (!pausedRef.current) {
        step(sim, input.read(dt), dt);
        handle();
        audio.setTension(sim.tensionLevel);
        if (!introGone && sim.phase !== 'ready') {
          introGone = true; setIntro(false);
          if (shownMode !== 'classic') { try { if (!localStorage.getItem('panic.tip3d')) { localStorage.setItem('panic.tip3d', '1'); showBanner('LOOK AROUND', 'Drag the mouse or screen to look · Q / X turn · C changes view · M toggles map', 'info', 3600); } } catch { /* storage blocked */ } }
        }
      }
      if (!pausedRef.current && sim.phase === 'playing') rec.sample(sim.time, { x: sim.player.x, y: sim.player.y, z: sim.player.z, face: sim.player.face });
      const ghost = S.ghost && bestGhost && sim.phase !== 'won' ? ghostAt(bestGhost, sim.time) : null;
      ghostRef.current = ghost;
      yawRef.current = shownMode === 'third' || shownMode === 'first' || shownMode === 'visitor' ? input.yaw : sim.player.face;
      const activeWorld = worldRef.current;
      if (shownMode !== 'classic' && r3) r3.draw({ sim, world: activeWorld, settings: S, focus, skin: skinRef.current, now: ms / 1000, dt: pausedRef.current ? 0 : dt, mode: shownMode as CamMode, sex: S.avatar, ghost });
      else rd.draw({ sim, world: activeWorld, settings: S, focus, skin: skinRef.current, now: ms / 1000, dt: pausedRef.current ? 0 : dt, ghost });
      // horror audio: heartbeat that quickens with tension, rare whispers
      if (!pausedRef.current && (S.horror > 0 || !!level.horror) && sim.phase === 'playing' && (sim.tensionLevel >= 2 || (level.horror && S.horrorLevels > 0))) { hb -= dt; if (hb <= 0) { audio.play('heartbeat'); hb = [1.5, 1.4, 1.1, 0.8, 0.55][sim.tensionLevel]; } }
      hudT += dt;
      if (hudT > 0.1) {
        hudT = 0;
        setHud({ time: sim.time, deaths: sim.deaths, got: sim.shards.filter((k: any) => k.got).length, total: sim.shards.length, tension: sim.tensionLevel, panic: sim.panic.active ? sim.panic.remaining : -1, clue: sim.clueText ?? '', prompt: sim.prompt ?? '', phase: sim.phase, fakeWin: sim.fakeWin > 0, alarm: sim.alarm, rev: sim.rev.t > 0, revWarn: sim.rev.warn > 0, locked: sim.exitLocked });
      }
    };
    raf = requestAnimationFrame(frame);
    (window as any).__panic = { sim, input, r3, get paused() { return pausedRef.current; } }; // test hook (read-only use)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('panic:back', onBackEvt); removeEventListener('blur', onBlur); wakeLock?.release?.().catch?.(() => {}); input.detach(); input.onPause = null; input.onRestart = null; input.onCamera = null; input.onMap = null; input.camMode = 'classic'; wrap.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); document.pointerLockElement && document.exitPointerLock?.(); clearTimeout(bannerTimer); audio.stopBed(); };
  }, [levelId, runKey]);

  useEffect(() => { input.joySens = save.settings.joySens; input.moveMode = save.settings.moveMode; audio.configure(save.settings); }, [save.settings]);

  const nxt = nextLevelId(levelId);
  const nxtLvl = nxt ? getLevel(nxt) : null;
  const worldDone = !!done && (!nxtLvl || nxtLvl.world !== level.world);
  const allDone = !!done && !nxt;
  const prevBestTime = save.levels[levelId]?.bestTime ?? null;
  const S = save.settings;
  const tName = TENSION_NAMES[hud.tension];
  const touch = isTouch();
  const flash = hud.alarm && !S.reducedFlash;
  const modalLocked = blocked || outLives || !!done;

  return (
    <div className={`game t${hud.tension} ${flash ? 'alarm' : ''}`} ref={wrapRef} onContextMenu={(e: any) => e.preventDefault()}>
      <canvas ref={cvRef} className="gcanvas" />
      <canvas ref={glRef} className="gcanvas glc" style={{ display: 'none' }} />
      <canvas ref={fxRef} className="gcanvas fxc" style={{ display: 'none' }} />
      <div className="vignette" />
      <div className="hudTop">
        <div className="chip">
          <b>{fmtTime(hud.time)}</b>
          <small>
            TARGET {level.timeTarget}s
            {prevBestTime != null && hud.phase === 'playing' ? (
              <span className={hud.time <= prevBestTime ? 'deltaGood' : 'deltaBad'}>
                {' '}· PB {fmtTime(prevBestTime)}
              </span>
            ) : null}
          </small>
        </div>
        <div className="chip c"><b>{level.name}</b><small>{hud.panic >= 0 ? '' : `LEVEL ${level.index} · ${tName}`}</small></div>
        <div className="chip r"><b>☠ {hud.deaths} <span className="hearts" aria-label={`${lives} respawns left`}>{'♥'.repeat(lives)}{'♡'.repeat(RESPAWNS_PER_TOKEN - lives)}</span></b><small>⚡ {wal.tokens}/{MAX_TOKENS}{hud.total ? ` · ◆ ${hud.got}/${hud.total}` : ''}</small></div>
        <button className="pauseBtn camBtn" aria-label="Change camera" title={`Camera: ${CAM_NAMES[S.camera as CamMode] ?? S.camera} (C)`} disabled={modalLocked || paused} onClick={() => input.onCamera?.()}>📷</button>
        <button className="pauseBtn" aria-label="Pause" title="Pause (Esc / P)" disabled={modalLocked} onClick={() => { audio.play('ui-click'); setPause(true); }}>❚❚</button>
      </div>
      <div className="tension" aria-label={`tension ${tName}`}>{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i <= hud.tension && hud.tension > 0 ? `on l${i}` : ''} />)}</div>
      {S.minimap && !blocked && !done && <Minimap simRef={simRef} ghostRef={ghostRef} yawRef={yawRef} horror={!!level.horror && S.horrorLevels > 0} accent={world.palette.accent} touch={touch} onToggle={() => input.onMap?.()} />}
      {hud.panic >= 0 && <div className={`timer ${hud.panic < 8 ? 'low' : ''}`} role="timer"><small>ESCAPE IN</small><b>{hud.panic.toFixed(1)}</b></div>}
      {hud.revWarn && <div className="warnTag">⚠ CONTROLS ABOUT TO REVERSE</div>}
      {hud.rev && <div className="warnTag rev">⇄ CONTROLS REVERSED</div>}
      {banner && <div className={`banner ${banner.tone}`} role="status"><b>{banner.text}</b>{banner.sub ? <small>{banner.sub}</small> : null}</div>}
      {hud.clue && <div className="clue" role="note"><i>CLUE</i> {hud.clue}</div>}
      {hud.prompt && !touch && <div className="prompt">{hud.prompt}</div>}
      {S.subtitles && <div className="subs" aria-live="polite">{subs.map((s: any) => <span key={s.id}>{s.t}</span>)}</div>}
      {hud.fakeWin && <div className="fakeWin"><b>LEVEL COMPLETE!</b><small>★ ★ ★</small></div>}
      {dying && <div className="dying"><b>YOU DIED</b><small>{dying}</small></div>}
      {intro && hud.phase === 'ready' && !paused && !blocked && (
        <div className="intro" onClick={() => setIntro(false)}>
          <small>{world.name.toUpperCase()} · LEVEL {level.index}</small><h3>{level.name}</h3><p>{level.intro}</p><p className="obj">▸ {level.objective}</p>
          {level.horror && S.horrorLevels > 0 && <p className="warnH">⚠ HORROR LEVEL — forced darkness, sudden sounds and blackouts. Cosmetic only: the traps stay fair. Soften it in Settings → Horror levels.</p>}
          {level.tutorial && <p className="keys">{touch ? 'Left stick: move · Drag right: look · JUMP / USE · ⌖ recenter · MAP · ❚❚ pause' : 'WASD / Arrows: move · Space: jump · Enter/E: interact · C: camera · M: map · Mouse drag / Q·X: look · Esc: pause'}</p>}
          <p className="go">Move to begin — the timer starts when you do.</p>
        </div>)}
      {touch && !paused && !done && !outLives && !blocked && (
        <TouchControls
          s={S}
          canInteract={!!hud.prompt}
          canRecenter={S.camera === 'third' || S.camera === 'first' || S.camera === 'visitor'}
          onRecenter={() => { const s = simRef.current; if (s) { input.recenter(s.player.face); audio.play('ui-click'); } }}
          onToggleMap={() => input.onMap?.()}
        />
      )}
      {paused && !showSettings && (
        <div className="overlay" role="dialog" aria-label="Paused"><div className="panel stack">
          <h2 className="center">PAUSED</h2>
          <div className="resGrid pauseStats">
            <span>LEVEL</span><b>{world.name} · #{level.index}</b>
            <span>TIME</span><b>{fmtTime(hud.time)}</b>
            <span>RESPAWNS</span><b>{lives}/{RESPAWNS_PER_TOKEN}</b>
            <span>CAMERA</span><b>{CAM_NAMES[S.camera as CamMode] ?? S.camera}</b>
          </div>
          <Btn kind="primary" onClick={() => setPause(false)}>RESUME</Btn>
          <Btn disabled={wal.tokens < 1} onClick={() => { setPause(false); setRunKey((k: number) => k + 1); }} sub={wal.tokens < 1 ? `next token in ${fmtMs(wal.msToNext)}` : 'costs 1 ⚡ token'}>RESTART LEVEL</Btn>
          <div className="two">
            <Btn onClick={() => setSettingsOpen(true)}>SETTINGS</Btn>
            <Btn onClick={() => updateSave((d) => { d.settings.mute = !d.settings.mute; })}>{S.mute ? '🔇 MUTED' : '🔊 SOUND'}</Btn>
          </div>
          <Btn kind="ghost" onClick={onExit}>QUIT TO LEVELS</Btn>
        </div></div>)}
      {blocked && (
        <div className="overlay" role="dialog" aria-label="Out of tokens"><div className="panel stack center">
          <h2>OUT OF TOKENS</h2>
          <p>Every level run costs 1 ⚡ token. You get one back every 2 minutes (up to {MAX_TOKENS}).</p>
          <div className="bigTok">⚡ {wal.tokens}/{MAX_TOKENS}</div>
          <p className="muted">Next token in <b>{fmtMs(wal.msToNext)}</b> · full in {fmtMs(wal.msToFull)}</p>
          {wal.dailyReady && <Btn kind="primary" onClick={() => { if (claimDailyBonus()) audio.play('ui-unlock'); }}>CLAIM +{DAILY_BONUS_TOKENS} FREE DAILY TOKENS</Btn>}
          <Btn kind={wal.dailyReady ? '' : 'primary'} disabled={wal.tokens < 1} onClick={() => setRunKey((k: number) => k + 1)}>START LEVEL</Btn>
          <Btn kind="ghost" onClick={onExit}>BACK TO LEVELS</Btn>
        </div></div>)}
      {outLives && (
        <div className="overlay" role="dialog" aria-label="Out of respawns"><div className="panel stack center">
          <h2>OUT OF RESPAWNS</h2>
          <p>You used all {RESPAWNS_PER_TOKEN} respawns on this token. Burn 1 ⚡ token for {RESPAWNS_PER_TOKEN} more and keep going — or give up.</p>
          <div className="bigTok">⚡ {wal.tokens}/{MAX_TOKENS}</div>
          {wal.tokens < 1 && <p className="muted">Next token in <b>{fmtMs(wal.msToNext)}</b></p>}
          {wal.tokens < 1 && wal.dailyReady && <Btn kind="primary" onClick={() => { if (claimDailyBonus()) audio.play('ui-unlock'); }}>CLAIM +{DAILY_BONUS_TOKENS} FREE DAILY TOKENS</Btn>}
          <Btn kind="primary" disabled={wal.tokens < 1} onClick={() => burnRef.current()} sub={`+${RESPAWNS_PER_TOKEN} respawns`}>BURN 1 TOKEN</Btn>
          <Btn kind="ghost" onClick={onExit}>GIVE UP</Btn>
        </div></div>)}
      {paused && showSettings && <div className="overlay solid"><SettingsView inGame back={() => setSettingsOpen(false)} /></div>}
      {done && (
        <div className="overlay" role="dialog" aria-label="Level complete"><div className="panel stack center">
          <small className="muted">{level.name}</small><h2>{worldDone ? 'WORLD CLEARED' : 'ESCAPED!'}</h2>
          <Stars n={done.res.stars} />
          <div className="resGrid"><span>TIME</span><b>{fmtTime(done.res.time)}</b><span>DEATHS</span><b>{done.res.deaths}</b><span>SHARDS</span><b>{done.res.shards}/{done.res.shardsTotal}</b><span>SCORE</span><b>{done.res.score}</b></div>
          {done.newBest && <p className="good">NEW PERSONAL BEST</p>}
          {done.promoted && <p className="good">RANK UP → {done.promoted}</p>}
          {done.ach.map((id: string) => <p key={id} className="good">🏆 {ACHIEVEMENTS.find((a) => a.id === id)?.name}</p>)}
          {worldDone && <p>{world.name} complete! Tokens refilled to {MAX_TOKENS}/{MAX_TOKENS} · Reward: {world.reward}. {allDone ? 'You conquered all 11 worlds of PANIC ROOM!' : 'Next world awaits.'}</p>}
          {nxt && <Btn kind="primary" disabled={wal.tokens < 1} onClick={() => onLevel(nxt)} sub={wal.tokens < 1 ? `next token in ${fmtMs(wal.msToNext)}` : 'costs 1 ⚡ token'}>NEXT LEVEL</Btn>}
          <Btn kind={nxt ? '' : 'primary'} disabled={wal.tokens < 1} onClick={() => setRunKey((k: number) => k + 1)} sub={wal.tokens < 1 ? `next token in ${fmtMs(wal.msToNext)}` : 'costs 1 ⚡ token'}>REPLAY</Btn>
          <Btn kind="ghost" onClick={onExit}>LEVEL SELECT</Btn>
        </div></div>)}
    </div>
  );
}
