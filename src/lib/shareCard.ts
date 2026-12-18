import { formatEnergy, formatScore, type RankName, type RunSummary } from './scoring';

export const RANK_COLORS: Record<RankName, string> = {
  Bronze: '#e0955a',
  Silver: '#cbd5e1',
  Gold: '#fbbf24',
  Cosmic: '#c4b5fd',
};

export interface ShareCardOptions {
  summary: RunSummary;
  presetName: string;
  dateLabel: string;
  playerName?: string;
  url: string;
  backdrop?: HTMLCanvasElement | null;
}

const W = 1200;
const H = 630;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderShareCard(opts: ShareCardOptions): HTMLCanvasElement {
  const { summary } = opts;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#06080d';
  ctx.fillRect(0, 0, W, H);

  if (opts.backdrop && opts.backdrop.width > 0) {
    const bw = opts.backdrop.width;
    const bh = opts.backdrop.height;
    const scale = Math.max(W / bw, H / bh);
    const dw = bw * scale;
    const dh = bh * scale;
    ctx.globalAlpha = 0.6;
    ctx.drawImage(opts.backdrop, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.globalAlpha = 1;
  }

  const shade = ctx.createLinearGradient(0, 0, W, 0);
  shade.addColorStop(0, 'rgba(6,8,13,0.94)');
  shade.addColorStop(0.55, 'rgba(6,8,13,0.72)');
  shade.addColorStop(1, 'rgba(6,8,13,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  const rankColor = RANK_COLORS[summary.rank];

  // Header
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#7dd3fc';
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText('ORBIT & CHAOS LAB', 64, 82);
  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 22px ${FONT}`;
  const modeLabel = summary.mode === 'round' ? '60-second round' : summary.mode === 'daily' ? 'Daily challenge' : 'Endless run';
  ctx.fillText(`${modeLabel}  ·  ${opts.presetName}`, 64, 118);

  // Score
  ctx.fillStyle = '#94a3b8';
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText('CHAOS SCORE', 64, 222);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 156px ${FONT}`;
  ctx.shadowColor = rankColor;
  ctx.shadowBlur = 36;
  ctx.fillText(formatScore(summary.total), 58, 360);
  ctx.shadowBlur = 0;

  // Rank pill
  ctx.font = `800 34px ${FONT}`;
  const rankText = `${summary.rank.toUpperCase()} RANK`;
  const pillW = ctx.measureText(rankText).width + 56;
  roundRect(ctx, 64, 392, pillW, 64, 32);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = rankColor;
  ctx.stroke();
  ctx.fillStyle = rankColor;
  ctx.fillText(rankText, 92, 438);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText(`Biggest bang: ${formatEnergy(summary.biggestImpact)}`, 64, 510);
  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 22px ${FONT}`;
  ctx.fillText(`${summary.collisions} collisions  ·  best chain x${summary.bestChain}  ·  peak combo x${summary.peakMultiplier}`, 64, 548);

  // Breakdown card
  const cx = 760;
  const cy = 120;
  const cw = 376;
  roundRect(ctx, cx, cy, cw, 390, 28);
  ctx.fillStyle = 'rgba(15,23,42,0.78)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.stroke();

  const rows: Array<{ label: string; value: number; color: string }> = [
    { label: 'Destruction', value: summary.destruction, color: '#fbbf24' },
    { label: 'Energy', value: summary.energy, color: '#38bdf8' },
    { label: 'Chaos', value: summary.chaos, color: '#f472b6' },
    { label: 'Survival', value: summary.survival, color: '#4ade80' },
  ];
  const max = Math.max(1, ...rows.map((r) => r.value));
  ctx.fillStyle = '#94a3b8';
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText('BREAKDOWN', cx + 32, cy + 52);
  rows.forEach((row, i) => {
    const y = cy + 104 + i * 74;
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText(row.label, cx + 32, y);
    ctx.textAlign = 'right';
    ctx.fillText(formatScore(row.value), cx + cw - 32, y);
    ctx.textAlign = 'left';
    roundRect(ctx, cx + 32, y + 14, cw - 64, 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fill();
    const fillW = Math.max(12, ((cw - 64) * row.value) / max);
    roundRect(ctx, cx + 32, y + 14, fillW, 12, 6);
    ctx.fillStyle = row.color;
    ctx.fill();
  });

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = `500 20px ${FONT}`;
  const who = opts.playerName ? `${opts.playerName}  ·  ` : '';
  ctx.fillText(`${who}${opts.dateLabel}`, 64, 598);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText(opts.url, W - 64, 598);
  ctx.textAlign = 'left';

  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

/** Use the native share sheet when it supports files, otherwise download the PNG. */
export async function shareOrDownloadCard(canvas: HTMLCanvasElement, text: string): Promise<'shared' | 'downloaded' | 'failed'> {
  const blob = await canvasToBlob(canvas);
  if (!blob) return 'failed';
  const file = new File([blob], 'chaos-score.png', { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  try {
    if (nav.canShare?.({ files: [file] }) && nav.share) {
      await nav.share({ files: [file], text });
      return 'shared';
    }
  } catch {
    // user cancelled or share failed: fall through to download
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chaos-score-${Date.now()}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}
