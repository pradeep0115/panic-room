import { Component, useState } from 'react';
import { ALL_LEVELS, WORLDS } from '../../game/levels';
import { RANKS, rankInfo, rankPoints, totalCleared, totalScore } from '../../systems/rankings/rankings';
import { ACHIEVEMENTS, SKINS } from '../../systems/achievements/achievements';
import { resetSave, updateSave, useSave } from '../../systems/save/save';
import { LEGAL_BANNER, PRIVACY, TERMS, type Section } from '../../config/legal';
import { Btn, ConfirmModal, Runner, Screen, Stars, fmtTime } from '../components/ui';
import { ProfileForm } from './Boot';

export function Ranks({ back }: { back: () => void }) {
  const save = useSave(); const rp = rankPoints(save); const r = rankInfo(rp);
  const [wf, setWf] = useState('facility');
  const rows = wf === 'cleared'
    ? ALL_LEVELS.filter((l) => save.levels[l.id]?.cleared)
    : ALL_LEVELS.filter((l) => l.world === wf);
  const totalStars = ALL_LEVELS.reduce((a, l) => a + (save.levels[l.id]?.bestStars ?? 0), 0);
  return (
    <Screen title="RANKS" onBack={back} wide>
      <p className="notice">LOCAL RECORDS ONLY — stored on this device. These are not verified global rankings. Online leaderboards are a planned future feature.</p>
      <div className="split">
        <div className="panel">
          <h3>{r.name}</h3>
          <p className="muted">{rp} RP{r.next ? ` · ${r.toNext} RP to ${r.next}` : ' · top rank'}</p>
          <ol className="ladder">{RANKS.map((k, i) => <li key={k.name} className={i === r.index ? 'on' : i < r.index ? 'done' : ''}><b>{k.name}</b><span>{k.min} RP</span></li>)}</ol>
          <small className="muted">RP comes from cleared levels, best stars, difficulty and achievements. Replaying a level cannot farm it.</small>
        </div>
        <div className="panel">
          <h3>Personal bests</h3>
          <div className="rankTabs" role="tablist" aria-label="Filter personal bests by world">
            <button type="button" role="tab" aria-selected={wf === 'cleared'} className={wf === 'cleared' ? 'on' : ''} onClick={() => setWf('cleared')}>Cleared ({totalCleared(save)})</button>
            {WORLDS.map((w) => (
              <button key={w.id} type="button" role="tab" aria-selected={wf === w.id} className={wf === w.id ? 'on' : ''} onClick={() => setWf(w.id)}>{w.name.replace(/^The /, '')}</button>
            ))}
          </div>
          {rows.length === 0 ? <p className="muted" style={{ padding: '12px 0' }}>No cleared levels yet — beat your first room to record a personal best.</p> : (
            <table className="tbl"><thead><tr><th>Level</th><th>Best</th><th>Score</th><th>Deaths</th><th>★</th></tr></thead>
              <tbody>{rows.map((l) => { const x = save.levels[l.id]; return <tr key={l.id}><td>{l.index}. {l.name}</td><td>{fmtTime(x?.bestTime)}</td><td>{x?.bestScore || '—'}</td><td>{x?.cleared ? x.fewestDeaths : '—'}</td><td>{x?.cleared ? <Stars n={x.bestStars} /> : '—'}</td></tr>; })}</tbody>
            </table>
          )}
          <p style={{ marginTop: 10 }}>Total score: <b>{totalScore(save)}</b> · Stars: <b>★ {totalStars}/{ALL_LEVELS.length * 3}</b> · Cleared: <b>{totalCleared(save)}/{ALL_LEVELS.length}</b> · Deaths: <b>{save.stats.totalDeaths}</b> · Longest run: <b>{fmtTime(save.stats.longestSurvival || null)}</b></p>
        </div>
      </div>
    </Screen>
  );
}

export function Achievements({ back }: { back: () => void }) {
  const save = useSave();
  return (
    <Screen title="ACHIEVEMENTS" onBack={back} wide>
      <p className="muted center">{Object.keys(save.achievements).length}/{ACHIEVEMENTS.length} earned · rewards are cosmetic only</p>
      <div className="cards">{ACHIEVEMENTS.map((a) => {
        const at = save.achievements[a.id]; const skin = a.reward ? SKINS.find((k) => 'skin:' + k.id === a.reward) : null;
        return (<article key={a.id} className={`card ach ${at ? 'got' : 'locked'}`}>
          <div className="medal">{at ? '✓' : '?'}</div><h3>{a.name}</h3><p>{a.desc}</p>
          {skin ? <small className="muted">Reward: {skin.name} skin</small> : null}
          <small className="muted">{at ? 'Earned ' + new Date(at).toLocaleDateString() : 'Locked'}</small></article>);
      })}</div>
    </Screen>
  );
}

export function Character({ back }: { back: () => void }) {
  const save = useSave();
  return (
    <Screen title="CHARACTER" onBack={back} wide>
      <p className="muted center">Cosmetic only — your look never changes gameplay. Outfit colours come from the skin; the body is the 3D view's human avatar.</p>
      <div className="sexrow" role="group" aria-label="avatar">{(['male', 'female'] as const).map((a) => (
        <button key={a} aria-pressed={save.settings.avatar === a} className={`btn ${save.settings.avatar === a ? 'primary' : ''}`} onClick={() => updateSave((d) => { d.settings.avatar = a; })}>{a === 'male' ? '♂ MALE' : '♀ FEMALE'}</button>))}</div>
      <div className="skins">{SKINS.map((k) => {
        const open = !k.unlock || !!save.achievements[k.unlock]; const on = save.character === k.id;
        return (<button key={k.id} disabled={!open} aria-pressed={on} className={`skin ${on ? 'on' : ''} ${open ? '' : 'locked'}`} onClick={() => updateSave((d) => { d.character = k.id; })}>
          <Runner body={k.body} accent={k.accent} size={80} /><b>{k.name}</b><small>{open ? (on ? 'Selected' : 'Tap to select') : '🔒 ' + k.hint}</small></button>);
      })}</div>
      <h3 className="center">Profile</h3>
      <ProfileForm onSave={back} cta="SAVE PROFILE" />
    </Screen>
  );
}

export function About({ back }: { back: () => void }) {
  return (
    <Screen title="ABOUT" onBack={back}>
      <div className="panel prose">
        <h3>PANIC ROOM</h3>
        <p>A 3D &amp; isometric suspense, prank, and trap-survival game. Learn the traps, read the clues, race your ghost, and reach the exit. Nothing is what it seems — but it is always fair.</p>
        <h4>What's inside</h4>
        <ul>
          <li><b>100 validated levels across 11 worlds</b>, including 10 atmospheric HORROR levels and multi-room lockdown finales.</li>
          <li><b>Custom WebGL2 3D renderer + Classic 2.5D mode</b> with dynamic shadows, flashlight, articulated avatars, tactical fog-of-war minimap, 15 selectable colour themes, and 5 camera views (press <code>C</code>).</li>
          <li><b>Best-run ghost replay</b> so you can race your fastest clear on any room.</li>
          <li><b>Procedural WebAudio soundscapes</b> tuned per world and driven by live tension — no third-party audio, fonts, or external assets.</li>
          <li><b>100% offline-first</b> — works without an internet connection, with no analytics, ads, or accounts.</li>
        </ul>
        <h4>Credits</h4>
        <p>Design, code, procedural 3D/2D art and synthesised audio: original work built for PANIC ROOM. See docs/ASSET_CREDITS.md.</p>
        <p className="muted">Inspired by classic trap-prank platformers while containing only original levels, characters and art.</p>
      </div>
    </Screen>
  );
}

export function Legal({ kind, back }: { kind: 'privacy' | 'terms'; back: () => void }) {
  const secs: Section[] = kind === 'privacy' ? PRIVACY : TERMS;
  return (
    <Screen title={kind === 'privacy' ? 'PRIVACY POLICY' : 'TERMS OF SERVICE'} onBack={back}>
      <p className="notice">{LEGAL_BANNER}</p>
      <div className="panel prose">{secs.map((s) => <section key={s.h}><h4>{s.h}</h4>{s.p.map((t, i) => <p key={i}>{t}</p>)}</section>)}</div>
    </Screen>
  );
}

export function ErrorScreen({ message, onRetry, offline }: { message: string; onRetry: () => void; offline?: boolean }) {
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <div className="screen"><header className="bar"><span /><h2>{offline ? 'OFFLINE' : 'SOMETHING BROKE'}</h2><span /></header>
      <div className="body"><div className="panel center stack">
        <p>{offline ? 'No connection. PANIC ROOM plays fully offline — your progress is safe on this device.' : message}</p>
        <Btn kind="primary" onClick={onRetry}>{offline ? 'CONTINUE OFFLINE' : 'RELOAD GAME'}</Btn>
        {!offline && <Btn kind="ghost" onClick={() => setConfirmReset(true)}>RESET SAVE DATA</Btn>}
      </div></div>
      {confirmReset && (
        <ConfirmModal
          title="ERASE LOCAL PROGRESS?"
          message="This clears your local save data and starts fresh."
          confirmLabel="ERASE & RELOAD"
          danger
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => { setConfirmReset(false); resetSave(); onRetry(); }}
        />
      )}
    </div>
  );
}

export class Boundary extends Component {
  state = { err: null as string | null };
  static getDerivedStateFromError(e: any) { return { err: String(e?.message ?? e) }; }
  render() {
    const p = (this as any).props;
    return this.state.err ? <ErrorScreen message={this.state.err} onRetry={() => location.reload()} /> : p.children;
  }
}
