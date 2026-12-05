import { Rarity } from '../core/types';

/**
 * Chronicle Polis — Octopath Traveler (歧路旅人) HD-2D Pixel-Beveled 9-Slice Ornament Skin.
 *
 * Pure Canvas2D integer-pixel crisp drawing (`imageSmoothingEnabled = false`):
 * - Stepped pixel beveled corners (9-slice corner stair-steps, never blurry vector arcs)
 * - Crisp double-line antique bronze / gold / amethyst / teal inner filigree frame
 * - 4-corner diamond pixel rivets with dark-sepia outline & warm specular pixel dot
 * - Optional top & bottom centered pixel diamond filigree clasps
 *
 * Designed to frame TCG Cards, Hero Dossier, Title CTA, and Spotlight Tutorial cards
 * cleanly without obstructing text or badges.
 */

export type PixelFrameTheme =
  | Rarity
  | 'gold'
  | 'bronze'
  | 'amethyst'
  | 'teal'
  | 'parchment'
  | 'obsidian'
  | 'tutorial'
  | 'cta';

export interface PixelFramePalette {
  /** Deep sepia/ink outer crisp 1-unit pixel outline. */
  outline: string;
  /** Primary metallic outer rim. */
  rim: string;
  /** Bright top-left sunlit bevel highlight. */
  highlight: string;
  /** Recessed bottom-right shadow bevel. */
  shadow: string;
  /** Fine inner double-line filigree rail. */
  innerLine: string;
  /** Corner diamond rivet body fill. */
  rivetFill: string;
  /** Corner diamond rivet specular core dot. */
  rivetCore: string;
  /** Optional subtle interior backdrop tint (only used if `fillBackground: true`). */
  bgFill: string;
}

export interface PixelOrnamentFrameOptions {
  /** Compact sizing for narrow cards (default: false). */
  compact?: boolean;
  /** Logical px per ornamental pixel unit (default: 2, or 1.5 when compact). */
  pixelSize?: number;
  /** Stepped corner notch size in pixel units (default: 2 or 3). */
  cornerStep?: number;
  /** Inset of the double-line inner rail in logical px (default: 4 or 3 when compact). */
  innerInset?: number;
  /** Draw 4-corner diamond pixel rivets (default: true). */
  showRivets?: boolean;
  /** Draw top & bottom centered filigree diamond ticks (default: true). */
  showFiligree?: boolean;
  /** Draw double-line inner filigree rail (default: true). */
  showInnerLine?: boolean;
  /** Fill interior stepped silhouette before drawing frame (default: false — overlay safe). */
  fillBackground?: boolean;
  /** Optional global alpha multiplier (0..1, default: 1). */
  alpha?: number;
}

const PALETTES: Record<PixelFrameTheme, PixelFramePalette> = {
  C: {
    outline: '#2b241c',
    rim: '#b8aa94',
    highlight: '#efe7d6',
    shadow: '#7c705e',
    innerLine: 'rgba(138, 122, 98, 0.55)',
    rivetFill: '#d6c8b0',
    rivetCore: '#fffdf7',
    bgFill: '#f7f2e7',
  },
  B: {
    outline: '#16283e',
    rim: '#5ca9e6',
    highlight: '#cfeaff',
    shadow: '#275d8f',
    innerLine: 'rgba(96, 165, 250, 0.58)',
    rivetFill: '#93c5fd',
    rivetCore: '#f0f9ff',
    bgFill: '#e8f3fe',
  },
  A: {
    outline: '#09202a',
    rim: '#22c7dc',
    highlight: '#a5f3fc',
    shadow: '#0c687c',
    innerLine: 'rgba(56, 217, 232, 0.52)',
    rivetFill: '#67e8f9',
    rivetCore: '#ecfeff',
    bgFill: '#0e3240',
  },
  S: {
    outline: '#1e0b36',
    rim: '#b469f8',
    highlight: '#f0d9ff',
    shadow: '#6b21a8',
    innerLine: 'rgba(216, 180, 254, 0.56)',
    rivetFill: '#d8b4fe',
    rivetCore: '#ffffff',
    bgFill: '#241046',
  },
  SS: {
    outline: '#261605',
    rim: '#f5b82e',
    highlight: '#fef4b4',
    shadow: '#9a5b08',
    innerLine: 'rgba(253, 224, 71, 0.62)',
    rivetFill: '#fde047',
    rivetCore: '#ffffff',
    bgFill: '#2d1e07',
  },
  gold: {
    outline: '#291a08',
    rim: '#d99b26',
    highlight: '#fef0a8',
    shadow: '#854d0e',
    innerLine: 'rgba(217, 155, 38, 0.45)',
    rivetFill: '#f5c249',
    rivetCore: '#fffbeb',
    bgFill: '#faf5eb',
  },
  bronze: {
    outline: '#2b1e12',
    rim: '#b68952',
    highlight: '#ebd3ab',
    shadow: '#6e4b26',
    innerLine: 'rgba(166, 124, 72, 0.42)',
    rivetFill: '#d4ab72',
    rivetCore: '#fff8eb',
    bgFill: '#faf5eb',
  },
  amethyst: {
    outline: '#221038',
    rim: '#9d5ce6',
    highlight: '#e9d5ff',
    shadow: '#5b21b6',
    innerLine: 'rgba(168, 85, 247, 0.44)',
    rivetFill: '#c084fc',
    rivetCore: '#faf5ff',
    bgFill: '#faf5eb',
  },
  teal: {
    outline: '#0d2630',
    rim: '#1ba8bd',
    highlight: '#a5f3fc',
    shadow: '#0e6070',
    innerLine: 'rgba(34, 211, 238, 0.44)',
    rivetFill: '#67e8f9',
    rivetCore: '#ecfeff',
    bgFill: '#0f2d3a',
  },
  parchment: {
    outline: '#362718',
    rim: '#c4a473',
    highlight: '#f6e7c8',
    shadow: '#7c5d36',
    innerLine: 'rgba(180, 146, 98, 0.45)',
    rivetFill: '#dfc08c',
    rivetCore: '#fffdf7',
    bgFill: '#faf5eb',
  },
  obsidian: {
    outline: '#0d0914',
    rim: '#c89b46',
    highlight: '#fae19c',
    shadow: '#6d4c17',
    innerLine: 'rgba(214, 173, 94, 0.45)',
    rivetFill: '#e8bf68',
    rivetCore: '#fffbeb',
    bgFill: '#14111d',
  },
  tutorial: {
    outline: '#261708',
    rim: '#e5a932',
    highlight: '#fef3b8',
    shadow: '#92540d',
    innerLine: 'rgba(229, 169, 50, 0.50)',
    rivetFill: '#fbbf24',
    rivetCore: '#ffffff',
    bgFill: '#faf5eb',
  },
  cta: {
    outline: '#2b1804',
    rim: '#f6c343',
    highlight: '#fff8cc',
    shadow: '#9a5406',
    innerLine: 'rgba(255, 248, 204, 0.52)',
    rivetFill: '#fef08a',
    rivetCore: '#ffffff',
    bgFill: '#d97706',
  },
};

export function getPixelFramePalette(theme: PixelFrameTheme): PixelFramePalette {
  return PALETTES[theme] ?? PALETTES.bronze;
}

/** Draws a single crisp integer-aligned pixel rectangle (`u` logical px per unit). */
function pxRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  if (w <= 0 || h <= 0) return;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Draws a crisp 5×5-unit pixel diamond rivet centered at `(cx, cy)`. */
function drawDiamondRivet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  u: number,
  pal: PixelFramePalette
): void {
  const rx = Math.round(cx);
  const ry = Math.round(cy);

  // Dark sepia pixel outline cross (5×5 diamond)
  ctx.fillStyle = pal.outline;
  pxRect(ctx, rx - u * 0.5, ry - u * 2.5, u, u * 5);
  pxRect(ctx, rx - u * 2.5, ry - u * 0.5, u * 5, u);
  pxRect(ctx, rx - u * 1.5, ry - u * 1.5, u * 3, u * 3);

  // Metallic diamond body (3×3 cross)
  ctx.fillStyle = pal.rivetFill;
  pxRect(ctx, rx - u * 0.5, ry - u * 1.5, u, u * 3);
  pxRect(ctx, rx - u * 1.5, ry - u * 0.5, u * 3, u);

  // Warm specular core pixel
  ctx.fillStyle = pal.rivetCore;
  pxRect(ctx, rx - u * 0.5, ry - u * 0.5, u, u);
}

/** Draws a subtle centered top or bottom filigree clasp + flanking ticks along a horizontal rail. */
function drawEdgeFiligree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  spanW: number,
  u: number,
  pal: PixelFramePalette,
  isTop: boolean
): void {
  if (spanW < 42) return;
  const rx = Math.round(cx);
  const ry = Math.round(y);
  const flank = Math.min(26, Math.max(10, Math.floor(spanW * 0.14)));

  // Flanking pixel ticks
  ctx.fillStyle = pal.outline;
  pxRect(ctx, rx - flank - u, ry - u, u * 3, u * 2);
  pxRect(ctx, rx + flank - u * 2, ry - u, u * 3, u * 2);

  ctx.fillStyle = isTop ? pal.highlight : pal.rim;
  pxRect(ctx, rx - flank, ry - u * 0.5, u * 2, u);
  pxRect(ctx, rx + flank - u * 2, ry - u * 0.5, u * 2, u);

  // Center filigree diamond
  ctx.fillStyle = pal.outline;
  pxRect(ctx, rx - u * 1.5, ry - u * 1.5, u * 3, u * 3);
  ctx.fillStyle = isTop ? pal.highlight : pal.rivetFill;
  pxRect(ctx, rx - u * 0.5, ry - u * 1.0, u, u * 2);
  pxRect(ctx, rx - u * 1.0, ry - u * 0.5, u * 2, u);
  ctx.fillStyle = pal.rivetCore;
  pxRect(ctx, rx - u * 0.5, ry - u * 0.5, u, u);
}

/**
 * Draws an Octopath Traveler HD-2D 9-slice stepped pixel-beveled ornamental frame:
 * - Integer-aligned stepped pixel corners (dark-sepia outer outline + metallic bevel rim)
 * - Crisp double-line antique bronze/gold/amethyst/teal inner rail
 * - 4-corner diamond pixel rivets
 * - Centered top & bottom filigree clasps
 */
export function drawPixelOrnamentFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rarityOrTheme: PixelFrameTheme,
  options: PixelOrnamentFrameOptions = {}
): void {
  if (w < 16 || h < 16) return;

  const pal = getPixelFramePalette(rarityOrTheme);
  const compact = Boolean(options.compact);
  const u = Math.max(1, options.pixelSize ?? (compact ? 1.5 : 2));
  const stepUnits = Math.max(1, Math.min(4, Math.round(options.cornerStep ?? (compact ? 2 : 3))));
  const c = Math.round(stepUnits * u); // corner step size in logical px
  const inset = Math.round(options.innerInset ?? (compact ? 3.5 : 5));
  const showRivets = options.showRivets !== false;
  const showFiligree = options.showFiligree !== false;
  const showInnerLine = options.showInnerLine !== false;
  const alpha = options.alpha ?? 1;

  const x0 = Math.round(x);
  const y0 = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const x1 = x0 + rw;
  const y1 = y0 + rh;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (alpha < 1) ctx.globalAlpha *= Math.max(0, alpha);

  // Optional interior stepped fill (when used as standalone pixel panel)
  if (options.fillBackground) {
    ctx.fillStyle = pal.bgFill;
    pxRect(ctx, x0 + c, y0 + u, rw - c * 2, rh - u * 2);
    pxRect(ctx, x0 + u, y0 + c, rw - u * 2, rh - c * 2);
  }

  // 1. Crisp 1-unit dark-sepia stepped outer outline (Octopath signature ink trim)
  const outT = Math.max(1, Math.round(u * 0.75));
  ctx.fillStyle = pal.outline;
  // Horizontal top & bottom outer edges
  pxRect(ctx, x0 + c, y0, rw - c * 2, outT);
  pxRect(ctx, x0 + c, y1 - outT, rw - c * 2, outT);
  // Vertical left & right outer edges
  pxRect(ctx, x0, y0 + c, outT, rh - c * 2);
  pxRect(ctx, x1 - outT, y0 + c, outT, rh - c * 2);

  // 4 Stepped pixel corner stair-steps (outer outline)
  for (let s = 0; s < stepUnits; s++) {
    const offA = Math.round(s * u);
    const offB = Math.round((stepUnits - 1 - s) * u);
    // Top-Left
    pxRect(ctx, x0 + offA, y0 + offB, u, u);
    // Top-Right
    pxRect(ctx, x1 - offA - u, y0 + offB, u, u);
    // Bottom-Left
    pxRect(ctx, x0 + offA, y1 - offB - u, u, u);
    // Bottom-Right
    pxRect(ctx, x1 - offA - u, y1 - offB - u, u, u);
  }

  // 2. Metallic primary bevel rim (sunlit top/left highlight, rich rim body, recessed bottom/right shadow)
  const rimT = Math.max(1.5, Math.round(u));
  // Top rim (sunlit highlight)
  ctx.fillStyle = pal.highlight;
  pxRect(ctx, x0 + c, y0 + outT, rw - c * 2, rimT);
  // Left rim (warm rim)
  ctx.fillStyle = pal.rim;
  pxRect(ctx, x0 + outT, y0 + c, rimT, rh - c * 2);
  // Right rim (metallic shadow)
  ctx.fillStyle = pal.shadow;
  pxRect(ctx, x1 - outT - rimT, y0 + c, rimT, rh - c * 2);
  // Bottom rim (recessed shadow)
  ctx.fillStyle = pal.shadow;
  pxRect(ctx, x0 + c, y1 - outT - rimT, rw - c * 2, rimT);

  // Inner corner L-brackets bridging the stepped bevel cleanly
  const bracket = Math.max(2, Math.round(u * 1.4));
  ctx.fillStyle = pal.highlight;
  pxRect(ctx, x0 + outT, y0 + c - bracket * 0.5, bracket, bracket); // TL
  pxRect(ctx, x0 + c - bracket * 0.5, y0 + outT, bracket, bracket);
  ctx.fillStyle = pal.rim;
  pxRect(ctx, x1 - outT - bracket, y0 + c - bracket * 0.5, bracket, bracket); // TR
  pxRect(ctx, x1 - c - bracket * 0.5, y0 + outT, bracket, bracket);
  ctx.fillStyle = pal.rim;
  pxRect(ctx, x0 + outT, y1 - c - bracket * 0.5, bracket, bracket); // BL
  pxRect(ctx, x0 + c - bracket * 0.5, y1 - outT - bracket, bracket, bracket);
  ctx.fillStyle = pal.shadow;
  pxRect(ctx, x1 - outT - bracket, y1 - c - bracket * 0.5, bracket, bracket); // BR
  pxRect(ctx, x1 - c - bracket * 0.5, y1 - outT - bracket, bracket, bracket);

  // 3. Crisp double-line antique inner filigree frame
  if (showInnerLine && rw > inset * 2 + 12 && rh > inset * 2 + 12) {
    const ix0 = x0 + inset;
    const iy0 = y0 + inset;
    const iw = rw - inset * 2;
    const ih = rh - inset * 2;
    const ic = Math.max(2, Math.round(c * 0.6));
    const lineT = 1;

    ctx.fillStyle = pal.innerLine;
    // Top & bottom inner rails
    pxRect(ctx, ix0 + ic, iy0, iw - ic * 2, lineT);
    pxRect(ctx, ix0 + ic, iy0 + ih - lineT, iw - ic * 2, lineT);
    // Left & right inner rails
    pxRect(ctx, ix0, iy0 + ic, lineT, ih - ic * 2);
    pxRect(ctx, ix0 + iw - lineT, iy0 + ic, lineT, ih - ic * 2);
  }

  // 4. 4-Corner Diamond Pixel Rivets
  if (showRivets && rw >= 38 && rh >= 38) {
    const rivetOff = Math.max(c + 1, inset + u * 0.8);
    const ru = Math.max(1, u * (compact ? 0.72 : 0.82));
    drawDiamondRivet(ctx, x0 + rivetOff, y0 + rivetOff, ru, pal);
    drawDiamondRivet(ctx, x1 - rivetOff, y0 + rivetOff, ru, pal);
    drawDiamondRivet(ctx, x0 + rivetOff, y1 - rivetOff, ru, pal);
    drawDiamondRivet(ctx, x1 - rivetOff, y1 - rivetOff, ru, pal);
  }

  // 5. Centered Top & Bottom Pixel Filigree Clasps
  if (showFiligree && rw >= 64) {
    const fu = Math.max(1, u * (compact ? 0.75 : 0.85));
    drawEdgeFiligree(ctx, x0 + rw * 0.5, y0 + outT + rimT * 0.5, rw - c * 2, fu, pal, true);
    drawEdgeFiligree(ctx, x0 + rw * 0.5, y1 - outT - rimT * 0.5, rw - c * 2, fu, pal, false);
  }

  ctx.restore();
}

/**
 * Convenience helper to stamp only the 4 Octopath pixel diamond rivets inside a container.
 */
export function drawPixelCornerRivets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: PixelFrameTheme,
  inset = 7,
  pixelSize = 1.5
): void {
  if (w < 32 || h < 32) return;
  const pal = getPixelFramePalette(theme);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  drawDiamondRivet(ctx, x + inset, y + inset, pixelSize, pal);
  drawDiamondRivet(ctx, x + w - inset, y + inset, pixelSize, pal);
  drawDiamondRivet(ctx, x + inset, y + h - inset, pixelSize, pal);
  drawDiamondRivet(ctx, x + w - inset, y + h - inset, pixelSize, pal);
  ctx.restore();
}

/**
 * Draws an integer-pixel horizontal Octopath filigree divider with a centered diamond jewel.
 */
export function drawPixelDivider(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  theme: PixelFrameTheme,
  pixelSize = 1.5
): void {
  if (w < 24) return;
  const pal = getPixelFramePalette(theme);
  const cx = Math.round(x + w * 0.5);
  const ry = Math.round(y);
  const half = Math.round(w * 0.5);
  const gap = Math.round(pixelSize * 4);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = pal.innerLine;
  pxRect(ctx, x, ry, Math.max(0, half - gap), 1);
  pxRect(ctx, cx + gap, ry, Math.max(0, half - gap), 1);

  drawDiamondRivet(ctx, cx, ry, Math.max(1, pixelSize * 0.8), pal);
  ctx.restore();
}
