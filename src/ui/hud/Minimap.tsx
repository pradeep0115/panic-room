import { useEffect, useRef } from 'react';
import type { Sim } from '../../game/engine/sim';
import type { GhostPose } from '../../game/engine/ghost';

/**
 * Lightweight tactical fog-of-war minimap.
 * Prank-safe: hides trap types (collapsing floor looks like normal floor until triggered)
 * and renders unrevealed fake exits identically to real exits until discovered.
 */
export function Minimap({
  simRef,
  ghostRef,
  yawRef,
  horror,
  accent,
  touch = false,
  onToggle,
}: {
  simRef: { current: Sim | null };
  ghostRef: { current: (GhostPose & { speed: number }) | null };
  yawRef: { current: number };
  horror: boolean;
  accent: string;
  touch?: boolean;
  onToggle?: () => void;
}) {
  const cvRef = useRef(null as HTMLCanvasElement | null);
  const seenRef = useRef({ id: '', w: 0, h: 0, data: new Uint8Array(0) });

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const W = 152, H = 106;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const draw = () => {
      const sim = simRef.current;
      if (!sim) return;
      const seen = seenRef.current;
      if (seen.id !== sim.level.id || seen.w !== sim.w || seen.h !== sim.h) {
        seen.id = sim.level.id;
        seen.w = sim.w;
        seen.h = sim.h;
        seen.data = new Uint8Array(sim.w * sim.h);
      }
      const p = sim.player;
      const rad = horror ? 5.2 : 7.2;
      const r2 = rad * rad;
      const px = Math.floor(p.x), py = Math.floor(p.y);
      const rCeil = Math.ceil(rad);
      // Wall-occluded Fog of War: you cannot peek through closed house walls on the minimap —
      // you must walk up to doorways and enter each house to discover what hides inside!
      const canSeeTile = (tx: number, ty: number) => {
        const dx = tx + 0.5 - p.x, dy = ty + 0.5 - p.y;
        const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy) * 2.2));
        for (let i = 1; i < steps; i++) {
          const t = i / steps;
          const ix = Math.floor(p.x + dx * t), iy = Math.floor(p.y + dy * t);
          if (ix === tx && iy === ty) return true;
          const mid = sim.cells[iy]?.[ix];
          if (!mid || mid.kind === 'wall' || mid.closed) return false;
        }
        return true;
      };
      for (let dy = -rCeil; dy <= rCeil; dy++) {
        const y = py + dy;
        if (y < 0 || y >= sim.h) continue;
        for (let dx = -rCeil; dx <= rCeil; dx++) {
          const x = px + dx;
          if (x < 0 || x >= sim.w) continue;
          if (dx * dx + dy * dy <= r2 && canSeeTile(x, y)) seen.data[y * sim.w + x] = 1;
        }
      }

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(6,10,16,0.82)';
      ctx.fillRect(0, 0, W, H);

      const scale = Math.max(4.5, Math.min(7, Math.min((W - 12) / Math.min(sim.w, 26), (H - 12) / Math.min(sim.h, 18))));
      const ox = W / 2 - p.x * scale;
      const oy = H / 2 - p.y * scale;

      const x0 = Math.max(0, Math.floor(-ox / scale) - 1);
      const x1 = Math.min(sim.w - 1, Math.ceil((W - ox) / scale) + 1);
      const y0 = Math.max(0, Math.floor(-oy / scale) - 1);
      const y1 = Math.min(sim.h - 1, Math.ceil((H - oy) / scale) + 1);

      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (!seen.data[y * sim.w + x]) continue;
          const c = sim.cells[y][x];
          if (c.kind === 'void' || c.st === 'gone') continue;
          const rx = ox + x * scale;
          const ry = oy + y * scale;
          if (c.kind === 'wall' || c.closed) {
            ctx.fillStyle = c.closed ? '#9a3b3b' : '#3a4858';
          } else if (c.st === 'shake' || c.st === 'fall') {
            ctx.fillStyle = '#ff5a5a';
          } else if (c.ch === 'H' || c.ch === 'B') {
            ctx.fillStyle = '#6f7e90';
          } else {
            // Keep collapsing floor C & reverse T looking like normal floor until triggered (fair, spoiler-free)
            ctx.fillStyle = '#1f2b38';
          }
          ctx.fillRect(rx, ry, scale - 0.4, scale - 0.4);
        }
      }

      // Floor gadgets (Jump Pads green, Quantum Warps violet, Proximity Mines red)
      for (const jp of sim.jumpPads) {
        if (!seen.data[Math.floor(jp.y) * sim.w + Math.floor(jp.x)]) continue;
        ctx.fillStyle = '#3cff9d'; ctx.beginPath(); ctx.arc(ox + jp.x * scale, oy + jp.y * scale, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      for (const wp of sim.warps) {
        // Hidden warp traps stay completely concealed on the minimap until sprung!
        if (!wp.revealed || !seen.data[Math.floor(wp.y) * sim.w + Math.floor(wp.x)]) continue;
        ctx.fillStyle = wp.color; ctx.beginPath(); ctx.arc(ox + wp.x * scale, oy + wp.y * scale, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      for (const m of sim.mines) {
        if (m.state === 'blown' || !seen.data[Math.floor(m.y) * sim.w + Math.floor(m.x)]) continue;
        ctx.fillStyle = m.state === 'armed' ? '#ff2035' : '#ff8c42';
        ctx.beginPath(); ctx.arc(ox + m.x * scale, oy + m.y * scale, m.state === 'armed' ? 3 : 2, 0, Math.PI * 2); ctx.fill();
      }

      // Safe Hiding Lockers (emerald safe-shelter squares once discovered!)
      for (const sp of sim.safeSpots) {
        const ix = Math.floor(sp.x), iy = Math.floor(sp.y);
        if (!seen.data[iy * sim.w + ix]) continue;
        ctx.fillStyle = sp.occupied ? '#ffd84a' : '#2aff9d';
        ctx.fillRect(ox + sp.x * scale - 2.3, oy + sp.y * scale - 2.3, 4.6, 4.6);
        ctx.strokeStyle = '#072217';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(ox + sp.x * scale - 2.3, oy + sp.y * scale - 2.3, 4.6, 4.6);
      }

      // Shards (once explored)
      ctx.fillStyle = '#ffe066';
      for (const k of sim.shards) {
        if (k.got) continue;
        const ix = Math.floor(k.x), iy = Math.floor(k.y);
        if (!seen.data[iy * sim.w + ix]) continue;
        ctx.beginPath();
        ctx.arc(ox + k.x * scale, oy + k.y * scale, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Alarm panels (once explored)
      for (const pn of sim.panels) {
        const ix = Math.floor(pn.x), iy = Math.floor(pn.y);
        if (!seen.data[iy * sim.w + ix]) continue;
        ctx.fillStyle = sim.panic.active ? '#ff3b4a' : '#ffb02e';
        ctx.fillRect(ox + pn.x * scale - 2.5, oy + pn.y * scale - 2.5, 5, 5);
      }

      // Exits & unrevealed fake doors look identical (prank-safe)
      for (const e of sim.exits) {
        const ix = Math.floor(e.x), iy = Math.floor(e.y);
        if (!seen.data[iy * sim.w + ix]) continue;
        ctx.fillStyle = sim.exitLocked ? '#ff3b4a' : '#4fe0d0';
        ctx.fillRect(ox + e.x * scale - 2.6, oy + e.y * scale - 2.6, 5.2, 5.2);
      }
      for (const f of sim.fakes) {
        if (f.ch === 'X' || f.state === 2) continue;
        const ix = Math.floor(f.x), iy = Math.floor(f.y);
        if (!seen.data[iy * sim.w + ix]) continue;
        ctx.fillStyle = '#4fe0d0';
        ctx.fillRect(ox + f.x * scale - 2.4, oy + f.y * scale - 2.4, 4.8, 4.8);
      }

      // Security cameras (when explored)
      for (const cam of sim.cams) {
        const ix = Math.floor(cam.x), iy = Math.floor(cam.y);
        if (!seen.data[iy * sim.w + ix]) continue;
        ctx.fillStyle = cam.alert > 0.2 ? '#ff3b4a' : '#ffb02e';
        ctx.beginPath();
        ctx.arc(ox + cam.x * scale, oy + cam.y * scale, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Boss Power Breakers (pulsing high-voltage signals so players can track sector power!)
      for (const fz of sim.fuses) {
        const fx = ox + fz.x * scale, fy = oy + fz.y * scale;
        ctx.fillStyle = fz.flipped ? '#3cff9d' : '#ffb838';
        ctx.beginPath();
        ctx.moveTo(fx, fy - 3.6); ctx.lineTo(fx + 3.2, fy); ctx.lineTo(fx, fy + 3.6); ctx.lineTo(fx - 3.2, fy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#14120a';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      // Boss Recon Hunter Drone
      if (sim.bossDrone) {
        const dr = sim.bossDrone;
        if (Math.hypot(dr.x - p.x, dr.y - p.y) < rad + 6 || dr.alert > 0.2) {
          const dx = ox + dr.x * scale, dy = oy + dr.y * scale;
          ctx.fillStyle = dr.stunT > 0 ? 'rgba(71,232,255,0.32)' : 'rgba(255,150,40,0.28)';
          ctx.beginPath(); ctx.moveTo(dx, dy); ctx.arc(dx, dy, 13, dr.yaw - 0.45, dr.yaw + 0.45); ctx.closePath(); ctx.fill();
          ctx.fillStyle = dr.stunT > 0 ? '#47e8ff' : '#ff9f2e';
          ctx.beginPath(); ctx.arc(dx, dy, 2.7, 0, Math.PI * 2); ctx.fill();
        }
      }

      // Patrolling Stalker hunter (visible on radar when nearby, searching, or chasing!)
      if (sim.stalker) {
        const st = sim.stalker;
        const dS = Math.hypot(st.x - p.x, st.y - p.y);
        if (dS < rad + 4.5 || st.state !== 'patrol') {
          const sx = ox + st.x * scale, sy = oy + st.y * scale;
          ctx.fillStyle = st.state === 'chase' ? 'rgba(255,40,60,0.36)' : st.state === 'search' ? 'rgba(255,150,40,0.30)' : 'rgba(255,60,80,0.22)';
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, 16, st.yaw - 0.5, st.yaw + 0.5); ctx.closePath(); ctx.fill();
          ctx.fillStyle = st.state === 'search' ? '#ff9f2e' : '#ff2e44';
          ctx.beginPath(); ctx.arc(sx, sy, 3.4, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke();
        }
      }

      // Best-run ghost
      const g = ghostRef.current;
      if (g) {
        ctx.fillStyle = 'rgba(143,232,255,0.75)';
        ctx.beginPath();
        ctx.arc(ox + g.x * scale, oy + g.y * scale, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Player position + camera view cone
      const cx = ox + p.x * scale;
      const cy = oy + p.y * scale;
      const yaw = yawRef.current;
      ctx.fillStyle = 'rgba(79,224,208,0.18)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 18, yaw - 0.52, yaw + 0.52);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent || '#4fe0d0';
      ctx.beginPath();
      ctx.arc(cx, cy, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    };

    draw();
    const t = window.setInterval(draw, 90);
    return () => clearInterval(t);
  }, [simRef, ghostRef, yawRef, horror, accent]);

  return (
    <div
      className="minimap"
      aria-label="Tactical minimap"
      title={touch ? 'Tap to hide tactical map' : 'Tactical map (press M or click to toggle)'}
      onClick={(e: any) => { e.stopPropagation(); onToggle?.(); }}
    >
      <canvas ref={cvRef} className="minimapCv" />
      {!touch && <span className="minimapKey">M</span>}
    </div>
  );
}
