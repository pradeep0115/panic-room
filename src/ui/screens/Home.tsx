import { useEffect, useState } from 'react';
import { ALL_LEVELS, floorNumber, getLevel } from '../../game/levels';
import { BIOMES } from '../../game/render/gl/biomes';
import { webglSupported } from '../../game/render/gl/renderer3d';
import { SKINS } from '../../systems/achievements/achievements';
import { fetchLeaderboard, type LeaderboardEntry } from '../../systems/online/online';
import { rankInfo, rankPoints, totalCleared } from '../../systems/rankings/rankings';
import { getSave, updateSave, useSave } from '../../systems/save/save';
import { SHOP_SKINS, getBeam } from '../../systems/shop/shop';
import { audio } from '../../game/audio/audio';
import { Btn } from '../components/ui';
import { MenuScene3D } from '../components/MenuScene3D';
import { AVATARS } from './Boot';
import { Backdrop, continueTarget } from './Menu';

const BIOME_LIST = Object.values(BIOMES);

const FEATURES = [
  {
    icon: '🏚',
    tag: 'EXPLORATION',
    title: 'Massive 6-House Horror Districts',
    desc: 'Every sector is a sprawling 58×40 multi-building compound with wall-occluded fog of war. Physically search every house to uncover the real exit.',
  },
  {
    icon: '◆',
    tag: 'SURVIVAL',
    title: 'Armored Safe Hiding Lockers',
    desc: 'Hunted by the Cyber-Stalker? Dive into any emerald Safe Locker (E / HIDE) and peek through steel vent slats while it prowls inches away.',
  },
  {
    icon: '⚠',
    tag: 'HORROR TRAPS',
    title: 'Hidden Backward Warp Traps',
    desc: 'Invisible cursed rifts hide beneath ordinary floor tiles — step on one and reality tears open, yanking you back into the dark and alerting the Stalker.',
  },
  {
    icon: '⚡',
    tag: 'COMBAT TECH',
    title: 'Tactical Dash & EMP Pulse',
    desc: 'Chain razor-thin trap near-misses into 2× Overdrive speed, or discharge an EMP Pulse (F) to stun the Stalker for 4 seconds and jam lasers.',
  },
  {
    icon: '🌑',
    tag: 'DYNAMIC CHAOS',
    title: 'Blood Moon & Live Anomalies',
    desc: 'Survive real-time facility mutations: Blood Moon Hunt (3× combo score), Power Blackouts, Low-Gravity surges, Phantom Swarms, and lightning storms.',
  },
  {
    icon: '★',
    tag: 'COMPETITIVE',
    title: 'Global Leaderboards & Cloud Sync',
    desc: 'Climb global D1 leaderboards across 100 Campaign Floors, Daily Gauntlets, and Endless Survival — with anonymous 8-character Cloud Save codes.',
  },
];

export function HomePage({
  isWelcome = false,
  onStart,
  onDashboard,
  onPlayNow,
  onPlayDaily,
  onLeaderboard,
  onSettings,
  onAbout,
  onPrivacy,
  onTerms,
}: {
  isWelcome?: boolean;
  onStart: () => void;
  onDashboard: () => void;
  onPlayNow: (id: string) => void;
  onPlayDaily: () => void;
  onLeaderboard: () => void;
  onSettings: () => void;
  onAbout: () => void;
  onPrivacy: () => void;
  onTerms: () => void;
}) {
  const save = useSave();
  const [leaders, setLeaders] = useState([] as LeaderboardEntry[]);
  const [lbState, setLbState] = useState('loading' as 'loading' | 'live' | 'offline');
  const [installEvt, setInstallEvt] = useState(null as any);

  useEffect(() => {
    let alive = true;
    fetchLeaderboard('overall', 5).then((res) => {
      if (!alive) return;
      if (res.ok && res.entries.length > 0) {
        setLeaders(res.entries);
        setLbState('live');
      } else {
        setLbState('offline');
      }
    });
    const onInstall = (e: Event) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener('beforeinstallprompt', onInstall);
    return () => { alive = false; window.removeEventListener('beforeinstallprompt', onInstall); };
  }, []);

  const allSkins = [...SKINS, ...SHOP_SKINS];
  const skin = allSkins.find((k) => k.id === save.character) ?? SKINS[0];
  const beamCol = getBeam(save.beam).rgb;
  const has3d = webglSupported();
  const contId = continueTarget(save);
  const contFloor = floorNumber(contId);
  const contLvl = getLevel(contId);
  const cleared = totalCleared(save);
  const totalStars = Object.values(save.levels).reduce((a, r) => a + (r.bestStars ?? 0), 0);
  const rp = rankPoints(save);
  const rank = rankInfo(rp);

  const openDashboardDirect = () => {
    audio.play('ui-click');
    if (!getSave().firstRunDone) {
      updateSave((d) => { d.firstRunDone = true; });
    }
    onDashboard();
  };

  const quickPlay = () => {
    audio.play('ui-click');
    if (!getSave().firstRunDone) {
      updateSave((d) => { d.firstRunDone = true; });
    }
    onPlayNow(contId);
  };

  const scrollToId = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="homeWrap">
      {has3d ? (
        <MenuScene3D skin={{ body: skin.body, accent: skin.accent }} sex={save.settings.avatar} beamCol={beamCol} reduced={save.settings.reducedFlash} />
      ) : (
        <Backdrop reduced={save.settings.reducedFlash} />
      )}
      <div className="homeScrim" aria-hidden="true" />

      <div className="homeScroll">
        {/* Sticky Navigation Portal Bar */}
        <header className="homeNav">
          <div className="homeBrand">
            <span className="homeDot" aria-hidden="true" />
            <b>PANIC <em>ROOM</em></b>
            <small>100 FLOORS · 3D HORROR</small>
          </div>
          <div className="homeLinks">
            <button type="button" onClick={() => scrollToId('sec-features')}>FEATURES</button>
            <button type="button" onClick={() => scrollToId('sec-biomes')}>12 BIOMES</button>
            <button type="button" onClick={() => scrollToId('sec-ranks')}>LEADERBOARD</button>
            <button type="button" onClick={() => scrollToId('sec-controls')}>CONTROLS</button>
          </div>
          <div className="homeNavCta">
            <button type="button" className="homePillBtn" onClick={openDashboardDirect}>📊 DASHBOARD</button>
            <button type="button" className="homePillBtn primary" onClick={isWelcome ? onStart : quickPlay}>
              {isWelcome ? '▶ START' : `▶ PLAY F${String(contFloor).padStart(2, '0')}`}
            </button>
          </div>
        </header>

        {/* Cinematic Hero Banner */}
        <section className="homeHero">
          <div className="homeBadgeRow">
            <span className="homeLiveBadge">● WEBGL2 4K PBR ENGINE</span>
            <span className="homeLiveBadge">100 HUMAN-VERIFIED FLOORS</span>
            <span className="homeLiveBadge">ANDROID &amp; WEB PWA</span>
          </div>
          <h1 className="homeTitle">
            <span>PANIC</span> <span className="red">ROOM</span>
          </h1>
          <p className="homeSubtitle">
            Search sprawling <strong>6-house horror districts</strong> across <strong>12 real-world biomes</strong>, hide inside armored <strong>Safe Lockers</strong> when the Cyber-Stalker hunts you, survive invisible <strong>backward warp traps</strong>, and conquer all <strong>100 floors</strong>.
          </p>

          <div className="homeHeroActions">
            {isWelcome ? (
              <>
                <Btn kind="primary" onClick={onStart} sub="Create operative & enter">START ADVENTURE</Btn>
                <Btn onClick={openDashboardDirect} sub="Stats, Missions & 100 Floors">📊 OPEN DASHBOARD</Btn>
                <Btn kind="arcade" onClick={quickPlay} sub="Jump straight into Floor 01">▶ INSTANT PLAY</Btn>
              </>
            ) : (
              <>
                <Btn kind="primary" onClick={quickPlay} sub={`Floor ${String(contFloor).padStart(2, '0')} · ${contLvl?.name ?? 'Bio-Lab Compound'}`}>▶ PLAY NOW</Btn>
                <Btn onClick={openDashboardDirect} sub={`${cleared}/${ALL_LEVELS.length} Floors · ★ ${totalStars}/300 · ${rank.name}`}>📊 PLAYER DASHBOARD</Btn>
                <Btn kind="arcade" onClick={onPlayDaily} sub="Free Daily Gauntlet · Global Board">🔥 DAILY CHALLENGE</Btn>
              </>
            )}
            {installEvt && (
              <Btn kind="ghost" onClick={async () => { try { installEvt.prompt(); await installEvt.userChoice; setInstallEvt(null); } catch { /* ignore */ } }} sub="Install Offline App">
                ⬇ INSTALL APP
              </Btn>
            )}
          </div>

          <div className="homeKpiStrip" aria-label="Game highlights">
            <div className="homeKpi"><b>100</b><span>VALIDATED FLOORS</span></div>
            <div className="homeKpi"><b>12</b><span>HORROR BIOMES</span></div>
            <div className="homeKpi"><b>6+</b><span>HOUSES PER DISTRICT</span></div>
            <div className="homeKpi"><b>{cleared > 0 ? `${cleared}/100` : '60 FPS'}</b><span>{cleared > 0 ? 'YOUR PROGRESS' : 'WEBGL2 HDR BLOOM'}</span></div>
            <div className="homeKpi"><b>0</b><span>ACCOUNTS REQUIRED</span></div>
          </div>
        </section>

        {/* Core Feature Showcase Grid */}
        <section id="sec-features" className="homeSection">
          <div className="homeSecHead">
            <small>WHY PLAYERS GET HOOKED</small>
            <h2>BUILT FOR PURE HORROR-THRILLER SURVIVAL</h2>
          </div>
          <div className="homeFeatureGrid">
            {FEATURES.map((f) => (
              <article key={f.title} className="homeFeatCard">
                <div className="homeFeatTop">
                  <span className="homeFeatIcon" aria-hidden="true">{f.icon}</span>
                  <small>{f.tag}</small>
                </div>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 12 Real-World Biomes Showcase */}
        <section id="sec-biomes" className="homeSection">
          <div className="homeSecHead">
            <small>EVERY FLOOR FEELS LIKE A DIFFERENT NIGHTMARE</small>
            <h2>12 CURATED REAL-WORLD HORROR BIOMES</h2>
          </div>
          <div className="homeBiomeGrid">
            {BIOME_LIST.map((b, i) => (
              <div key={b.id} className="homeBiomeCard" style={{ ['--bc' as any]: b.accent }}>
                <div className="homeBiomeSwatch">
                  <i style={{ background: b.floorA }} />
                  <i style={{ background: b.wall }} />
                  <i style={{ background: b.accent }} />
                  <i style={{ background: b.fog }} />
                </div>
                <div className="homeBiomeMeta">
                  <span className="homeBiomeNum">F{String(i + 1).padStart(2, '0')}</span>
                  <span className="homeBiomeEnv">{b.rain ? '🌧 RAINY OUTDOOR' : b.outdoor ? '🌕 OPEN SKY' : '🏚 INDOOR'}</span>
                </div>
                <h4>{b.name}</h4>
              </div>
            ))}
          </div>
        </section>

        {/* Live Global Leaderboard Preview + Player Status */}
        <section id="sec-ranks" className="homeSection">
          <div className="homeTwoCol">
            <div className="panel homeBoardCard">
              <div className="homeCardHead">
                <div>
                  <small>CLOUDFLARE D1 · LIVE GLOBAL TELEMETRY</small>
                  <h3>TOP SURVIVORS WORLDWIDE</h3>
                </div>
                <button type="button" className="homeMiniBtn" onClick={onLeaderboard}>FULL RANKS →</button>
              </div>
              {lbState === 'live' && leaders.length > 0 ? (
                <table className="tbl">
                  <thead>
                    <tr><th>#</th><th>OPERATIVE</th><th>SCORE</th><th>FLOORS</th><th>STARS</th></tr>
                  </thead>
                  <tbody>
                    {leaders.map((e: LeaderboardEntry) => (
                      <tr key={`${e.rank}-${e.guestId}`} className={e.guestId === save.guestId ? 'meRow' : ''}>
                        <td><b>#{e.rank}</b></td>
                        <td><span className="miniAv" style={{ background: AVATARS[e.avatar % AVATARS.length] }}>{e.nickname.slice(0, 1).toUpperCase()}</span>{e.nickname}</td>
                        <td><b>{e.score}</b></td>
                        <td>{e.rooms}</td>
                        <td>★ {e.stars}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="homeOfflineLb">
                  <p className="muted">
                    {lbState === 'loading'
                      ? 'Syncing live global rankings…'
                      : 'Global rankings sync automatically when online. Your local records, stars, and replays always save offline on this device.'}
                  </p>
                  <div className="homeSelfSnap">
                    <span>YOUR RANK: <b>{rank.name}</b> ({rp} RP)</span>
                    <span>CLEARED: <b>{cleared}/100</b></span>
                    <span>STARS: <b>★ {totalStars}/300</b></span>
                  </div>
                </div>
              )}
            </div>

            <div id="sec-controls" className="panel homeCtrlCard">
              <small>DESKTOP · MOBILE TOUCH · BLUETOOTH GAMEPAD</small>
              <h3>TACTICAL CONTROLS</h3>
              <div className="homeCtrlList">
                <div><b>WASD / Arrows / Left Stick</b><span>Move &amp; explore houses</span></div>
                <div><b>Space / JUMP / A</b><span>Leap gaps, blades &amp; lasers</span></div>
                <div><b>E / Enter / HIDE / X</b><span>Enter Safe Locker or pull Alarm Lever</span></div>
                <div><b>Shift / DASH / RB</b><span>Tactical burst + near-miss combos</span></div>
                <div><b>F / EMP / LB</b><span>Stun Stalker (4s) &amp; jam cameras/lasers</span></div>
                <div><b>C / M</b><span>Switch 5 Cameras (3rd/1st/Iso) &amp; Tactical Map</span></div>
              </div>
              <div className="homeCtrlBtns">
                <Btn kind="primary" onClick={openDashboardDirect}>OPEN COMMAND DASHBOARD</Btn>
                <Btn kind="ghost" onClick={onSettings}>SETTINGS</Btn>
              </div>
            </div>
          </div>
        </section>

        {/* Official Play Store & Web Portal Footer */}
        <footer className="homeFooter">
          <div className="homeFootLeft">
            <b>PANIC ROOM</b>
            <span className="muted">100-Floor 3D Horror Survival · Built with WebGL2 PBR &amp; Cloudflare Workers</span>
          </div>
          <div className="homeFootLinks">
            <button type="button" onClick={onAbout}>ABOUT &amp; CREDITS</button>
            <button type="button" onClick={onSettings}>SETTINGS</button>
            <button type="button" onClick={onPrivacy}>PRIVACY POLICY</button>
            <button type="button" onClick={onTerms}>TERMS OF SERVICE</button>
          </div>
        </footer>
      </div>
    </div>
  );
}
