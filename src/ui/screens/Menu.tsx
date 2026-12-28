import { useEffect, useRef, useState } from 'react';
import { WORLDS, ALL_LEVELS, getLevel } from '../../game/levels';
import { isUnlocked, isWorldUnlocked, rankInfo, rankPoints, totalCleared } from '../../systems/rankings/rankings';
import { useSave } from '../../systems/save/save';
import { SKINS } from '../../systems/achievements/achievements';
import { Btn, Runner, Screen, Stars, TokenBar, fmtTime } from '../components/ui';
import { AVATARS } from './Boot';

/** Animated atmospheric backdrop: fog, particles, flickering light, a far door and a lurking figure. */
export function Backdrop({ reduced }: { reduced: boolean }) {
  const ref = useRef(null as HTMLCanvasElement | null);
  useEffect(() => {
    const cv = ref.current!; const ctx = cv.getContext('2d')!; let raf = 0; let W = 0, H = 0;
    const parts = Array.from({ length: 50 }, () => ({ x: Math.random(), y: Math.random(), s: 0.4 + Math.random() * 1.4, v: 0.01 + Math.random() * 0.03 }));
    const fit = () => { const d = Math.min(devicePixelRatio || 1, 1.5); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    fit(); addEventListener('resize', fit);
    const loop = (ms: number) => {
      const t = ms / 1000; raf = requestAnimationFrame(loop);
      ctx.fillStyle = '#05070b'; ctx.fillRect(0, 0, W, H);
      // corridor floor perspective lines
      const vx = W * 0.72, vy = H * 0.5;
      ctx.strokeStyle = 'rgba(79,224,208,0.07)'; ctx.lineWidth = 1;
      for (let i = -8; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(vx + i * W * 0.2, H); ctx.stroke(); }
      for (let i = 1; i < 8; i++) { const y = vy + (H - vy) * Math.pow(i / 8, 2); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      // flickering light + distant door
      const f = reduced ? 0.8 : (Math.sin(t * 23) * Math.sin(t * 7.3) > 0.82 ? 0.25 : 0.85 + Math.sin(t * 2) * 0.1);
      const g = ctx.createRadialGradient(vx, vy, 0, vx, vy, H * 0.7); g.addColorStop(0, `rgba(255,70,80,${0.28 * f})`); g.addColorStop(1, 'rgba(255,70,80,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const dw = H * 0.12, dh = H * 0.22; ctx.fillStyle = '#0b0f15'; ctx.fillRect(vx - dw / 2, vy - dh, dw, dh);
      ctx.fillStyle = `rgba(255,90,100,${0.7 * f})`; ctx.fillRect(vx - dw / 2 + 4, vy - dh + 4, dw - 8, 3);
      ctx.fillStyle = `rgba(255,200,200,${0.15 * f})`; ctx.fillRect(vx - 2, vy - dh + 10, 4, dh - 10);
      // lurking figure
      const fx = W * 0.58 + Math.sin(t * 0.4) * 6, fy = vy + 6;
      ctx.fillStyle = '#020305'; ctx.beginPath(); ctx.ellipse(fx, fy - 20, 9, 20, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(fx, fy - 46, 8, 0, 7); ctx.fill();
      ctx.fillStyle = `rgba(79,224,208,${0.5 + 0.5 * Math.sin(t * 3)})`; ctx.fillRect(fx - 5, fy - 48, 3, 3); ctx.fillRect(fx + 2, fy - 48, 3, 3);
      // particles
      for (const p of parts) { p.y -= p.v * 0.016; if (p.y < 0) { p.y = 1; p.x = Math.random(); } ctx.fillStyle = 'rgba(180,220,230,0.35)'; ctx.fillRect(p.x * W, p.y * H, p.s, p.s); }
      // fog
      const fog = ctx.createLinearGradient(0, H * 0.4, 0, H); fog.addColorStop(0, 'rgba(120,150,170,0)'); fog.addColorStop(1, `rgba(120,150,170,${0.13 + Math.sin(t * 0.5) * 0.03})`);
      ctx.fillStyle = fog; ctx.fillRect(0, H * 0.4, W, H * 0.6);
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

export function Menu({ nav, play }: { nav: (s: string) => void; play: (id: string) => void }) {
  const save = useSave();
  const rp = rankPoints(save); const r = rankInfo(rp);
  const skin = SKINS.find((k) => k.id === save.character) ?? SKINS[0];
  const cont = continueTarget(save);
  const started = totalCleared(save) > 0;
  return (
    <div className="menu">
      <Backdrop reduced={save.settings.reducedFlash} />
      <div className="menuGrid">
        <section className="hero">
          <h1 className="logo small"><span>PANIC</span><span>ROOM</span></h1>
          <div className="playerCard">
            <div className="av big" style={{ background: AVATARS[save.avatar] }}>{save.nickname.slice(0, 1).toUpperCase()}</div>
            <div className="pc">
              <b>{save.nickname}</b>
              <span className="rank">{r.name} · {rp} RP</span>
              <div className="meter"><i style={{ width: `${r.next ? ((rp - r.floor) / (r.ceil - r.floor)) * 100 : 100}%` }} /></div>
              <small>{totalCleared(save)}/{ALL_LEVELS.length} levels · best run {fmtTime(save.stats.longestSurvival || null)} · {skin.name}</small>
            </div>
            <Runner body={skin.body} accent={skin.accent} size={56} />
          </div>
          <div style={{ marginTop: 10 }}><TokenBar /></div>
        </section>
        <nav className="menuBtns" aria-label="main menu">
          <Btn kind="primary" sub={started ? getLevel(cont)?.name : 'Begin'} onClick={() => play(cont)}>CONTINUE</Btn>
          <Btn onClick={() => play(ALL_LEVELS[0].id)}>PLAY</Btn>
          <Btn onClick={() => nav('worlds')}>WORLDS</Btn>
          <Btn onClick={() => nav('levels')}>LEVEL SELECT</Btn>
          <Btn onClick={() => nav('ranks')}>RANKS</Btn>
          <Btn onClick={() => nav('ach')}>ACHIEVEMENTS</Btn>
          <Btn onClick={() => nav('char')}>CHARACTER</Btn>
          <Btn onClick={() => nav('settings')}>SETTINGS</Btn>
          <Btn onClick={() => nav('about')}>ABOUT</Btn>
        </nav>
      </div>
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
                  <div className="lnum">{l.index}</div>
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
