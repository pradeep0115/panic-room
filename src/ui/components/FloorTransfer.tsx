// Interactive 3D Floor-Lift Shaft & Walk-In Floor Entry Gate.
// Player rides the vertical facility lift between Floors and physically strides forward (W / Up / Tap)
// through the opening armored blast doors to enter the next floor.
import { useEffect, useRef, useState } from 'react';
import { audio } from '../../game/audio/audio';

export interface FloorTransferProps {
  fromFloor: number;
  toFloor: number;
  floorName: string;
  sectorName: string;
  accent: string;
  tags: string[];
  reduced: boolean;
  onEntered: () => void;
}

export function FloorTransfer({
  fromFloor,
  toFloor,
  floorName,
  sectorName,
  accent,
  tags,
  reduced,
  onEntered,
}: FloorTransferProps) {
  const cvRef = useRef(null as HTMLCanvasElement | null);
  const [stage, setStage] = useState('riding' as 'riding' | 'ready' | 'entering');
  const [walkPct, setWalkPct] = useState(0);
  const walkRef = useRef(0);
  const stageRef = useRef('riding' as 'riding' | 'ready' | 'entering');
  const holdingRef = useRef(false);
  const doneRef = useRef(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onEntered();
  };

  useEffect(() => {
    audio.play('elevator');
    const tOpen = window.setTimeout(() => {
      if (stageRef.current === 'riding') {
        stageRef.current = 'ready';
        setStage('ready');
        audio.play('door-open');
      }
    }, 1050);

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') {
        holdingRef.current = true;
        if (stageRef.current === 'riding') {
          stageRef.current = 'ready';
          setStage('ready');
        }
      } else if (k === ' ' || k === 'enter') {
        if (stageRef.current !== 'entering') {
          stageRef.current = 'entering';
          setStage('entering');
          audio.play('step:metal');
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') holdingRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // 60 FPS 3D perspective lift shaft + sliding armored blast doors + forward camera walk-in!
    const cv = cvRef.current!;
    const ctx = cv.getContext('2d')!;
    let W = 1, H = 1;
    const fit = () => {
      const d = Math.min(window.devicePixelRatio || 1, 2);
      W = cv.clientWidth || window.innerWidth;
      H = cv.clientHeight || window.innerHeight;
      cv.width = Math.max(1, Math.round(W * d));
      cv.height = Math.max(1, Math.round(H * d));
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    fit();
    window.addEventListener('resize', fit);

    let raf = 0;
    let last = performance.now();
    let doorOpen = 0;
    let shaftOff = 0;
    let stepT = 0;

    const frame = (ms: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (ms - last) / 1000);
      last = ms;
      const t = ms / 1000;
      const st = stageRef.current;

      if (st === 'riding') {
        shaftOff += dt * 4.2;
      } else {
        doorOpen = Math.min(1, doorOpen + dt * 2.2);
      }

      if ((st === 'ready' && holdingRef.current) || st === 'entering') {
        const rate = st === 'entering' ? 2.1 : 1.45;
        walkRef.current = Math.min(1, walkRef.current + dt * rate);
        setWalkPct(Math.round(walkRef.current * 100));
        stepT += dt;
        if (stepT > 0.24) {
          stepT = 0;
          audio.play('step:metal');
        }
        if (walkRef.current >= 1) {
          finish();
          return;
        }
      }

      const wProg = walkRef.current;
      const shakeX = st === 'riding' && !reduced ? (Math.sin(t * 48) * 2.4) : 0;
      const shakeY = st === 'riding' && !reduced ? (Math.cos(t * 62) * 3.0) : (wProg > 0 ? Math.sin(wProg * Math.PI * 6) * 5 : 0);

      ctx.save();
      ctx.translate(shakeX, shakeY);
      const cx = W / 2, cy = H * 0.48;
      // Zoom smoothly forward into the open Floor Gate as player walks!
      const zoom = 1 + wProg * 1.45;
      ctx.translate(cx, cy);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -cy);

      // Background dark chamber
      const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(W, H) * 0.72);
      bg.addColorStop(0, '#0d1a26');
      bg.addColorStop(0.55, '#070c14');
      bg.addColorStop(1, '#020408');
      ctx.fillStyle = bg;
      ctx.fillRect(-W, -H, W * 3, H * 3);

      // Illuminated next floor chamber visible behind the opening armored blast doors!
      const dw = Math.min(W * 0.44, 460), dh = Math.min(H * 0.64, 440);
      const dx = cx - dw / 2, dy = cy - dh * 0.48;

      const nextGlow = ctx.createRadialGradient(cx, cy, 8, cx, cy, dw * 0.9);
      nextGlow.addColorStop(0, accent);
      nextGlow.addColorStop(0.45, 'rgba(30,90,120,0.45)');
      nextGlow.addColorStop(1, 'rgba(4,8,14,0.95)');
      ctx.fillStyle = nextGlow;
      ctx.fillRect(dx, dy, dw, dh);

      // Next floor perspective tiles visible through the open gate
      ctx.save();
      ctx.beginPath();
      ctx.rect(dx, dy, dw, dh);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.2;
      for (let i = -5; i <= 5; i++) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + dh * 0.04);
        ctx.lineTo(cx + i * dw * 0.22, dy + dh);
        ctx.stroke();
      }
      for (let r = 1; r <= 6; r++) {
        const y = cy + dh * 0.04 + (dh * 0.46) * Math.pow(r / 6, 1.8);
        ctx.beginPath();
        ctx.moveTo(dx, y);
        ctx.lineTo(dx + dw, y);
        ctx.stroke();
      }
      // Volumetric beacon rays inside next floor
      const ray = ctx.createLinearGradient(cx, dy, cx, dy + dh);
      ray.addColorStop(0, 'rgba(255,255,255,0.45)');
      ray.addColorStop(1, 'rgba(79,224,208,0)');
      ctx.fillStyle = ray;
      ctx.beginPath();
      ctx.moveTo(cx - dw * 0.14, dy);
      ctx.lineTo(cx + dw * 0.14, dy);
      ctx.lineTo(cx + dw * 0.42, dy + dh);
      ctx.lineTo(cx - dw * 0.42, dy + dh);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Sliding armored steel blast doors (part smoothly left & right once lift arrives!)
      const slide = doorOpen * (dw * 0.48);
      for (const sd of [-1, 1]) {
        const panelW = dw / 2;
        const px = sd < 0 ? dx - slide : cx + slide;
        const g = ctx.createLinearGradient(px, dy, px + panelW, dy + dh);
        g.addColorStop(0, '#18222f');
        g.addColorStop(0.5, '#0f1620');
        g.addColorStop(1, '#090e16');
        ctx.fillStyle = g;
        ctx.fillRect(px, dy, panelW, dh);
        ctx.strokeStyle = 'rgba(130,175,210,0.28)';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 2, dy + 2, panelW - 4, dh - 4);
        // Glowing seam lock light
        const seamX = sd < 0 ? px + panelW - 5 : px + 2;
        ctx.fillStyle = st === 'riding' ? '#ff3b4a' : '#4fe0d0';
        ctx.fillRect(seamX, dy + 16, 3, dh - 32);
      }

      // Outer elevator cab structural frame & rushing shaft ribs when ascending
      ctx.strokeStyle = '#1b2635';
      ctx.lineWidth = 18;
      ctx.strokeRect(dx - 9, dy - 9, dw + 18, dh + 18);
      if (st === 'riding') {
        for (let i = 0; i < 6; i++) {
          const ry = ((i / 6 + shaftOff) % 1) * H;
          ctx.fillStyle = 'rgba(79,224,208,0.12)';
          ctx.fillRect(0, ry, W * 0.2, 6);
          ctx.fillRect(W * 0.8, ry, W * 0.2, 6);
        }
      }

      // Overhead digital floor display above doors
      ctx.fillStyle = '#070b12';
      ctx.fillRect(cx - 110, dy - 56, 220, 38);
      ctx.strokeStyle = st === 'riding' ? '#ff4a5a' : '#4fe0d0';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 110, dy - 56, 220, 38);
      ctx.fillStyle = st === 'riding' ? '#ff7b89' : '#7df6ec';
      ctx.font = '800 18px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const dispFloor = st === 'riding' ? (shaftOff % 1 > 0.5 ? toFloor : fromFloor) : toFloor;
      ctx.fillText(`▲ FLOOR ${String(dispFloor).padStart(2, '0')} / 100`, cx, dy - 37);

      ctx.restore();

      // Bright portal immersion flash as player steps across the threshold!
      if (wProg > 0.55) {
        const a = Math.min(1, (wProg - 0.55) / 0.45);
        ctx.fillStyle = `rgba(180,252,248,${a * 0.92})`;
        ctx.fillRect(0, 0, W, H);
      }
    };

    raf = requestAnimationFrame(frame);
    return () => {
      clearTimeout(tOpen);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [fromFloor, toFloor, accent, reduced]);

  return (
    <div className="floorTransfer" role="dialog" aria-label={`Entering Floor ${toFloor}`}>
      <canvas ref={cvRef} className="ftCanvas" />
      <div className="ftHud">
        <div className="ftTop">
          <small>{sectorName.toUpperCase()} · VERTICAL LIFT</small>
          <h2>FLOOR {String(toFloor).padStart(2, '0')} — {floorName}</h2>
          <div className="ftTags">
            {tags.map((tg) => <span key={tg}>{tg}</span>)}
          </div>
        </div>
        <div className="ftBottom">
          {stage === 'riding' ? (
            <div className="ftStatus">▲ ASCENDING FROM FLOOR {String(fromFloor).padStart(2, '0')} → FLOOR {String(toFloor).padStart(2, '0')}…</div>
          ) : (
            <>
              <div className="ftWalkBar"><i style={{ width: `${walkPct}%` }} /></div>
              <p className="ftPrompt">BLAST DOORS OPEN — HOLD <b>W / ↑</b> OR TAP BELOW TO WALK INTO FLOOR {String(toFloor).padStart(2, '0')}</p>
              <button
                type="button"
                className="btn primary ftEnterBtn"
                onClick={() => {
                  if (stageRef.current !== 'entering') {
                    stageRef.current = 'entering';
                    setStage('entering');
                    audio.play('step:metal');
                  }
                }}
              >
                ▲ WALK INTO FLOOR {String(toFloor).padStart(2, '0')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
