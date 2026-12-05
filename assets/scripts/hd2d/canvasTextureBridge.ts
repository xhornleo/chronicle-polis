import { ensureCanvasRoundRect } from '../core/canvas2d';
import { createOffscreenCanvas } from '../native/nativeEnv';
import { PIXI } from './ttPixiAdapter';

/**
 * Offscreen Canvas2D <-> PixiJS v7 WebGL Texture Bridge.
 *
 * Provides:
 *  - `CanvasTextureSurface`: Dirty-tracked offscreen 2D canvas mirrored to a WebGL `PIXI.Sprite`.
 *    Zero GPU uploads occur on static frames (`commit()` uploads only after `beginDraw()` or
 *    explicit `markDirty()`). Cleanly handles Retina DPR, pixel-art `NEAREST` sampling, resize,
 *    and full GPU memory disposal.
 *  - `CanvasTextureCache`: Bounded LRU cache (default max 96 entries) that converts procedural
 *    Canvas2D drawings (TCG cards, pixel portraits, radars, badges) into reusable `PIXI.Texture`s
 *    and GPU-destroys evicted entries automatically.
 */

export interface CanvasTextureSurfaceOptions {
  dpr?: number;
  pixelArt?: boolean;
  label?: string;
}

export type CanvasDrawFn = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

function clampDim(v: number): number {
  return Math.max(1, Math.round(Number.isFinite(v) ? v : 1));
}

function clampDpr(v: number | undefined): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 2;
  return Math.max(1, Math.min(n, 2));
}

function buildCanvasBaseTexture(
  canvas: HTMLCanvasElement,
  dpr: number,
  pixelArt: boolean
): PIXI.BaseTexture {
  const resource = new PIXI.CanvasResource(canvas);
  return new PIXI.BaseTexture(resource, {
    scaleMode: pixelArt ? PIXI.SCALE_MODES.NEAREST : PIXI.SCALE_MODES.LINEAR,
    mipmap: PIXI.MIPMAP_MODES.OFF,
    wrapMode: PIXI.WRAP_MODES.CLAMP,
    resolution: dpr,
  });
}

export class CanvasTextureSurface {
  public readonly canvas: HTMLCanvasElement;
  public readonly ctx: CanvasRenderingContext2D;
  public readonly baseTexture: PIXI.BaseTexture;
  public readonly texture: PIXI.Texture;
  public readonly sprite: PIXI.Sprite;
  public readonly pixelArt: boolean;
  public readonly label: string;

  public logicalW: number;
  public logicalH: number;
  public dpr: number;
  public dirty: boolean;
  public version: number;

  private _hasPendingDraw = false;
  private _destroyed = false;

  constructor(
    width: number,
    height: number,
    dprOrOptions: number | CanvasTextureSurfaceOptions = 2,
    pixelArtArg = false
  ) {
    const opts: CanvasTextureSurfaceOptions =
      typeof dprOrOptions === 'number'
        ? { dpr: dprOrOptions, pixelArt: pixelArtArg }
        : dprOrOptions ?? {};

    this.logicalW = clampDim(width);
    this.logicalH = clampDim(height);
    this.dpr = clampDpr(opts.dpr);
    this.pixelArt = Boolean(opts.pixelArt);
    this.label = opts.label ?? 'CanvasTextureSurface';
    this.dirty = true;
    this.version = 0;

    const physW = Math.max(1, Math.round(this.logicalW * this.dpr));
    const physH = Math.max(1, Math.round(this.logicalH * this.dpr));

    const offscreen = createOffscreenCanvas(physW, physH);
    this.canvas = offscreen.canvas;
    this.ctx = offscreen.ctx;
    ensureCanvasRoundRect(this.ctx);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = !this.pixelArt;

    this.baseTexture = buildCanvasBaseTexture(this.canvas, this.dpr, this.pixelArt);
    this.texture = new PIXI.Texture(this.baseTexture);
    this.sprite = new PIXI.Sprite(this.texture);
    this.sprite.name = this.label;
    this.sprite.roundPixels = this.pixelArt;
  }

  get width(): number {
    return this.logicalW;
  }

  get height(): number {
    return this.logicalH;
  }

  get isDestroyed(): boolean {
    return this._destroyed;
  }

  /** Marks this surface as needing a redraw/upload on the next frame. */
  public markDirty(): void {
    if (this._destroyed) return;
    this.dirty = true;
  }

  /**
   * Prepares the offscreen 2D context for a new logical-pixel draw pass.
   * Resets transform to `dpr` and optionally clears the canvas.
   */
  public beginDraw(clear = true): CanvasRenderingContext2D {
    if (this._destroyed) {
      throw new Error(`[CanvasTextureSurface:${this.label}] Cannot draw to destroyed surface.`);
    }
    ensureCanvasRoundRect(this.ctx);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = !this.pixelArt;
    if (clear) {
      this.ctx.clearRect(0, 0, this.logicalW, this.logicalH);
    }
    this._hasPendingDraw = true;
    this.dirty = true;
    return this.ctx;
  }

  /**
   * Uploads the backing 2D canvas to the WebGL texture ONLY when drawn (`beginDraw`) or `force` is true.
   * Returns `true` if a GPU upload was queued, `false` if skipped (static frame).
   */
  public commit(force = false): boolean {
    if (this._destroyed) return false;
    if (!this._hasPendingDraw && !force) {
      return false;
    }
    this._hasPendingDraw = false;
    this.dirty = false;
    this.version += 1;
    this.baseTexture.update();
    return true;
  }

  /** Convenience helper: `beginDraw(clear)` -> `drawFn(ctx, w, h)` -> `commit()`. */
  public draw(drawFn: CanvasDrawFn, clear = true): boolean {
    if (this._destroyed) return false;
    const ctx = this.beginDraw(clear);
    drawFn(ctx, this.logicalW, this.logicalH);
    return this.commit();
  }

  /**
   * Resizes the offscreen 2D canvas and updates the existing `BaseTexture` in-place
   * without allocating or leaking a new GPU texture.
   */
  public resize(width: number, height: number, dpr?: number): boolean {
    if (this._destroyed) return false;

    const nextW = clampDim(width);
    const nextH = clampDim(height);
    const nextDpr = clampDpr(dpr ?? this.dpr);

    if (nextW === this.logicalW && nextH === this.logicalH && nextDpr === this.dpr) {
      return false;
    }

    this.logicalW = nextW;
    this.logicalH = nextH;
    this.dpr = nextDpr;

    const physW = Math.max(1, Math.round(nextW * nextDpr));
    const physH = Math.max(1, Math.round(nextH * nextDpr));

    if (this.canvas.width !== physW) this.canvas.width = physW;
    if (this.canvas.height !== physH) this.canvas.height = physH;

    ensureCanvasRoundRect(this.ctx);
    this.ctx.setTransform(nextDpr, 0, 0, nextDpr, 0, 0);
    this.ctx.imageSmoothingEnabled = !this.pixelArt;

    const res = this.baseTexture.resource;
    if (res && typeof res.resize === 'function') {
      res.resize(physW, physH);
    }
    this.baseTexture.setRealSize(physW, physH, nextDpr);
    this.texture.updateUvs();

    this.dirty = true;
    this._hasPendingDraw = false;
    return true;
  }

  /** Cleanly releases the `PIXI.Sprite`, `PIXI.Texture`, and GPU `PIXI.BaseTexture`. */
  public destroy(): void {
    if (this._destroyed) return;
    this._destroyed = true;
    this.dirty = false;
    this._hasPendingDraw = false;

    if (this.sprite.parent) {
      this.sprite.parent.removeChild(this.sprite);
    }
    try {
      this.sprite.destroy({ children: true, texture: true, baseTexture: true });
    } catch {
      try {
        this.texture.destroy(true);
      } catch {
        // ignore double-destroy
      }
    }
  }
}

interface CacheEntry {
  texture: PIXI.Texture;
  canvas: HTMLCanvasElement;
}

/**
 * Bounded LRU cache (default max 96 entries) of procedural Canvas2D -> PixiJS WebGL textures.
 * Ideal for TCG cards, pixel portraits, stat radars, and procedural glow/sunbeam stamps.
 */
export class CanvasTextureCache {
  private readonly maxEntries: number;
  private readonly entries = new Map<string, CacheEntry>();

  constructor(maxEntries = 96) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
  }

  get size(): number {
    return this.entries.size;
  }

  public has(key: string): boolean {
    return this.entries.has(key);
  }

  public get(key: string): PIXI.Texture | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    // Touch LRU recency
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.texture;
  }

  /**
   * Returns a cached `PIXI.Texture` for `key`, or renders it once via `drawFn` on an offscreen
   * 2D canvas and caches the resulting WebGL texture (evicting & GPU-destroying the oldest entry
   * when the cache exceeds `maxEntries`).
   */
  public getOrCreate(
    key: string,
    w: number,
    h: number,
    dpr: number,
    pixelArt: boolean,
    drawFn: CanvasDrawFn
  ): PIXI.Texture {
    const existing = this.get(key);
    if (existing) return existing;

    const logicalW = clampDim(w);
    const logicalH = clampDim(h);
    const safeDpr = clampDpr(dpr);
    const physW = Math.max(1, Math.round(logicalW * safeDpr));
    const physH = Math.max(1, Math.round(logicalH * safeDpr));

    const { canvas, ctx } = createOffscreenCanvas(physW, physH);
    ensureCanvasRoundRect(ctx);
    ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
    ctx.imageSmoothingEnabled = !pixelArt;
    drawFn(ctx, logicalW, logicalH);

    const baseTexture = buildCanvasBaseTexture(canvas, safeDpr, pixelArt);
    const texture = new PIXI.Texture(baseTexture);

    this.insert(key, { texture, canvas });
    return texture;
  }

  /**
   * Wraps an existing offscreen `HTMLCanvasElement` (e.g. from `pixelPortraitEngine`) into a
   * cached `PIXI.Texture` with automatic LRU eviction.
   */
  public fromCanvas(
    key: string,
    sourceCanvas: HTMLCanvasElement,
    dpr = 1,
    pixelArt = true
  ): PIXI.Texture {
    const existing = this.get(key);
    if (existing) return existing;

    const safeDpr = clampDpr(dpr);
    const baseTexture = buildCanvasBaseTexture(sourceCanvas, safeDpr, pixelArt);
    const texture = new PIXI.Texture(baseTexture);
    this.insert(key, { texture, canvas: sourceCanvas });
    return texture;
  }

  public delete(key: string): boolean {
    const entry = this.entries.get(key);
    if (!entry) return false;
    this.entries.delete(key);
    this.disposeEntry(entry);
    return true;
  }

  public clear(): void {
    for (const entry of this.entries.values()) {
      this.disposeEntry(entry);
    }
    this.entries.clear();
  }

  public destroy(): void {
    this.clear();
  }

  private insert(key: string, entry: CacheEntry): void {
    const prev = this.entries.get(key);
    if (prev) {
      this.entries.delete(key);
      this.disposeEntry(prev);
    }
    this.entries.set(key, entry);
    this.evictOverflow();
  }

  private evictOverflow(): void {
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = this.entries.get(oldestKey);
      this.entries.delete(oldestKey);
      if (oldest) {
        this.disposeEntry(oldest);
      }
    }
  }

  private disposeEntry(entry: CacheEntry): void {
    try {
      entry.texture.destroy(true);
    } catch {
      // ignore if already destroyed
    }
  }
}
