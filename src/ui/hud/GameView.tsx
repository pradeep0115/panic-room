import { useEffect, useRef, useState } from 'react';
import { audio } from '../../game/audio/audio';
import { vibrate } from '../../game/audio/haptics';
import { bestStartYaw, bossKindForFloor, bossMeta, createSim, step, TENSION_NAMES, type Sim } from '../../game/engine/sim';
import { input } from '../../game/input/input';
import { WORLDS, floorNumber, getLevel, getWorld, nextLevelId } from '../../game/levels';
import { getTheme } from '../../game/levels/themes';
import { dailyChallengeFor, nextEndlessLevel, type PlayMode } from '../../game/modes/modes';
import { spendToken, useWallet, fmtMs, RESPAWNS_PER_TOKEN, MAX_TOKENS, claimDailyBonus, refillTokens, DAILY_BONUS_TOKENS } from '../../systems/wallet/wallet';
import { IsoRenderer, type Focus } from '../../game/render/iso';
import { GhostRecorder, decodeGhost, ghostAt, type GhostPose } from '../../game/engine/ghost';
import { Renderer3D, webglSupported } from '../../game/render/gl/renderer3d';
import { biomeForFloor } from '../../game/render/gl/biomes';
import { CAM_ORDER, CAM_NAMES, type CamMode } from '../../game/render/gl/camera';
import { scoreRun, type RunResult } from '../../game/scoring/scoring';
import { ACHIEVEMENTS, SKINS, evaluate } from '../../systems/achievements/achievements';
import { SHOP_SKINS, getBeam, getTrail, runCoins } from '../../systems/shop/shop';
import { recordMissionProgress, todayKey } from '../../systems/missions/missions';
import { pickOverseerLine, resetOverseerCooldowns, type OverseerTransmission, type OverseerTrigger } from '../../systems/overseer/overseer';
import { submitScore } from '../../systems/online/online';
import { REWARDED_AD_TOKENS, rewardedAdStatus, syncPlayAchievement, syncPlayScore } from '../../systems/play/playServices';
import { rankInfo, rankPoints, totalCleared } from '../../systems/rankings/rankings';
import { emptyRecord, getSave, updateSave, useSave } from '../../systems/save/save';
import { Btn, Stars, fmtTime } from '../components/ui';
import { shareRunCard } from '../components/ShareCard';
import { FloorTransfer, type FloorTransferProps } from '../components/FloorTransfer';
import { RewardedAdModal } from '../components/RewardedAdModal';
import { SettingsView } from '../screens/Settings';
import { TouchControls } from './Touch';
import { Minimap } from './Minimap';

const isTouch = () => typeof window !== 'undefined' && ('ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0);
const ALL_SKINS = [...SKINS, ...SHOP_SKINS];

interface Hud {
  time: number; deaths: number; got: number; total: number; tension: number; panic: number;
  clue: string; prompt: string; phase: string; fakeWin: boolean; alarm: boolean;
  rev: boolean; revWarn: boolean; locked: boolean;
  dashCd: number; empCd: number; combo: number; comboScore: number; nearMisses: number; stalkerState: string; stalkerStun: number;
  overdriveT: number; anomalyLabel: string; anomalyT: number;
  hiding: boolean; currentHouse: string; housesVisited: number; housesTotal: number;
  bossTitle: string; fusesFlipped: number; fusesTotal: number;
}
const H0: Hud = {
  time: 0, deaths: 0, got: 0, total: 0, tension: 0, panic: -1,
  clue: '', prompt: '', phase: 'ready', fakeWin: false, alarm: false,
  rev: false, revWarn: false, locked: false,
  dashCd: 0, empCd: 0, combo: 0, comboScore: 0, nearMisses: 0, stalkerState: '', stalkerStun: 0,
  overdriveT: 0, anomalyLabel: '', anomalyT: 0,
  hiding: false, currentHouse: '', housesVisited: 0, housesTotal: 0,
  bossTitle: '', fusesFlipped: 0, fusesTotal: 0,
};

interface Done {
  res: RunResult; newBest: boolean; ach: string[]; promoted: string | null;
  coinsEarned: number; nearMisses: number; comboScore: number; dailyStreak?: number;
}
interface EndlessOver {
  rooms: number; score: number; time: number; nearMisses: number; coinsEarned: number; newBest: boolean; cause: string;
}

export function GameView({
  levelId,
  playMode = 'campaign',
  onExit,
  onLevel,
}: {
  key?: string;
  levelId: string;
  playMode?: PlayMode;
  onExit: () => void;
  onLevel: (id: string) => void;
}) {
  const save = useSave();
  const dailyDef = playMode === 'daily' ? dailyChallengeFor() : null;
  const [endlessRun, setEndlessRun] = useState(() => ({
    room: 0, score: 0, time: 0, nearMisses: 0, coins: 0, seed: Date.now(), seen: [] as string[],
    cur: nextEndlessLevel(0, [], Date.now()),
  }));
  const [endlessOver, setEndlessOver] = useState(null as EndlessOver | null);

  const activeLevel = playMode === 'daily' ? dailyDef!.level : playMode === 'endless' ? endlessRun.cur.level : getLevel(levelId)!;
  const activeSpeedScale = playMode === 'daily' ? dailyDef!.speedScale : playMode === 'endless' ? endlessRun.cur.speedScale : 1;
  const forceHorror = playMode === 'daily' && !!dailyDef?.forceHorror;
  const oneLifeMode = playMode === 'endless' || (playMode === 'daily' && !!dailyDef?.oneLife);

  const baseWorld = getWorld(activeLevel.world)!;
  const worldIdx = Math.max(0, WORLDS.findIndex((w) => w.id === activeLevel.world));
  const th = getTheme(save.settings.theme);
  const world = th.palette ? { ...baseWorld, palette: th.palette } : baseWorld;
  const worldRef = useRef(world); worldRef.current = world;

  const cvRef = useRef(null as HTMLCanvasElement | null);
  const glRef = useRef(null as HTMLCanvasElement | null);
  const fxRef = useRef(null as HTMLCanvasElement | null);
  const wrapRef = useRef(null as HTMLDivElement | null);
  const r3Ref = useRef(null as Renderer3D | null);
  const rdRef = useRef(null as IsoRenderer | null);
  const settingsRef = useRef(save.settings); settingsRef.current = save.settings;
  const skinRef = useRef(ALL_SKINS[0]); skinRef.current = ALL_SKINS.find((k) => k.id === save.character) ?? ALL_SKINS[0];
  const beamRef = useRef(getBeam(save.beam).rgb); beamRef.current = getBeam(save.beam).rgb;
  const trailRef = useRef(getTrail(save.trail)); trailRef.current = getTrail(save.trail);
  const endlessRef = useRef(endlessRun); endlessRef.current = endlessRun;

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
  const [overseer, setOverseer] = useState(null as OverseerTransmission | null);
  const [nearPop, setNearPop] = useState(null as { combo: number; points: number; label: string; id: number } | null);
  const [subs, setSubs] = useState([] as { id: number; t: string }[]);
  const [dying, setDying] = useState('');
  const [done, setDone] = useState(null as Done | null);
  const [floorLift, setFloorLift] = useState(null as Omit<FloorTransferProps, 'reduced'> | null);
  const [shareMsg, setShareMsg] = useState('');
  const [runKey, setRunKey] = useState(0);
  const [intro, setIntro] = useState(true);
  const wal = useWallet();
  const paidRef = useRef('');
  const livesRef = useRef(RESPAWNS_PER_TOKEN);
  const [lives, setLives] = useState(RESPAWNS_PER_TOKEN);
  const [blocked, setBlocked] = useState(false);
  const [outLives, setOutLives] = useState(false);
  const [showAd, setShowAd] = useState(false);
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

  const roomKey = playMode === 'endless' ? `endless:${endlessRun.room}:${activeLevel.id}` : `${playMode}:${activeLevel.id}`;

  useEffect(() => {
    const cv = cvRef.current!; const wrap = wrapRef.current!;
    // Campaign costs 1 token per run (6 respawns). Daily Challenge & Endless are free arcade modes!
    const payKey = `${roomKey}:${runKey}`;
    if (playMode === 'campaign' && paidRef.current !== payKey) {
      if (!spendToken()) { blockedRef.current = true; setBlocked(true); return; }
      paidRef.current = payKey;
    }
    blockedRef.current = false; outLivesRef.current = false; pausedRef.current = false; setSettingsOpen(false);
    setBlocked(false); setOutLives(false); setPaused(false); setEndlessOver(null); setShareMsg('');
    const initLives = oneLifeMode ? 0 : RESPAWNS_PER_TOKEN;
    livesRef.current = initLives; setLives(initLives);

    const tr = trailRef.current;
    const activeFloorNum = floorNumber(activeLevel.id);
    const activeBiome = biomeForFloor(playMode === 'endless' ? endlessRef.current.room + 1 : activeFloorNum);
    const activeBoss = playMode === 'campaign' ? bossKindForFloor(activeFloorNum) : 'none';
    const enableStalker = !!(activeBoss !== 'none' || activeLevel.horror || activeLevel.panic || forceHorror || (activeFloorNum >= 2 && (activeFloorNum <= 10 || activeFloorNum % 2 === 0)) || (playMode === 'endless' && endlessRef.current.room >= 1));
    const enableCams = !!(activeLevel.panic || activeLevel.difficulty >= 3 || playMode === 'endless');
    const sim = createSim(activeLevel, {
      speedScale: activeSpeedScale,
      enableStalker,
      enableCams,
      enableGadgets: true,
      enableMines: activeFloorNum >= 2 || playMode !== 'campaign',
      enableWarps: true,
      enableChaos: activeFloorNum >= 2 || playMode !== 'campaign',
      bossKind: activeBoss,
      trailColor: tr.color,
      trailColor2: tr.color2,
    });
    simRef.current = sim;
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
    const isHorrorRoom = !!(activeLevel.horror || forceHorror || activeBiome.darkness <= 0.64);
    if (r3) r3.fear = activeLevel.horror || forceHorror ? settingsRef.current.horrorLevels : (settingsRef.current.horrorLevels >= 2 ? 1 : 0);
    if (r3) r3.onScare = (k: 'watch' | 'jump') => { audio.play(k === 'jump' ? 'scare' : 'whisper'); if (k === 'jump') { audio.play('screech'); vibrate([40, 30, 80], settingsRef.current.haptics, settingsRef.current.hapticIntensity); } };
    if (r3) r3.onLightning = () => { audio.play('thunder'); };

    let focus: Focus | null = null; let raf = 0; let last = 0; let hudT = 0; let over = false;
    let introGone = playMode === 'endless' && endlessRef.current.room > 0;
    let subId = 0; let nearId = 0; let bannerTimer = 0; let nearTimer = 0;
    let lastDashesRecorded = 0;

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
    setDone(null); setDying(''); setBanner(null); setNearPop(null);
    setIntro(!introGone);
    setHud(H0); setSubs([]);
    if (playMode === 'campaign') {
      updateSave((d) => { const r = d.levels[activeLevel.id] ?? emptyRecord(); r.attempts++; d.levels[activeLevel.id] = r; });
    }
    audio.configure(settingsRef.current); audio.startBed('game', worldIdx); audio.setBiomeAudio(activeBiome.id, activeBiome.rain); input.attach();
    input.onPause = () => {
      if (over || outLivesRef.current || blockedRef.current) return;
      if (showSettingsRef.current) { setSettingsOpen(false); return; }
      setPause(!pausedRef.current);
    };
    input.onRestart = () => { if (!over && !outLivesRef.current && !blockedRef.current) setPause(true); };
    burnRef.current = () => {
      if (!spendToken()) return;
      livesRef.current = RESPAWNS_PER_TOKEN; setLives(RESPAWNS_PER_TOKEN);
      outLivesRef.current = false; setOutLives(false);
      pausedRef.current = false; audio.resume();
    };

    applyMode();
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
      } else reqWake();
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
    let overseerTimer = 0;
    const speakOverseer = (trigger: OverseerTrigger) => {
      const tx = pickOverseerLine(trigger);
      if (!tx) return;
      setOverseer(tx);
      audio.play('overseer');
      clearTimeout(overseerTimer);
      overseerTimer = window.setTimeout(() => setOverseer(null), tx.ms);
    };
    resetOverseerCooldowns();
    const enterTimer = window.setTimeout(() => {
      if (!over) speakOverseer(playMode === 'daily' ? 'daily' : playMode === 'endless' ? 'endless' : isHorrorRoom ? 'horror' : 'enter');
    }, 900);

    const handle = () => {
      const S = settingsRef.current;
      // Record newly executed dashes toward Daily Missions cleanly
      if (sim.player.dashesUsed > lastDashesRecorded) {
        recordMissionProgress({ dashes: sim.player.dashesUsed - lastDashesRecorded });
        lastDashesRecorded = sim.player.dashesUsed;
      }
      for (const e of sim.events) {
        if (e.t === 'sfx') {
          if (e.x !== undefined && e.y !== undefined) {
            const dx = e.x - sim.player.x, dy = e.y - sim.player.y;
            const d = Math.hypot(dx, dy);
            const ang = Math.atan2(dy, dx);
            const rel = ((ang - yawRef.current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
            const pan = Math.max(-0.92, Math.min(0.92, Math.sin(rel)));
            const scale = Math.max(0.14, Math.min(1.15, 1.12 - d / 14));
            audio.playSpatial(e.name, pan, scale);
          } else {
            audio.play(e.name);
          }
          if (e.haptic) vibrate(e.haptic, S.haptics, S.hapticIntensity);
          if (e.sub && S.subtitles) subtitle(e.sub);
        } else if (e.t === 'focus') focus = { x: e.x, y: e.y, until: performance.now() / 1000 + e.ms / 1000 };
        else if (e.t === 'banner') showBanner(e.text, e.sub, e.tone, e.ms);
        else if (e.t === 'scare') {
          r3?.triggerScare(true);
          if (e.kind === 'warp') audio.play('screech');
        }
        else if (e.t === 'house') {
          showBanner(e.name, `Houses searched: ${e.visited} / ${e.total} — look for the real exit or Safe Locker!`, 'info', 2000);
        }
        else if (e.t === 'overseer') speakOverseer(e.trigger);
        else if (e.t === 'nearmiss') {
          const nid = ++nearId;
          setNearPop({ combo: e.combo, points: e.points, label: e.label, id: nid });
          clearTimeout(nearTimer);
          nearTimer = window.setTimeout(() => setNearPop(null), 1500);
          recordMissionProgress({ nearmiss: 1 });
        } else if (e.t === 'collect') {
          recordMissionProgress({ shards: 1 });
        } else if (e.t === 'died') {
          setDying(e.cause); setTimeout(() => setDying(''), 1100);
          speakOverseer('death');
          updateSave((d) => { d.stats.totalDeaths++; d.stats.longestSurvival = Math.max(d.stats.longestSurvival, sim.survivalBest); });
          if (playMode === 'endless') {
            over = true; input.clear(); clearTimeout(bannerTimer); setBanner(null);
            const er = endlessRef.current;
            const totalScoreNow = er.score + sim.comboScore;
            const totalTimeNow = er.time + sim.time;
            const totalNear = er.nearMisses + sim.nearMisses;
            const prevBestRooms = getSave().endlessBestRooms;
            const prevBestScore = getSave().endlessBestScore;
            const newBest = er.room > prevBestRooms || totalScoreNow > prevBestScore;
            updateSave((d) => {
              d.endlessBestRooms = Math.max(d.endlessBestRooms, er.room);
              d.endlessBestScore = Math.max(d.endlessBestScore, totalScoreNow);
              const earned = evaluate(d, null, { endlessRooms: er.room });
              earned.forEach((id) => { d.achievements[id] = Date.now(); });
            });
            if (er.room > 0) void submitScore({ board: 'endless', score: totalScoreNow, bestTime: totalTimeNow, rooms: er.room });
            setTimeout(() => {
              setEndlessOver({ rooms: er.room, score: totalScoreNow, time: totalTimeNow, nearMisses: totalNear, coinsEarned: er.coins, newBest, cause: e.cause });
            }, 950);
          } else if (playMode === 'daily' && oneLifeMode) {
            // Sudden Death daily resets cleanly on death without draining tokens
            livesRef.current = 0; setLives(0);
          } else if (livesRef.current > 0) {
            livesRef.current--; setLives(livesRef.current);
            if (livesRef.current === 0) showBanner('LAST RESPAWN', 'The next death costs a token to continue', 'warn', 2600);
          } else {
            outLivesRef.current = true; pausedRef.current = true; input.clear(); audio.suspend(); setOutLives(true);
          }
        } else if (e.t === 'panic') {
          audio.play('alarm');
        } else if (e.t === 'won') {
          over = true; input.clear(); clearTimeout(bannerTimer); setBanner(null);
          const got = sim.shards.filter((k: any) => k.got).length;
          const res = scoreRun(activeLevel, sim.time, sim.deaths, got, sim.shards.length, sim.comboScore);

          if (playMode === 'endless') {
            const er = endlessRef.current;
            const roomCoins = 35 + got * 20 + Math.min(80, sim.nearMisses * 10);
            const nextRoomNum = er.room + 1;
            const nextSeen = [...er.seen.slice(-12), activeLevel.id];
            updateSave((d) => {
              d.coins += roomCoins;
              d.endlessBestRooms = Math.max(d.endlessBestRooms, nextRoomNum);
              d.endlessBestScore = Math.max(d.endlessBestScore, er.score + res.score);
            });
            recordMissionProgress({ endless: 1, clears: 1, nodeath: 1 });
            showBanner(`FLOOR ${nextRoomNum} CLEARED!`, `+${res.score} pts · +${roomCoins} ◈ · Speed ${Math.round(Math.min(1.6, 1 + nextRoomNum * 0.06) * 100)}%`, 'info', 1100);
            const nextCur = nextEndlessLevel(nextRoomNum, nextSeen, er.seed);
            const nextWorld = getWorld(nextCur.level.world);
            const nextBio = biomeForFloor(nextRoomNum + 1);
            setTimeout(() => {
              setFloorLift({
                fromFloor: nextRoomNum,
                toFloor: nextRoomNum + 1,
                floorName: `${nextBio.name} · ${nextCur.level.name}`,
                sectorName: nextWorld?.name ?? 'Endless Tower',
                accent: nextBio.accent,
                tags: [nextBio.short.toUpperCase(), `${Math.round(nextCur.speedScale * 100)}% SPEED`, 'HIDDEN WARP TRAPS', 'MINES + CHAOS'],
                onEntered: () => {
                  setFloorLift(null);
                  setEndlessRun((prev: typeof endlessRun) => ({
                    ...prev,
                    room: nextRoomNum,
                    score: prev.score + res.score,
                    time: prev.time + sim.time,
                    nearMisses: prev.nearMisses + sim.nearMisses,
                    coins: prev.coins + roomCoins,
                    seen: nextSeen,
                    cur: nextCur,
                  }));
                },
              });
            }, 850);
            continue;
          }

          const isDaily = playMode === 'daily';
          const coinsEarned = runCoins(res.stars, res.deaths, got, sim.nearMisses, isDaily);
          const before = getSave(); const prev = before.levels[activeLevel.id];
          const rpBefore = rankInfo(rankPoints(before)).name;
          const newBest = !prev?.cleared || prev.bestScore < res.score;
          const beatBest = !!prev?.cleared && prev.bestTime != null && res.time < prev.bestTime;
          let ach: string[] = [];
          let streakOut: number | undefined;
          const today = todayKey();
          const yesterday = todayKey(Date.now() - 86_400_000);

          updateSave((d) => {
            d.coins += coinsEarned;
            const r = d.levels[activeLevel.id] ?? emptyRecord();
            r.cleared = true;
            if (r.bestTime == null || res.time < r.bestTime) { rec.sample(sim.time, { x: sim.player.x, y: sim.player.y, z: sim.player.z, face: sim.player.face }); const enc = rec.encode(); if (enc.length > 7 && enc.length < 60000) r.ghost = enc; }
            r.bestTime = r.bestTime == null ? res.time : Math.min(r.bestTime, res.time);
            r.bestScore = Math.max(r.bestScore, res.score);
            r.bestStars = Math.max(r.bestStars, res.stars) as 1 | 2 | 3;
            r.fewestDeaths = r.fewestDeaths == null ? res.deaths : Math.min(r.fewestDeaths, res.deaths);
            r.bestShards = Math.max(r.bestShards, res.shards);
            d.levels[activeLevel.id] = r; d.stats.totalClears++; if (activeLevel.panic) d.stats.panicClears++;
            if (activeBoss !== 'none') d.bossClears++;
            d.stats.longestSurvival = Math.max(d.stats.longestSurvival, sim.survivalBest);
            if (isDaily && d.lastDailyDate !== today) {
              d.dailyStreak = d.lastDailyDate === yesterday ? d.dailyStreak + 1 : 1;
              d.lastDailyDate = today;
            }
            if (isDaily) streakOut = d.dailyStreak;
            ach = evaluate(d, res, { horrorFull: isHorrorRoom && S.horrorLevels === 2, beatBest, maxCombo: sim.maxCombo, dailyClear: isDaily, bossFloor: activeBoss !== 'none', floorNum: activeFloorNum });
            ach.forEach((id: string) => { d.achievements[id] = Date.now(); void syncPlayAchievement(id); });
          });

          recordMissionProgress({ clears: 1, nodeath: res.deaths === 0 ? 1 : 0 });
          const afterSave = getSave();
          const rpAfterNum = rankPoints(afterSave);
          const rpAfter = rankInfo(rpAfterNum).name;
          const totalStarsNow = Object.values(afterSave.levels).reduce((a, r) => a + (r.bestStars ?? 0), 0);
          // Submit anonymous bests to Global Leaderboards & Google Play Games Services when linked
          void submitScore({ board: 'overall', score: rpAfterNum, rooms: totalCleared(afterSave), stars: totalStarsNow });
          void syncPlayScore('overall', rpAfterNum);
          void submitScore({ board: `level:${activeLevel.id}`, score: res.score, bestTime: res.time, stars: res.stars });
          if (isDaily && dailyDef) {
            void submitScore({ board: `daily:${dailyDef.date}`, score: res.score, bestTime: res.time, stars: res.stars });
            void syncPlayScore('daily', res.score);
          }

          const nextId = nextLevelId(activeLevel.id);
          const nextLvl = nextId ? getLevel(nextId) : null;
          if (playMode === 'campaign' && (!nextLvl || nextLvl.world !== activeLevel.world)) refillTokens();
          speakOverseer(beatBest ? 'pb' : 'win');
          setTimeout(() => {
            setDone({ res, newBest, ach, promoted: rpAfter !== rpBefore ? rpAfter : null, coinsEarned, nearMisses: sim.nearMisses, comboScore: sim.comboScore, dailyStreak: streakOut });
            audio.play(ach.length ? 'ui-achieve' : 'ui-unlock');
            if (rpAfter !== rpBefore) setTimeout(() => audio.play('ui-rank'), 500);
          }, 1100);
        }
      }
      sim.events.length = 0;
    };

    const rec = new GhostRecorder();
    const bestGhost = playMode === 'campaign' ? decodeGhost(getSave().levels[activeLevel.id]?.ghost) : null;
    let hb = 0; let perfSum = 0, perfN = 0, perfStart = performance.now(), downgrades = 0;
    const perfCheck = (dtMs: number) => {
      const S = settingsRef.current;
      if (!S.autoQuality || pausedRef.current || dtMs <= 0 || dtMs > 1500) return;
      perfSum += dtMs; perfN++;
      if (performance.now() - perfStart < 3000) return;
      const avg = perfSum / perfN; perfSum = 0; perfN = 0; perfStart = performance.now();
      const limit = S.fps === 30 ? 45 : 31;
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
      if (r3) r3.fear = isHorrorRoom ? S.horrorLevels : 0;
      let simDt = dt;
      if (!pausedRef.current) {
        if (sim.slowMo > 0) {
          simDt = dt * 0.38;
          sim.slowMo = Math.max(0, sim.slowMo - dt);
        }
        step(sim, input.read(dt), simDt);
        handle();
        audio.setTension(sim.tensionLevel);
        audio.setHidingAudio(sim.player.hiding);
        if (!introGone && sim.phase !== 'ready') {
          introGone = true; setIntro(false);
          if (shownMode !== 'classic') { try { if (!localStorage.getItem('panic.tip3d')) { localStorage.setItem('panic.tip3d', '1'); showBanner('LOOK AROUND', 'Drag to look · Shift Dash · F EMP · C camera', 'info', 3600); } } catch { /* */ } }
        }
      }
      if (!pausedRef.current && sim.phase === 'playing') rec.sample(sim.time, { x: sim.player.x, y: sim.player.y, z: sim.player.z, face: sim.player.face });
      const ghost = S.ghost && bestGhost && sim.phase !== 'won' ? ghostAt(bestGhost, sim.time) : null;
      ghostRef.current = ghost;
      yawRef.current = shownMode === 'third' || shownMode === 'first' || shownMode === 'visitor' ? input.yaw : sim.player.face;
      const activeWorld = worldRef.current;
      if (shownMode !== 'classic' && r3) {
        r3.draw({ sim, world: activeWorld, biome: activeBiome, settings: S, focus, skin: skinRef.current, beamCol: beamRef.current, now: ms / 1000, dt: pausedRef.current ? 0 : simDt, mode: shownMode as CamMode, sex: S.avatar, ghost });
      } else {
        rd.draw({ sim, world: activeWorld, settings: S, focus, skin: skinRef.current, now: ms / 1000, dt: pausedRef.current ? 0 : simDt, ghost });
      }
      if (!pausedRef.current && (S.horror > 0 || isHorrorRoom || sim.stalker?.state === 'chase') && sim.phase === 'playing' && (sim.tensionLevel >= 2 || (isHorrorRoom && S.horrorLevels > 0))) {
        hb -= dt; if (hb <= 0) { audio.play('heartbeat'); hb = [1.5, 1.4, 1.1, 0.8, 0.55][sim.tensionLevel]; }
      }
      hudT += dt;
      if (hudT > 0.08) {
        hudT = 0;
        setHud({
          time: sim.time, deaths: sim.deaths, got: sim.shards.filter((k: any) => k.got).length, total: sim.shards.length,
          tension: sim.tensionLevel, panic: sim.panic.active ? sim.panic.remaining : -1,
          clue: sim.clueText ?? '', prompt: sim.prompt ?? '', phase: sim.phase, fakeWin: sim.fakeWin > 0, alarm: sim.alarm,
          rev: sim.rev.t > 0, revWarn: sim.rev.warn > 0, locked: sim.exitLocked,
          dashCd: sim.player.dashCd, empCd: sim.player.empCd, combo: sim.combo, comboScore: sim.comboScore, nearMisses: sim.nearMisses,
          stalkerState: sim.stalker ? sim.stalker.state : '', stalkerStun: sim.stalker ? sim.stalker.stunT : 0,
          overdriveT: sim.overdriveT, anomalyLabel: sim.anomaly.label, anomalyT: sim.anomaly.t,
          hiding: sim.player.hiding, currentHouse: sim.currentHouse, housesVisited: sim.housesVisited, housesTotal: sim.houses.length,
          bossTitle: bossMeta(sim.bossKind)?.title ?? '', fusesFlipped: sim.fusesFlipped, fusesTotal: sim.fuses.length,
        });
      }
    };
    raf = requestAnimationFrame(frame);
    (window as any).__panic = { sim, input, r3, get paused() { return pausedRef.current; } };
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('panic:back', onBackEvt); removeEventListener('blur', onBlur);
      wakeLock?.release?.().catch?.(() => {});
      input.detach(); input.onPause = null; input.onRestart = null; input.onCamera = null; input.onMap = null; input.camMode = 'classic';
      wrap.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp);
      document.pointerLockElement && document.exitPointerLock?.(); clearTimeout(bannerTimer); clearTimeout(nearTimer); clearTimeout(overseerTimer); clearTimeout(enterTimer); audio.stopBed();
    };
  }, [roomKey, runKey]);

  useEffect(() => { input.joySens = save.settings.joySens; input.moveMode = save.settings.moveMode; audio.configure(save.settings); }, [save.settings]);

  const activeFloor = floorNumber(activeLevel.id);
  const floorBiome = biomeForFloor(playMode === 'endless' ? endlessRun.room + 1 : activeFloor);
  const nxt = playMode === 'campaign' ? nextLevelId(activeLevel.id) : null;
  const nxtLvl = nxt ? getLevel(nxt) : null;
  const nxtFloor = nxt ? floorNumber(nxt) : null;
  const worldDone = !!done && playMode === 'campaign' && (!nxtLvl || nxtLvl.world !== activeLevel.world);
  const allDone = !!done && playMode === 'campaign' && !nxt;
  const prevBestTime = playMode === 'campaign' ? (save.levels[activeLevel.id]?.bestTime ?? null) : null;
  const splitDelta = prevBestTime != null && hud.phase === 'playing' ? hud.time - prevBestTime : null;
  const S = save.settings;
  const tName = TENSION_NAMES[hud.tension];
  const touch = isTouch();
  const flash = hud.alarm && !S.reducedFlash;
  const modalLocked = blocked || outLives || !!done || !!endlessOver || !!floorLift;
  const myRank = rankInfo(rankPoints(save)).name;

  const doShare = async (opts: { modeTitle: string; time: number | null; score: number; stars: number; deaths: number; nearMisses: number; rooms?: number }) => {
    const r = await shareRunCard({
      ...opts,
      levelName: playMode === 'endless' ? `Endless Room ${opts.rooms ?? 0}` : activeLevel.name,
      worldName: playMode === 'endless' ? 'ENDLESS SURVIVAL' : world.name,
      nickname: save.nickname,
      rankName: myRank,
      accent: world.palette.accent,
    });
    setShareMsg(r === 'shared' ? 'Shared!' : r === 'downloaded' ? 'Score card PNG saved!' : 'Share unavailable');
  };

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
            {playMode === 'endless'
              ? `ROOM ${endlessRun.room + 1} · ${Math.round(activeSpeedScale * 100)}% SPD`
              : <>
                  TARGET {activeLevel.timeTarget}s
                  {splitDelta != null ? (
                    <span className={splitDelta <= 0 ? 'deltaGood' : 'deltaBad'}>
                      {' '}· {splitDelta <= 0 ? '' : '+'}{splitDelta.toFixed(1)}s PB
                    </span>
                  ) : null}
                </>}
          </small>
        </div>
        <div className="chip c">
          <b>{playMode === 'daily' ? `DAILY · FLOOR ${String(activeFloor).padStart(2, '0')}` : playMode === 'endless' ? `ENDLESS · FLOOR ${String(endlessRun.room + 1).padStart(2, '0')}` : `FLOOR ${String(activeFloor).padStart(2, '0')} · ${floorBiome.short.toUpperCase()}`}</b>
          <small>{hud.panic >= 0 ? '' : playMode === 'daily' ? `${floorBiome.name} · ${tName}` : `${activeLevel.name} · ${tName}`}</small>
        </div>
        <div className="chip r">
          <b>
            ☠ {hud.deaths}{' '}
            {oneLifeMode
              ? <span className="hearts" aria-label="One life">♥ 1 LIFE</span>
              : <span className="hearts" aria-label={`${lives} respawns left`}>{'♥'.repeat(lives)}{'♡'.repeat(RESPAWNS_PER_TOKEN - lives)}</span>}
          </b>
          <small>
            {playMode === 'endless' ? `SCORE ${endlessRun.score + hud.comboScore}` : `⚡ ${wal.tokens}/${MAX_TOKENS}`}
            {hud.total ? ` · ◆ ${hud.got}/${hud.total}` : ''}
          </small>
        </div>
        <button className="pauseBtn camBtn" aria-label="Change camera" title={`Camera: ${CAM_NAMES[S.camera as CamMode] ?? S.camera} (C)`} disabled={modalLocked || paused} onClick={() => input.onCamera?.()}>📷</button>
        <button className="pauseBtn" aria-label="Pause" title="Pause (Esc / P)" disabled={modalLocked} onClick={() => { audio.play('ui-click'); setPause(true); }}>❚❚</button>
      </div>
      <div className="tension" aria-label={`tension ${tName}`}>{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i <= hud.tension && hud.tension > 0 ? `on l${i}` : ''} />)}</div>
      {hud.overdriveT > 0 && <div className="warnTag overdriveTag">🔥 OVERDRIVE · 2× SCORE · {hud.overdriveT.toFixed(1)}s</div>}
      {hud.anomalyT > 0 && hud.anomalyLabel && <div className="warnTag anomalyTag">⚡ {hud.anomalyLabel} · {hud.anomalyT.toFixed(1)}s</div>}
      {hud.hiding ? (
        <div className="warnTag hideTag">◆ HIDING IN SAFE LOCKER · UNDETECTABLE (E / SPACE TO EXIT)</div>
      ) : hud.stalkerStun > 0 ? (
        <div className="warnTag stalkerStunTag">⚡ STALKER EMP STUNNED · {hud.stalkerStun.toFixed(1)}s</div>
      ) : hud.stalkerState === 'chase' ? (
        <div className="warnTag stalkerTag">⚠ STALKER HUNTING YOU · HIDE IN SAFE LOCKER (E) OR EMP (F)</div>
      ) : hud.stalkerState === 'search' ? (
        <div className="warnTag stalkerSearchTag">⚠ STALKER SEARCHING AREA · STAY QUIET OR HIDE (E)</div>
      ) : null}
      {hud.bossTitle && hud.phase === 'playing' && !modalLocked && (
        <div className="bossHudBar" role="status">
          <span className="bossPill">☠ BOSS · {hud.bossTitle}</span>
          {hud.fusesTotal > 0 && (
            <span className={`fusePill ${hud.fusesFlipped >= hud.fusesTotal ? 'done' : ''}`}>
              ⚡ BREAKERS {hud.fusesFlipped}/{hud.fusesTotal}{hud.fusesFlipped >= hud.fusesTotal ? ' · POWER ON' : ''}
            </span>
          )}
        </div>
      )}
      {hud.housesTotal > 0 && hud.phase === 'playing' && !modalLocked && (
        <div className="houseBadge" role="status">
          <b>{hud.currentHouse || 'MAIN COURTYARD'}</b>
          <small>HOUSES SEARCHED: {hud.housesVisited}/{hud.housesTotal}</small>
        </div>
      )}
      {overseer && !modalLocked && !paused && (
        <div key={overseer.id} className={`overseerCard ${overseer.mood}${touch ? ' touchMode' : ''}`} role="status">
          <div className="ovHead">
            <span className="eqBars" aria-hidden="true"><i /><i /><i /><i /></span>
            <b>{overseer.tag}</b>
          </div>
          <p>{overseer.line}</p>
        </div>
      )}
      {hud.combo > 0 && <div className="comboHud" role="status"><b>×{hud.combo} ADRENALINE</b><small>+{hud.comboScore} PTS</small></div>}
      {nearPop && <div key={nearPop.id} className="nearPop">⚡ {nearPop.label} <b>+{nearPop.points}</b></div>}
      {!touch && hud.phase === 'playing' && !modalLocked && (
        <div className="abilityDock" aria-hidden="true">
          <div className={`dashMeter ${hud.dashCd <= 0 ? 'ready' : ''}`}>
            <span>SHIFT · DASH</span>
            <div><i style={{ width: `${Math.round(Math.max(0, 1 - hud.dashCd / 1.25) * 100)}%` }} /></div>
          </div>
          <div className={`dashMeter empMeter ${hud.empCd <= 0 ? 'ready' : ''}`}>
            <span>F · EMP PULSE</span>
            <div><i style={{ width: `${Math.round(Math.max(0, 1 - hud.empCd / 10) * 100)}%` }} /></div>
          </div>
        </div>
      )}
      {S.minimap && !blocked && !done && !endlessOver && <Minimap simRef={simRef} ghostRef={ghostRef} yawRef={yawRef} horror={!!(activeLevel.horror || forceHorror) && S.horrorLevels > 0} accent={world.palette.accent} touch={touch} onToggle={() => input.onMap?.()} />}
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
          <small>
            {playMode === 'daily' ? `DAILY CHALLENGE · ${dailyDef!.date} · ${dailyDef!.modifierName}` : playMode === 'endless' ? `ENDLESS SURVIVAL · ROOM ${endlessRun.room + 1}` : `${world.name.toUpperCase()} · LEVEL ${activeLevel.index}`}
          </small>
          <h3>{activeLevel.name}</h3>
          <p>{playMode === 'daily' ? dailyDef!.modifierDesc : activeLevel.intro}</p>
          <p className="obj">▸ {activeLevel.objective}</p>
          {(activeLevel.horror || forceHorror) && S.horrorLevels > 0 && <p className="warnH">⚠ HORROR LEVEL — Stalker patrol, darkness, and sudden scares active. Soften horror in Settings → Controls.</p>}
          {activeLevel.tutorial && <p className="keys">{touch ? 'Left stick: move · Drag right: look · JUMP / DASH / EMP / USE · ⌖ recenter · MAP' : 'WASD / Arrows: move · Space: jump · Shift: Dash · F: EMP Pulse · Enter/E: interact · C: camera · M: map'}</p>}
          <p className="go">Move to begin — the timer starts when you do.</p>
        </div>)}
      {touch && !paused && !done && !outLives && !blocked && !endlessOver && (
        <TouchControls
          s={S}
          canInteract={!!hud.prompt || hud.hiding}
          interactLabel={hud.hiding ? 'EXIT' : hud.prompt.includes('HIDE') ? 'HIDE' : 'USE'}
          dashReady={hud.dashCd <= 0}
          empReady={hud.empCd <= 0}
          canRecenter={S.camera === 'third' || S.camera === 'first' || S.camera === 'visitor'}
          onRecenter={() => { const s = simRef.current; if (s) { input.recenter(s.player.face); audio.play('ui-click'); } }}
          onToggleMap={() => input.onMap?.()}
        />
      )}
      {paused && !showSettings && (
        <div className="overlay" role="dialog" aria-label="Paused"><div className="panel stack">
          <h2 className="center">PAUSED</h2>
          <div className="resGrid pauseStats">
            <span>MODE</span><b>{playMode === 'daily' ? 'Daily Challenge' : playMode === 'endless' ? `Endless #${endlessRun.room + 1}` : `${world.name} · #${activeLevel.index}`}</b>
            <span>TIME</span><b>{fmtTime(hud.time)}</b>
            <span>RESPAWNS</span><b>{oneLifeMode ? '1 LIFE' : `${lives}/${RESPAWNS_PER_TOKEN}`}</b>
            <span>CAMERA</span><b>{CAM_NAMES[S.camera as CamMode] ?? S.camera}</b>
          </div>
          <Btn kind="primary" onClick={() => setPause(false)}>RESUME</Btn>
          <Btn disabled={playMode === 'campaign' && wal.tokens < 1} onClick={() => { setPause(false); setRunKey((k: number) => k + 1); }} sub={playMode !== 'campaign' ? 'Free retry' : wal.tokens < 1 ? `next token in ${fmtMs(wal.msToNext)}` : 'costs 1 ⚡ token'}>RESTART LEVEL</Btn>
          <div className="two">
            <Btn onClick={() => setSettingsOpen(true)}>SETTINGS</Btn>
            <Btn onClick={() => updateSave((d) => { d.settings.mute = !d.settings.mute; })}>{S.mute ? '🔇 MUTED' : '🔊 SOUND'}</Btn>
          </div>
          <Btn kind="ghost" onClick={onExit}>QUIT TO LEVELS</Btn>
        </div></div>)}
      {blocked && (
        <div className="overlay" role="dialog" aria-label="Out of tokens"><div className="panel stack center">
          <h2>OUT OF TOKENS</h2>
          <p>Every campaign run costs 1 ⚡ token. You get one back every 2 minutes (up to {MAX_TOKENS}), or play Daily/Endless free!</p>
          <div className="bigTok">⚡ {wal.tokens}/{MAX_TOKENS}</div>
          <p className="muted">Next token in <b>{fmtMs(wal.msToNext)}</b> · full in {fmtMs(wal.msToFull)}</p>
          {wal.dailyReady && <Btn kind="primary" onClick={() => { if (claimDailyBonus()) audio.play('ui-unlock'); }}>CLAIM +{DAILY_BONUS_TOKENS} FREE DAILY TOKENS</Btn>}
          {rewardedAdStatus(save).canWatch && <Btn kind="arcade" onClick={() => setShowAd(true)} sub={`${rewardedAdStatus(save).remaining} left today`}>🎬 FREE +{REWARDED_AD_TOKENS} ⚡ TOKENS (AD)</Btn>}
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
          {wal.tokens < 1 && rewardedAdStatus(save).canWatch && <Btn kind="arcade" onClick={() => setShowAd(true)} sub={`${rewardedAdStatus(save).remaining} left today`}>🎬 FREE +{REWARDED_AD_TOKENS} ⚡ TOKENS (AD)</Btn>}
          <Btn kind="primary" disabled={wal.tokens < 1} onClick={() => burnRef.current()} sub={`+${RESPAWNS_PER_TOKEN} respawns`}>BURN 1 TOKEN</Btn>
          <Btn kind="ghost" onClick={onExit}>GIVE UP</Btn>
        </div></div>)}
      {showAd && <RewardedAdModal onRewarded={() => setShowAd(false)} onClose={() => setShowAd(false)} />}
      {paused && showSettings && <div className="overlay solid"><SettingsView inGame back={() => setSettingsOpen(false)} /></div>}
      {endlessOver && (
        <div className="overlay" role="dialog" aria-label="Endless game over"><div className="panel stack center">
          <small className="muted">ENDLESS SURVIVAL</small>
          <h2>RUN ENDED</h2>
          <small className="muted">{endlessOver.cause}</small>
          <div className="resGrid">
            <span>ROOMS CLEARED</span><b>{endlessOver.rooms}</b>
            <span>SCORE</span><b>{endlessOver.score}</b>
            <span>NEAR MISSES</span><b>{endlessOver.nearMisses}</b>
            <span>COINS EARNED</span><b>+{endlessOver.coinsEarned} ◈</b>
          </div>
          {endlessOver.newBest && <p className="good">NEW ENDLESS RECORD!</p>}
          {shareMsg && <small className="good">{shareMsg}</small>}
          <Btn kind="primary" onClick={() => { const seed = Date.now(); setEndlessRun({ room: 0, score: 0, time: 0, nearMisses: 0, coins: 0, seed, seen: [], cur: nextEndlessLevel(0, [], seed) }); setRunKey((k: number) => k + 1); }}>PLAY AGAIN</Btn>
          <Btn onClick={() => void doShare({ modeTitle: 'Endless Survival', time: endlessOver.time, score: endlessOver.score, stars: 0, deaths: 1, nearMisses: endlessOver.nearMisses, rooms: endlessOver.rooms })}>↗ SHARE SCORE CARD</Btn>
          <Btn kind="ghost" onClick={onExit}>BACK TO MENU</Btn>
        </div></div>)}
      {done && (
        <div className="overlay" role="dialog" aria-label="Level complete"><div className="panel stack center">
          <small className="muted">{playMode === 'daily' ? `DAILY CHALLENGE · ${dailyDef!.modifierName}` : activeLevel.name}</small>
          <h2>{worldDone ? 'WORLD CLEARED' : playMode === 'daily' ? 'DAILY CLEARED!' : 'ESCAPED!'}</h2>
          <Stars n={done.res.stars} />
          <div className="resGrid">
            <span>TIME</span><b>{fmtTime(done.res.time)}</b>
            <span>DEATHS</span><b>{done.res.deaths}</b>
            <span>SHARDS</span><b>{done.res.shards}/{done.res.shardsTotal}</b>
            <span>NEAR MISS</span><b>{done.nearMisses} (+{done.comboScore})</b>
            <span>SCORE</span><b>{done.res.score}</b>
            <span>REWARD</span><b className="good">+{done.coinsEarned} ◈</b>
          </div>
          {done.dailyStreak ? <p className="good">🔥 DAILY STREAK: {done.dailyStreak} DAY{done.dailyStreak === 1 ? '' : 'S'}</p> : null}
          {done.newBest && <p className="good">NEW PERSONAL BEST</p>}
          {done.promoted && <p className="good">RANK UP → {done.promoted}</p>}
          {done.ach.map((id: string) => <p key={id} className="good">🏆 {ACHIEVEMENTS.find((a) => a.id === id)?.name}</p>)}
          {worldDone && <p>{world.name} complete! Tokens refilled to {MAX_TOKENS}/{MAX_TOKENS} · Reward: {world.reward}. {allDone ? 'You conquered all 11 worlds of PANIC ROOM!' : 'Next world awaits.'}</p>}
          {shareMsg && <small className="good">{shareMsg}</small>}
          {nxt && nxtLvl && nxtFloor && (
            <Btn
              kind="primary"
              disabled={wal.tokens < 1}
              onClick={() => {
                const nw = getWorld(nxtLvl.world);
                const nb = biomeForFloor(nxtFloor);
                const tgs = [nb.name.toUpperCase(), 'BIG MULTI-HOUSE MAP', 'SAFE LOCKERS (E)'];
                const nxtBoss = bossMeta(bossKindForFloor(nxtFloor));
                if (nxtBoss) tgs.unshift(`☠ BOSS: ${nxtBoss.title}`, 'FLIP 2 POWER BREAKERS');
                else if (nxtFloor >= 2) tgs.push('CYBER-STALKER HUNT', 'HIDDEN WARP TRAPS', 'BLOOD MOON CHAOS');
                setDone(null);
                setFloorLift({
                  fromFloor: activeFloor,
                  toFloor: nxtFloor,
                  floorName: `${nb.name} — ${nxtLvl.name}`,
                  sectorName: nw?.name ?? world.name,
                  accent: nb.accent,
                  tags: tgs,
                  onEntered: () => {
                    setFloorLift(null);
                    onLevel(nxt);
                  },
                });
              }}
              sub={wal.tokens < 1 ? `next token in ${fmtMs(wal.msToNext)}` : `Ride lift & walk into Floor ${String(nxtFloor).padStart(2, '0')} · 1 ⚡`}
            >
              ▲ ENTER FLOOR {String(nxtFloor).padStart(2, '0')}
            </Btn>
          )}
          <Btn onClick={() => void doShare({ modeTitle: playMode === 'daily' ? `Daily Challenge (${dailyDef!.date})` : `${world.name} · Level ${activeLevel.index}`, time: done.res.time, score: done.res.score, stars: done.res.stars, deaths: done.res.deaths, nearMisses: done.nearMisses })}>↗ SHARE SCORE CARD</Btn>
          <Btn kind={nxt ? '' : 'primary'} disabled={playMode === 'campaign' && wal.tokens < 1} onClick={() => setRunKey((k: number) => k + 1)} sub={playMode !== 'campaign' ? 'Free replay' : wal.tokens < 1 ? `next token in ${fmtMs(wal.msToNext)}` : 'costs 1 ⚡ token'}>REPLAY</Btn>
          <Btn kind="ghost" onClick={onExit}>{playMode === 'campaign' ? 'LEVEL SELECT' : 'BACK TO MENU'}</Btn>
        </div></div>)}
      {floorLift && <FloorTransfer {...floorLift} reduced={S.reducedFlash} />}
    </div>
  );
}
