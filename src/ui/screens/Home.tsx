import { useEffect, useState } from 'react';
import { floorNumber, getLevel } from '../../game/levels';
import { bossKindForFloor, bossMeta } from '../../game/engine/sim';
import { biomeForFloor } from '../../game/render/gl/biomes';
import { webglSupported } from '../../game/render/gl/renderer3d';
import { SKINS } from '../../systems/achievements/achievements';
import { fetchLeaderboard, type LeaderboardEntry } from '../../systems/online/online';
import { getSave, updateSave, useSave } from '../../systems/save/save';
import { SHOP_SKINS, getBeam } from '../../systems/shop/shop';
import { audio } from '../../game/audio/audio';
import { Btn } from '../components/ui';
import { MenuScene3D } from '../components/MenuScene3D';
import { Backdrop, continueTarget } from './Menu';

/**
 * Pure Cinematic Game Title Screen — full-bleed live 3D WebGL2 horror corridor,
 * giant iconic title, instant PLAY / LOBBY / DAILY actions, zero website clutter.
 */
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
  const [topChamp, setTopChamp] = useState(null as LeaderboardEntry | null);
  const [installEvt, setInstallEvt] = useState(null as any);

  useEffect(() => {
    let alive = true;
    fetchLeaderboard('overall', 1).then((res) => {
      if (alive && res.ok && res.entries.length > 0) setTopChamp(res.entries[0]);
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
  const contBiome = biomeForFloor(contFloor);
  const contBoss = bossMeta(bossKindForFloor(contFloor));

  const openLobby = () => {
    audio.play('ui-click');
    if (!getSave().firstRunDone) updateSave((d) => { d.firstRunDone = true; });
    onDashboard();
  };

  const quickPlay = () => {
    audio.play('ui-click');
    if (!getSave().firstRunDone) updateSave((d) => { d.firstRunDone = true; });
    onPlayNow(contId);
  };

  return (
    <div className="titleScreen">
      {has3d ? (
        <MenuScene3D skin={{ body: skin.body, accent: skin.accent }} sex={save.settings.avatar} beamCol={beamCol} reduced={save.settings.reducedFlash} />
      ) : (
        <Backdrop reduced={save.settings.reducedFlash} />
      )}
      <div className="titleVignette" aria-hidden="true" />

      <div className="titleOverlay">
        {/* Minimal Game Corner Strip */}
        <header className="titleTop">
          <span className="titleTag">● 100 FLOORS · 12 BIOMES · 10 BOSSES</span>
          <div className="titleIcons">
            <button
              type="button"
              className="iconBtn"
              aria-label="Toggle sound"
              title={save.settings.mute ? 'Unmute' : 'Mute'}
              onClick={() => updateSave((d) => { d.settings.mute = !d.settings.mute; })}
            >
              {save.settings.mute ? '🔇' : '🔊'}
            </button>
            <button type="button" className="iconBtn" aria-label="Settings" title="Settings" onClick={() => { audio.play('ui-click'); onSettings(); }}>
              ⚙
            </button>
          </div>
        </header>

        {/* Center/Left Game Title Lockup — leaves 3D operative & glowing corridor breathing cleanly */}
        <main className="titleCenter">
          <h1 className="titleLogo">
            <span>PANIC</span> <span className="red">ROOM</span>
          </h1>
          <p className="titleLine">
            Search the houses. Hide in the lockers. Survive the Stalker.
          </p>

          <div className="titleActions">
            {isWelcome ? (
              <Btn kind="primary" onClick={onStart} sub="Choose operative & enter Floor 01">▶ START ADVENTURE</Btn>
            ) : (
              <Btn
                kind="primary"
                onClick={quickPlay}
                sub={contBoss ? `☠ BOSS FLOOR ${String(contFloor).padStart(2, '0')} · ${contBoss.title}` : `Floor ${String(contFloor).padStart(2, '0')} · ${contBiome.short} — ${contLvl?.name ?? 'Bio-Lab'}`}
              >
                ▶ PLAY NOW
              </Btn>
            )}
            <div className="titleSubBtns">
              <Btn onClick={openLobby}>🎮 GAME LOBBY</Btn>
              <Btn kind="arcade" onClick={() => { audio.play('ui-click'); if (!getSave().firstRunDone) updateSave((d) => { d.firstRunDone = true; }); onPlayDaily(); }}>🔥 DAILY</Btn>
            </div>
            {installEvt && (
              <Btn
                kind="ghost"
                onClick={async () => { try { installEvt.prompt(); await installEvt.userChoice; setInstallEvt(null); } catch { /* ignore */ } }}
              >
                ⬇ INSTALL APP
              </Btn>
            )}
          </div>
        </main>

        {/* Quiet Game Title Footer */}
        <footer className="titleFoot">
          {topChamp ? (
            <button type="button" className="champPill" onClick={() => { audio.play('ui-click'); onLeaderboard(); }}>
              🏆 #1 {topChamp.nickname} · {topChamp.score} RP
            </button>
          ) : (
            <button type="button" className="champPill" onClick={() => { audio.play('ui-click'); onLeaderboard(); }}>
              🏆 GLOBAL RANKS
            </button>
          )}
          <div className="titleLegal">
            <button type="button" onClick={onAbout}>Credits</button>
            <button type="button" onClick={onPrivacy}>Privacy</button>
            <button type="button" onClick={onTerms}>Terms</button>
          </div>
        </footer>
      </div>
    </div>
  );
}
