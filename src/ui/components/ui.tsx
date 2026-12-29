import { useWallet, fmtMs, MAX_TOKENS, claimDailyBonus, DAILY_BONUS_TOKENS } from '../../systems/wallet/wallet';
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

/** Stylized survivor portrait used on menus and character select. */
export function Runner({ body, accent, size = 96 }: { body: string; accent: string; size?: number }) {
  const uid = `rn_${body.replace(/[^a-z0-9]/gi, '')}_${accent.replace(/[^a-z0-9]/gi, '')}`;
  return (
    <svg width={size} height={size * 1.25} viewBox="0 0 80 100" role="img" aria-label="character preview">
      <defs>
        <linearGradient id={`${uid}_suit`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={body} />
          <stop offset="100%" stopColor="#0d131c" />
        </linearGradient>
        <linearGradient id={`${uid}_acc`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="40%" stopColor={accent} />
          <stop offset="100%" stopColor={accent} stopOpacity="0.65" />
        </linearGradient>
        <radialGradient id={`${uid}_glow`} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.45" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* atmospheric aura + ground shadow */}
      <ellipse cx="40" cy="48" rx="34" ry="40" fill={`url(#${uid}_glow)`} />
      <ellipse cx="40" cy="94" rx="22" ry="4.5" fill="#000" opacity=".55" />
      {/* legs & boots */}
      <path d="M29 66 L26 88 L35 90 L37 68 Z" fill="#18212c" stroke="#2c3a4a" strokeWidth="1" />
      <path d="M51 66 L54 88 L45 90 L43 68 Z" fill="#18212c" stroke="#2c3a4a" strokeWidth="1" />
      <path d="M24 86 L36 86 L36 92 L23 92 Z" fill="#0b1017" />
      <path d="M44 86 L56 86 L57 92 L44 92 Z" fill="#0b1017" />
      <rect x="27" y="75" width="8" height="3.5" rx="1.5" fill={accent} opacity=".85" />
      <rect x="45" y="75" width="8" height="3.5" rx="1.5" fill={accent} opacity=".85" />
      {/* arms & shoulder armor */}
      <path d="M21 41 L12 60 L18 64 L25 49 Z" fill={`url(#${uid}_suit)`} />
      <path d="M59 41 L68 60 L62 64 L55 49 Z" fill={`url(#${uid}_suit)`} />
      <circle cx="15" cy="63" r="3.4" fill="#d9b296" />
      <circle cx="65" cy="63" r="3.4" fill="#d9b296" />
      {/* tapered tactical torso & vest */}
      <path d="M23 39 Q40 34 57 39 L53 68 L27 68 Z" fill={`url(#${uid}_suit)`} stroke="#ffffff22" strokeWidth="1" />
      <path d="M29 41 L51 41 L48 63 L32 63 Z" fill="#111822" opacity=".88" />
      <path d="M20 40 Q25 36 31 39 L28 46 L19 45 Z" fill={body} stroke={accent} strokeWidth="0.9" strokeOpacity=".6" />
      <path d="M60 40 Q55 36 49 39 L52 46 L61 45 Z" fill={body} stroke={accent} strokeWidth="0.9" strokeOpacity=".6" />
      {/* chest core & utility belt */}
      <polygon points="40,45 45,51 40,57 35,51" fill={`url(#${uid}_acc)`} />
      <rect x="27" y="62" width="26" height="4.5" rx="2" fill="#0c1118" stroke="#36475a" strokeWidth="0.8" />
      <rect x="37" y="62.5" width="6" height="3.5" rx="1" fill={accent} />
      {/* collar, neck & sculpted head */}
      <path d="M33 34 L47 34 L45 41 L35 41 Z" fill="#141c27" />
      <rect x="37" y="30" width="6" height="7" rx="2" fill="#c99c7e" />
      <path d="M29 21 Q29 10 40 10 Q51 10 51 21 L50 28 Q40 34 30 28 Z" fill="#ddb79b" />
      {/* hair / tactical hood crown */}
      <path d="M27 21 Q27 7 40 7 Q53 7 53 21 Q48 15 40 15 Q32 15 27 21 Z" fill="#1a1f29" />
      {/* sleek tactical visor with rim glint */}
      <path d="M30 20 Q40 18 50 20 L49 25.5 Q40 27 31 25.5 Z" fill="#09131c" stroke={accent} strokeWidth="1.2" />
      <path d="M32 22 L44 21.5" stroke={accent} strokeWidth="1.8" strokeLinecap="round" opacity=".9" />
      <circle cx="46.5" cy="22.5" r="1.2" fill="#fff" opacity=".9" />
    </svg>
  );
}

/** Play tokens: pips + countdown to the next token + free daily refill when eligible. */
export function TokenBar() {
  const w = useWallet();
  return (
    <div className="tokenBar" role="status" aria-label={`${w.tokens} of ${MAX_TOKENS} tokens`}>
      <span>⚡ <b>{w.tokens}</b>/{MAX_TOKENS}</span>
      <span className="pips">{Array.from({ length: MAX_TOKENS }, (_, i) => <i key={i} className={i < w.tokens ? 'on' : ''} />)}</span>
      <small className="muted">{w.full ? 'FULL' : `+1 in ${fmtMs(w.msToNext)}`}</small>
      {w.dailyReady && (
        <button
          type="button"
          className="dailyBtn"
          onClick={() => { if (claimDailyBonus()) audio.play('ui-unlock'); }}
        >
          +{DAILY_BONUS_TOKENS} FREE
        </button>
      )}
    </div>
  );
}

/** Native-feeling in-game confirmation dialog (replaces browser window.confirm() for Android fullscreen). */
export function ConfirmModal({
  title,
  message,
  confirmLabel = 'CONFIRM',
  cancelLabel = 'CANCEL',
  danger = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className="panel stack center">
        <h3>{title}</h3>
        <p className="muted">{message}</p>
        <div className="two">
          <Btn kind="ghost" onClick={onCancel}>{cancelLabel}</Btn>
          <Btn kind={danger ? 'danger' : 'primary'} onClick={onConfirm}>{confirmLabel}</Btn>
        </div>
      </div>
    </div>
  );
}
