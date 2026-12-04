import { FormationId, RivalPolisDef } from './types';

export const WAR_MAP_W = 560;
export const WAR_MAP_H = 220;

export const WAR_CAPITAL_POS = { x: 110, y: 126 };

export const WAR_RIVAL_NODES: { x: number; y: number }[] = [
  { x: 318, y: 66 },
  { x: 446, y: 124 },
  { x: 332, y: 174 },
];

/**
 * Renders an interactive 3D Strategic Campaign War Map for the War tab:
 * - Sunlit tactical diorama table over continent_diorama.jpg
 * - Animated marching routes from your Capital to the 3 Rival Strongholds
 * - Miniature fortified camps, waving crimson/blue banners, formation counter rings, and conquered crowns!
 */
export function renderWarCampaignMap(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null,
  rivals: RivalPolisDef[],
  selectedFormation: FormationId,
  lang: 'en' | 'zh',
  timeSec: number
): void {
  const w = WAR_MAP_W;
  const h = WAR_MAP_H;

  // 1. Cropped continental diorama backdrop with warm war-table grading
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    ctx.drawImage(bgImg, 0, bgImg.naturalHeight * 0.2, bgImg.naturalWidth, bgImg.naturalHeight * 0.52, 0, 0, w, h);
  } else {
    ctx.fillStyle = '#4b6b45';
    ctx.fillRect(0, 0, w, h);
  }

  // Strategic war-table parchment vignette + subtle grid lines
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, 'rgba(20, 32, 52, 0.35)');
  grad.addColorStop(0.5, 'rgba(64, 42, 18, 0.16)');
  grad.addColorStop(1, 'rgba(46, 16, 16, 0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle compass rose in bottom-left
  drawCompassRose(ctx, 44, h - 38, 22);

  // 2. Animated Marching Routes from Your Capital to each Rival Stronghold
  rivals.slice(0, 3).forEach((r, idx) => {
    const target = WAR_RIVAL_NODES[idx];
    const beats =
      (selectedFormation === 'phalanx' && r.formation === 'cavalry') ||
      (selectedFormation === 'cavalry' && r.formation === 'volley') ||
      (selectedFormation === 'volley' && r.formation === 'phalanx');

    ctx.save();
    ctx.strokeStyle = r.conquered
      ? 'rgba(74, 222, 128, 0.65)'
      : beats
      ? 'rgba(250, 204, 21, 0.88)'
      : 'rgba(248, 113, 113, 0.78)';
    ctx.lineWidth = r.conquered ? 2.5 : 3.2;
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -timeSec * (r.conquered ? 8 : 24);
    ctx.beginPath();
    ctx.moveTo(WAR_CAPITAL_POS.x + 14, WAR_CAPITAL_POS.y);
    const midX = (WAR_CAPITAL_POS.x + target.x) / 2;
    const midY = (WAR_CAPITAL_POS.y + target.y) / 2 - (idx === 0 ? 18 : idx === 2 ? -18 : 10);
    ctx.quadraticCurveTo(midX, midY, target.x - 16, target.y);
    ctx.stroke();

    // Animated marching spearhead dot along route for unconquered rivals
    if (!r.conquered) {
      const t = (timeSec * 0.45 + idx * 0.33) % 1;
      const omt = 1 - t;
      const px = omt * omt * (WAR_CAPITAL_POS.x + 14) + 2 * omt * t * midX + t * t * (target.x - 16);
      const py = omt * omt * WAR_CAPITAL_POS.y + 2 * omt * t * midY + t * t * target.y;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(px, py, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  // 3. Draw Your Capital Fortress (Left)
  drawWarStronghold(
    ctx,
    WAR_CAPITAL_POS.x,
    WAR_CAPITAL_POS.y,
    true,
    false,
    lang === 'zh' ? '我方王都' : 'YOUR REALM',
    'boss',
    timeSec,
    false
  );

  // 4. Draw the 3 Frontier Rival Strongholds
  rivals.slice(0, 3).forEach((r, idx) => {
    const node = WAR_RIVAL_NODES[idx];
    const beats =
      (selectedFormation === 'phalanx' && r.formation === 'cavalry') ||
      (selectedFormation === 'cavalry' && r.formation === 'volley') ||
      (selectedFormation === 'volley' && r.formation === 'phalanx');
    const shortName = lang === 'zh' ? r.name.zh : r.name.en;
    drawWarStronghold(ctx, node.x, node.y, false, !!r.conquered, shortName, r.tier, timeSec + idx, beats);
  });
}

function drawCompassRose(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(254, 243, 199, 0.32)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r - 4);
  ctx.lineTo(cx, cy + r + 4);
  ctx.moveTo(cx - r - 4, cy);
  ctx.lineTo(cx + r + 4, cy);
  ctx.stroke();
  ctx.restore();
}

function drawWarStronghold(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isPlayer: boolean,
  conquered: boolean,
  label: string,
  tier: RivalPolisDef['tier'],
  timeSec: number,
  isCountered: boolean
): void {
  ctx.save();

  // Pulsing tactical ring
  const pulse = 22 + Math.sin(timeSec * 4.5) * 3.5;
  ctx.strokeStyle = isPlayer
    ? 'rgba(96, 165, 250, 0.85)'
    : conquered
    ? 'rgba(74, 222, 128, 0.78)'
    : isCountered
    ? 'rgba(250, 204, 21, 0.92)'
    : 'rgba(248, 113, 113, 0.85)';
  ctx.lineWidth = isCountered ? 3 : 2.2;
  ctx.beginPath();
  ctx.ellipse(x, y + 6, pulse, pulse * 0.52, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 20, 28, 0.42)';
  ctx.beginPath();
  ctx.ellipse(x, y + 7, 20, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Miniature 3D Keep / Camp silhouette
  const wallCol = isPlayer ? '#e2e8f0' : conquered ? '#bbf7d0' : tier === 'boss' ? '#475569' : '#d6b48a';
  const roofCol = isPlayer ? '#2563eb' : conquered ? '#16a34a' : tier === 'boss' ? '#991b1b' : '#dc2626';

  ctx.fillStyle = wallCol;
  ctx.beginPath();
  ctx.roundRect(x - 16, y - 14, 32, 20, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(x, y - 14, 16, 20);

  // Twin side turrets for Boss / Player
  if (isPlayer || tier === 'boss') {
    ctx.fillStyle = wallCol;
    ctx.fillRect(x - 20, y - 22, 9, 26);
    ctx.fillRect(x + 11, y - 22, 9, 26);
    ctx.fillStyle = roofCol;
    ctx.beginPath();
    ctx.moveTo(x - 22, y - 22);
    ctx.lineTo(x - 15.5, y - 31);
    ctx.lineTo(x - 9, y - 22);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 9, y - 22);
    ctx.lineTo(x + 15.5, y - 31);
    ctx.lineTo(x + 22, y - 22);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = roofCol;
    ctx.beginPath();
    ctx.moveTo(x - 19, y - 14);
    ctx.lineTo(x, y - 27);
    ctx.lineTo(x + 19, y - 14);
    ctx.closePath();
    ctx.fill();
  }

  // Waving faction banner
  const wave = Math.sin(timeSec * 7) * 2.8;
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y - 18);
  ctx.lineTo(x, y - 36);
  ctx.stroke();
  ctx.fillStyle = roofCol;
  ctx.beginPath();
  ctx.moveTo(x, y - 36);
  ctx.lineTo(x + 15, y - 33 + wave);
  ctx.lineTo(x + 13, y - 26 + wave);
  ctx.lineTo(x, y - 27);
  ctx.closePath();
  ctx.fill();

  // Crisp Nameplate Tag below fortress
  ctx.font = '800 11px Inter, -apple-system, sans-serif';
  const tw = ctx.measureText(label).width + 14;
  ctx.fillStyle = isPlayer
    ? 'rgba(30, 58, 138, 0.9)'
    : conquered
    ? 'rgba(21, 128, 61, 0.9)'
    : 'rgba(24, 24, 36, 0.88)';
  ctx.beginPath();
  ctx.roundRect(x - tw / 2, y + 13, tw, 18, 6);
  ctx.fill();
  ctx.strokeStyle = isCountered && !conquered ? '#fde047' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(conquered ? `✓ ${label}` : label, x, y + 26);

  ctx.restore();
}
