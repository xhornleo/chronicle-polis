import { CitySpritePack } from '../core/dioramaTerritoryRenderer';
import {
  bindImageKey,
  getAllAssets,
  getCitySpritePack,
  invalidateCitySpritePack,
  loadImageByPath,
  NATIVE_ASSET_PATHS,
  NativeAssetKey,
  setAssetLoadCounts,
} from '../native/nativeAssets';
import { PIXI } from './ttPixiAdapter';

/**
 * Unified Two-Phase HD-2D Asset & PixiJS Texture Loader.
 * Phase 1 loads Title Cover + core atlases immediately for fast boot;
 * Phase 2 loads remaining city/battle/VFX sprites in parallel using deduplicated path caching.
 */

export type PixelArchetypeKey =
  | 'emperor' | 'general' | 'scholar' | 'merchant' | 'artisan' | 'oracle' | 'warden' | 'pioneer';

export const PIXEL_ARCHETYPE_KEYS: readonly PixelArchetypeKey[] = [
  'emperor', 'general', 'scholar', 'merchant', 'artisan', 'oracle', 'warden', 'pioneer',
] as const;

export const PIXEL_ASSET_PATHS = {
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
} as const;

export type PixelAssetKey = keyof typeof PIXEL_ASSET_PATHS;
export type Hd2dAssetKey = NativeAssetKey | PixelAssetKey;

export interface Hd2dAssetStore {
  images: Record<string, HTMLImageElement>;
  textures: Record<string, PIXI.Texture>;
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

const pixiTextureMap: Record<string, PIXI.Texture> = {};
let loadedCount = 0;
let totalCount = 0;
let preloadPromise: Promise<Hd2dAssetStore> | null = null;
let realmWavePromise: Promise<Hd2dAssetStore> | null = null;
let warWavePromise: Promise<Hd2dAssetStore> | null = null;
let pendingRealmWave: Array<[string, string[]]> = [];
let pendingWarWave: Array<[string, string[]]> = [];
let storedProgressCb: ((loaded: number, total: number) => void) | undefined;

function isLoaded(img: HTMLImageElement | null | undefined): img is HTMLImageElement {
  return Boolean(img && img.complete !== false && (img.naturalWidth || img.width) > 0);
}

const isPixelKey = (k: string) =>
  (k.startsWith('pixel_') || k.startsWith('city_') || k.startsWith('town_') || k.startsWith('war_') || k.startsWith('unit_')) &&
  k !== 'pixel_battle_arena' &&
  k !== 'pixel_realm_clouds_props';

function wrapPixi(key: string, img: HTMLImageElement): PIXI.Texture | null {
  if (!isLoaded(img)) return null;
  const ex = pixiTextureMap[key];
  if (ex && ex.baseTexture && !ex.baseTexture.destroyed) return ex;
  const tex = new PIXI.Texture(
    new PIXI.BaseTexture(new PIXI.BaseImageResource(img), {
      scaleMode: isPixelKey(key) ? PIXI.SCALE_MODES.NEAREST : PIXI.SCALE_MODES.LINEAR,
      mipmap: PIXI.MIPMAP_MODES.OFF,
      wrapMode: PIXI.WRAP_MODES.CLAMP,
      resolution: 1,
    })
  );
  pixiTextureMap[key] = tex;
  return tex;
}

export function getRawImage(key: string): HTMLImageElement | null {
  if (!key) return null;
  const all = getAllAssets();
  const resolved = key === 'town_silk' ? all.town_market : key === 'town_oracle' ? all.town_sanctuary : all[key];
  return isLoaded(resolved) ? resolved : null;
}

export function getPixiTexture(key: string): PIXI.Texture | null {
  if (!key) return null;
  if (pixiTextureMap[key]) return pixiTextureMap[key];
  const raw = getRawImage(key);
  return raw ? wrapPixi(key, raw) : null;
}

export function getPixelArchetypeImage(archetypeKey: string): HTMLImageElement | null {
  return getRawImage('pixel_bodies_atlas') ?? getRawImage(archetypeKey.startsWith('pixel_') ? archetypeKey : `pixel_${archetypeKey}`);
}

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
    ready: totalCount > 0 && loadedCount >= totalCount,
    pixelPortraitsLoaded: arePixelPortraitsLoaded(),
    pixelCapitalLoaded: Boolean(getRawImage('pixel_capital_lv6') || getRawImage('pixel_capital_lv1')),
    getPixiTexture,
    getRawImage,
    getPixelArchetypeImage,
  };
}

export function preloadHd2dAssets(onProgress?: (loaded: number, total: number) => void): Promise<Hd2dAssetStore> {
  if (onProgress) storedProgressCb = onProgress;
  if (preloadPromise) {
    onProgress?.(loadedCount, totalCount);
    return preloadPromise;
  }

  // Deduplicate by exact relative path so shared assets (capital_lv1..7, towns, arena) load ONCE!
  const allEntries: Array<[string, string]> = [
    ...(Object.entries(NATIVE_ASSET_PATHS) as Array<[string, string]>),
    ...(Object.entries(PIXEL_ASSET_PATHS) as Array<[string, string]>),
  ];
  const byPath = new Map<string, string[]>();
  for (const [k, p] of allEntries) {
    const list = byPath.get(p);
    if (list) list.push(k);
    else byPath.set(p, [k]);
  }

  const uniquePaths = Array.from(byPath.entries());
  totalCount = uniquePaths.length;
  loadedCount = 0;
  setAssetLoadCounts(0, totalCount);

  const loadEntry = ([relPath, keys]: [string, string[]]) =>
    loadImageByPath(keys[0], relPath).then((img) => {
      if (img) {
        for (const k of keys) bindImageKey(k, img);
        // Only eagerly wrap title_cover as PixiJS texture (other images wrap on demand via getPixiTexture)
        if (keys.includes('title_cover')) wrapPixi('title_cover', img);
      }
      loadedCount += 1;
      setAssetLoadCounts(loadedCount, totalCount);
      storedProgressCb?.(loadedCount, totalCount);
    });

  const prioritySet = new Set([
    'art/title_cover.jpg',
    'art/continent_diorama.jpg',
    'art/pixel/faces_atlas.png',
    'art/pixel/bodies_atlas.png',
    'art/pixel/capital_lv1.png',
    'art/pixel/capital_lv6.png',
  ]);
  const isWarPath = (p: string) =>
    p.includes('/war_') || p.includes('/unit_') || p.includes('/battle_') || p.includes('/hero_rig_') ||
    (p.includes('/vfx/') && !p.includes('vfx_realm_'));

  const wave1 = uniquePaths.filter(([p]) => prioritySet.has(p));
  const rest = uniquePaths.filter(([p]) => !prioritySet.has(p));
  pendingRealmWave = rest.filter(([p]) => !isWarPath(p));
  pendingWarWave = rest.filter(([p]) => isWarPath(p));
  storedProgressCb = onProgress;

  preloadPromise = Promise.all(wave1.map(loadEntry)).then(() => {
    invalidateCitySpritePack();
    getCitySpritePack();
    return getHd2dAssetStore();
  });

  return preloadPromise;
}

function loadBatchedWave(entries: Array<[string, string[]]>, onDone?: () => void): Promise<Hd2dAssetStore> {
  if (entries.length === 0) return Promise.resolve(getHd2dAssetStore());
  let idx = 0;
  const worker = async () => {
    while (idx < entries.length) {
      const [relPath, keys] = entries[idx++];
      const img = await loadImageByPath(keys[0], relPath);
      if (img) for (const k of keys) bindImageKey(k, img);
      loadedCount += 1;
      setAssetLoadCounts(loadedCount, totalCount);
    }
  };
  const concurrency = Math.min(4, entries.length);
  return Promise.all(Array.from({ length: concurrency }, worker)).then(() => {
    invalidateCitySpritePack();
    getCitySpritePack();
    storedProgressCb?.(loadedCount, totalCount);
    onDone?.();
    return getHd2dAssetStore();
  });
}

/** Loads remaining Realm map town/capital/wonder sprites in a bounded concurrency pool with a single batched refresh. */
export function preloadRealmHd2dAssets(onDone?: () => void): Promise<Hd2dAssetStore> {
  if (realmWavePromise) return realmWavePromise;
  const list = pendingRealmWave;
  pendingRealmWave = [];
  realmWavePromise = loadBatchedWave(list, onDone);
  return realmWavePromise;
}

/** Loads War map / Live Battle unit strips & Blender VFX sheets lazily on entering War. */
export function preloadWarHd2dAssets(onDone?: () => void): Promise<Hd2dAssetStore> {
  if (warWavePromise) return warWavePromise;
  const list = pendingWarWave;
  pendingWarWave = [];
  warWavePromise = loadBatchedWave(list, onDone);
  return warWavePromise;
}
