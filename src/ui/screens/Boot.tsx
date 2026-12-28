import { useEffect, useState } from 'react';
import { audio } from '../../game/audio/audio';
import { ALL_LEVELS } from '../../game/levels';
import { createSim } from '../../game/engine/sim';
import { getSave, updateSave, useSave, sanitizeNickname } from '../../systems/save/save';
import { SKINS } from '../../systems/achievements/achievements';
import { Btn, Runner } from '../components/ui';

/** Real startup tasks drive the progress bar (no fake timers). */
export function Splash({ onDone }: { onDone: () => void }) {
  const [p, setP] = useState(0);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const steps: (() => Promise<unknown> | unknown)[] = [
          () => getSave(),
          () => ALL_LEVELS.forEach((l) => createSim(l)), // validates + warms first-world level data
          () => (document as any).fonts?.ready,
          () => new Promise((r) => setTimeout(r, 450)), // let the title fade-in finish
        ];
        for (let i = 0; i < steps.length; i++) {
          await steps[i]();
          if (dead) return;
          setP((i + 1) / steps.length);
        }
      } catch (e: any) {
        setErr(String(e?.message ?? e));
      }
    })();
    return () => { dead = true; };
  }, [tick]);
  const ready = p >= 1 && !err;
  const go = () => { audio.unlock(); audio.play('logo'); onDone(); };
  return (
    <div className="splash" onClick={ready ? go : undefined} role={ready ? 'button' : undefined} tabIndex={ready ? 0 : -1} onKeyDown={(e: any) => ready && (e.key === 'Enter' || e.key === ' ') && go()}>
      <div className="flicker" />
      <h1 className="logo"><span>PANIC</span><span>ROOM</span></h1>
      <div className="loadbar" aria-label="loading"><i style={{ width: `${Math.round(p * 100)}%` }} /></div>
      {err ? (
        <div className="err"><p>Loading failed: {err}</p><Btn onClick={() => { setErr(''); setP(0); setTick(tick + 1); }}>RETRY</Btn></div>
      ) : (
        <p className="tap">{ready ? 'TAP TO ENTER' : 'LOADING…'}</p>
      )}
    </div>
  );
}

export function Welcome({ onStart, onSettings, onPrivacy, onTerms }: { onStart: () => void; onSettings: () => void; onPrivacy: () => void; onTerms: () => void }) {
  return (
    <div className="welcome">
      <div className="flicker" />
      <h2>WELCOME TO PANIC ROOM</h2>
      <p className="quote">Nothing is what it seems.</p>
      <div className="stack">
        <Btn kind="primary" onClick={onStart}>START ADVENTURE</Btn>
        <Btn onClick={onSettings}>SETTINGS</Btn>
        <div className="two"><Btn kind="ghost" onClick={onPrivacy}>PRIVACY POLICY</Btn><Btn kind="ghost" onClick={onTerms}>TERMS OF SERVICE</Btn></div>
      </div>
      <p className="fine">No account needed. Your progress is saved on this device.</p>
    </div>
  );
}

export const AVATARS = ['#4fe0d0', '#ff9f1c', '#ff5fa2', '#9b8cff', '#7bd96b', '#e6ecf5'];

export function ProfileForm({ onSave, cta }: { onSave: () => void; cta: string }) {
  const s = useSave();
  const [nick, setNick] = useState(s.nickname);
  const [avatar, setAvatar] = useState(s.avatar);
  const clean = sanitizeNickname(nick);
  const unlocked = (id: string | null) => !id || !!s.achievements[id];
  return (
    <div className="panel form">
      <label className="field"><span>NICKNAME</span>
        <input value={nick} maxLength={14} aria-label="nickname" onChange={(e: any) => setNick(e.target.value)} />
        <small>{clean.length < 2 ? 'At least 2 letters/numbers.' : 'Letters, numbers, space, - and _ only. Stored on this device.'}</small>
      </label>
      <div className="field"><span>BADGE COLOUR</span>
        <div className="avatars">{AVATARS.map((c, i) => (
          <button key={c} type="button" aria-label={`avatar ${i + 1}`} aria-pressed={i === avatar} className={`av ${i === avatar ? 'on' : ''}`} style={{ background: c }} onClick={() => setAvatar(i)}>{clean.slice(0, 1).toUpperCase() || '?'}</button>
        ))}</div>
      </div>
      <div className="field"><span>3D AVATAR</span>
        <div className="sexrow">{(['male', 'female'] as const).map((a) => (<button key={a} type="button" aria-pressed={s.settings.avatar === a} className={`btn ${s.settings.avatar === a ? 'primary' : ''}`} onClick={() => updateSave((d) => { d.settings.avatar = a; })}>{a === 'male' ? '♂ MALE' : '♀ FEMALE'}</button>))}</div>
      </div>
      <div className="field"><span>OUTFIT</span>
        <div className="skins small">{SKINS.filter((k) => unlocked(k.unlock)).map((k) => (
          <button key={k.id} type="button" aria-pressed={s.character === k.id} className={`skin ${s.character === k.id ? 'on' : ''}`} onClick={() => updateSave((d) => { d.character = k.id; })}>
            <Runner body={k.body} accent={k.accent} size={44} /><small>{k.name}</small>
          </button>))}
        </div>
      </div>
      <div className="field"><span>LANGUAGE</span><div className="seg"><button className="on" aria-checked>English</button><button disabled title="Planned">ಕನ್ನಡ</button><button disabled title="Planned">हिन्दी</button></div><small>More languages are planned.</small></div>
      <Btn kind="primary" disabled={clean.length < 2} onClick={() => { updateSave((d) => { d.nickname = clean; d.avatar = avatar; d.firstRunDone = true; }); onSave(); }}>{cta}</Btn>
    </div>
  );
}

export function Setup({ onDone }: { onDone: () => void }) {
  return (
    <div className="screen"><header className="bar"><span /><h2>WHO ARE YOU?</h2><span /></header>
      <div className="body"><p className="muted center">Playing as a guest — no account, no personal data.</p><ProfileForm onSave={onDone} cta="ENTER THE FACILITY" /></div></div>
  );
}
