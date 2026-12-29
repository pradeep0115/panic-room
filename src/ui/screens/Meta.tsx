import { Component, useEffect, useState } from 'react';
import { ALL_LEVELS, WORLDS } from '../../game/levels';
import { RANKS, rankInfo, rankPoints, totalCleared, totalScore } from '../../systems/rankings/rankings';
import { ACHIEVEMENTS, SKINS } from '../../systems/achievements/achievements';
import { BEAMS, SHOP_SKINS, TRAILS, buyCosmetic } from '../../systems/shop/shop';
import { fetchLeaderboard, submitScore, type LeaderboardEntry } from '../../systems/online/online';
import { todayKey } from '../../systems/missions/missions';
import { resetSave, updateSave, useSave } from '../../systems/save/save';
import { audio } from '../../game/audio/audio';
import { LEGAL_BANNER, PRIVACY, TERMS, type Section } from '../../config/legal';
import { Btn, ConfirmModal, Runner, Screen, Stars, fmtTime } from '../components/ui';
import { AVATARS, ProfileForm } from './Boot';

export function Ranks({ back }: { back: () => void }) {
  const save = useSave(); const rp = rankPoints(save); const r = rankInfo(rp);
  const [wf, setWf] = useState('facility');
  const [gBoard, setGBoard] = useState('overall' as 'overall' | 'daily' | 'endless');
  const [gRows, setGRows] = useState([] as LeaderboardEntry[]);
  const [gStatus, setGStatus] = useState('loading' as 'loading' | 'ok' | 'offline');

  const today = todayKey();
  const boardKey = gBoard === 'daily' ? `daily:${today}` : gBoard;

  useEffect(() => {
    let alive = true;
    setGStatus('loading');
    fetchLeaderboard(boardKey, 25).then((res) => {
      if (!alive) return;
      if (res.ok) { setGRows(res.entries); setGStatus('ok'); }
      else { setGRows([]); setGStatus('offline'); }
    });
    return () => { alive = false; };
  }, [boardKey]);

  const rows = wf === 'cleared'
    ? ALL_LEVELS.filter((l) => save.levels[l.id]?.cleared)
    : ALL_LEVELS.filter((l) => l.world === wf);
  const totalStars = ALL_LEVELS.reduce((a, l) => a + (save.levels[l.id]?.bestStars ?? 0), 0);

  return (
    <Screen title="RANKS" onBack={back} wide>
      <p className="notice">LOCAL RECORDS ONLY in the personal table below — stored on this device. Global Leaderboards sync anonymous scores when online (toggle in Settings → Data).</p>
      <div className="panel">
        <div className="worldHeadRow" style={{ marginTop: 0 }}>
          <h3>★ GLOBAL LEADERBOARD</h3>
          <div className="gTabs">
            <button type="button" className={gBoard === 'overall' ? 'on' : ''} onClick={() => setGBoard('overall')}>OVERALL RP</button>
            <button type="button" className={gBoard === 'daily' ? 'on' : ''} onClick={() => setGBoard('daily')}>TODAY&apos;S DAILY</button>
            <button type="button" className={gBoard === 'endless' ? 'on' : ''} onClick={() => setGBoard('endless')}>∞ ENDLESS</button>
            {save.settings.onlineSync && (
              <button type="button" onClick={async () => {
                await submitScore({ board: 'overall', score: rp, rooms: totalCleared(save), stars: totalStars });
                const res = await fetchLeaderboard(boardKey, 25);
                if (res.ok) { setGRows(res.entries); setGStatus('ok'); audio.play('ui-click'); }
              }}>↻ SYNC</button>
            )}
          </div>
        </div>
        {gStatus === 'loading' ? (
          <p className="muted">Loading global standings…</p>
        ) : gStatus === 'offline' ? (
          <p className="muted">Offline or local preview — connect to view and compete on the live Global Leaderboard.</p>
        ) : gRows.length === 0 ? (
          <p className="muted">No global runs posted on this board yet — clear a room to claim #1!</p>
        ) : (
          <table className="tbl">
            <thead><tr><th>#</th><th>Player</th><th>{gBoard === 'overall' ? 'RP' : 'Score'}</th><th>{gBoard === 'endless' ? 'Rooms' : gBoard === 'daily' ? 'Time' : 'Cleared'}</th><th>★</th></tr></thead>
            <tbody>
              {gRows.map((e: LeaderboardEntry) => (
                <tr key={e.guestId} className={e.guestId === save.guestId ? 'meRow' : ''}>
                  <td><b>#{e.rank}</b></td>
                  <td><span className="miniAv" style={{ background: AVATARS[e.avatar % AVATARS.length] }}>{e.nickname.slice(0, 1).toUpperCase()}</span> {e.nickname}{e.guestId === save.guestId ? ' (You)' : ''}</td>
                  <td><b>{e.score}</b></td>
                  <td>{gBoard === 'daily' ? fmtTime(e.bestTime) : e.rooms}</td>
                  <td>{e.stars || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="split">
        <div className="panel">
          <h3>{r.name}</h3>
          <p className="muted">{rp} RP{r.next ? ` · ${r.toNext} RP to ${r.next}` : ' · top rank'}</p>
          <ol className="ladder">{RANKS.map((k, i) => <li key={k.name} className={i === r.index ? 'on' : i < r.index ? 'done' : ''}><b>{k.name}</b><span>{k.min} RP</span></li>)}</ol>
          <small className="muted">RP comes from cleared levels, best stars, difficulty and achievements. Endless best: {save.endlessBestRooms} rooms ({save.endlessBestScore} pts) · Daily streak: {save.dailyStreak}d.</small>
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
  const [armTab, setArmTab] = useState('skins' as 'skins' | 'trails' | 'beams');
  return (
    <Screen title="CHARACTER & ARMORY" onBack={back} right={<span className="coinPill big">◈ {save.coins}</span>} wide>
      <p className="muted center">100% cosmetic — earn Coins from shards, level clears, Near-Miss combos, and Daily Missions. No pay-to-win.</p>
      <div className="sexrow" role="group" aria-label="avatar">{(['male', 'female'] as const).map((a) => (
        <button key={a} aria-pressed={save.settings.avatar === a} className={`btn ${save.settings.avatar === a ? 'primary' : ''}`} onClick={() => updateSave((d) => { d.settings.avatar = a; })}>{a === 'male' ? '♂ MALE' : '♀ FEMALE'}</button>))}</div>

      <div className="tabs" role="tablist" aria-label="Armory category">
        <button type="button" role="tab" aria-selected={armTab === 'skins'} className={armTab === 'skins' ? 'on' : ''} onClick={() => setArmTab('skins')}>SKINS ({SKINS.length + SHOP_SKINS.length})</button>
        <button type="button" role="tab" aria-selected={armTab === 'trails'} className={armTab === 'trails' ? 'on' : ''} onClick={() => setArmTab('trails')}>FOOTSTEP TRAILS ({TRAILS.length})</button>
        <button type="button" role="tab" aria-selected={armTab === 'beams'} className={armTab === 'beams' ? 'on' : ''} onClick={() => setArmTab('beams')}>FLASHLIGHT BEAMS ({BEAMS.length})</button>
      </div>

      {armTab === 'skins' && (
        <div className="skins">
          {SKINS.map((k) => {
            const open = !k.unlock || !!save.achievements[k.unlock]; const on = save.character === k.id;
            return (
              <button key={k.id} disabled={!open} aria-pressed={on} className={`skin ${on ? 'on' : ''} ${open ? '' : 'locked'}`} onClick={() => { audio.play('ui-click'); updateSave((d) => { d.character = k.id; }); }}>
                <Runner body={k.body} accent={k.accent} size={76} /><b>{k.name}</b><small>{open ? (on ? 'Equipped' : 'Tap to equip') : '🔒 ' + k.hint}</small>
              </button>
            );
          })}
          {SHOP_SKINS.map((k) => {
            const owned = save.ownedCosmetics.includes(`skin:${k.id}`);
            const on = save.character === k.id;
            const canBuy = save.coins >= k.cost;
            return (
              <button key={k.id} disabled={!owned && !canBuy} aria-pressed={on} className={`skin ${on ? 'on' : ''} ${!owned && !canBuy ? 'locked' : ''}`} onClick={() => {
                if (owned) { audio.play('ui-click'); updateSave((d) => { d.character = k.id; }); }
                else if (buyCosmetic('skin', k.id)) audio.play('ui-unlock');
              }}>
                <Runner body={k.body} accent={k.accent} size={76} /><b>{k.name}</b>
                <small>{owned ? (on ? 'Equipped' : 'Tap to equip') : `◈ ${k.cost}`}</small>
              </button>
            );
          })}
        </div>
      )}

      {armTab === 'trails' && (
        <div className="cards">
          {TRAILS.map((t) => {
            const owned = t.cost === 0 || save.ownedCosmetics.includes(`trail:${t.id}`);
            const on = save.trail === t.id;
            const canBuy = save.coins >= t.cost;
            return (
              <article key={t.id} className={`card ${on ? 'equippedCard' : ''}`}>
                <div className="cosSwatch" style={{ background: `linear-gradient(90deg, ${t.color}, ${t.color2})` }} />
                <h3>{t.name}</h3>
                <small className="muted">{t.desc}</small>
                <Btn kind={on ? 'primary' : ''} disabled={!owned && !canBuy} onClick={() => {
                  if (owned) updateSave((d) => { d.trail = t.id; });
                  else if (buyCosmetic('trail', t.id)) audio.play('ui-unlock');
                }}>{owned ? (on ? 'EQUIPPED' : 'EQUIP') : `UNLOCK · ${t.cost} ◈`}</Btn>
              </article>
            );
          })}
        </div>
      )}

      {armTab === 'beams' && (
        <div className="cards">
          {BEAMS.map((b) => {
            const owned = b.cost === 0 || save.ownedCosmetics.includes(`beam:${b.id}`);
            const on = save.beam === b.id;
            const canBuy = save.coins >= b.cost;
            return (
              <article key={b.id} className={`card ${on ? 'equippedCard' : ''}`}>
                <div className="cosSwatch" style={{ background: `radial-gradient(circle at 20% 50%, ${b.hex}, #080d14 80%)` }} />
                <h3>{b.name}</h3>
                <small className="muted">{b.desc}</small>
                <Btn kind={on ? 'primary' : ''} disabled={!owned && !canBuy} onClick={() => {
                  if (owned) updateSave((d) => { d.beam = b.id; });
                  else if (buyCosmetic('beam', b.id)) audio.play('ui-unlock');
                }}>{owned ? (on ? 'EQUIPPED' : 'EQUIP') : `UNLOCK · ${b.cost} ◈`}</Btn>
              </article>
            );
          })}
        </div>
      )}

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
        <p>A 3D &amp; isometric suspense, prank, and trap-survival game. Learn the traps, read the clues, dash past lasers, outsmart the Stalker, race your ghost, and reach the exit. Nothing is what it seems — but it is always fair.</p>
        <h4>What&apos;s inside</h4>
        <ul>
          <li><b>100 validated levels across 11 worlds</b>, including 10 atmospheric HORROR levels, patrolling Stalker AI, sweeping security cameras, and multi-room lockdown finales.</li>
          <li><b>Daily Challenge &amp; Endless Survival modes</b> with escalating trap speeds, daily streaks, Near-Miss Adrenaline combos, and live PB speedrun splits.</li>
          <li><b>Custom 4K HiDPI WebGL2 PBR engine + Classic 2.5D mode</b> with HDR Bloom, volumetric light shafts, articulated avatars, tactical minimap, 12 skins, 6 trails, 6 flashlight beams, and 5 camera views (press <code>C</code>).</li>
          <li><b>Global Leaderboards, Cloud Sync Codes &amp; Shareable Score Cards</b> — anonymous, optional, and 100% offline-first.</li>
          <li><b>Procedural WebAudio soundscapes</b> tuned per world — zero third-party audio, fonts, ads, or trackers.</li>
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
