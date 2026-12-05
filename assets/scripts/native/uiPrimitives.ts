import { drawVectorIcon, VectorIconName } from './vectorIcons';

/**
 * Chronicle Polis — CSS-Grade 2× Retina Canvas2D UI Primitives, HitRegion Manager & Momentum ScrollManager.
 * Matches `preview/styles.css` palette, radii, borders, glossy button bevels & glassmorphic pills 1:1.
 */

export const FONT_SANS =
  '"PingFang SC", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';

export const UI_COLORS = {
  sheetBg: '#f6f2e9',
  cardBg: '#ffffff',
  cardBorder: '#e4ddd0',
  ink: '#18202f',
  inkSoft: '#5c6678',
  gold: '#c9861c',
  goldBright: '#fcd34d',
  blue: '#2563eb',
  crimson: '#c93333',
  emerald: '#15803d',
  cyan: '#0891b2',
  purple: '#7c3aed',
  hudGlass: 'rgba(15, 23, 38, 0.84)',
  hudGlassSoft: 'rgba(13, 21, 35, 0.76)',
} as const;

export function fontSpec(weight: number | string, sizePx: number, family = FONT_SANS): string {
  return `${weight} ${sizePx}px ${family}`;
}

export function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | [number, number, number, number],
  fillStyle: string | CanvasGradient | CanvasPattern
): void {
  ctx.save();
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.restore();
}

export function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | [number, number, number, number],
  strokeStyle: string | CanvasGradient,
  lineWidth = 1
): void {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.stroke();
  ctx.restore();
}

export interface LinearPillOpts {
  radius?: number;
  vertical?: boolean;
  borderColor?: string;
  borderWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetY?: number;
}

/**
 * Draws a multi-stop linear gradient rounded pill (horizontal by default, or vertical).
 */
export function drawLinearPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colors: readonly string[],
  opts: LinearPillOpts = {}
): void {
  const r = opts.radius ?? h * 0.5;
  ctx.save();

  const grad = opts.vertical
    ? ctx.createLinearGradient(x, y, x, y + h)
    : ctx.createLinearGradient(x, y, x + w, y);
  if (colors.length === 1) {
    grad.addColorStop(0, colors[0]);
    grad.addColorStop(1, colors[0]);
  } else {
    colors.forEach((col, i) => {
      grad.addColorStop(i / (colors.length - 1), col);
    });
  }

  if (opts.shadowColor && (opts.shadowBlur ?? 0) > 0) {
    ctx.shadowColor = opts.shadowColor;
    ctx.shadowBlur = opts.shadowBlur ?? 10;
    ctx.shadowOffsetY = opts.shadowOffsetY ?? 3;
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (opts.borderColor) {
    ctx.strokeStyle = opts.borderColor;
    ctx.lineWidth = opts.borderWidth ?? 1;
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, Math.max(0, r - 0.5));
    ctx.stroke();
  }

  ctx.restore();
}

export interface GlossyButtonOpts {
  label: string;
  sublabel?: string;
  colors?: readonly string[];
  textColor?: string;
  sublabelColor?: string;
  borderColor?: string;
  glowColor?: string;
  glowBlur?: number;
  radius?: number;
  fontSize?: number;
  fontWeight?: number;
  icon?: VectorIconName;
  iconSize?: number;
  disabled?: boolean;
  vertical?: boolean;
}

/**
 * Draws a rich glossy CTA button with multi-stop gradient, top inner specular highlight,
 * bottom 3D bevel lip, and soft outer `shadowBlur` glow (matches the golden title CTA & pack buttons).
 */
export function drawGlossyButton(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: GlossyButtonOpts
): void {
  const r = opts.radius ?? Math.min(14, h * 0.5);
  const disabled = Boolean(opts.disabled);
  const colors = disabled
    ? ['#cbd5e1', '#94a3b8']
    : opts.colors ?? ['#fef08a', '#f59e0b', '#d97706'];
  const textColor = disabled ? '#475569' : opts.textColor ?? '#1a1204';
  const borderColor = disabled
    ? 'rgba(148, 163, 184, 0.6)'
    : opts.borderColor ?? 'rgba(255, 251, 235, 0.85)';

  ctx.save();

  // Outer glow + main multi-stop fill
  const grad = opts.vertical
    ? ctx.createLinearGradient(x, y, x, y + h)
    : ctx.createLinearGradient(x, y, x + w, y);
  colors.forEach((c, idx) => grad.addColorStop(idx / Math.max(1, colors.length - 1), c));

  if (!disabled && (opts.glowColor || opts.glowBlur)) {
    ctx.shadowColor = opts.glowColor ?? 'rgba(245, 158, 11, 0.45)';
    ctx.shadowBlur = opts.glowBlur ?? 18;
    ctx.shadowOffsetY = 4;
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Clip inside button for top specular highlight + subtle bottom bevel lip
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();

  if (!disabled) {
    const sheen = ctx.createLinearGradient(x, y, x, y + h * 0.52);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w, h * 0.52);

    // Bottom tactile lip
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(x, y + h - 3, w, 3);
  }
  ctx.restore();

  // Crisp outer rim
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x + 0.7, y + 0.7, w - 1.4, h - 1.4, Math.max(0, r - 0.7));
  ctx.stroke();

  // Label (+ optional icon + optional sublabel)
  const fontSize = opts.fontSize ?? Math.max(12, Math.min(16, Math.round(h * 0.34)));
  const fontWeight = opts.fontWeight ?? 800;
  ctx.font = fontSpec(fontWeight, fontSize);
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';

  const hasSub = Boolean(opts.sublabel);
  const labelY = hasSub ? y + h * 0.4 : y + h * 0.51;
  const iconSize = opts.icon ? opts.iconSize ?? Math.round(fontSize * 1.08) : 0;
  const gap = opts.icon ? 6 : 0;
  const textW = ctx.measureText(opts.label).width;
  const totalW = textW + (opts.icon ? iconSize + gap : 0);
  const startX = x + (w - totalW) * 0.5;

  if (opts.icon) {
    drawVectorIcon(ctx, opts.icon, startX + iconSize * 0.5, labelY, iconSize, textColor, 2.2);
  }
  ctx.textAlign = 'left';
  ctx.fillText(opts.label, startX + (opts.icon ? iconSize + gap : 0), labelY);

  if (opts.sublabel) {
    ctx.font = fontSpec(600, Math.max(9.5, fontSize - 3.5));
    ctx.fillStyle = opts.sublabelColor ?? (disabled ? '#64748b' : 'rgba(26, 18, 4, 0.74)');
    ctx.textAlign = 'center';
    ctx.fillText(opts.sublabel, x + w * 0.5, y + h * 0.72);
  }

  ctx.restore();
}

export interface GlassPillOpts {
  bg?: string;
  borderColor?: string;
  borderWidth?: number;
  radius?: number;
  shadowColor?: string;
  shadowBlur?: number;
  topSheen?: boolean;
}

/**
 * Draws a dark glassmorphic pill matching `.era-chip`, `.res-pill`, `.pill-ctrl`, and `.city-pin`.
 */
export function drawGlassPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: GlassPillOpts = {}
): void {
  const r = opts.radius ?? h * 0.5;
  ctx.save();

  if (opts.shadowColor && (opts.shadowBlur ?? 0) > 0) {
    ctx.shadowColor = opts.shadowColor;
    ctx.shadowBlur = opts.shadowBlur ?? 10;
    ctx.shadowOffsetY = 3;
  }

  ctx.fillStyle = opts.bg ?? UI_COLORS.hudGlass;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (opts.topSheen !== false) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.clip();
    const g = ctx.createLinearGradient(x, y, x, y + h * 0.5);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.11)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h * 0.5);
    ctx.restore();
  }

  ctx.strokeStyle = opts.borderColor ?? 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = opts.borderWidth ?? 1;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, Math.max(0, r - 0.5));
  ctx.stroke();

  ctx.restore();
}

export function drawRadialVignette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  innerColor: string,
  outerColor: string,
  radiusScale = 0.72
): void {
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const outerR = Math.max(w, h) * radiusScale;
  const innerR = Math.min(w, h) * 0.18;
  ctx.save();
  const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

export interface ShadowCardOpts {
  bg?: string;
  borderColor?: string;
  borderWidth?: number;
  radius?: number | [number, number, number, number];
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetY?: number;
  accentTopColor?: string;
  accentLeftColor?: string;
}

/**
 * Draws a crisp elevated parchment/white card matching `.card`, `.council-card`, `.tech-node`, `.rival-card`.
 */
export function drawShadowCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: ShadowCardOpts = {}
): void {
  const r = opts.radius ?? 14;
  ctx.save();

  ctx.shadowColor = opts.shadowColor ?? 'rgba(24, 32, 47, 0.08)';
  ctx.shadowBlur = opts.shadowBlur ?? 12;
  ctx.shadowOffsetY = opts.shadowOffsetY ?? 4;

  ctx.fillStyle = opts.bg ?? UI_COLORS.cardBg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (opts.accentTopColor || opts.accentLeftColor) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.clip();
    if (opts.accentTopColor) {
      ctx.fillStyle = opts.accentTopColor;
      ctx.fillRect(x, y, w, 3);
    }
    if (opts.accentLeftColor) {
      ctx.fillStyle = opts.accentLeftColor;
      ctx.fillRect(x, y, 3.5, h);
    }
    ctx.restore();
  }

  ctx.strokeStyle = opts.borderColor ?? UI_COLORS.cardBorder;
  ctx.lineWidth = opts.borderWidth ?? 1;
  const innerR = Array.isArray(r)
    ? ([
        Math.max(0, r[0] - 0.5),
        Math.max(0, r[1] - 0.5),
        Math.max(0, r[2] - 0.5),
        Math.max(0, r[3] - 0.5),
      ] as [number, number, number, number])
    : Math.max(0, r - 0.5);
  ctx.beginPath();
  ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, innerR);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws a faded horizontal divider line with a crisp golden center diamond (title screen & modals).
 */
export function drawDividerWithDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  halfWidth: number,
  color = '#fde047',
  diamondSize = 3.5
): void {
  ctx.save();
  const gap = diamondSize + 5;

  const leftGrad = ctx.createLinearGradient(cx - halfWidth, y, cx - gap, y);
  leftGrad.addColorStop(0, 'rgba(253, 224, 71, 0)');
  leftGrad.addColorStop(1, color);
  ctx.strokeStyle = leftGrad;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth, y);
  ctx.lineTo(cx - gap, y);
  ctx.stroke();

  const rightGrad = ctx.createLinearGradient(cx + gap, y, cx + halfWidth, y);
  rightGrad.addColorStop(0, color);
  rightGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.strokeStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(cx + gap, y);
  ctx.lineTo(cx + halfWidth, y);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, y - diamondSize);
  ctx.lineTo(cx + diamondSize, y);
  ctx.lineTo(cx, y + diamondSize);
  ctx.lineTo(cx - diamondSize, y);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export interface DualToneTextOpts {
  primaryColor: string;
  secondaryColor: string;
  primaryFont: string;
  secondaryFont?: string;
  align?: 'left' | 'center' | 'right';
  baseline?: CanvasTextBaseline;
  gap?: number;
}

/**
 * Draws two seamlessly measured & aligned text spans side-by-side (e.g. bold `INT 94` + dimmed `/36`).
 */
export function drawDualToneText(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  primaryText: string,
  secondaryText: string,
  opts: DualToneTextOpts
): number {
  const secFont = opts.secondaryFont ?? opts.primaryFont;
  const gap = opts.gap ?? 0;

  ctx.save();
  ctx.textBaseline = opts.baseline ?? 'middle';
  ctx.textAlign = 'left';

  ctx.font = opts.primaryFont;
  const w1 = ctx.measureText(primaryText).width;

  ctx.font = secFont;
  const w2 = ctx.measureText(secondaryText).width;
  const totalW = w1 + (secondaryText ? gap + w2 : 0);

  let startX = x;
  if (opts.align === 'center') startX = x - totalW * 0.5;
  else if (opts.align === 'right') startX = x - totalW;

  ctx.font = opts.primaryFont;
  ctx.fillStyle = opts.primaryColor;
  ctx.fillText(primaryText, startX, y);

  if (secondaryText) {
    ctx.font = secFont;
    ctx.fillStyle = opts.secondaryColor;
    ctx.fillText(secondaryText, startX + w1 + gap, y);
  }

  ctx.restore();
  return totalW;
}

/** Truncates text to fit within `maxWidth` with a single-character ellipsis (`…`). */
export function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (!text || maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ell = '…';
  const ellW = ctx.measureText(ell).width;
  if (ellW >= maxWidth) return ell;

  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) * 0.5);
    if (ctx.measureText(text.slice(0, mid)).width + ellW <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return text.slice(0, lo).trimEnd() + ell;
}

function isCjkChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x3000 && code <= 0x303f) ||
    (code >= 0xff00 && code <= 0xffef)
  );
}

/**
 * Wraps mixed English / Spanish / CJK text cleanly into lines fitting `maxWidth`.
 * Respects explicit `\n` line breaks and optional `maxLines` truncation with `…`.
 */
export function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines?: number
): string[] {
  if (!text || maxWidth <= 4) return [];
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  const pushWrappedParagraph = (para: string) => {
    if (!para) {
      lines.push('');
      return;
    }
    // Tokenize into words, spaces, and individual CJK characters
    const tokens: string[] = [];
    let buf = '';
    for (let i = 0; i < para.length; i++) {
      const ch = para[i];
      if (isCjkChar(ch)) {
        if (buf) {
          tokens.push(buf);
          buf = '';
        }
        tokens.push(ch);
      } else if (ch === ' ') {
        if (buf) {
          tokens.push(buf);
          buf = '';
        }
        tokens.push(' ');
      } else {
        buf += ch;
      }
    }
    if (buf) tokens.push(buf);

    let line = '';
    for (const tok of tokens) {
      if (tok === ' ' && !line) continue;
      const candidate = line + tok;
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate;
      } else if (!line) {
        // Single long word exceeds maxWidth -> split by char
        let chunk = '';
        for (const ch of tok) {
          if (ctx.measureText(chunk + ch).width <= maxWidth || !chunk) {
            chunk += ch;
          } else {
            lines.push(chunk);
            chunk = ch;
          }
        }
        line = chunk;
      } else {
        lines.push(line.trimEnd());
        line = tok === ' ' ? '' : tok;
      }
    }
    if (line.trimEnd()) {
      lines.push(line.trimEnd());
    }
  };

  for (const para of paragraphs) {
    pushWrappedParagraph(para);
  }

  if (maxLines && maxLines > 0 && lines.length > maxLines) {
    const sliced = lines.slice(0, maxLines);
    sliced[maxLines - 1] = truncateText(ctx, sliced[maxLines - 1] + '…', maxWidth);
    return sliced;
  }
  return lines;
}

export interface WrappedTextOpts {
  align?: CanvasTextAlign;
  color?: string;
  font?: string;
  maxLines?: number;
  baseline?: CanvasTextBaseline;
}

/** Draws wrapped text starting at `(x, y)` and returns total rendered height in CSS px. */
export function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  opts: WrappedTextOpts = {}
): number {
  ctx.save();
  if (opts.font) ctx.font = opts.font;
  if (opts.color) ctx.fillStyle = opts.color;
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = opts.baseline ?? 'top';

  const lines = wrapTextLines(ctx, text, maxWidth, opts.maxLines);
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], x, y + i * lineHeight);
  }
  ctx.restore();
  return lines.length * lineHeight;
}

// ============================================================================
// HitRegion Manager — Layered Click/Tap Dispatch (Top-Most Wins)
// ============================================================================

export interface HitRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  onTap: () => void;
  meta?: Record<string, unknown>;
}

export class HitRegionManager {
  private regions: HitRegion[] = [];

  public clearHits(): void {
    this.regions.length = 0;
  }

  public addHit(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    onTap: () => void,
    meta?: Record<string, unknown>
  ): void {
    if (w <= 0 || h <= 0) return;
    this.regions.push({ id, x, y, w, h, onTap, meta });
  }

  /**
   * Registers a full-screen modal backdrop absorber so touches underneath a modal
   * cannot leak through to world/tab hit regions drawn earlier.
   */
  public addModalBarrier(id: string, w: number, h: number, onBackdropTap: () => void): void {
    this.addHit(id, 0, 0, w, h, onBackdropTap, { isBackdrop: true });
  }

  /** Returns the top-most (last registered) HitRegion containing `(x, y)`. */
  public hitTest(x: number, y: number): HitRegion | null {
    for (let i = this.regions.length - 1; i >= 0; i--) {
      const r = this.regions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        return r;
      }
    }
    return null;
  }

  public dispatchTap(x: number, y: number): boolean {
    const hit = this.hitTest(x, y);
    if (!hit) return false;
    hit.onTap();
    return true;
  }

  public getHits(): readonly HitRegion[] {
    return this.regions;
  }
}

// ============================================================================
// Momentum ScrollManager — Elastic Overscroll + Scrollbar Indicator
// ============================================================================

export interface ScrollRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ScrollState {
  key: string;
  offset: number;
  maxOffset: number;
  velocity: number;
  dragging: boolean;
  rect: ScrollRect;
  contentHeight: number;
  /** Remaining visibility timer for subtle scrollbar fade-out (seconds). */
  barAlpha: number;
}

export class ScrollManager {
  private states = new Map<string, ScrollState>();
  private activeDragKey: string | null = null;
  private registeredOrder: string[] = [];

  /** Call at the start of each frame before panels call `configure(...)`. */
  public beginFrame(): void {
    this.registeredOrder.length = 0;
  }

  public getScroll(key: string): ScrollState {
    let st = this.states.get(key);
    if (!st) {
      st = {
        key,
        offset: 0,
        maxOffset: 0,
        velocity: 0,
        dragging: false,
        rect: { x: 0, y: 0, w: 0, h: 0 },
        contentHeight: 0,
        barAlpha: 0,
      };
      this.states.set(key, st);
    }
    return st;
  }

  /**
   * Registers/updates the viewport bounds & total content height for a scrollable region.
   * Call during render in back-to-front order (top-most modal scroll regions win hit tests).
   */
  public configure(key: string, rect: ScrollRect, contentHeight: number): ScrollState {
    const st = this.getScroll(key);
    st.rect = rect;
    st.contentHeight = Math.max(0, contentHeight);
    st.maxOffset = Math.max(0, st.contentHeight - rect.h);
    if (!st.dragging && st.velocity === 0) {
      st.offset = Math.max(0, Math.min(st.maxOffset, st.offset));
    }
    this.registeredOrder.push(key);
    return st;
  }

  /** Finds the top-most configured scroll region containing `(x, y)`. */
  public findRegionAt(x: number, y: number): string | null {
    for (let i = this.registeredOrder.length - 1; i >= 0; i--) {
      const key = this.registeredOrder[i];
      const st = this.states.get(key);
      if (!st) continue;
      const r = st.rect;
      if (r.w > 0 && r.h > 0 && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        return key;
      }
    }
    return null;
  }

  public beginDrag(x: number, y: number): string | null {
    const key = this.findRegionAt(x, y);
    if (!key) {
      this.activeDragKey = null;
      return null;
    }
    const st = this.getScroll(key);
    st.dragging = true;
    st.velocity = 0;
    this.activeDragKey = key;
    return key;
  }

  public dragBy(dy: number): boolean {
    if (!this.activeDragKey) return false;
    const st = this.states.get(this.activeDragKey);
    if (!st || !st.dragging) return false;
    if (!this.registeredOrder.includes(this.activeDragKey)) {
      st.dragging = false;
      this.activeDragKey = null;
      return false;
    }

    // Pulling finger UP (dy < 0) scrolls DOWN (offset increases)
    let delta = -dy;
    const overTop = st.offset < 0;
    const overBot = st.offset > st.maxOffset;
    if ((overTop && delta < 0) || (overBot && delta > 0)) {
      // Soft rubber-band resistance
      delta *= 0.34;
    }
    st.offset += delta;
    if (st.maxOffset > 0) {
      st.barAlpha = 1;
    }
    return true;
  }

  public endDrag(vy: number): void {
    if (!this.activeDragKey) return;
    const st = this.states.get(this.activeDragKey);
    if (st) {
      st.dragging = false;
      // Finger flicking upward (vy < 0) gives positive offset velocity
      st.velocity = st.maxOffset > 0 ? -vy : 0;
    }
    this.activeDragKey = null;
  }

  public wheelBy(x: number, y: number, deltaY: number): boolean {
    const key = this.findRegionAt(x, y);
    if (!key) return false;
    const st = this.getScroll(key);
    if (st.maxOffset <= 0) return false;
    st.offset = Math.max(0, Math.min(st.maxOffset, st.offset + deltaY));
    st.velocity = 0;
    st.barAlpha = 1;
    return true;
  }

  public setOffset(key: string, offset: number): void {
    const st = this.getScroll(key);
    st.offset = Math.max(0, Math.min(st.maxOffset, offset));
    st.velocity = 0;
  }

  public reset(key: string): void {
    const st = this.getScroll(key);
    st.offset = 0;
    st.velocity = 0;
    st.dragging = false;
  }

  /** True when any scroll container is actively dragging, decelerating (> 0.5 px/s), or rubber-banding. */
  public hasActiveMotion(): boolean {
    for (const st of this.states.values()) {
      if (
        st.dragging ||
        Math.abs(st.velocity) > 0.5 ||
        st.offset < -0.5 ||
        st.offset > st.maxOffset + 0.5
      ) {
        return true;
      }
    }
    return false;
  }

  /** Fast compact scroll-state signature for dirty-flagging offscreen UI & modal surfaces. */
  public getSignature(prefix?: string): string {
    let sig = '';
    for (const st of this.states.values()) {
      if (prefix && !st.key.startsWith(prefix)) continue;
      if (st.offset === 0 && st.barAlpha <= 0.01 && !st.dragging) continue;
      sig += `${st.key}:${Math.round(st.offset * 2)}:${Math.round(st.barAlpha * 16)};`;
    }
    return sig;
  }

  /**
   * Advances momentum & rubber-band bounce physics.
   * Returns `true` if any scroll region moved or faded this tick.
   */
  public tick(dtSec: number): boolean {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    let active = false;

    for (const st of this.states.values()) {
      if (st.dragging) {
        active = true;
        continue;
      }

      if (Math.abs(st.velocity) > 8) {
        st.offset += st.velocity * dt;
        // Exponential friction (feels like iOS UIScrollView deceleration)
        const damp = Math.exp(-5.5 * dt);
        st.velocity *= damp;
        if (st.offset < 0 || st.offset > st.maxOffset) {
          st.velocity *= Math.exp(-16 * dt);
        }
        st.barAlpha = Math.max(st.barAlpha, 0.85);
        active = true;
      } else if (st.velocity !== 0) {
        st.velocity = 0;
      }

      // Elastic rubber-band clamp back into [0, maxOffset]
      if (st.offset < 0) {
        st.offset += (0 - st.offset) * Math.min(1, dt * 16);
        if (Math.abs(st.offset) < 0.4) st.offset = 0;
        active = true;
      } else if (st.offset > st.maxOffset) {
        st.offset += (st.maxOffset - st.offset) * Math.min(1, dt * 16);
        if (Math.abs(st.offset - st.maxOffset) < 0.4) st.offset = st.maxOffset;
        active = true;
      }

      if (st.barAlpha > 0) {
        st.barAlpha = Math.max(0, st.barAlpha - dt * 1.4);
        active = true;
      }
    }

    return active;
  }

  /** Draws a subtle thin vertical scrollbar indicator along the right edge of `key`'s viewport. */
  public drawScrollbar(
    ctx: CanvasRenderingContext2D,
    key: string,
    color = 'rgba(24, 32, 47, 0.28)'
  ): void {
    const st = this.states.get(key);
    if (!st || st.maxOffset <= 2 || st.barAlpha <= 0.02) return;
    const { x, y, w, h } = st.rect;
    if (h <= 24) return;

    const ratio = Math.min(1, h / Math.max(1, st.contentHeight));
    const thumbH = Math.max(24, h * ratio);
    const progress = Math.max(0, Math.min(1, st.offset / st.maxOffset));
    const thumbY = y + 4 + (h - 8 - thumbH) * progress;

    ctx.save();
    ctx.globalAlpha = Math.min(1, st.barAlpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + w - 5.5, thumbY, 3.2, thumbH, 2);
    ctx.fill();
    ctx.restore();
  }
}
