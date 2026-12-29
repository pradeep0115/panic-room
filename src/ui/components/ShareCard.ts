// Renders a 1200x630 shareable PNG Run Score Card and invokes native Web Share API or PNG download.
import { fmtTime } from './ui';

export interface ShareCardInfo {
  modeTitle: string;
  levelName: string;
  worldName: string;
  nickname: string;
  rankName: string;
  time: number | null;
  score: number;
  stars: number;
  deaths: number;
  nearMisses: number;
  rooms?: number;
  accent: string;
}

export async function shareRunCard(info: ShareCardInfo): Promise<'shared' | 'downloaded' | 'failed'> {
  try {
    const W = 1200, H = 630;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d')!;

    // Deep atmospheric bunker gradient
    const bg = ctx.createRadialGradient(W * 0.72, H * 0.45, 30, W * 0.5, H * 0.5, W * 0.78);
    bg.addColorStop(0, '#142334'); bg.addColorStop(0.55, '#080e17'); bg.addColorStop(1, '#04060b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // Subtle architectural grid lines
    ctx.strokeStyle = 'rgba(79,224,208,0.08)'; ctx.lineWidth = 1.5;
    for (let x = 0; x <= W; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    // Accent glow halo
    const glow = ctx.createRadialGradient(W * 0.82, H * 0.28, 10, W * 0.82, H * 0.28, 380);
    glow.addColorStop(0, 'rgba(79,224,208,0.28)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

    // Outer glass card frame
    ctx.strokeStyle = info.accent || '#4fe0d0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(32, 32, W - 64, H - 64, 24); ctx.stroke();

    // Header brand + mode pill
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ebf3fa'; ctx.fillText('PANIC', 72, 112);
    ctx.fillStyle = '#ff3b4a'; ctx.fillText('ROOM', 222, 112);

    ctx.fillStyle = 'rgba(79,224,208,0.16)';
    ctx.strokeStyle = 'rgba(79,224,208,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(72, 134, 340, 38, 19); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7bf5e8'; ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(info.modeTitle.toUpperCase(), 92, 159);

    // Level & world headline
    ctx.fillStyle = '#ffffff'; ctx.font = '900 58px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(info.levelName, 72, 250);
    ctx.fillStyle = '#94a8bc'; ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${info.worldName.toUpperCase()}  ·  ${info.nickname} (${info.rankName})`, 72, 294);

    // Stars
    if (info.stars > 0) {
      ctx.font = '900 54px "Segoe UI", system-ui, sans-serif';
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < info.stars ? '#ffd23f' : '#263442';
        ctx.fillText('★', 72 + i * 58, 372);
      }
    }

    // Stat boxes
    const stats: [string, string][] = info.rooms != null
      ? [['ROOMS', String(info.rooms)], ['SCORE', String(info.score)], ['NEAR MISS', String(info.nearMisses)], ['TIME', fmtTime(info.time)]]
      : [['TIME', fmtTime(info.time)], ['SCORE', String(info.score)], ['DEATHS', String(info.deaths)], ['NEAR MISS', String(info.nearMisses)]];
    stats.forEach(([label, val], idx) => {
      const bx = 72 + idx * 265, by = 415;
      ctx.fillStyle = 'rgba(12,18,26,0.88)';
      ctx.strokeStyle = 'rgba(110,165,195,0.32)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(bx, by, 244, 114, 16); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#94a8bc'; ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(label, bx + 20, by + 36);
      ctx.fillStyle = '#4fe0d0'; ctx.font = '900 40px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(val, bx + 20, by + 88);
    });

    // Footer URL
    ctx.fillStyle = '#73879c'; ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('PLAY FREE: wild-bread-730e.pg5890168.workers.dev', 72, 576);

    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
    if (!blob) return 'failed';
    const file = new File([blob], `panic-room-${Date.now()}.png`, { type: 'image/png' });
    const nav = navigator as any;
    if (nav.canShare?.({ files: [file] }) && nav.share) {
      await nav.share({
        title: `PANIC ROOM — ${info.levelName}`,
        text: `Escaped ${info.levelName} with ${info.score} pts in PANIC ROOM!`,
        files: [file],
      });
      return 'shared';
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
