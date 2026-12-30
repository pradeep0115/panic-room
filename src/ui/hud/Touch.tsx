import { useRef, useState } from 'react';
import { input } from '../../game/input/input';
import type { Settings } from '../../systems/save/save';

/** Dynamic floating virtual joystick: re-centers smoothly under your left thumb on touch-down. */
function Joystick({ size }: { size: number }) {
  const zone = useRef(null as HTMLDivElement | null);
  const knob = useRef(null as HTMLDivElement | null);
  const pid = useRef(-1);
  const origin = useRef({ x: 0, y: 0 });
  const [floatPos, setFloatPos] = useState(null as { x: number; y: number } | null);
  const R = size / 2;

  const upd = (e: any) => {
    let dx = e.clientX - origin.current.x;
    let dy = e.clientY - origin.current.y;
    const m = Math.hypot(dx, dy);
    if (m > R) { dx = (dx / m) * R; dy = (dy / m) * R; }
    input.joy = { x: dx / R, y: dy / R };
    if (knob.current) knob.current.style.transform = `translate(${dx}px,${dy}px)`;
  };
  const end = () => {
    pid.current = -1;
    input.joy = { x: 0, y: 0 };
    if (knob.current) knob.current.style.transform = 'translate(0,0)';
    setFloatPos(null);
  };
  return (
    <div
      ref={zone}
      className="joyZone"
      onPointerDown={(e: any) => {
        if (pid.current >= 0) return;
        pid.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        const zr = zone.current!.getBoundingClientRect();
        // Clamp center inside zone so joystick never clips off screen edges
        const pad = R + 12;
        const cx = Math.max(zr.left + pad, Math.min(zr.right - pad, e.clientX));
        const cy = Math.max(zr.top + pad, Math.min(zr.bottom - pad, e.clientY));
        origin.current = { x: cx, y: cy };
        setFloatPos({ x: cx - zr.left - R, y: cy - zr.top - R });
        upd(e);
      }}
      onPointerMove={(e: any) => { if (e.pointerId === pid.current) upd(e); }}
      onPointerUp={(e: any) => e.pointerId === pid.current && end()}
      onPointerCancel={end}
    >
      <div
        className={`joyBase ${floatPos ? 'active' : ''}`}
        style={floatPos ? { width: size, height: size, position: 'absolute', left: floatPos.x, top: floatPos.y } : { width: size, height: size }}
      >
        <div ref={knob} className="joyKnob" style={{ width: size * 0.42, height: size * 0.42 }} />
      </div>
    </div>
  );
}

function Hold({ label, aria, className, size, onDown, onUp }: { label: string; aria?: string; className: string; size: number; onDown: () => void; onUp?: () => void }) {
  return (
    <button
      type="button"
      aria-label={aria ?? label}
      className={`tbtn ${className}`}
      style={{ width: size, height: size }}
      onPointerDown={(e: any) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); onDown(); }}
      onPointerUp={() => onUp?.()}
      onPointerCancel={() => onUp?.()}
    >
      {label}
    </button>
  );
}

export function TouchControls({
  s,
  canInteract,
  interactLabel = 'USE',
  dashReady = true,
  empReady = true,
  canRecenter,
  onRecenter,
  onToggleMap,
}: {
  s: Settings;
  canInteract: boolean;
  interactLabel?: string;
  dashReady?: boolean;
  empReady?: boolean;
  canRecenter?: boolean;
  onRecenter?: () => void;
  onToggleMap?: () => void;
}) {
  const joy = Math.round(142 * s.btnSize);
  const b = Math.round(68 * s.btnSize);
  const mini = Math.round(48 * s.btnSize);
  return (
    <div className={`touch ${s.layout === 'left' ? 'flip' : ''}`}>
      <Joystick size={joy} />
      <div className="touchAux">
        {canRecenter && onRecenter ? <Hold label="⌖" aria="Recenter camera" className="mini" size={mini} onDown={onRecenter} /> : null}
        {onToggleMap ? <Hold label="MAP" aria="Toggle minimap" className="mini" size={mini} onDown={onToggleMap} /> : null}
      </div>
      <div className="actions">
        {canInteract ? <Hold label={interactLabel} className={`use ${interactLabel === 'HIDE' || interactLabel === 'EXIT' ? 'hideBtn' : ''}`} size={b} onDown={() => input.queueInteract()} /> : null}
        <Hold label="EMP" aria="EMP Pulse" className={`emp ${empReady ? '' : 'cd'}`} size={Math.round(b * 0.92)} onDown={() => input.queueEmp()} />
        <Hold label="DASH" className={`dash ${dashReady ? '' : 'cd'}`} size={b} onDown={() => input.queueDash()} />
        <Hold label="JUMP" className="jump" size={Math.round(b * 1.18)} onDown={() => { input.touchJump = true; input.queueJump(); }} onUp={() => { input.touchJump = false; }} />
      </div>
    </div>
  );
}
