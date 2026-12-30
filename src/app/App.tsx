import { useEffect, useRef, useState } from 'react';
import { audio } from '../game/audio/audio';
import { input } from '../game/input/input';
import { useSave } from '../systems/save/save';
import { GameView } from '../ui/hud/GameView';
import { Setup, Splash } from '../ui/screens/Boot';
import { HomePage } from '../ui/screens/Home';
import { Levels, Menu, Worlds, continueTarget } from '../ui/screens/Menu';
import { About, Achievements, Character, ErrorScreen, Legal, Ranks } from '../ui/screens/Meta';
import { SettingsView } from '../ui/screens/Settings';
import type { PlayMode } from '../game/modes/modes';

const isPortraitPhone = () =>
  typeof window !== 'undefined' &&
  ('ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0) &&
  window.innerWidth < 560 &&
  window.innerHeight > window.innerWidth * 1.15;

export function App() {
  const save = useSave();
  const [scr, setScr] = useState(() => (typeof location !== 'undefined' && (location.search.includes('home') || location.hash === '#home') ? 'home' : 'splash'));
  const scrRef = useRef(scr);
  scrRef.current = scr;
  const stack = useRef([] as string[]);
  const [levelId, setLevelId] = useState('w1-l1');
  const [playMode, setPlayMode] = useState('campaign' as PlayMode);
  const [worldSel, setWorldSel] = useState(undefined as string | undefined);
  const [unlocked, setUnlocked] = useState(false);
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' && navigator.onLine === false);
  const [offlineSeen, setOfflineSeen] = useState(false);
  const [toast, setToast] = useState('');
  const [portraitWarn, setPortraitWarn] = useState(isPortraitPhone);
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const backTapAt = useRef(0);

  const go = (s: string) => {
    stack.current.push(scrRef.current);
    setScr(s);
    try { window.history.pushState({ scr: s }, ''); } catch { /* ignore */ }
  };
  const back = () => setScr(stack.current.pop() ?? 'menu');
  const root = (s: string) => { stack.current = []; setScr(s); };
  const play = (id: string, mode: PlayMode = 'campaign') => {
    setLevelId(id);
    setPlayMode(mode);
    stack.current = [mode === 'campaign' ? 'levels' : 'menu'];
    setScr('game');
    try { window.history.pushState({ scr: 'game', id, mode }, ''); } catch { /* ignore */ }
  };

  // Native Android hardware Back button (Capacitor App plugin) + mobile browser popstate fallback
  useEffect(() => {
    let toastTimer = 0;
    const showToast = (msg: string) => {
      setToast(msg);
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => setToast(''), 2000);
    };
    const handleHardwareBack = () => {
      const cur = scrRef.current;
      if (cur === 'game') {
        window.dispatchEvent(new CustomEvent('panic:back'));
        return;
      }
      if (cur === 'splash') return;
      if (stack.current.length > 0) {
        audio.play('ui-back');
        setScr(stack.current.pop() ?? 'menu');
        return;
      }
      if (cur !== 'menu' && cur !== 'welcome') {
        audio.play('ui-back');
        setScr('menu');
        return;
      }
      // Double-tap Back on main menu to exit Android app cleanly
      const now = Date.now();
      const capApp = (window as any).Capacitor?.Plugins?.App;
      if (now - backTapAt.current < 1800) {
        capApp?.exitApp?.();
      } else {
        backTapAt.current = now;
        if (capApp) showToast('Press Back again to exit');
      }
    };

    let capHandle: any = null;
    try {
      const capApp = (window as any).Capacitor?.Plugins?.App;
      if (capApp?.addListener) {
        capHandle = capApp.addListener('backButton', () => handleHardwareBack());
      }
    } catch { /* running on web */ }

    const onPop = () => {
      if (scrRef.current === 'game') {
        // Re-push guard entry so browser Back pauses instead of leaving the page
        try { window.history.pushState({ scr: 'game' }, ''); } catch { /* ignore */ }
        window.dispatchEvent(new CustomEvent('panic:back'));
      } else if (stack.current.length > 0) {
        audio.play('ui-back');
        setScr(stack.current.pop() ?? 'menu');
      }
    };
    window.addEventListener('popstate', onPop);

    const onOrient = () => {
      const p = isPortraitPhone();
      setPortraitWarn(p);
      if (!p) setPortraitDismissed(false);
    };
    window.addEventListener('resize', onOrient);
    window.addEventListener('orientationchange', onOrient);

    return () => {
      clearTimeout(toastTimer);
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('resize', onOrient);
      window.removeEventListener('orientationchange', onOrient);
      capHandle?.remove?.();
    };
  }, []);

  // global settings -> DOM / audio / input
  useEffect(() => {
    const s = save.settings; const r = document.documentElement;
    r.style.setProperty('--ts', String(s.textSize));
    r.classList.toggle('noflash', s.reducedFlash);
    r.classList.toggle('cb', s.colorblind);
    audio.configure(s); input.joySens = s.joySens; input.moveMode = s.moveMode;
  }, [save.settings]);

  // browsers need a user gesture before audio can start
  useEffect(() => {
    const u = () => { audio.unlock(); setUnlocked(true); };
    addEventListener('pointerdown', u, { once: true }); addEventListener('keydown', u, { once: true });
    const on = () => setOffline(false), off = () => { setOffline(true); setOfflineSeen(false); };
    addEventListener('online', on); addEventListener('offline', off);
    // background / foreground handling
    const vis = () => (document.hidden ? audio.suspend() : scr !== 'game' && audio.resume());
    document.addEventListener('visibilitychange', vis);
    return () => { removeEventListener('pointerdown', u); removeEventListener('keydown', u); removeEventListener('online', on); removeEventListener('offline', off); document.removeEventListener('visibilitychange', vis); };
  }, [scr]);

  // menu music bed (game screen manages its own)
  useEffect(() => {
    if (!unlocked) return;
    if (scr === 'game') return;
    audio.startBed('menu');
    return () => {};
  }, [scr === 'game', unlocked]);

  let view: any;
  switch (scr) {
    case 'splash': view = <Splash onDone={() => root(save.firstRunDone ? 'menu' : 'welcome')} />; break;
    case 'welcome':
      view = (
        <HomePage
          isWelcome
          onStart={() => go('setup')}
          onDashboard={() => root('menu')}
          onPlayNow={(id: string) => play(id, 'campaign')}
          onPlayDaily={() => play('w1-l1', 'daily')}
          onLeaderboard={() => go('ranks')}
          onSettings={() => go('settings')}
          onAbout={() => go('about')}
          onPrivacy={() => go('privacy')}
          onTerms={() => go('terms')}
        />
      );
      break;
    case 'home':
      view = (
        <HomePage
          onStart={() => go('setup')}
          onDashboard={() => root('menu')}
          onPlayNow={(id: string) => play(id, 'campaign')}
          onPlayDaily={() => play('w1-l1', 'daily')}
          onLeaderboard={() => go('ranks')}
          onSettings={() => go('settings')}
          onAbout={() => go('about')}
          onPrivacy={() => go('privacy')}
          onTerms={() => go('terms')}
        />
      );
      break;
    case 'setup': view = <Setup onDone={() => root('menu')} />; break;
    case 'menu': view = <Menu nav={(s: string) => { if (s === 'levels') setWorldSel(undefined); go(s); }} play={(id: string) => play(id, 'campaign')} playDaily={() => play('w1-l1', 'daily')} playEndless={() => play('w1-l1', 'endless')} />; break;
    case 'worlds': view = <Worlds back={back} openWorld={(id: string) => { setWorldSel(id); go('levels'); }} />; break;
    case 'levels': view = <Levels back={back} play={(id: string) => play(id, 'campaign')} world={worldSel} />; break;
    case 'ranks': view = <Ranks back={back} />; break;
    case 'ach': view = <Achievements back={back} />; break;
    case 'char': view = <Character back={back} />; break;
    case 'settings': view = <SettingsView back={back} />; break;
    case 'about': view = <About back={back} />; break;
    case 'privacy': view = <Legal kind="privacy" back={back} />; break;
    case 'terms': view = <Legal kind="terms" back={back} />; break;
    case 'game': view = <GameView key={`${playMode}:${levelId}`} levelId={levelId} playMode={playMode} onExit={() => root(playMode === 'campaign' ? 'levels' : 'menu')} onLevel={(id: string) => { setLevelId(id); }} />; break;
    default: view = <ErrorScreen message="Unknown screen" onRetry={() => root('menu')} />;
  }
  void continueTarget;
  return (
    <div className="app">
      {offline && !offlineSeen && scr !== 'game' ? <ErrorScreen offline message="" onRetry={() => setOfflineSeen(true)} /> : view}
      {portraitWarn && !portraitDismissed && scr === 'game' && (
        <div className="rotateHint" role="dialog" aria-label="Rotate device">
          <div className="panel stack center">
            <div className="rotateIcon" aria-hidden="true">📱↻</div>
            <h3>ROTATE FOR LANDSCAPE</h3>
            <p className="muted">PANIC ROOM plays best in landscape mode for full 3D vision and dual-thumb controls.</p>
            <button type="button" className="btn ghost" onClick={() => setPortraitDismissed(true)}>CONTINUE ANYWAY</button>
          </div>
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
