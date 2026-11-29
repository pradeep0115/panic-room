import { useRef } from 'react';
import { input } from '../../game/input/input';
import type { Settings } from '../../systems/save/save';

function Joystick({ size }: { size: number }) {
  const base = useRef(null as HTMLDivElement | null);
  const knob = useRef(null as HTMLDivElement | null);
  const pid = useRef(-1);
  const R = size / 2;
  const upd = (e: any) => {
    const r = base.current!.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const m = Math.hypot(dx, dy); if (m > R) { dx = (dx / m) * R; dy = (dy / m) * R; }
    input.joy = { x: dx / R, y: dy / R };
    knob.current!.style.transform = `translate(${dx}px,${dy}px)`;
  };
  const end = () => { pid.current = -1; input.joy = { x: 0, y: 0 }; if (knob.current) knob.current.style.transform = 'translate(0,0)'; };
  return (
    <div className="joyZone" onPointerDown={(e: any) => { if (pid.current >= 0) return; pid.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); upd(e); }}
      onPointerMove={(e: any) => { if (e.pointerId === pid.current) upd(e); }} onPointerUp={(e: any) => e.pointerId === pid.current && end()} onPointerCancel={end}>
      <div ref={base} className="joyBase" style={{ width: size, height: size }}><div ref={knob} className="joyKnob" style={{ width: size * 0.42, height: size * 0.42 }} /></div>
    </div>
  );
}

function Hold({ label, className, size, onDown, onUp }: { label: string; className: string; size: number; onDown: () => void; onUp?: () => void }) {
  return (
    <button aria-label={label} className={`tbtn ${className}`} style={{ width: size, height: size }}
      onPointerDown={(e: any) => { e.currentTarget.setPointerCapture(e.pointerId); onDown(); }} onPointerUp={() => onUp?.()} onPointerCancel={() => onUp?.()}>{label}</button>
  );
}

export function TouchControls({ s, canInteract }: { s: Settings; canInteract: boolean }) {
  const joy = Math.round(150 * s.btnSize); const b = Math.round(76 * s.btnSize);
  return (
    <div className={`touch ${s.layout === 'left' ? 'flip' : ''}`}>
      <Joystick size={joy} />
      <div className="actions">
        {canInteract ? <Hold label="USE" className="use" size={b} onDown={() => input.queueInteract()} /> : null}
        <Hold label="JUMP" className="jump" size={Math.round(b * 1.15)} onDown={() => { input.touchJump = true; input.queueJump(); }} onUp={() => { input.touchJump = false; }} />
      </div>
    </div>
  );
}
