import { ImageAsset, SpriteFrame, Texture2D } from 'cc';
import { create2DCanvas, ensureCanvasRoundRect, get2DContext } from '../core/canvas2d';
import { getGlobalLang } from '../core/i18n';
import {
  getStablePortraitKey,
  renderAgeCurveCanvas,
  renderFullBodyCanvas,
  renderFullRadarCanvas,
  renderHeadshotCanvas,
  renderMiniRadarCanvas,
} from '../core/portraitRenderer';
import { Lang, PersonCard, Stats6 } from '../core/types';

// Ensure global Canvas2D `roundRect` polyfill is installed as soon as the bridge is imported.
ensureCanvasRoundRect();

const MAX_LRU_ENTRIES = 80;

export interface OwnedSpriteResource {
  spriteFrame: SpriteFrame;
  texture: Texture2D;
  imageAsset: ImageAsset;
  dispose: () => void;
}

export interface LiveCanvasSprite {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  spriteFrame: SpriteFrame;
  flush: () => void;
  dispose: () => void;
}

function safeDestroy(asset: { destroy?: () => boolean } | null | undefined): void {
  if (!asset || typeof asset.destroy !== 'function') return;
  try {
    asset.destroy();
  } catch {
    // ignore double-dispose or engine shutdown errors
  }
}

/**
 * Converts any 2D Canvas (`HTMLCanvasElement` or TikTok Minis native canvas)
 * into a Cocos Creator 3.8 `SpriteFrame` (`ImageAsset` -> `Texture2D` -> `SpriteFrame`
 * with `packable = false` and NPOT-safe WebGL wrap/filter settings).
 */
export function canvasToSpriteFrame(canvas: HTMLCanvasElement): OwnedSpriteResource {
  const imageAsset = new ImageAsset(canvas);
  const texture = new Texture2D();
  texture.setMipFilter(Texture2D.Filter.NONE);
  texture.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
  texture.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE);
  texture.image = imageAsset;

  const spriteFrame = new SpriteFrame();
  spriteFrame.texture = texture;
  spriteFrame.packable = false;

  let disposed = false;
  return {
    spriteFrame,
    texture,
    imageAsset,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      safeDestroy(spriteFrame);
      safeDestroy(texture);
      safeDestroy(imageAsset);
    },
  };
}

class LruSpriteCache {
  private readonly maxEntries: number;
  private readonly map = new Map<string, OwnedSpriteResource>();

  constructor(maxEntries = MAX_LRU_ENTRIES) {
    this.maxEntries = maxEntries;
  }

  getOrCreate(key: string, factory: () => HTMLCanvasElement): SpriteFrame {
    const existing = this.map.get(key);
    if (existing) {
      if (existing.spriteFrame.isValid && existing.texture.isValid) {
        // Refresh recency (move to tail of Map)
        this.map.delete(key);
        this.map.set(key, existing);
        return existing.spriteFrame;
      }
      this.map.delete(key);
      existing.dispose();
    }

    const canvas = factory();
    const resource = canvasToSpriteFrame(canvas);
    this.map.set(key, resource);
    this.evictIfNeeded();
    return resource.spriteFrame;
  }

  private evictIfNeeded(): void {
    while (this.map.size > this.maxEntries) {
      const oldestKey = this.map.keys().next().value as string | undefined;
      if (oldestKey === undefined) break;
      const oldest = this.map.get(oldestKey);
      this.map.delete(oldestKey);
      oldest?.dispose();
    }
  }

  clear(): void {
    for (const entry of this.map.values()) {
      entry.dispose();
    }
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

const artCache = new LruSpriteCache(MAX_LRU_ENTRIES);

function statsKey(s: Stats6): string {
  return `${s.leadership},${s.might},${s.intellect},${s.craft},${s.commerce},${s.vitality}`;
}

/** Crisp 180x180 Retina 14-layer LEGO Headshot SpriteFrame (LRU cached). */
export function getHeadshotSpriteFrame(card: PersonCard): SpriteFrame {
  const key = `head:${getStablePortraitKey(card)}`;
  return artCache.getOrCreate(key, () => renderHeadshotCanvas(card, 180));
}

/** Crisp 220x300 Retina 14-layer LEGO Full-Body Portrait SpriteFrame (LRU cached). */
export function getFullBodySpriteFrame(card: PersonCard): SpriteFrame {
  const key = `body:${getStablePortraitKey(card)}`;
  return artCache.getOrCreate(key, () => renderFullBodyCanvas(card, 220, 300));
}

/** Crisp 120x120 Retina Mini 6-Stat Hexagonal Radar SpriteFrame (Peak + Current, LRU cached). */
export function getMiniRadarSpriteFrame(card: PersonCard, lang?: Lang): SpriteFrame {
  const activeLang = lang ?? getGlobalLang();
  const key = `mradar:${card.rarity}:${activeLang}:${statsKey(card.peakStats)}:${statsKey(card.stats)}`;
  return artCache.getOrCreate(key, () => renderMiniRadarCanvas(card, 120, activeLang));
}

/** Crisp 512x372 Retina Full Labeled 6-Stat Hexagonal Radar SpriteFrame (LRU cached). */
export function getFullRadarSpriteFrame(card: PersonCard, lang: Lang): SpriteFrame {
  const key = `fradar:${card.rarity}:${lang}:${statsKey(card.peakStats)}:${statsKey(card.stats)}`;
  return artCache.getOrCreate(key, () => renderFullRadarCanvas(card, lang, 512, 372));
}

/** Crisp 580x152 Retina Peak Age Growth Curve SpriteFrame (LRU cached). */
export function getAgeCurveSpriteFrame(card: PersonCard, lang?: Lang): SpriteFrame {
  const activeLang = lang ?? getGlobalLang();
  const key = `age:${activeLang}:${card.currentAge}:${card.lifespan}:${card.peakStart}:${card.peakEnd}:${card.isAscendedSpirit ? 1 : 0}`;
  return artCache.getOrCreate(key, () => renderAgeCurveCanvas(card, 580, 152, activeLang));
}

/**
 * Disposes all LRU-cached portrait/radar/curve GPU textures immediately
 * (call on full reset or scene destroy to release mobile VRAM).
 */
export function clearArtBridgeCache(): void {
  artCache.clear();
}

/**
 * Creates a live, reusable 2D-Canvas-backed Cocos `SpriteFrame` for animated renderers
 * such as `renderDioramaBattlefield` (560x260) and `renderWarCampaignMap` (560x220).
 * Call `flush()` after drawing each frame to upload pixels to GPU with zero reallocation;
 * call `dispose()` when closing the modal/view to free GPU memory.
 */
export function createLiveCanvasSprite(w: number, h: number): LiveCanvasSprite {
  const cw = Math.max(1, Math.round(w));
  const ch = Math.max(1, Math.round(h));
  const canvas = create2DCanvas(cw, ch);
  const ctx = get2DContext(canvas);

  const imageAsset = new ImageAsset(canvas);
  const texture = new Texture2D();
  texture.setMipFilter(Texture2D.Filter.NONE);
  texture.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
  texture.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE);
  texture.image = imageAsset;

  const spriteFrame = new SpriteFrame();
  spriteFrame.texture = texture;
  spriteFrame.packable = false;

  let disposed = false;

  const flush = () => {
    if (disposed || !texture.isValid) return;
    if (texture.width !== canvas.width || texture.height !== canvas.height) {
      imageAsset.reset(canvas);
      texture.image = imageAsset;
      spriteFrame.texture = texture;
    } else {
      texture.uploadData(canvas);
    }
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    safeDestroy(spriteFrame);
    safeDestroy(texture);
    safeDestroy(imageAsset);
  };

  return {
    canvas,
    ctx,
    spriteFrame,
    flush,
    dispose,
  };
}

/**
 * Safely extracts an `HTMLImageElement`-compatible drawable image from a Cocos `SpriteFrame`
 * (e.g., `battle_arena`, `continent_diorama`, or `getFullBodySpriteFrame(spiritCard)`)
 * so `renderDioramaBattlefield` & `renderWarCampaignMap` can draw it on both Web & TikTok Native.
 */
export function extractDrawableImage(sf: SpriteFrame | null | undefined): HTMLImageElement | null {
  if (!sf || !sf.isValid) return null;
  const tex = sf.texture as Texture2D | null;
  const raw = tex?.image?.data;
  if (!raw || typeof raw !== 'object' || ArrayBuffer.isView(raw)) return null;

  const candidate = raw as unknown as HTMLImageElement & { width?: number; height?: number };
  const w = Number(candidate.naturalWidth || candidate.width || 0);
  const h = Number(candidate.naturalHeight || candidate.height || 0);
  if (w <= 0 || h <= 0) return null;

  if (!candidate.complete) {
    try {
      Object.defineProperty(candidate, 'complete', { value: true, configurable: true });
    } catch {
      // ignore read-only host object
    }
  }
  if (!(candidate.naturalWidth > 0)) {
    try {
      Object.defineProperty(candidate, 'naturalWidth', { value: w, configurable: true });
    } catch {
      // ignore
    }
  }
  if (!(candidate.naturalHeight > 0)) {
    try {
      Object.defineProperty(candidate, 'naturalHeight', { value: h, configurable: true });
    } catch {
      // ignore
    }
  }

  return candidate.complete && candidate.naturalWidth > 0 ? candidate : null;
}
