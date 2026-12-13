/**
 * Cross-platform 2D Canvas creation + safe `roundRect` polyfill for both
 * Web Browsers (`document.createElement('canvas')`) and TikTok Minis Native
 * (`(globalThis.TTMinis?.game ?? globalThis.tt).createCanvas()`).
 */

type RoundRectRadiusInput = number | DOMPointInit | Iterable<number | DOMPointInit>;

interface TTCanvasHost {
  createCanvas?: () => HTMLCanvasElement;
}

interface GlobalCanvasScope {
  TTMinis?: { game?: TTCanvasHost };
  tt?: TTCanvasHost;
  CanvasRenderingContext2D?: {
    prototype?: Partial<CanvasRenderingContext2D> & Record<string, unknown>;
  };
}

function resolveCornerRadius(v: number | DOMPointInit | undefined): number {
  if (typeof v === 'number') {
    return Number.isFinite(v) && v > 0 ? v : 0;
  }
  if (v && typeof v === 'object') {
    const rx = typeof v.x === 'number' && Number.isFinite(v.x) ? v.x : 0;
    const ry = typeof v.y === 'number' && Number.isFinite(v.y) ? v.y : rx;
    const avg = rx > 0 && ry > 0 ? Math.min(rx, ry) : Math.max(rx, ry, 0);
    return avg > 0 ? avg : 0;
  }
  return 0;
}

function normalizeRadii(radii?: RoundRectRadiusInput): [number, number, number, number] {
  if (radii === undefined) return [0, 0, 0, 0];
  if (typeof radii === 'number') {
    const r = resolveCornerRadius(radii);
    return [r, r, r, r];
  }
  if (typeof (radii as Iterable<number | DOMPointInit>)[Symbol.iterator] === 'function') {
    const list: number[] = [];
    for (const item of radii as Iterable<number | DOMPointInit>) {
      list.push(resolveCornerRadius(item));
      if (list.length >= 4) break;
    }
    if (list.length === 0) return [0, 0, 0, 0];
    if (list.length === 1) return [list[0], list[0], list[0], list[0]];
    if (list.length === 2) return [list[0], list[1], list[0], list[1]];
    if (list.length === 3) return [list[0], list[1], list[2], list[1]];
    return [list[0], list[1], list[2], list[3]];
  }
  const r = resolveCornerRadius(radii as DOMPointInit);
  return [r, r, r, r];
}

/**
 * Draws a rounded-rectangle subpath onto `ctx` without relying on native `ctx.roundRect()`.
 * Matches Canvas 2D spec subpath behavior (does NOT call `beginPath()`, so multiple
 * rounded rectangles can be batched inside a single path).
 */
export function canvasRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii?: RoundRectRadiusInput
): void {
  let rx = x;
  let ry = y;
  let rw = w;
  let rh = h;
  if (rw < 0) {
    rx += rw;
    rw = -rw;
  }
  if (rh < 0) {
    ry += rh;
    rh = -rh;
  }
  if (rw === 0 || rh === 0) {
    ctx.rect(rx, ry, rw, rh);
    return;
  }

  let [tl, tr, br, bl] = normalizeRadii(radii);
  if (tl === 0 && tr === 0 && br === 0 && bl === 0) {
    ctx.rect(rx, ry, rw, rh);
    return;
  }

  // Clamp overlapping corner radii proportionally per HTML Canvas 2D spec
  const topSum = tl + tr;
  const botSum = bl + br;
  const leftSum = tl + bl;
  const rightSum = tr + br;
  const scale = Math.min(
    1,
    topSum > 0 ? rw / topSum : 1,
    botSum > 0 ? rw / botSum : 1,
    leftSum > 0 ? rh / leftSum : 1,
    rightSum > 0 ? rh / rightSum : 1
  );
  if (scale < 1) {
    tl *= scale;
    tr *= scale;
    br *= scale;
    bl *= scale;
  }

  ctx.moveTo(rx + tl, ry);
  ctx.lineTo(rx + rw - tr, ry);
  if (tr > 0) ctx.arcTo(rx + rw, ry, rx + rw, ry + tr, tr);
  ctx.lineTo(rx + rw, ry + rh - br);
  if (br > 0) ctx.arcTo(rx + rw, ry + rh, rx + rw - br, ry + rh, br);
  ctx.lineTo(rx + bl, ry + rh);
  if (bl > 0) ctx.arcTo(rx, ry + rh, rx, ry + rh - bl, bl);
  ctx.lineTo(rx, ry + tl);
  if (tl > 0) ctx.arcTo(rx, ry, rx + tl, ry, tl);
  ctx.closePath();
}

function roundRectPolyfill(
  this: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii?: RoundRectRadiusInput
): void {
  canvasRoundRect(this, x, y, w, h, radii);
}

/**
 * Ensures `roundRect` exists on the global `CanvasRenderingContext2D.prototype`
 * and on a specific 2D context instance (important on older Android TikTok Minis
 * native runtimes whose C++ 2D context does not inherit from a global prototype).
 */
export function ensureCanvasRoundRect(ctx?: CanvasRenderingContext2D | null): void {
  const g = globalThis as unknown as GlobalCanvasScope;
  const globalProto = g.CanvasRenderingContext2D?.prototype;
  if (globalProto && typeof globalProto.roundRect !== 'function') {
    try {
      Object.defineProperty(globalProto, 'roundRect', {
        value: roundRectPolyfill,
        writable: true,
        configurable: true,
      });
    } catch {
      try {
        (globalProto as Record<string, unknown>).roundRect = roundRectPolyfill;
      } catch {
        // ignore read-only host prototype
      }
    }
  }

  if (!ctx || typeof ctx.roundRect === 'function') return;

  const ctxProto = Object.getPrototypeOf(ctx) as Record<string, unknown> | null;
  if (ctxProto && ctxProto !== Object.prototype && typeof ctxProto.roundRect !== 'function') {
    try {
      Object.defineProperty(ctxProto, 'roundRect', {
        value: roundRectPolyfill,
        writable: true,
        configurable: true,
      });
    } catch {
      // fall through to instance patch
    }
  }

  if (typeof ctx.roundRect !== 'function') {
    try {
      (ctx as unknown as Record<string, unknown>).roundRect = roundRectPolyfill;
    } catch {
      // ignore
    }
  }
}

// Install global prototype polyfill eagerly so all 2D canvas renderers gain `ctx.roundRect`.
ensureCanvasRoundRect();

/**
 * Creates a cross-platform 2D canvas sized to `width x height`.
 * Uses `(globalThis.TTMinis?.game ?? globalThis.tt).createCanvas()` on TikTok Minis Native,
 * falling back cleanly to `document.createElement('canvas')` in Web Browsers.
 */
export function create2DCanvas(width: number, height: number, readback = false): HTMLCanvasElement {
  const g = globalThis as unknown as GlobalCanvasScope;
  const ttHost = g.TTMinis?.game ?? g.tt;

  let canvas: HTMLCanvasElement;
  if (ttHost && typeof ttHost.createCanvas === 'function') {
    canvas = ttHost.createCanvas();
  } else if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    canvas = document.createElement('canvas');
  } else {
    throw new Error('[canvas2d] No 2D canvas factory available in this runtime');
  }

  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));

  try {
    const ctx = readback ? canvas.getContext('2d', { willReadFrequently: true }) : canvas.getContext('2d');
    if (ctx) ensureCanvasRoundRect(ctx);
  } catch {
    // ignore if runtime defers context creation
  }

  return canvas;
}

/**
 * Checks whether an `HTMLImageElement`, `tt.createImage()` image, or `HTMLCanvasElement`
 * is loaded and ready to pass to `ctx.drawImage(...)` on both Web and TikTok Native.
 */
export function isDrawableImage(
  img: HTMLImageElement | HTMLCanvasElement | null | undefined
): img is HTMLImageElement | HTMLCanvasElement {
  if (!img) return false;
  const candidate = img as unknown as {
    complete?: boolean;
    naturalWidth?: number;
    width?: number;
  };
  if (candidate.complete === false) return false;
  return (candidate.naturalWidth || candidate.width || 0) > 0;
}

/**
 * Acquires the 2D rendering context for `canvas` and guarantees `ctx.roundRect` is available.
 */
export function get2DContext(canvas: HTMLCanvasElement, readback = false): CanvasRenderingContext2D {
  const ctx = readback ? canvas.getContext('2d', { willReadFrequently: true }) : canvas.getContext('2d');
  if (!ctx) {
    throw new Error('[canvas2d] Failed to acquire 2D rendering context');
  }
  ensureCanvasRoundRect(ctx);
  return ctx;
}
