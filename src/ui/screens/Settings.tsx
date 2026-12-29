import { THEMES } from '../../game/levels/themes';
import { useState } from 'react';
import { audio } from '../../game/audio/audio';
import { hapticsSupported, vibrate } from '../../game/audio/haptics';
import { presetFor, replaceSave, resetSave, updateSave, useSave, type Settings as S } from '../../systems/save/save';
import { downloadCloudSave, uploadCloudSave } from '../../systems/online/online';
import { Row, Screen, Seg, Slider, Toggle, Btn, ConfirmModal } from '../components/ui';

export function SettingsView({ back, inGame }: { back: () => void; inGame?: boolean }) {
  const save = useSave(); const s = save.settings;
  const [tab, setTab] = useState('gfx');
  const [confirmReset, setConfirmReset] = useState(false);
  const [syncInput, setSyncInput] = useState('');
  const [syncMsg, setSyncMsg] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const set = (p: Partial<S>) => updateSave((d) => { Object.assign(d.settings, p); });
  const fsOk = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen;
  const tabs = [['gfx', 'GRAPHICS'], ['aud', 'AUDIO'], ['ctl', 'CONTROLS'], ['acc', 'ACCESSIBILITY'], ['dat', 'DATA']];
  return (
    <Screen title="SETTINGS" onBack={back} wide>
      <div className="tabs" role="tablist">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="panel list">
        {tab === 'gfx' && (<>
          <Row label="Quality" hint="Changes shadows, particles, glow and resolution"><Seg label="quality" value={s.quality} options={[{ v: 'low', l: 'LOW' }, { v: 'medium', l: 'MEDIUM' }, { v: 'high', l: 'HIGH' }]} onChange={(v) => set(presetFor(v))} /></Row>
          <Row label="Auto-adjust quality" hint="Lowers graphics if the frame rate can't be held"><Toggle label="auto quality" on={s.autoQuality} onChange={(v) => set({ autoQuality: v })} /></Row>
          <Row full label="Colour theme" hint="Recolours floors, walls and lights live. Auto uses each world's own palette"><div className="themes">{THEMES.map((t) => (<button key={t.id} type="button" className={`themeBtn ${s.theme === t.id ? 'on' : ''}`} aria-pressed={s.theme === t.id} onClick={() => set({ theme: t.id })}><span className="swatch">{(t.palette ? [t.palette.floor, t.palette.wall, t.palette.accent, t.palette.danger] : ['#3b4452', '#4a3328', '#7dff9a', '#ff4fd8']).map((c, i) => <i key={i} style={{ background: c }} />)}</span><small>{t.name}</small></button>))}</div></Row>
          <Row label="Shadows"><Toggle label="shadows" on={s.shadows} onChange={(v) => set({ shadows: v })} /></Row>
          <Row label="Effects" hint="Particles, glow, fog"><Seg label="effects" value={s.effects} options={[{ v: 0, l: 'MIN' }, { v: 1, l: 'STD' }, { v: 2, l: 'MAX' }]} onChange={(v) => set({ effects: v })} /></Row>
          <Row label="Resolution scale"><Slider label="resolution" min={0.5} max={1} step={0.25} value={s.resScale} onChange={(v) => set({ resScale: v })} /></Row>
          <Row label="Frame rate" hint="30 saves battery"><Seg label="fps" value={s.fps} options={[{ v: 30, l: '30' }, { v: 60, l: '60' }]} onChange={(v) => set({ fps: v })} /></Row>
          <Row label="Fullscreen" hint={fsOk ? '' : 'Not supported by this browser'}><Btn disabled={!fsOk} onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => {}); }}>TOGGLE</Btn></Row>
        </>)}
        {tab === 'aud' && (<>
          <Row label="Mute all"><Toggle label="mute" on={s.mute} onChange={(v) => set({ mute: v })} /></Row>
          <Row label="Master"><Slider label="master volume" value={s.master} onChange={(v) => set({ master: v })} /></Row>
          <Row label="Music"><Slider label="music volume" value={s.music} onChange={(v) => set({ music: v })} /></Row>
          <Row label="Sound effects"><Slider label="sfx volume" value={s.sfx} onChange={(v) => set({ sfx: v })} /></Row>
          <Row label="Ambient"><Slider label="ambient volume" value={s.ambient} onChange={(v) => set({ ambient: v })} /></Row>
        </>)}
        {tab === 'ctl' && (<>
          <Row label="Camera view" hint="Press C in game to cycle. Third/first person and Visitor need WebGL2; Classic is the original 2.5D view"><Seg label="camera view" value={s.camera} options={[{ v: 'third', l: '3RD' }, { v: 'first', l: '1ST' }, { v: 'iso', l: 'ISO 3D' }, { v: 'visitor', l: 'VISITOR' }, { v: 'classic', l: 'CLASSIC' }]} onChange={(v) => set({ camera: v })} /></Row>
          <Row label="Best-run ghost" hint="Shows a translucent copy of your fastest clear of this level so you can race it"><Toggle label="best run ghost" on={s.ghost} onChange={(v) => set({ ghost: v })} /></Row>
          <Row label="Tactical minimap" hint="Fog-of-war radar showing explored rooms without spoiling traps or fake doors (M toggles in game)"><Toggle label="tactical minimap" on={s.minimap} onChange={(v) => set({ minimap: v })} /></Row>
          <Row label="Horror intensity" hint="Lit: bright and calm. Dim: flashlight and shadows. Dark: tight darkness, watchers and scares (cosmetic only, never affects traps)"><Seg label="horror intensity" value={String(s.horror)} options={[{ v: '0', l: 'LIT' }, { v: '1', l: 'DIM' }, { v: '2', l: 'DARK' }]} onChange={(v) => set({ horror: Number(v) as 0 | 1 | 2 })} /></Row>
          <Row label="Horror levels" hint="Special HORROR levels force darkness, blackouts and early scares. Mild = dimmer only, Off = they play like normal levels. Effects are cosmetic; traps never change"><Seg label="horror levels" value={String(s.horrorLevels)} options={[{ v: '0', l: 'OFF' }, { v: '1', l: 'MILD' }, { v: '2', l: 'FULL' }]} onChange={(v) => set({ horrorLevels: Number(v) as 0 | 1 | 2 })} /></Row>
          <Row label="Keyboard movement" hint="Screen: W moves up the screen. Grid: keys follow the floor tiles (D = down-right, W = up-right)"><Seg label="keyboard movement" value={s.moveMode} options={[{ v: 'screen', l: 'SCREEN' }, { v: 'grid', l: 'GRID' }]} onChange={(v) => set({ moveMode: v })} /></Row>
          <Row label="Joystick sensitivity"><Slider label="joystick sensitivity" min={0.6} max={1.4} value={s.joySens} fmt={(v) => v.toFixed(1) + '×'} onChange={(v) => set({ joySens: v })} /></Row>
          <Row label="Touch layout" hint="Which side the joystick is on"><Seg label="layout" value={s.layout} options={[{ v: 'right', l: 'JOYSTICK LEFT' }, { v: 'left', l: 'JOYSTICK RIGHT' }]} onChange={(v) => set({ layout: v })} /></Row>
          <Row label="Button size"><Slider label="button size" min={0.8} max={1.4} value={s.btnSize} fmt={(v) => v.toFixed(1) + '×'} onChange={(v) => set({ btnSize: v })} /></Row>
          <Row label="Camera follow speed" hint="Camera follow and look sensitivity"><Slider label="camera sensitivity" min={0.5} max={1.5} value={s.camSens} fmt={(v) => v.toFixed(1) + '×'} onChange={(v) => set({ camSens: v })} /></Row>
          <p className="muted">Keyboard: WASD/Arrows move · Space jump · Enter/E interact · C camera · M map · Mouse drag or Q/X look · Esc/P pause · R restart</p>
        </>)}
        {tab === 'acc' && (<>
          <Row label="Reduced screen shake"><Toggle label="reduced shake" on={s.reducedShake} onChange={(v) => set({ reducedShake: v })} /></Row>
          <Row label="Reduced flashing"><Toggle label="reduced flashing" on={s.reducedFlash} onChange={(v) => set({ reducedFlash: v })} /></Row>
          <Row label="Subtitles for sound cues"><Toggle label="subtitles" on={s.subtitles} onChange={(v) => set({ subtitles: v })} /></Row>
          <Row label="Colour-friendly indicators" hint="Adds pattern/outline cues to hazards"><Toggle label="colour friendly" on={s.colorblind} onChange={(v) => set({ colorblind: v })} /></Row>
          <Row label="Vibration" hint={hapticsSupported() ? '' : 'Not supported on this device'}><Toggle label="haptics" on={s.haptics} onChange={(v) => { set({ haptics: v }); if (v) vibrate(40, true, s.hapticIntensity); }} /></Row>
          <Row label="Vibration strength"><Slider label="vibration strength" min={0.4} max={1} value={s.hapticIntensity} onChange={(v) => set({ hapticIntensity: v })} /></Row>
          <Row label="Text size"><Slider label="text size" min={0.9} max={1.4} value={s.textSize} fmt={(v) => v.toFixed(1) + '×'} onChange={(v) => set({ textSize: v })} /></Row>
          <Row label="Language"><Seg label="language" value="en" options={[{ v: 'en', l: 'ENGLISH' }, { v: 'kn', l: 'ಕನ್ನಡ', off: true }, { v: 'hi', l: 'हिन्दी', off: true }]} onChange={() => {}} /></Row>
        </>)}
        {tab === 'dat' && (<>
          <p className="muted">Guest ID: <code>{save.guestId}</code> (random, stays anonymous)</p>
          <Row label="Global Leaderboards" hint="Submit anonymous scores (nickname + score only) when online"><Toggle label="global leaderboards" on={s.onlineSync} onChange={(v) => set({ onlineSync: v })} /></Row>
          {!inGame && (
            <>
              <Row full label="Cloud Save Sync (Web ↔ Android)" hint={save.syncCode ? `Active sync code: ${save.syncCode} — save this code to restore on another device` : 'Upload your save to get an anonymous 8-character transfer code'}>
                <div className="cloudBox">
                  <Btn kind="primary" disabled={syncBusy} onClick={async () => {
                    setSyncBusy(true); setSyncMsg('Uploading…');
                    const res = await uploadCloudSave(save.syncCode || undefined);
                    setSyncBusy(false);
                    if (res.ok && res.code) {
                      updateSave((d) => { d.syncCode = res.code!; });
                      setSyncMsg(`Saved! Your sync code is ${res.code}`);
                      audio.play('ui-unlock');
                    } else setSyncMsg(res.error || 'Upload failed.');
                  }}>{save.syncCode ? `UPDATE CLOUD (${save.syncCode})` : 'UPLOAD & GET SYNC CODE'}</Btn>
                  <div className="cloudRestore">
                    <input value={syncInput} maxLength={12} placeholder="Enter sync code…" aria-label="Restore sync code" onChange={(e: any) => setSyncInput(e.target.value.toUpperCase())} />
                    <Btn disabled={syncBusy || syncInput.trim().length < 6} onClick={async () => {
                      setSyncBusy(true); setSyncMsg('Restoring…');
                      const res = await downloadCloudSave(syncInput);
                      setSyncBusy(false);
                      if (res.ok && res.save) {
                        replaceSave({ ...res.save, syncCode: syncInput.trim().toUpperCase() });
                        setSyncMsg('Progress restored from cloud!');
                        audio.play('ui-achieve');
                      } else setSyncMsg(res.error || 'Restore failed.');
                    }}>RESTORE</Btn>
                  </div>
                  {syncMsg && <small className="good">{syncMsg}</small>}
                </div>
              </Row>
            </>
          )}
          {inGame ? <p className="muted">Data options are available from the main menu.</p> : (
            <Row label="Reset all progress" hint="Deletes levels, achievements, profile and settings"><Btn kind="danger" onClick={() => setConfirmReset(true)}>RESET</Btn></Row>)}
        </>)}
      </div>
      {confirmReset && (
        <ConfirmModal
          title="RESET ALL PROGRESS?"
          message="This permanently deletes your cleared levels, personal bests, achievements, profile, and settings on this device."
          confirmLabel="DELETE ALL"
          danger
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => { setConfirmReset(false); resetSave(); audio.play('ui-back'); }}
        />
      )}
    </Screen>
  );
}
