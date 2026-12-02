import { useWallet, fmtMs, MAX_TOKENS } from '../../systems/wallet/wallet';
import { audio } from '../../game/audio/audio';

export function Btn({ children, onClick, kind = '', disabled = false, sub, style }: { children?: any; onClick?: () => void; kind?: string; disabled?: boolean; sub?: string; style?: any }) {
  return (
    <button className={`btn ${kind}`} disabled={disabled} style={style} onClick={() => { audio.play(kind === 'back' ? 'ui-back' : 'ui-click'); onClick?.(); }}>
      <span>{children}</span>
      {sub ? <small>{sub}</small> : null}
    </button>
  );
}

export function Screen({ title, onBack, children, right, wide }: { title: string; onBack?: () => void; children?: any; right?: any; wide?: boolean }) {
  return (
    <div className="screen">
      <header className="bar">
        {onBack ? <Btn kind="back" onClick={onBack}>‹ BACK</Btn> : <span />}
        <h2>{title}</h2>
        <div className="barRight">{right}</div>
      </header>
      <div className={`body ${wide ? 'wide' : ''}`}>{children}</div>
    </div>
  );
}

export function Row({ label, hint, children, full }: { label: string; hint?: string; children?: any; full?: boolean }) {
  return (
    <div className={`row ${full ? 'full' : ''}`}>
      <div className="rowL"><b>{label}</b>{hint ? <small>{hint}</small> : null}</div>
      <div className="rowR">{children}</div>
    </div>
  );
}

export function Slider({ value, min = 0, max = 1, step = 0.05, onChange, label, fmt }: { value: number; min?: number; max?: number; step?: number; onChange: (v: number) => void; label: string; fmt?: (v: number) => string }) {
  return (
    <div className="sliderWrap">
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e: any) => onChange(parseFloat(e.target.value))} onPointerUp={() => audio.play('ui-click')} />
      <span className="val">{fmt ? fmt(value) : Math.round(value * 100) + '%'}</span>
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} className={`tog ${on ? 'on' : ''}`} onClick={() => { audio.play('ui-click'); onChange(!on); }}>
      <i />
      <span>{on ? 'ON' : 'OFF'}</span>
    </button>
  );
}

export function Seg({ value, options, onChange, label }: { value: any; options: { v: any; l: string; off?: boolean }[]; onChange: (v: any) => void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} role="radio" aria-checked={o.v === value} disabled={o.off} className={o.v === value ? 'on' : ''} onClick={() => { audio.play('ui-click'); onChange(o.v); }}>{o.l}</button>
      ))}
    </div>
  );
}

export const Stars = ({ n, of = 3 }: { n: number; of?: number }) => (
  <span className="stars" aria-label={`${n} of ${of} stars`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < n ? 'on' : ''}>★</i>)}</span>
);

export const fmtTime = (s: number | null | undefined) => (s == null ? '—' : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`);

/** Little SVG mascot used on menus/character screen (original design). */
export function Runner({ body, accent, size = 96 }: { body: string; accent: string; size?: number }) {
  return (
    <svg width={size} height={size * 1.25} viewBox="0 0 80 100" role="img" aria-label="character preview">
      <ellipse cx="40" cy="95" rx="20" ry="5" fill="#000" opacity=".4" />
      <rect x="22" y="40" width="36" height="42" rx="14" fill={body} />
      <rect x="26" y="78" width="10" height="14" rx="4" fill={accent} />
      <rect x="44" y="78" width="10" height="14" rx="4" fill={accent} />
      <circle cx="40" cy="30" r="22" fill={body} />
      <rect x="22" y="22" width="36" height="18" rx="9" fill={accent} />
      <circle cx="33" cy="31" r="4.5" fill="#fff" /><circle cx="47" cy="31" r="4.5" fill="#fff" />
      <circle cx="34" cy="32" r="2" fill="#111" /><circle cx="48" cy="32" r="2" fill="#111" />
      <path d="M12 52 q-6 14 4 24" stroke={body} strokeWidth="8" strokeLinecap="round" fill="none" />
      <path d="M68 52 q6 14 -4 24" stroke={body} strokeWidth="8" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Play tokens: pips + countdown to the next token. */
export function TokenBar() {
  const w = useWallet();
  return (
    <div className="tokenBar" role="status" aria-label={`${w.tokens} of ${MAX_TOKENS} tokens`}>
      <span>⚡ <b>{w.tokens}</b>/{MAX_TOKENS}</span>
      <span className="pips">{Array.from({ length: MAX_TOKENS }, (_, i) => <i key={i} className={i < w.tokens ? 'on' : ''} />)}</span>
      <small className="muted">{w.full ? 'FULL' : `+1 in ${fmtMs(w.msToNext)}`}</small>
    </div>
  );
}
