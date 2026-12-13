import { CitySpritePack } from '../core/dioramaTerritoryRenderer';
import {
  getAllAssets,
  getCitySpritePack,
  NATIVE_ASSET_PATHS,
  NativeAssetKey,
  preloadAllAssets,
  resolveArtUrl,
} from '../native/nativeAssets';
import { getTTNativeHost } from '../native/nativeEnv';
import { PIXI } from './ttPixiAdapter';

/**
 * Unified V6 HD-2D Art & Modular Pixel Sprite Loader for Web AND TikTok Minis Native.
 *
 * - Loads ALL core assets (`NATIVE_ASSET_PATHS` via `nativeAssets.ts`) PLUS ALL V6 Octopath
 *   HD-2D pixel atlases, 7-tier Capitals, 7 Towns + Metropolis, 2 Wonders, 4 War Strongholds,
 *   4 War Units, and Pixel Battle Arena using ONLY `tt.createImage()` / `new Image()` (ZERO `fetch`/`XHR`).
 * - Wraps every loaded image into a WebGL1-safe `PIXI.Texture` (`WRAP_MODES.CLAMP`,
 *   `MIPMAP_MODES.OFF`, `SCALE_MODES.NEAREST` for pixel art keys, `SCALE_MODES.LINEAR` for backdrops).
 * - Syncs directly into `nativeAssets.getAllAssets()` so `dioramaTerritoryRenderer`,
 *   `warMapRenderer`, `dioramaBattleRenderer`, and `pixelPortraitEngine` share every image with zero duplicate loads!
 */

export type PixelArchetypeKey =
  | 'emperor'
  | 'general'
  | 'scholar'
  | 'merchant'
  | 'artisan'
  | 'oracle'
  | 'warden'
  | 'pioneer';

export type PixelAssetKey =
  | 'pixel_faces_atlas'
  | 'pixel_bodies_atlas'
  | 'pixel_capital_lv1'
  | 'pixel_capital_lv2'
  | 'pixel_capital_lv3'
  | 'pixel_capital_lv4'
  | 'pixel_capital_lv5'
  | 'pixel_capital_lv6'
  | 'pixel_capital_lv7'
  | 'pixel_capital_hd2d'
  | 'pixel_town_granary'
  | 'pixel_town_academy'
  | 'pixel_town_fortress'
  | 'pixel_town_port'
  | 'pixel_town_market'
  | 'pixel_town_foundry'
  | 'pixel_town_sanctuary'
  | 'pixel_town_metropolis'
  | 'pixel_wonder_library'
  | 'pixel_wonder_gardens'
  | 'pixel_stronghold_ally'
  | 'pixel_stronghold_red'
  | 'pixel_stronghold_obsidian'
  | 'pixel_stronghold_bronze'
  | 'pixel_unit_shield'
  | 'pixel_unit_cavalry'
  | 'pixel_unit_archer'
  | 'pixel_unit_boss'
  | 'pixel_unit_shield_anim'
  | 'pixel_unit_cavalry_anim'
  | 'pixel_unit_archer_anim'
  | 'pixel_unit_boss_anim'
  | 'pixel_hero_rig_parts'
  | 'vfx_slash_arc'
  | 'vfx_meteor_impact'
  | 'vfx_arcane_nova'
  | 'vfx_aegis_shield'
  | 'vfx_arrow_storm'
  | 'vfx_hit_clash'
  | 'vfx_golden_aura'
  | 'vfx_realm_sunbeams'
  | 'vfx_realm_water'
  | 'vfx_realm_border_spark'
  | 'pixel_realm_world_sprites'
  | 'pixel_realm_clouds_props'
  | 'pixel_battle_arena';

export type Hd2dAssetKey = NativeAssetKey | PixelAssetKey;

export const PIXEL_ARCHETYPE_KEYS: readonly PixelArchetypeKey[] = [
  'emperor',
  'general',
  'scholar',
  'merchant',
  'artisan',
  'oracle',
  'warden',
  'pioneer',
] as const;

export const PIXEL_ASSET_PATHS: Record<PixelAssetKey, string> = {
  pixel_faces_atlas: 'art/pixel/faces_atlas.png',
  pixel_bodies_atlas: 'art/pixel/bodies_atlas.png',
  pixel_capital_lv1: 'art/pixel/capital_lv1.png',
  pixel_capital_lv2: 'art/pixel/capital_lv2.png',
  pixel_capital_lv3: 'art/pixel/capital_lv3.png',
  pixel_capital_lv4: 'art/pixel/capital_lv4.png',
  pixel_capital_lv5: 'art/pixel/capital_lv5.png',
  pixel_capital_lv6: 'art/pixel/capital_lv6.png',
  pixel_capital_lv7: 'art/pixel/capital_lv7.png',
  pixel_capital_hd2d: 'art/pixel/capital_lv6.png',
  pixel_town_granary: 'art/pixel/town_granary.png',
  pixel_town_academy: 'art/pixel/town_academy.png',
  pixel_town_fortress: 'art/pixel/town_fortress.png',
  pixel_town_port: 'art/pixel/town_port.png',
  pixel_town_market: 'art/pixel/town_market.png',
  pixel_town_foundry: 'art/pixel/town_foundry.png',
  pixel_town_sanctuary: 'art/pixel/town_sanctuary.png',
  pixel_town_metropolis: 'art/pixel/town_metropolis.png',
  pixel_wonder_library: 'art/pixel/wonder_library.png',
  pixel_wonder_gardens: 'art/pixel/wonder_gardens.png',
  pixel_stronghold_ally: 'art/pixel/war_stronghold_ally.png',
  pixel_stronghold_red: 'art/pixel/war_stronghold_red.png',
  pixel_stronghold_obsidian: 'art/pixel/war_stronghold_obsidian.png',
  pixel_stronghold_bronze: 'art/pixel/war_stronghold_bronze.png',
  pixel_unit_shield: 'art/pixel/unit_shield.png',
  pixel_unit_cavalry: 'art/pixel/unit_cavalry.png',
  pixel_unit_archer: 'art/pixel/unit_archer.png',
  pixel_unit_boss: 'art/pixel/unit_boss.png',
  pixel_unit_shield_anim: 'art/pixel/unit_shield_anim.png',
  pixel_unit_cavalry_anim: 'art/pixel/unit_cavalry_anim.png',
  pixel_unit_archer_anim: 'art/pixel/unit_archer_anim.png',
  pixel_unit_boss_anim: 'art/pixel/unit_boss_anim.png',
  pixel_hero_rig_parts: 'art/pixel/hero_rig_parts.png',
  vfx_slash_arc: 'art/vfx/vfx_slash_arc.png',
  vfx_meteor_impact: 'art/vfx/vfx_meteor_impact.png',
  vfx_arcane_nova: 'art/vfx/vfx_arcane_nova.png',
  vfx_aegis_shield: 'art/vfx/vfx_aegis_shield.png',
  vfx_arrow_storm: 'art/vfx/vfx_arrow_storm.png',
  vfx_hit_clash: 'art/vfx/vfx_hit_clash.png',
  vfx_golden_aura: 'art/vfx/vfx_golden_aura.png',
  vfx_realm_sunbeams: 'art/vfx/vfx_realm_sunbeams.png',
  vfx_realm_water: 'art/vfx/vfx_realm_water.png',
  vfx_realm_border_spark: 'art/vfx/vfx_realm_border_spark.png',
  pixel_realm_world_sprites: 'art/pixel/realm_world_sprites.png',
  pixel_realm_clouds_props: 'art/pixel/realm_clouds_props.png',
  pixel_battle_arena: 'art/pixel/battle_arena_pixel.jpg',
};

export interface Hd2dAssetStore {
  /** Shared live image dictionary (core + all V6 pixel atlases, cities, wonders, strongholds & units). */
  images: Record<string, HTMLImageElement>;
  /** WebGL PIXI.Texture dictionary keyed by canonical key & compatibility aliases. */
  textures: Record<string, PIXI.Texture>;
  /** Ready-to-pass CitySpritePack for `renderDioramaTerritory(...)`. */
  citySprites: CitySpritePack;
  loadedCount: number;
  totalCount: number;
  ready: boolean;
  pixelPortraitsLoaded: boolean;
  pixelCapitalLoaded: boolean;
  getPixiTexture(key: string): PIXI.Texture | null;
  getRawImage(key: string): HTMLImageElement | null;
  getPixelArchetypeImage(archetypeKey: string): HTMLImageElement | null;
}

class SafeImageResource extends PIXI.BaseImageResource {
  constructor(source: HTMLImageElement) {
    super(source);
  }

  public override upload(
    renderer: PIXI.Renderer,
    baseTexture: PIXI.BaseTexture,
    glTexture: PIXI.GLTexture,
    source?: PIXI.ImageSource
  ): boolean {
    const src = (source ?? this.source) as unknown as {
      complete?: boolean;
      naturalWidth?: number;
      naturalHeight?: number;
      width?: number;
      height?: number;
    };
    if (!src) return false;
    if (src.complete === false) return false;

    const w = src.naturalWidth || src.width || 0;
    const h = src.naturalHeight || src.height || 0;
    if (w <= 0 || h <= 0) return false;

    const gl = renderer.gl;
    const width = baseTexture.realWidth || w;
    const height = baseTexture.realHeight || h;

    gl.pixelStorei(
      gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,
      baseTexture.alphaMode === PIXI.ALPHA_MODES.UNPACK
    );

    if (
      !this.noSubImage &&
      baseTexture.target === gl.TEXTURE_2D &&
      glTexture.width === width &&
      glTexture.height === height
    ) {
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        baseTexture.format,
        glTexture.type,
        src as unknown as TexImageSource
      );
    } else {
      glTexture.width = width;
      glTexture.height = height;
      gl.texImage2D(
        baseTexture.target,
        0,
        glTexture.internalFormat,
        baseTexture.format,
        glTexture.type,
        src as unknown as TexImageSource
      );
    }

    return true;
  }
}

const rawImageMap: Record<string, HTMLImageElement> = {};
const pixiTextureMap: Record<string, PIXI.Texture> = {};
const relPathImageCache: Record<string, HTMLImageElement> = {};
const relPathPromiseCache: Record<string, Promise<HTMLImageElement | null> | undefined> = {};

let loadedCount = 0;
let totalCount =
  Object.keys(NATIVE_ASSET_PATHS).length + Object.keys(PIXEL_ASSET_PATHS).length;
let preloadPromise: Promise<Hd2dAssetStore> | null = null;

function isImageLoaded(img: HTMLImageElement | null | undefined): img is HTMLImageElement {
  if (!img) return false;
  const probe = img as unknown as { complete?: boolean; naturalWidth?: number; width?: number };
  if (probe.complete === false) return false;
  return (probe.naturalWidth || probe.width || 0) > 0;
}

function createPlatformImage(): HTMLImageElement {
  const host = getTTNativeHost();
  if (host && typeof host.createImage === 'function') {
    return host.createImage();
  }
  return new Image();
}

function isPixelKey(key: string): boolean {
  return (
    key.startsWith('pixel_') ||
    key.startsWith('archetype_') ||
    key.startsWith('city_') ||
    key.startsWith('town_') ||
    key.startsWith('war_') ||
    key.startsWith('unit_')
  );
}

function wrapImageAsPixiTexture(key: string, img: HTMLImageElement): PIXI.Texture | null {
  if (!isImageLoaded(img)) return null;

  const existing = pixiTextureMap[key];
  if (existing && existing.baseTexture && !existing.baseTexture.destroyed) {
    return existing;
  }

  const pixelArt =
    isPixelKey(key) &&
    key !== 'pixel_battle_arena' &&
    key !== 'pixel_realm_clouds_props';
  const resource = new SafeImageResource(img);
  const baseTexture = new PIXI.BaseTexture(resource, {
    scaleMode: pixelArt ? PIXI.SCALE_MODES.NEAREST : PIXI.SCALE_MODES.LINEAR,
    mipmap: PIXI.MIPMAP_MODES.OFF,
    wrapMode: PIXI.WRAP_MODES.CLAMP,
    resolution: 1,
  });
  const texture = new PIXI.Texture(baseTexture);
  pixiTextureMap[key] = texture;

  // Keep compatibility aliases pointing to the exact same PIXI.Texture instance
  if (key === 'town_market' || key === 'pixel_town_market') {
    pixiTextureMap.town_silk = texture;
    pixiTextureMap.town_market = texture;
    pixiTextureMap.pixel_town_market = texture;
  }
  if (key === 'town_sanctuary' || key === 'pixel_town_sanctuary') {
    pixiTextureMap.town_oracle = texture;
    pixiTextureMap.town_sanctuary = texture;
    pixiTextureMap.pixel_town_sanctuary = texture;
  }
  if (key === 'pixel_capital_lv6' || key === 'pixel_capital_hd2d') {
    pixiTextureMap.pixel_capital_lv6 = texture;
    pixiTextureMap.pixel_capital_hd2d = texture;
  }
  if (key === 'pixel_battle_arena' || key === 'battle_arena') {
    pixiTextureMap.pixel_battle_arena = texture;
    pixiTextureMap.battle_arena = texture;
  }

  return texture;
}

function registerLoadedImage(key: string, img: HTMLImageElement): void {
  if (!isImageLoaded(img)) return;

  rawImageMap[key] = img;
  const shared = getAllAssets();
  shared[key] = img;

  const setAlias = (alias: string) => {
    rawImageMap[alias] = img;
    shared[alias] = img;
  };

  if (key === 'pixel_faces_atlas') setAlias('faces_atlas');
  if (key === 'pixel_bodies_atlas') setAlias('bodies_atlas');
  if (key === 'town_market' || key === 'pixel_town_market') {
    setAlias('town_silk');
    setAlias('town_market');
    setAlias('pixel_town_market');
  }
  if (key === 'town_sanctuary' || key === 'pixel_town_sanctuary') {
    setAlias('town_oracle');
    setAlias('town_sanctuary');
    setAlias('pixel_town_sanctuary');
  }
  if (key === 'pixel_capital_lv6' || key === 'pixel_capital_hd2d') {
    setAlias('pixel_capital_lv6');
    setAlias('pixel_capital_hd2d');
  }
  if (key === 'pixel_battle_arena' || key === 'battle_arena') {
    setAlias('pixel_battle_arena');
    setAlias('battle_arena');
  }
  if (key.startsWith('pixel_unit_')) {
    setAlias(key.slice('pixel_'.length)); // unit_shield, unit_cavalry, unit_archer, unit_boss
  }
  if (key.startsWith('pixel_stronghold_')) {
    setAlias(`war_${key.slice('pixel_'.length)}`); // war_stronghold_ally, ...
  }

  wrapImageAsPixiTexture(key, img);
}

function loadOptionalPixelImage(
  key: PixelAssetKey,
  relPath: string
): Promise<HTMLImageElement | null> {
  const existing = rawImageMap[key] ?? relPathImageCache[relPath];
  if (isImageLoaded(existing)) {
    registerLoadedImage(key, existing);
    return Promise.resolve(existing);
  }

  const inflight = relPathPromiseCache[relPath];
  if (inflight) {
    return inflight.then((img) => {
      if (img) registerLoadedImage(key, img);
      return img;
    });
  }

  const p = new Promise<HTMLImageElement | null>((resolve) => {
    let img: HTMLImageElement;
    try {
      img = createPlatformImage();
    } catch {
      resolve(null);
      return;
    }

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (ok && isImageLoaded(img)) {
        relPathImageCache[relPath] = img;
        registerLoadedImage(key, img);
        resolve(img);
      } else {
        resolve(null);
      }
    };

    const timer = setTimeout(() => finish(false), 6000);
    img.onload = () => finish(true);
    img.onerror = () => {
      console.warn(`[hd2dAssetLoader] Optional pixel asset unavailable: ${key} (${relPath})`);
      finish(false);
    };
    img.src = resolveArtUrl(relPath);
  });

  relPathPromiseCache[relPath] = p;
  return p;
}

export function getPixiTexture(key: string): PIXI.Texture | null {
  if (!key) return null;
  if (key === 'town_silk') return pixiTextureMap.town_market ?? null;
  if (key === 'town_oracle') return pixiTextureMap.town_sanctuary ?? null;

  const direct = pixiTextureMap[key];
  if (direct) return direct;

  const raw = getRawImage(key);
  if (raw) {
    return wrapImageAsPixiTexture(key, raw);
  }
  return null;
}

export function getRawImage(key: string): HTMLImageElement | null {
  if (!key) return null;
  const shared = getAllAssets();
  if (key === 'town_silk') return rawImageMap.town_market ?? shared.town_market ?? null;
  if (key === 'town_oracle') return rawImageMap.town_sanctuary ?? shared.town_sanctuary ?? null;
  const candidate = rawImageMap[key] ?? shared[key] ?? null;
  return isImageLoaded(candidate) ? candidate : null;
}

export function getAllPixiTextures(): Record<string, PIXI.Texture> {
  return pixiTextureMap;
}

/**
 * Compatibility helper: returns the modular `pixel_bodies_atlas` image (or legacy archetype image if present).
 */
export function getPixelArchetypeImage(archetypeKey: string): HTMLImageElement | null {
  const bodies = getRawImage('pixel_bodies_atlas');
  if (bodies) return bodies;
  const clean = String(archetypeKey || '').trim().toLowerCase();
  if (!clean) return null;
  return getRawImage(clean.startsWith('pixel_') ? clean : `pixel_${clean}`);
}

export function getPixelArchetypeTexture(archetypeKey: string): PIXI.Texture | null {
  const bodies = getPixiTexture('pixel_bodies_atlas');
  if (bodies) return bodies;
  const clean = String(archetypeKey || '').trim().toLowerCase();
  if (!clean) return null;
  return getPixiTexture(clean.startsWith('pixel_') ? clean : `pixel_${clean}`);
}

/** Returns `true` when BOTH V6 Modular Pixel Atlases (`faces_atlas.png` + `bodies_atlas.png`) are loaded and drawable. */
export function arePixelPortraitsLoaded(): boolean {
  return Boolean(getRawImage('pixel_faces_atlas') && getRawImage('pixel_bodies_atlas'));
}

export function getHd2dAssetStore(): Hd2dAssetStore {
  return {
    images: getAllAssets(),
    textures: pixiTextureMap,
    citySprites: getCitySpritePack(),
    loadedCount,
    totalCount,
    ready: loadedCount >= totalCount,
    pixelPortraitsLoaded: arePixelPortraitsLoaded(),
    pixelCapitalLoaded: Boolean(
      getRawImage('pixel_capital_lv6') ||
        getRawImage('pixel_capital_hd2d') ||
        getRawImage('pixel_capital_lv1')
    ),
    getPixiTexture,
    getRawImage,
    getPixelArchetypeImage,
  };
}

/**
 * Preloads ALL core native assets + ALL 29 V6 Octopath HD-2D pixel asset keys in parallel
 * using `tt.createImage()` / `new Image()` (zero `fetch`/`XHR`), wrapping every loaded
 * image into a WebGL1-safe `PIXI.Texture`.
 */
export function preloadHd2dAssets(
  onProgress?: (loaded: number, total: number) => void
): Promise<Hd2dAssetStore> {
  const coreKeys = Object.keys(NATIVE_ASSET_PATHS) as NativeAssetKey[];
  const pixelEntries = Object.entries(PIXEL_ASSET_PATHS) as Array<[PixelAssetKey, string]>;
  totalCount = coreKeys.length + pixelEntries.length;

  if (preloadPromise) {
    if (onProgress) onProgress(loadedCount, totalCount);
    return preloadPromise;
  }

  let coreLoaded = 0;
  let pixelLoaded = 0;
  const emitProgress = () => {
    loadedCount = coreLoaded + pixelLoaded;
    onProgress?.(loadedCount, totalCount);
  };

  const corePromise = preloadAllAssets((loaded) => {
    coreLoaded = loaded;
    emitProgress();
  }).then((nativeStore) => {
    for (const key of coreKeys) {
      const img = nativeStore.images[key];
      if (isImageLoaded(img)) {
        registerLoadedImage(key, img);
      }
    }
  });

  const pixelPromise = Promise.all(
    pixelEntries.map(([key, relPath]) =>
      loadOptionalPixelImage(key, relPath).then(() => {
        pixelLoaded += 1;
        emitProgress();
      })
    )
  );

  preloadPromise = Promise.all([corePromise, pixelPromise]).then(() => {
    loadedCount = totalCount;
    onProgress?.(loadedCount, totalCount);
    return getHd2dAssetStore();
  });

  return preloadPromise;
}
