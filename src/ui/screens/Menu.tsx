import { useEffect, useRef, useState } from 'react';
import { WORLDS, ALL_LEVELS, floorNumber, getLevel } from '../../game/levels';
import { bossKindForFloor, bossMeta } from '../../game/engine/sim';
import { dailyChallengeFor } from '../../game/modes/modes';
import { isUnlocked, isWorldUnlocked, rankInfo, rankPoints, totalCleared } from '../../systems/rankings/rankings';
import { useSave } from '../../systems/save/save';
import { ACHIEVEMENTS, SKINS } from '../../systems/achievements/achievements';
import { SHOP_SKINS, getBeam } from '../../systems/shop/shop';
import { claimMission, missionsForDate, todayKey } from '../../systems/missions/missions';
import { REWARDED_AD_TOKENS, STREAK_REWARDS, claimLoginStreak, connectPlayGames, rewardedAdStatus, streakStatus } from '../../systems/play/playServices';
import { audio } from '../../game/audio/audio';
import { webglSupported } from '../../game/render/gl/renderer3d';
import { biomeForFloor } from '../../game/render/gl/biomes';
import { Btn, Runner, Screen, Stars, TokenBar, fmtTime } from '../components/ui';
import { MenuScene3D } from '../components/MenuScene3D';
import { RewardedAdModal } from '../components/RewardedAdModal';
import { AVATARS } from './Boot';

/** Animated atmospheric backdrop: HiDPI volumetric corridor, wet floor reflections, flickering emergency beacon and drifting dust motes. */
export function Backdrop({ reduced }: { reduced: boolean }) {
  const ref = useRef(null as HTMLCanvasElement | null);
  useEffect(() => {
    const cv = ref.current!; const ctx = cv.getContext('2d')!; let raf = 0; let W = 0, H = 0;
    const parts = Array.from({ length: 90 }, () => ({
      x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.9,
      s: 0.6 + Math.random() * 1.8, vx: (Math.random() - 0.5) * 0.008, vy: -(0.008 + Math.random() * 0.025),
      warm: Math.random() < 0.32,
    }));
    const fit = () => {
      const d = Math.min(devicePixelRatio || 1, 2.5);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = Math.max(1, Math.round(W * d)); cv.height = Math.max(1, Math.round(H * d));
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    fit(); addEventListener('resize', fit);
    const loop = (ms: number) => {
      const t = ms / 1000; raf = requestAnimationFrame(loop);
      if (W < 2 || H < 2) return;
      const vx = W * 0.68, vy = H * 0.48;
      // deep cold facility ambient background
      const bg = ctx.createRadialGradient(vx, vy, H * 0.02, vx, vy, Math.max(W, H) * 0.85);
      bg.addColorStop(0, '#131d28'); bg.addColorStop(0.45, '#090e16'); bg.addColorStop(1, '#030509');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

      const f = reduced ? 0.88 : (Math.sin(t * 23) * Math.sin(t * 7.3) > 0.84 ? 0.32 : 0.88 + Math.sin(t * 2.1) * 0.09);
      const pulse = reduced ? 0.9 : 0.85 + Math.sin(t * 1.6) * 0.15;

      // architectural perspective ribs (corridor walls + ceiling bulkheads)
      for (let i = 1; i <= 7; i++) {
        const k = Math.pow(i / 7, 2.15);
        const rw = W * (0.1 + 1.05 * k), rh = H * (0.16 + 0.95 * k);
        const x0 = vx - rw * 0.56, y0 = vy - rh * 0.52;
        ctx.strokeStyle = `rgba(79,224,208,${0.03 + 0.07 * (1 - k)})`;
        ctx.lineWidth = 1 + k * 2.2;
        ctx.strokeRect(x0, y0, rw, rh);
        // recessed ceiling light strip inside each bulkhead bay
        const lw = rw * 0.28, ly = y0 + 2;
        const glowA = (0.08 + 0.14 * (1 - k)) * (i % 2 === 0 ? f : pulse);
        ctx.fillStyle = i <= 2 ? `rgba(255,95,105,${glowA * 2.2})` : `rgba(110,235,225,${glowA * 1.6})`;
        ctx.fillRect(vx - lw * 0.5, ly, lw, Math.max(1.5, 4 * k));
      }

      // floor tile perspective seams
      ctx.strokeStyle = 'rgba(79,224,208,0.065)'; ctx.lineWidth = 1;
      for (let i = -9; i <= 9; i++) {
        ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(vx + i * W * 0.18, H); ctx.stroke();
      }
      for (let i = 1; i < 9; i++) {
        const y = vy + (H - vy) * Math.pow(i / 9, 2.1);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }

      // volumetric overhead light shafts (additive atmospheric cones)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const shaft = ctx.createLinearGradient(vx, vy - H * 0.42, vx, H);
      shaft.addColorStop(0, `rgba(90,230,220,${0.14 * pulse})`);
      shaft.addColorStop(0.5, `rgba(40,140,150,${0.05 * pulse})`);
      shaft.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shaft;
      ctx.beginPath();
      ctx.moveTo(vx - W * 0.08, vy - H * 0.42); ctx.lineTo(vx + W * 0.08, vy - H * 0.42);
      ctx.lineTo(vx + W * 0.36, H); ctx.lineTo(vx - W * 0.36, H); ctx.closePath(); ctx.fill();

      // red emergency portal halo
      const halo = ctx.createRadialGradient(vx, vy, 2, vx, vy, H * 0.52);
      halo.addColorStop(0, `rgba(255,80,95,${0.42 * f})`);
      halo.addColorStop(0.35, `rgba(255,40,65,${0.14 * f})`);
      halo.addColorStop(1, 'rgba(255,30,50,0)');
      ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
      ctx.restore();

      // armored exit archway at corridor vanishing point
      const dw = H * 0.13, dh = H * 0.25;
      const dx = vx - dw / 2, dy = vy - dh * 0.88;
      ctx.fillStyle = '#070a10'; ctx.fillRect(dx - 5, dy - 6, dw + 10, dh + 6);
      ctx.strokeStyle = `rgba(255,95,110,${0.75 * f})`; ctx.lineWidth = 2;
      ctx.strokeRect(dx, dy, dw, dh);
      // inner glowing energy membrane
      const pGrad = ctx.createLinearGradient(dx, dy, dx, dy + dh);
      pGrad.addColorStop(0, `rgba(255,120,130,${0.32 * f})`);
      pGrad.addColorStop(0.5, `rgba(79,224,208,${0.16 * pulse})`);
      pGrad.addColorStop(1, `rgba(255,60,80,${0.25 * f})`);
      ctx.fillStyle = pGrad; ctx.fillRect(dx + 3, dy + 3, dw - 6, dh - 6);
      // overhead red beacon bar
      ctx.fillStyle = `rgba(255,110,120,${0.95 * f})`;
      ctx.fillRect(dx + 6, dy - 4, dw - 12, 3);

      // wet concrete floor reflection of the glowing exit archway
      const refG = ctx.createLinearGradient(vx, vy + dh * 0.12, vx, H);
      refG.addColorStop(0, `rgba(255,80,95,${0.28 * f})`);
      refG.addColorStop(0.45, `rgba(79,224,208,${0.08 * pulse})`);
      refG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = refG;
      ctx.beginPath();
      ctx.moveTo(dx, vy + dh * 0.12); ctx.lineTo(dx + dw, vy + dh * 0.12);
      ctx.lineTo(vx + dw * 2.1, H); ctx.lineTo(vx - dw * 2.1, H); ctx.closePath(); ctx.fill();

      // distant backlit human silhouette standing off-center in the mist
      const sx = W * 0.56 + Math.sin(t * 0.35) * 4, sy = vy + dh * 0.18;
      const sc = H / 720;
      ctx.fillStyle = '#030508';
      // legs in wide athletic stance
      ctx.beginPath();
      ctx.moveTo(sx - 9 * sc, sy); ctx.lineTo(sx - 6 * sc, sy - 27 * sc); ctx.lineTo(sx - 1 * sc, sy - 27 * sc); ctx.lineTo(sx - 3 * sc, sy); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx + 9 * sc, sy); ctx.lineTo(sx + 6 * sc, sy - 27 * sc); ctx.lineTo(sx + 1 * sc, sy - 27 * sc); ctx.lineTo(sx + 3 * sc, sy); ctx.closePath(); ctx.fill();
      // broad-shouldered jacket torso & hanging arms
      ctx.beginPath();
      ctx.moveTo(sx - 9 * sc, sy - 25 * sc);
      ctx.lineTo(sx - 14 * sc, sy - 46 * sc);
      ctx.quadraticCurveTo(sx, sy - 54 * sc, sx + 14 * sc, sy - 46 * sc);
      ctx.lineTo(sx + 9 * sc, sy - 25 * sc);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(sx, sy - 57 * sc, 6.8 * sc, 0, Math.PI * 2); ctx.fill();
      // subtle rim light on shoulder & helmet visor glint
      ctx.strokeStyle = `rgba(255,110,120,${0.4 * f})`; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(sx + 4 * sc, sy - 63 * sc); ctx.quadraticCurveTo(sx + 13 * sc, sy - 51 * sc, sx + 13 * sc, sy - 28 * sc); ctx.stroke();
      ctx.fillStyle = `rgba(79,224,208,${0.65 + 0.35 * Math.sin(t * 2.4)})`;
      ctx.fillRect(sx - 4 * sc, sy - 58.5 * sc, 8 * sc, 1.8 * sc);

      // drifting volumetric dust motes & warm embers
      for (const p of parts) {
        p.x += p.vx * 0.016; p.y += p.vy * 0.016 * p.z;
        if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
        if (p.x < -0.02) p.x = 1.02; if (p.x > 1.02) p.x = -0.02;
        const alpha = (0.18 + 0.35 * p.z) * (0.7 + 0.3 * Math.sin(t * 3 + p.x * 20));
        ctx.fillStyle = p.warm ? `rgba(255,150,120,${alpha})` : `rgba(170,235,240,${alpha})`;
        ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.s * p.z, 0, Math.PI * 2); ctx.fill();
      }

      // atmospheric floor fog + cinema vignette
      const fog = ctx.createLinearGradient(0, H * 0.45, 0, H);
      fog.addColorStop(0, 'rgba(18,32,44,0)');
      fog.addColorStop(1, `rgba(14,26,36,${0.48 + Math.sin(t * 0.4) * 0.05})`);
      ctx.fillStyle = fog; ctx.fillRect(0, H * 0.45, W, H * 0.55);

      const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.35, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(2,4,8,0.62)');
      ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', fit); };
  }, [reduced]);
  return <canvas ref={ref} className="backdrop" aria-hidden="true" />;
}

export function continueTarget(save: ReturnType<typeof useSave>): string {
  const next = ALL_LEVELS.find((l) => isUnlocked(save, l.id) && !save.levels[l.id]?.cleared);
  return (next ?? ALL_LEVELS[ALL_LEVELS.length - 1]).id;
}

export function Menu({ nav, play, playDaily, playEndless }: { nav: (s: string) => void; play: (id: string) => void; playDaily?: () => void; playEndless?: () => void }) {
  const save = useSave();
  const rp = rankPoints(save); const r = rankInfo(rp);
  const allSkins = [...SKINS, ...SHOP_SKINS];
  const skin = allSkins.find((k) => k.id === save.character) ?? SKINS[0];
  const cont = continueTarget(save);
  const contFloor = floorNumber(cont);
  const contLvl = getLevel(cont);
  const contBiome = biomeForFloor(contFloor);
  const cleared = totalCleared(save);
  const started = cleared > 0;
  const totalStars = Object.values(save.levels).reduce((a, rec) => a + (rec.bestStars ?? 0), 0);
  const maxStars = ALL_LEVELS.length * 3;
  const pctDone = Math.round((cleared / ALL_LEVELS.length) * 100);
  const daily = dailyChallengeFor();
  const today = todayKey();
  const dailyDone = save.lastDailyDate === today;
  const missions = missionsForDate(today);
  const mProg = save.missions.date === today ? save.missions.progress : {};
  const mClaim = save.missions.date === today ? save.missions.claimed : {};

  const beamCol = getBeam(save.beam).rgb;
  const has3d = webglSupported();
  const streak = streakStatus(save);
  const adInfo = rewardedAdStatus(save);
  const contBoss = bossMeta(bossKindForFloor(contFloor));
  const [showAd, setShowAd] = useState(false);
  const [pgsMsg, setPgsMsg] = useState('');
  const [streakToast, setStreakToast] = useState('');
  const unlockedAch = Object.keys(save.achievements).length;

  return (
    <div className="menu dash">
      {has3d ? (
        <MenuScene3D skin={{ body: skin.body, accent: skin.accent }} sex={save.settings.avatar} beamCol={beamCol} reduced={save.settings.reducedFlash} />
      ) : (
        <Backdrop reduced={save.settings.reducedFlash} />
      )}
      <div className="menuScrim" aria-hidden="true" />
      <div className="dashShell">
        {/* Top Command Dashboard Bar */}
        <header className="dashTop">
          <div className="dashTitle">
            <h1 className="logo small"><span>PANIC</span><span>ROOM</span></h1>
            <span className="dashSub">COMMAND DASHBOARD</span>
          </div>
          <div className="dashTopRight">
            <TokenBar />
            <button type="button" className="homePillBtn" onClick={() => { audio.play('ui-click'); nav('home'); }}>🏠 HOME PAGE</button>
          </div>
        </header>

        {/* Live Telemetry KPI Strip */}
        <div className="dashKpis" aria-label="Player dashboard stats">
          <div className="dashKpi">
            <small>CAMPAIGN PROGRESS</small>
            <b>{cleared}/{ALL_LEVELS.length} <em>({pctDone}%)</em></b>
            <div className="meter"><i style={{ width: `${pctDone}%` }} /></div>
          </div>
          <div className="dashKpi">
            <small>STARS &amp; RANK</small>
            <b>★ {totalStars}/{maxStars} <em>· {r.name}</em></b>
            <div className="meter"><i style={{ width: `${r.next ? ((rp - r.floor) / (r.ceil - r.floor)) * 100 : 100}%` }} /></div>
          </div>
          <div className="dashKpi">
            <small>SURVIVAL &amp; STREAK</small>
            <b>∞ {save.endlessBestRooms} Rooms <em>{save.dailyStreak > 0 ? `· 🔥 ${save.dailyStreak}d` : '· Daily Ready'}</em></b>
            <span className="dashKpiSub">Best run: {fmtTime(save.stats.longestSurvival || null)} · {save.stats.totalDeaths} deaths</span>
          </div>
          <div className="dashKpi deploy" style={{ ['--bc' as any]: contBoss ? contBoss.color : contBiome.accent }}>
            <small>{contBoss ? `☠ BOSS FLOOR · FLOOR ${String(contFloor).padStart(2, '0')}` : `NEXT DEPLOYMENT · FLOOR ${String(contFloor).padStart(2, '0')}`}</small>
            <b>{contBoss ? contBoss.title : `${contBiome.short.toUpperCase()} · ${contLvl?.name ?? 'Bio-Lab'}`}</b>
            <span className="dashKpiSub">{contBoss ? 'Flip 2 Power Breakers · EMP Ready' : contLvl?.houses?.length ? `${contLvl.houses.length} Houses · Safe Lockers` : 'Multi-Wing Sector'} · Target {contLvl?.timeTarget ?? 68}s</span>
          </div>
        </div>

        {/* Main 2-Column Command Grid */}
        <div className="dashMain">
          <section className="hero dashLeft">
            <div className="playerCard">
              <div className="av big" style={{ background: AVATARS[save.avatar] }}>{save.nickname.slice(0, 1).toUpperCase()}</div>
              <div className="pc">
                <b>{save.nickname} <span className="coinPill">◈ {save.coins}</span></b>
                <span className="rank">{r.name} · {rp} RP{save.dailyStreak > 0 ? ` · 🔥 ${save.dailyStreak}d` : ''}</span>
                <div className="meter"><i style={{ width: `${r.next ? ((rp - r.floor) / (r.ceil - r.floor)) * 100 : 100}%` }} /></div>
                <small>{cleared}/{ALL_LEVELS.length} floors · ★ {totalStars} stars · ∞ {save.endlessBestRooms} endless</small>
              </div>
              <Runner body={skin.body} accent={skin.accent} size={56} />
            </div>

            <div className="missionsCard">
              <div className="mHead"><b>DAILY MISSIONS</b><small className="muted">Earn ◈ Coins for Armory</small></div>
              {missions.map((m) => {
                const cur = Math.min(m.target, mProg[m.id] ?? 0);
                const claimed = !!mClaim[m.id];
                const ready = cur >= m.target && !claimed;
                return (
                  <div key={m.id} className="mRow">
                    <div className="mInfo">
                      <span>{m.title}</span>
                      <small className="muted">{cur}/{m.target}</small>
                    </div>
                    {claimed ? (
                      <span className="mDone">✓ CLAIMED</span>
                    ) : ready ? (
                      <button type="button" className="dailyBtn" onClick={() => { if (claimMission(m.id) > 0) audio.play('ui-achieve'); }}>+{m.reward} ◈</button>
                    ) : (
                      <span className="mRew">+{m.reward} ◈</span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="streakCard">
              <div className="mHead">
                <b>🔥 7-DAY LOGIN STREAK {streak.totalStreak > 0 ? `(DAY ${streak.currentDay})` : ''}</b>
                {streak.canClaim ? (
                  <button
                    type="button"
                    className="dailyBtn"
                    onClick={() => {
                      const res = claimLoginStreak();
                      if (res.ok && res.reward) {
                        audio.play('streak-claim');
                        setStreakToast(`Day ${res.day}: ${res.reward.label}`);
                      }
                    }}
                  >
                    CLAIM DAY {streak.nextDay}
                  </button>
                ) : (
                  <span className="mDone">✓ CLAIMED TODAY</span>
                )}
              </div>
              <div className="streakDays" aria-label="7-day login rewards">
                {STREAK_REWARDS.map((d) => {
                  const done = streak.claimedToday ? d.day <= streak.currentDay : d.day < streak.nextDay;
                  const active = streak.canClaim && d.day === streak.nextDay;
                  return (
                    <div key={d.day} className={`sDay ${done ? 'done' : ''} ${active ? 'next' : ''} ${d.bonusSkin ? 'grand' : ''}`} title={d.label}>
                      <small>D{d.day}</small>
                      <b>{d.bonusSkin ? '★' : `+${d.tokens}⚡`}</b>
                    </div>
                  );
                })}
              </div>
              {streakToast && <small className="good">🎁 {streakToast}</small>}
              <div className="pgsStrip">
                <button
                  type="button"
                  className={`pgsBtn ${save.pgsLinked ? 'linked' : ''}`}
                  onClick={async () => {
                    audio.play('ui-click');
                    const r = await connectPlayGames();
                    setPgsMsg(r.label);
                  }}
                >
                  {save.pgsLinked ? `🎮 PLAY GAMES · ${unlockedAch}/${ACHIEVEMENTS.length} ACH` : '🎮 CONNECT PLAY GAMES'}
                </button>
                {adInfo.canWatch && (
                  <button type="button" className="adSupplyBtn" onClick={() => { audio.play('ui-click'); setShowAd(true); }}>
                    🎬 +{REWARDED_AD_TOKENS} ⚡ FREE
                  </button>
                )}
              </div>
              {pgsMsg && <small className="muted">{pgsMsg}</small>}
            </div>

            <div className="dashSectors">
              <div className="mHead"><b>SECTOR STATUS ({WORLDS.filter((w) => w.playable && isWorldUnlocked(save, w.id)).length}/{WORLDS.length} UNLOCKED)</b><button type="button" className="homeMiniBtn" onClick={() => nav('worlds')}>ALL WORLDS →</button></div>
              <div className="dashSectorPills">
                {WORLDS.slice(0, 6).map((w) => {
                  const done = w.levels.filter((l) => save.levels[l.id]?.cleared).length;
                  const open = w.playable && isWorldUnlocked(save, w.id);
                  return (
                    <button key={w.id} type="button" className={`dashSecChip ${open ? 'open' : 'lock'}`} style={{ ['--wc' as any]: w.palette.accent }} onClick={() => nav('levels')}>
                      <b>{w.name.replace(/^The /, '')}</b>
                      <small>{open ? `${done}/${w.levels.length}` : '🔒'}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <nav className="menuBtns dashNav" aria-label="main menu">
            <Btn kind="primary" sub={started ? `Floor ${String(contFloor).padStart(2, '0')} · ${contBiome.short} — ${contLvl?.name}` : `Floor 01 · ${contBiome.short} — ${contLvl?.name ?? 'Bio-Lab Compound'}`} onClick={() => play(cont)}>CONTINUE</Btn>
            <Btn kind="arcade" sub={dailyDone ? `Cleared · 🔥 ${save.dailyStreak}d` : `${daily.modifierName} · Free`} onClick={() => playDaily?.()}>🔥 DAILY CHALLENGE</Btn>
            <Btn kind="arcade" sub={`1 Life · Best ${save.endlessBestRooms} rooms`} onClick={() => playEndless?.()}>∞ ENDLESS</Btn>
            <Btn onClick={() => play(ALL_LEVELS[0].id)}>PLAY</Btn>
            <Btn onClick={() => nav('worlds')}>WORLDS</Btn>
            <Btn onClick={() => nav('levels')}>LEVEL SELECT</Btn>
            <Btn onClick={() => nav('ranks')}>RANKS</Btn>
            <Btn onClick={() => nav('ach')}>ACHIEVEMENTS</Btn>
            <Btn onClick={() => nav('char')}>CHARACTER &amp; ARMORY</Btn>
            <Btn onClick={() => nav('settings')}>SETTINGS</Btn>
            <Btn onClick={() => nav('about')}>ABOUT</Btn>
            <Btn kind="ghost" onClick={() => nav('home')}>🏠 HOME PAGE</Btn>
          </nav>
        </div>
      </div>
      {showAd && <RewardedAdModal onRewarded={() => setShowAd(false)} onClose={() => setShowAd(false)} />}
    </div>
  );
}

export function Worlds({ back, openWorld }: { back: () => void; openWorld: (id: string) => void }) {
  const save = useSave();
  return (
    <Screen title="WORLDS" onBack={back} wide>
      <div className="cards">
        {WORLDS.map((w, idx) => {
          const done = w.levels.filter((l) => save.levels[l.id]?.cleared).length;
          const stars = w.levels.reduce((a, l) => a + (save.levels[l.id]?.bestStars ?? 0), 0);
          const maxStars = w.levels.length * 3;
          const open = w.playable && isWorldUnlocked(save, w.id);
          const prev = idx > 0 ? WORLDS[idx - 1] : null;
          return (
            <article key={w.id} className={`card world ${open ? '' : 'locked'}`} style={{ ['--wc' as any]: w.palette.accent }}>
              <div className="swatch">{[w.palette.floor, w.palette.wall, w.palette.accent, w.palette.danger].map((c, i) => <i key={i} style={{ background: c }} />)}</div>
              <h3>{w.name}</h3>
              <p className="muted">{w.tagline}</p>
              {w.playable ? (
                <>
                  <p>{w.intro}</p>
                  <small className="muted">★ {stars}/{maxStars} · Reward: {w.reward}</small>
                  <div className="meter"><i style={{ width: `${(done / w.levels.length) * 100}%` }} /></div>
                  <Btn kind={open ? 'primary' : ''} onClick={() => openWorld(w.id)} sub={open ? `${done}/${w.levels.length} cleared` : `Clear 5 levels in ${prev?.name ?? 'previous world'}`}>
                    {open ? 'ENTER' : '🔒 VIEW LEVELS'}
                  </Btn>
                </>
              ) : (<p className="soon">🔒 COMING SOON — not built yet. Worlds unlock through progression once they ship.</p>)}
            </article>
          );
        })}
      </div>
    </Screen>
  );
}

export function Levels({ back, play, world }: { back: () => void; play: (id: string) => void; world?: string }) {
  const save = useSave();
  const playable = WORLDS.filter((w) => w.playable);
  const nextUp = ALL_LEVELS.find((l) => isUnlocked(save, l.id) && !save.levels[l.id]?.cleared);
  const [sel, setSel] = useState(world ?? nextUp?.world ?? playable[0].id);
  const selIdx = playable.findIndex((w) => w.id === sel);
  const prevWorld = selIdx > 0 ? playable[selIdx - 1] : null;
  return (
    <Screen title="LEVEL SELECT" onBack={back} wide>
      <div style={{ marginBottom: 10 }}><TokenBar /><small className="muted" style={{ display: 'block', marginTop: 4 }}>Each level run costs 1 ⚡ and gives you 6 respawns. Burn another token for 6 more.</small></div>
      <div className="worldChips" role="tablist" aria-label="World">
        {playable.map((w) => { const done = w.levels.filter((l) => save.levels[l.id]?.cleared).length; return (<button key={w.id} type="button" role="tab" aria-selected={w.id === sel} className={`chip ${w.id === sel ? 'on' : ''}`} style={{ ['--wc' as any]: w.palette.accent }} onClick={() => setSel(w.id)}>{w.name.replace(/^The /, '')} {done}/{w.levels.length}</button>); })}
      </div>
      {playable.filter((w) => w.id === sel).map((w) => {
        const wStars = w.levels.reduce((a, l) => a + (save.levels[l.id]?.bestStars ?? 0), 0);
        const wOpen = isWorldUnlocked(save, w.id);
        return (<section key={w.id}>
          <div className="worldHeadRow">
            <h3 className="worldHead" style={{ color: w.palette.accent }}>{w.name.toUpperCase()}</h3>
            <small className="muted">★ {wStars}/{w.levels.length * 3}{!wOpen && prevWorld ? ` · Clear 5 levels in ${prevWorld.name} to unlock` : ''}</small>
          </div>
          <div className="cards">
            {w.levels.map((l) => {
              const rec = save.levels[l.id]; const open = isUnlocked(save, l.id);
              return (
                <article key={l.id} className={`card level ${open ? '' : 'locked'} ${l.horror ? 'horror' : ''}`}>
                  <div className="lnum">F{String(floorNumber(l.id)).padStart(2, '0')} <small className="biomeTag">{biomeForFloor(floorNumber(l.id)).short}</small></div>
                  <h3>{l.name}</h3>
                  <div className="pips" aria-label={`difficulty ${l.difficulty} of 5`}>{Array.from({ length: 5 }, (_, i) => <i key={i} className={i < l.difficulty ? 'on' : ''} />)}</div>
                  <Stars n={rec?.bestStars ?? 0} />
                  <small className="muted">{rec?.cleared ? `Best ${fmtTime(rec.bestTime)} · ${rec.bestScore} pts · ${rec.fewestDeaths ?? 0} deaths` : open ? `Target ${l.timeTarget}s` : 'Clear the previous level to unlock'}</small>
                  <small className="tags">{l.horror ? <b className="hTag">☠ HORROR · </b> : null}{l.trapTypes.filter((t) => t !== 'HORROR').join(' · ')}</small>
                  <Btn kind={open ? 'primary' : ''} disabled={!open} onClick={() => play(l.id)}>{open ? (rec?.cleared ? 'REPLAY' : 'PLAY') : '🔒 LOCKED'}</Btn>
                </article>
              );
            })}
          </div>
        </section>);
      })}
    </Screen>
  );
}
