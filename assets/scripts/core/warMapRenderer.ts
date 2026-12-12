import { create2DCanvas, get2DContext, isDrawableImage } from './canvas2d';
import { t, tr } from './i18n';
import { FormationId, Lang, RivalPolisDef } from './types';

export const WAR_MAP_W = 560;
export const WAR_MAP_H = 220;

export const WAR_CAPITAL_POS = { x: 102, y: 122 };

export const WAR_RIVAL_NODES: { x: number; y: number }[] = [
  { x: 274, y: 62 },
  { x: 462, y: 108 },
  { x: 348, y: 174 },
];

export type WarStrongholdStyle = 'ally' | 'bronze' | 'red' | 'obsidian';

export type WarPixelSpriteMap = Record<string, HTMLImageElement | HTMLCanvasElement | null | undefined>;

const fallbackStrongholdCache: Partial<Record<WarStrongholdStyle, HTMLCanvasElement>> = {};

/**
 * Generates a crisp 32×28 integer-pixel Octopath HD-2D fallback stronghold sprite
 * (used only until `@pixel-builder`'s 128×112 PNG sprites are loaded — ZERO smooth vector castles!).
 */
function getFallbackStrongholdSprite(style: WarStrongholdStyle): HTMLCanvasElement {
  const existing = fallbackStrongholdCache[style];
  if (existing) return existing;

  const canvas = create2DCanvas(32, 28);
  const ctx = get2DContext(canvas);
  ctx.imageSmoothingEnabled = false;

  const palettes: Record<
    WarStrongholdStyle,
    {
      out: string;
      wallL: string;
      wallR: string;
      roofL: string;
      roofR: string;
      trim: string;
      gate: string;
      glow: string;
    }
  > = {
    ally: {
      out: '#1e160d',
      wallL: '#efe5d0',
      wallR: '#c6b492',
      roofL: '#3b82f6',
      roofR: '#1d4ed8',
      trim: '#fbbf24',
      gate: '#3b2412',
      glow: '#fef08a',
    },
    bronze: {
      out: '#24170c',
      wallL: '#d9b583',
      wallR: '#9c7344',
      roofL: '#d97706',
      roofR: '#92400e',
      trim: '#fde68a',
      gate: '#2e1a0c',
      glow: '#fdba74',
    },
    red: {
      out: '#241214',
      wallL: '#d6c8bc',
      wallR: '#99897c',
      roofL: '#ef4444',
      roofR: '#991b1b',
      trim: '#fca5a5',
      gate: '#2b1315',
      glow: '#fca5a5',
    },
    obsidian: {
      out: '#120d1a',
      wallL: '#5b566e',
      wallR: '#373247',
      roofL: '#9333ea',
      roofR: '#581c87',
      trim: '#f59e0b',
      gate: '#1a0a16',
      glow: '#fb923c',
    },
  };

  const p = palettes[style];
  const px = (x: number, y: number, w: number, h: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };

  // Stone base plinth & outline
  px(3, 22, 26, 4, p.out);
  px(4, 23, 24, 2, p.wallR);

  // Main keep walls
  px(7, 11, 18, 12, p.out);
  px(8, 12, 9, 10, p.wallL);
  px(17, 12, 7, 10, p.wallR);

  // Twin flank towers (taller on ally & obsidian boss citadels)
  const tall = style === 'ally' || style === 'obsidian';
  const ty = tall ? 6 : 9;
  const th = tall ? 17 : 14;
  // Left tower
  px(3, ty, 7, th, p.out);
  px(4, ty + 1, 3, th - 2, p.wallL);
  px(7, ty + 1, 2, th - 2, p.wallR);
  // Right tower
  px(22, ty, 7, th, p.out);
  px(23, ty + 1, 3, th - 2, p.wallL);
  px(26, ty + 1, 2, th - 2, p.wallR);

  // Battlement crenelations along center wall
  for (let cx = 10; cx <= 20; cx += 3) {
    px(cx, 10, 2, 2, p.out);
    px(cx, 11, 1, 1, p.wallL);
  }

  // Stepped pixel pitched roofs on flank towers
  const drawRoof = (rx: number, ry: number) => {
    px(rx - 1, ry, 9, 2, p.out);
    px(rx, ry, 4, 1, p.roofL);
    px(rx + 4, ry, 3, 1, p.roofR);
    px(rx, ry - 2, 7, 2, p.out);
    px(rx + 1, ry - 1, 3, 1, p.roofL);
    px(rx + 4, ry - 1, 2, 1, p.roofR);
    px(rx + 2, ry - 4, 3, 2, p.out);
    px(rx + 3, ry - 3, 1, 1, p.trim);
  };
  drawRoof(3, ty);
  drawRoof(22, ty);

  // Central domed/pitched spire
  const spy = tall ? 4 : 7;
  px(10, spy + 4, 12, 3, p.out);
  px(11, spy + 5, 5, 1, p.roofL);
  px(16, spy + 5, 5, 1, p.roofR);
  px(12, spy + 2, 8, 2, p.out);
  px(13, spy + 3, 3, 1, p.roofL);
  px(16, spy + 3, 3, 1, p.roofR);
  px(14, spy, 4, 2, p.out);
  px(15, spy + 1, 2, 1, p.trim);

  // Arched gatehouse & glowing slit windows / torches
  px(13, 16, 6, 7, p.out);
  px(14, 17, 4, 5, p.gate);
  px(15, 15, 2, 1, p.trim);
  // Warm lit torch braziers flanking gate
  px(11, 18, 1, 2, p.glow);
  px(20, 18, 1, 2, p.glow);
  // Tower windows
  px(5, ty + 4, 2, 2, p.glow);
  px(25, ty + 4, 2, 2, p.glow);

  fallbackStrongholdCache[style] = canvas;
  return canvas;
}

function resolveStrongholdSprite(
  style: WarStrongholdStyle,
  pixelSprites?: WarPixelSpriteMap
): HTMLImageElement | HTMLCanvasElement {
  if (pixelSprites) {
    const keyMap: Record<WarStrongholdStyle, string[]> = {
      ally: ['pixel_stronghold_ally', 'pixel_capital_hd2d'],
      bronze: ['pixel_stronghold_bronze'],
      red: ['pixel_stronghold_red'],
      obsidian: ['pixel_stronghold_obsidian'],
    };
    for (const k of keyMap[style]) {
      const candidate = pixelSprites[k];
      if (isDrawableImage(candidate)) {
        return candidate;
      }
    }
  }
  return getFallbackStrongholdSprite(style);
}

function evaluateRouteMatchup(selectedFormation: FormationId, rivalFormation: FormationId): {
  beats: boolean;
  loses: boolean;
} {
  const beats =
    (selectedFormation === 'phalanx' && rivalFormation === 'cavalry') ||
    (selectedFormation === 'cavalry' && rivalFormation === 'volley') ||
    (selectedFormation === 'volley' && rivalFormation === 'phalanx');
  const loses =
    (rivalFormation === 'phalanx' && selectedFormation === 'cavalry') ||
    (rivalFormation === 'cavalry' && selectedFormation === 'volley') ||
    (rivalFormation === 'volley' && selectedFormation === 'phalanx');
  return { beats, loses };
}

/**
 * Renders the STATIC base layer of the Octopath HD-2D Tactical Campaign War Map (cached offscreen
 * when rival/conquest/formation/lang state hasn't changed so scrolling costs 0 map redraws!):
 * - Sunlit continent backdrop, sepia depth glaze, pixel cartography grid, god-ray & compass rose
 * - Static dotted tactical marching tracks
 * - All 4 HD-2D Pixel Stronghold sprites (Capital + 3 Rivals, depth-sorted), flag poles,
 *   static Boss tag & crisp stepped-pixel nameplate ribbons
 */
export function renderWarCampaignMapStatic(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null,
  rivals: RivalPolisDef[],
  selectedFormation: FormationId,
  lang: Lang,
  pixelSprites?: WarPixelSpriteMap,
  enemyPortraits?: Record<string, HTMLImageElement | HTMLCanvasElement | null>
): void {
  const w = WAR_MAP_W;
  const h = WAR_MAP_H;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Sunlit Continental Tactical Table Backdrop with warm HD-2D grading
  if (isDrawableImage(bgImg)) {
    const iw = bgImg.naturalWidth || bgImg.width || 0;
    const ih = bgImg.naturalHeight || bgImg.height || 0;
    ctx.drawImage(bgImg, 0, ih * 0.19, iw, ih * 0.54, 0, 0, w, h);
  } else {
    ctx.fillStyle = '#3f5a3a';
    ctx.fillRect(0, 0, w, h);
  }

  // Warm Octopath tactical parchment-sepia depth glaze
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, 'rgba(18, 28, 48, 0.44)');
  grad.addColorStop(0.48, 'rgba(72, 46, 20, 0.18)');
  grad.addColorStop(1, 'rgba(42, 14, 18, 0.48)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle pixel grid tactical cartography lines (every 28px)
  ctx.fillStyle = 'rgba(254, 243, 199, 0.06)';
  for (let gx = 28; gx < w; gx += 28) {
    ctx.fillRect(gx, 0, 1, h);
  }
  for (let gy = 28; gy < h; gy += 28) {
    ctx.fillRect(0, gy, w, 1);
  }

  // Diagonal HD-2D sunlit god-ray wash from top-left
  ctx.save();
  const rayGrad = ctx.createLinearGradient(0, 0, w * 0.58, h * 0.72);
  rayGrad.addColorStop(0, 'rgba(254, 240, 138, 0.16)');
  rayGrad.addColorStop(0.55, 'rgba(254, 240, 138, 0.04)');
  rayGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = rayGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.46, 0);
  ctx.lineTo(w * 0.72, h);
  ctx.lineTo(w * 0.12, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp pixel compass rose in bottom-left
  drawPixelCompassRose(ctx, 38, h - 34);

  // 2. Static Stepped Pixel Dotted Marching Paths from Capital to each Rival Stronghold
  rivals.slice(0, 3).forEach((r, idx) => {
    const target = WAR_RIVAL_NODES[idx];
    const { beats, loses } = evaluateRouteMatchup(selectedFormation, r.formation);

    const sx = WAR_CAPITAL_POS.x + 24;
    const sy = WAR_CAPITAL_POS.y;
    const ex = target.x - 24;
    const ey = target.y;
    const midX = (sx + ex) * 0.5;
    const midY = (sy + ey) * 0.5 - (idx === 0 ? 20 : idx === 2 ? -18 : 10);

    const dotCol = r.conquered
      ? '#4ade80'
      : beats
      ? '#fde047'
      : loses
      ? '#f87171'
      : '#fbbf24';

    const steps = 16;
    for (let s = 0; s < steps; s++) {
      const u = (s + 0.5) / steps;
      if (u < 0.04 || u > 0.96) continue;
      const omt = 1 - u;
      const px = Math.round((omt * omt * sx + 2 * omt * u * midX + u * u * ex) / 2) * 2;
      const py = Math.round((omt * omt * sy + 2 * omt * u * midY + u * u * ey) / 2) * 2;
      ctx.fillStyle = 'rgba(24, 16, 10, 0.78)';
      ctx.fillRect(px - 3, py - 3, 6, 6);
      ctx.fillStyle = dotCol;
      ctx.fillRect(px - 2, py - 2, 4, 4);
    }
  });

  // 3. Static Your Capital Pixel Stronghold (Left)
  drawPixelStrongholdStatic(ctx, {
    x: WAR_CAPITAL_POS.x,
    y: WAR_CAPITAL_POS.y,
    style: 'ally',
    isPlayer: true,
    isGreatEmpire: false,
    conquered: false,
    label: tr('war.your_realm_map', undefined, lang),
    tier: 'boss',
    formation: selectedFormation,
    isCountered: false,
    isWeak: false,
    lang,
    pixelSprites,
  });

  // 4. Static 3 Frontier Rival Pixel Strongholds (depth-sorted by y)
  const rivalOrder = rivals
    .slice(0, 3)
    .map((r, idx) => ({ r, idx, node: WAR_RIVAL_NODES[idx] }))
    .sort((a, b) => a.node.y - b.node.y);

  for (const { r, node } of rivalOrder) {
    const { beats, loses } = evaluateRouteMatchup(selectedFormation, r.formation);
    const style: WarStrongholdStyle = r.strongholdTheme
      ? r.strongholdTheme
      : r.tier === 'boss'
      ? 'obsidian'
      : r.tier === 'easy'
      ? 'bronze'
      : 'red';
    const genPortrait =
      r.isGreatEmpire && r.enemyGeneralId && enemyPortraits
        ? enemyPortraits[r.enemyGeneralId] ?? null
        : null;

    drawPixelStrongholdStatic(ctx, {
      x: node.x,
      y: node.y,
      style,
      isPlayer: false,
      isGreatEmpire: Boolean(r.isGreatEmpire),
      conquered: Boolean(r.conquered),
      label: t(r.name, lang),
      tier: r.tier,
      formation: r.formation,
      isCountered: beats,
      isWeak: loses,
      lang,
      pixelSprites,
      generalPortrait: genPortrait,
    });
  }

  ctx.restore();
}

/**
 * Lightweight animated pulse overlay drawn at <=15Hz on top of the cached static War Map:
 * - Animated marching pixel vanguard markers along unconquered routes
 * - Subtle pulsing tactical base ring accents, flickering 2×2 torch embers, 3-frame waving pennants,
 *   and bobbing `▲ +35%` counter callout!
 */
export function renderWarCampaignMapPulseOverlay(
  ctx: CanvasRenderingContext2D,
  rivals: RivalPolisDef[],
  selectedFormation: FormationId,
  timeSec: number
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Marching pixel vanguard markers & animated Civ V golden Trade Caravans!
  rivals.slice(0, 3).forEach((r, idx) => {
    const target = WAR_RIVAL_NODES[idx];
    const sx = WAR_CAPITAL_POS.x + 24;
    const sy = WAR_CAPITAL_POS.y;
    const ex = target.x - 24;
    const ey = target.y;
    const midX = (sx + ex) * 0.5;
    const midY = (sy + ey) * 0.5 - (idx === 0 ? 20 : idx === 2 ? -18 : 10);

    // Animated golden trade caravan wagon shuttling back and forth on active diplomatic trade routes!
    if (r.diplomacy?.tradeActive) {
      const cyc = (timeSec * 0.28 + idx * 0.37) % 2;
      const tt = cyc <= 1 ? cyc : 2 - cyc;
      const ott = 1 - tt;
      const cx = Math.round(ott * ott * sx + 2 * ott * tt * midX + tt * tt * ex);
      const cy = Math.round(ott * ott * sy + 2 * ott * tt * midY + tt * tt * ey);
      // Golden glow trail + pixel caravan wagon
      ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.fillRect(cx - 7, cy - 6, 14, 12);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(cx - 5, cy - 4, 10, 8);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(cx - 4, cy - 3, 8, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 2, cy - 2, 4, 2);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(cx - 4, cy + 2, 2, 2);
      ctx.fillRect(cx + 2, cy + 2, 2, 2);
      return;
    }

    if (r.conquered) return;
    const { beats } = evaluateRouteMatchup(selectedFormation, r.formation);
    const mt = (timeSec * 0.42 + idx * 0.31) % 1;
    const omt = 1 - mt;
    const mx = Math.round(omt * omt * sx + 2 * omt * mt * midX + mt * mt * ex);
    const my = Math.round(omt * omt * sy + 2 * omt * mt * midY + mt * mt * ey);
    ctx.fillStyle = '#24160b';
    ctx.fillRect(mx - 4, my - 4, 8, 8);
    ctx.fillStyle = beats ? '#fef08a' : '#fca5a5';
    ctx.fillRect(mx - 3, my - 3, 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx - 1, my - 1, 2, 2);
  });

  // 2. Player Capital dynamic pennant + torch embers
  drawPixelStrongholdPulse(ctx, {
    x: WAR_CAPITAL_POS.x,
    y: WAR_CAPITAL_POS.y,
    isPlayer: true,
    isGreatEmpire: false,
    conquered: false,
    tier: 'boss',
    timeSec,
    isCountered: false,
    isWeak: false,
  });

  // 3. Frontier Rivals dynamic pennants, embers, pulsing ring & counter callout
  rivals.slice(0, 3).forEach((r, idx) => {
    const node = WAR_RIVAL_NODES[idx];
    const { beats, loses } = evaluateRouteMatchup(selectedFormation, r.formation);
    drawPixelStrongholdPulse(ctx, {
      x: node.x,
      y: node.y,
      isPlayer: false,
      isGreatEmpire: Boolean(r.isGreatEmpire),
      conquered: Boolean(r.conquered),
      tier: r.tier,
      timeSec: timeSec + idx * 0.7,
      isCountered: beats,
      isWeak: loses,
    });
  });

  ctx.restore();
}

/**
 * Full single-call Octopath HD-2D Tactical Campaign War Map renderer (static + animated pulse).
 */
export function renderWarCampaignMap(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null,
  rivals: RivalPolisDef[],
  selectedFormation: FormationId,
  lang: Lang,
  timeSec: number,
  pixelSprites?: WarPixelSpriteMap,
  enemyPortraits?: Record<string, HTMLImageElement | HTMLCanvasElement | null>
): void {
  renderWarCampaignMapStatic(ctx, bgImg, rivals, selectedFormation, lang, pixelSprites, enemyPortraits);
  renderWarCampaignMapPulseOverlay(ctx, rivals, selectedFormation, timeSec);
}

function drawPixelCompassRose(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const rx = Math.round(cx);
  const ry = Math.round(cy);

  // Outer stepped pixel ring
  ctx.fillStyle = 'rgba(254, 243, 199, 0.22)';
  ctx.fillRect(rx - 14, ry - 1, 28, 2);
  ctx.fillRect(rx - 1, ry - 14, 2, 28);
  ctx.fillRect(rx - 8, ry - 12, 16, 2);
  ctx.fillRect(rx - 8, ry + 10, 16, 2);
  ctx.fillRect(rx - 12, ry - 8, 2, 16);
  ctx.fillRect(rx + 10, ry - 8, 2, 16);

  // Center golden compass star
  ctx.fillStyle = 'rgba(253, 224, 71, 0.65)';
  ctx.fillRect(rx - 3, ry - 3, 6, 6);
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(rx - 1, ry - 7, 2, 14);
  ctx.fillRect(rx - 7, ry - 1, 14, 2);
  ctx.restore();
}

function drawPixelFormationPip(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  formation: FormationId,
  color: string
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.fillStyle = color;
  if (formation === 'phalanx') {
    // Crisp 6×7 pixel heater shield
    ctx.fillRect(x - 3, y - 3, 6, 4);
    ctx.fillRect(x - 2, y + 1, 4, 2);
    ctx.fillRect(x - 1, y + 3, 2, 1);
  } else if (formation === 'cavalry') {
    // Crisp pixel lightning / lance chevron
    ctx.fillRect(x - 1, y - 4, 3, 2);
    ctx.fillRect(x - 3, y - 2, 4, 2);
    ctx.fillRect(x - 1, y, 4, 2);
    ctx.fillRect(x - 2, y + 2, 3, 2);
  } else {
    // Crisp pixel bow & arrow
    ctx.fillRect(x - 3, y - 3, 2, 6);
    ctx.fillRect(x - 1, y - 4, 2, 1);
    ctx.fillRect(x - 1, y + 3, 2, 1);
    ctx.fillRect(x - 2, y - 1, 6, 2);
    ctx.fillRect(x + 2, y - 2, 2, 4);
  }
}

function drawPixelStrongholdStatic(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    style: WarStrongholdStyle;
    isPlayer: boolean;
    isGreatEmpire: boolean;
    conquered: boolean;
    label: string;
    tier: RivalPolisDef['tier'];
    formation: FormationId;
    isCountered: boolean;
    isWeak: boolean;
    lang: Lang;
    pixelSprites?: WarPixelSpriteMap;
    generalPortrait?: HTMLImageElement | HTMLCanvasElement | null;
  }
): void {
  const {
    x,
    y,
    style,
    isPlayer,
    isGreatEmpire,
    conquered,
    label,
    tier,
    formation,
    isCountered,
    isWeak,
    lang,
    pixelSprites,
    generalPortrait,
  } = opts;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  const rx = Math.round(x);
  const ry = Math.round(y);
  const isGrand = isPlayer || tier === 'boss' || isGreatEmpire;

  // 1. Warm HD-2D Torchlight / Imperial Gold-Crimson Ambient Halo on the ground
  const haloR = isGreatEmpire ? 52 : isGrand ? 40 : 32;
  const haloGrad = ctx.createRadialGradient(rx, ry + 2, 4, rx, ry + 2, haloR);
  if (isPlayer) {
    haloGrad.addColorStop(0, 'rgba(96, 165, 250, 0.36)');
    haloGrad.addColorStop(0.6, 'rgba(251, 191, 36, 0.16)');
    haloGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  } else if (conquered) {
    haloGrad.addColorStop(0, 'rgba(74, 222, 128, 0.34)');
    haloGrad.addColorStop(1, 'rgba(74, 222, 128, 0)');
  } else if (isGreatEmpire) {
    haloGrad.addColorStop(0, 'rgba(253, 224, 71, 0.52)');
    haloGrad.addColorStop(0.45, 'rgba(220, 38, 38, 0.38)');
    haloGrad.addColorStop(0.78, 'rgba(153, 27, 27, 0.16)');
    haloGrad.addColorStop(1, 'rgba(153, 27, 27, 0)');
  } else if (isCountered) {
    haloGrad.addColorStop(0, 'rgba(250, 204, 21, 0.44)');
    haloGrad.addColorStop(0.6, 'rgba(245, 158, 11, 0.18)');
    haloGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  } else {
    haloGrad.addColorStop(0, 'rgba(249, 115, 22, 0.34)');
    haloGrad.addColorStop(0.6, 'rgba(220, 38, 38, 0.16)');
    haloGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
  }
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(rx, ry + 2, haloR, 0, Math.PI * 2);
  ctx.fill();

  // 2. Stepped-pixel tactical base shadow
  const ringW = isGreatEmpire ? 68 : isGrand ? 58 : 50;
  const ringH = 14;
  ctx.fillStyle = 'rgba(18, 14, 10, 0.52)';
  ctx.fillRect(rx - ringW / 2 + 2, ry + 5, ringW - 4, ringH - 4);

  // 3. Genuine HD-2D Pixel Art Stronghold Sprite (NEAREST neighbor!)
  const sprite = resolveStrongholdSprite(style, pixelSprites);
  const drawW = isGreatEmpire ? 84 : isGrand ? 76 : 64;
  const drawH = isGreatEmpire ? 72 : isGrand ? 66 : 56;
  const sx = Math.round(rx - drawW * 0.5);
  const sy = Math.round(ry - drawH + 14);

  ctx.save();
  if (conquered) ctx.globalAlpha = 0.74;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, sx, sy, drawW, drawH);
  ctx.restore();

  // 4. Static Flag Pole beside Keep
  const poleX = rx + (isGreatEmpire ? 27 : isGrand ? 24 : 20);
  const poleTop = sy + 2;
  ctx.fillStyle = '#24160b';
  ctx.fillRect(poleX - 1, poleTop - 1, 4, 24);
  ctx.fillStyle = isGreatEmpire ? '#fde047' : '#f5d08a';
  ctx.fillRect(poleX, poleTop, 2, 22);

  // 4b. Great Empire Enemy General Mini HD-2D Pixel Portrait Badge on Left Flank!
  if (isGreatEmpire && !conquered && isDrawableImage(generalPortrait)) {
    const pSize = 24;
    const px = sx - 6;
    const py = ry - 18;
    ctx.fillStyle = '#1c0a0a';
    ctx.fillRect(px - 2, py - 2, pSize + 4, pSize + 4);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(px - 1, py - 1, pSize + 2, pSize + 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(generalPortrait, px, py, pSize, pSize);
    // Tiny pixel crown above mini portrait
    ctx.fillStyle = '#1c0a0a';
    ctx.fillRect(px + 6, py - 6, 12, 5);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(px + 7, py - 4, 10, 2);
    ctx.fillRect(px + 7, py - 5, 2, 1);
    ctx.fillRect(px + 11, py - 6, 2, 2);
    ctx.fillRect(px + 15, py - 5, 2, 1);
  }

  // 5. Imperial Great Empire Tag / Boss Crown Badge above Stronghold
  if (!isPlayer && !conquered && isGreatEmpire) {
    const tagTxt = tr('war.great_empire_map_tag', undefined, lang);
    ctx.font = '900 8.5px Inter, -apple-system, sans-serif';
    const bw = Math.max(58, Math.round(ctx.measureText(tagTxt).width + 14));
    const badgeY = sy - (isCountered ? 22 : 12);
    ctx.fillStyle = '#1c070a';
    ctx.fillRect(rx - bw / 2 - 1, badgeY - 1, bw + 2, 14);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(rx - bw / 2, badgeY, bw, 12);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(rx - bw / 2 + 1, badgeY + 1, bw - 2, 10);
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagTxt, rx, badgeY + 6.5);
  } else if (!isPlayer && !conquered && !isCountered && tier === 'boss') {
    const badgeY = sy - 11;
    ctx.fillStyle = '#1b0d29';
    ctx.fillRect(rx - 22, badgeY - 1, 44, 13);
    ctx.fillStyle = '#9333ea';
    ctx.fillRect(rx - 21, badgeY, 42, 11);
    ctx.font = '900 8px Inter, -apple-system, sans-serif';
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★ BOSS', rx, badgeY + 6);
  }

  // 6. Crisp Stepped-Pixel Nameplate Ribbon below Stronghold
  ctx.font = isGreatEmpire ? '900 10.5px Inter, -apple-system, sans-serif' : '800 10.5px Inter, -apple-system, sans-serif';
  const showPip = !isPlayer && !conquered;
  const textStr = conquered ? `✓ ${label}` : label;
  const textW = ctx.measureText(textStr).width;
  const ribW = Math.round(textW + (showPip ? 28 : 16));
  const ribH = 18;
  const ribX = Math.round(rx - ribW * 0.5);
  const ribY = ry + 13;

  ctx.fillStyle = '#1a120a';
  ctx.fillRect(ribX + 2, ribY, ribW - 4, ribH);
  ctx.fillRect(ribX, ribY + 2, ribW, ribH - 4);
  const rimCol = isPlayer
    ? '#60a5fa'
    : conquered
    ? '#4ade80'
    : isGreatEmpire
    ? '#fde047'
    : isCountered
    ? '#fde047'
    : tier === 'boss'
    ? '#c084fc'
    : isWeak
    ? '#f87171'
    : '#d97706';
  ctx.fillStyle = rimCol;
  ctx.fillRect(ribX + 2, ribY + 1, ribW - 4, 1);
  ctx.fillRect(ribX + 2, ribY + ribH - 2, ribW - 4, 1);
  ctx.fillStyle = isPlayer
    ? '#1e3a8a'
    : conquered
    ? '#14532d'
    : isGreatEmpire
    ? '#5c1116'
    : '#1e1924';
  ctx.fillRect(ribX + 2, ribY + 2, ribW - 4, ribH - 4);

  if (showPip) {
    drawPixelFormationPip(ctx, ribX + 10, ribY + ribH * 0.5, formation, isCountered ? '#fde047' : '#f87171');
  }

  ctx.fillStyle = isGreatEmpire ? '#fef08a' : '#fffbeb';
  ctx.textAlign = showPip ? 'left' : 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(textStr, showPip ? ribX + 18 : rx, ribY + ribH * 0.5 + 0.5);

  ctx.restore();
}

function drawPixelStrongholdPulse(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    isPlayer: boolean;
    isGreatEmpire: boolean;
    conquered: boolean;
    tier: RivalPolisDef['tier'];
    timeSec: number;
    isCountered: boolean;
    isWeak: boolean;
  }
): void {
  const { x, y, isPlayer, isGreatEmpire, conquered, tier, timeSec, isCountered, isWeak } = opts;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const isGrand = isPlayer || tier === 'boss' || isGreatEmpire;
  const drawH = isGreatEmpire ? 72 : isGrand ? 66 : 56;
  const sy = Math.round(ry - drawH + 14);

  // 1. Pulsing tactical base ring rim (Double imperial gold-crimson shimmer for Great Empires!)
  const ringW = isGreatEmpire ? 68 : isGrand ? 58 : 50;
  const ringCol = isPlayer
    ? '#60a5fa'
    : conquered
    ? '#4ade80'
    : isGreatEmpire
    ? Math.floor(timeSec * 4) % 2 === 0
      ? '#fde047'
      : '#ef4444'
    : isCountered
    ? '#fde047'
    : isWeak
    ? '#f87171'
    : '#fb923c';
  const pulse = Math.round(Math.sin(timeSec * 5) * 2);
  ctx.fillStyle = ringCol;
  ctx.fillRect(rx - (ringW + pulse) / 2, ry + 11, ringW + pulse, 2);
  ctx.fillRect(rx - (ringW + pulse) / 2 - 2, ry + 7, 2, 4);
  ctx.fillRect(rx + (ringW + pulse) / 2, ry + 7, 2, 4);

  // 2. Flickering Pixel Torch Embers flanking the stronghold gate
  if (!conquered) {
    const emberCount = isGreatEmpire ? 3 : 2;
    for (let tIdx = 0; tIdx < emberCount; tIdx++) {
      const tx = rx + (tIdx === 0 ? -18 : tIdx === 1 ? 16 : 0);
      const phase = (timeSec * 2.2 + tIdx * 0.37) % 1;
      const ty = Math.round(ry + 2 - phase * (isGreatEmpire ? 24 : 18));
      ctx.fillStyle = phase < 0.5 ? '#fef08a' : isGreatEmpire ? '#ef4444' : '#fb923c';
      ctx.fillRect(tx, ty, 2, 2);
    }
  }

  // 3. Animated 3-Frame Pixel Siege Banner pennant
  const poleX = rx + (isGreatEmpire ? 27 : isGrand ? 24 : 20);
  const poleTop = sy + 2;
  const bannerFrame = Math.floor(timeSec * 6) % 3;
  const waveY = bannerFrame === 1 ? -2 : bannerFrame === 2 ? 2 : 0;
  const flagMain = isPlayer
    ? '#2563eb'
    : conquered
    ? '#16a34a'
    : isGreatEmpire
    ? '#b91c1c'
    : tier === 'boss'
    ? '#7c3aed'
    : '#dc2626';
  const flagHi = isPlayer
    ? '#93c5fd'
    : conquered
    ? '#86efac'
    : isGreatEmpire
    ? '#fde047'
    : tier === 'boss'
    ? '#d8b4fe'
    : '#fca5a5';

  ctx.fillStyle = '#24160b';
  ctx.fillRect(poleX + 2, poleTop, 14, 10);
  ctx.fillStyle = flagMain;
  ctx.fillRect(poleX + 2, poleTop + 1, 6, 8);
  ctx.fillRect(poleX + 8, poleTop + 1 + waveY * 0.5, 6, 7);
  ctx.fillStyle = flagHi;
  ctx.fillRect(poleX + 3, poleTop + 2, 4, 2);

  // 4. Bobbing Counter Advantage Badge (`▲ +35%`)
  if (!isPlayer && !conquered && isCountered) {
    const badgeY = sy - 8 + Math.round(Math.sin(timeSec * 6) * 2);
    ctx.fillStyle = '#24160b';
    ctx.fillRect(rx - 26, badgeY - 1, 52, 13);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(rx - 25, badgeY, 50, 11);
    ctx.font = '900 8.5px Inter, -apple-system, sans-serif';
    ctx.fillStyle = '#1c1205';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▲ +35%', rx, badgeY + 6);
  }
}
