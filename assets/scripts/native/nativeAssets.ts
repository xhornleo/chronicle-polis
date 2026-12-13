import { CitySpritePack } from '../core/dioramaTerritoryRenderer';
import { getTTNativeHost, isTikTokNative } from './nativeEnv';

/**
 * Dual-Target Art Asset Loader for Chronicle Polis V6 (Octopath HD-2D Pixel Art).
 * Loads core backdrops + ALL HD-2D pixel city & battle arena textures via:
 *  - `tt.createImage()` from `'art/...'` on TikTok Minis Native
 *  - `new Image()` from `'/assets/art/...'` on Vite browser preview (HTTP/S)
 * Deduplicates identical asset paths so shared aliases decode only once!
 */

export type NativeAssetKey =
  | 'title_cover'
  | 'continent_diorama'
  | 'battle_arena'
  | 'city_age1'
  | 'city_age2'
  | 'city_age3'
  | 'city_age4'
  | 'city_age5'
  | 'pixel_capital_lv1'
  | 'pixel_capital_lv2'
  | 'pixel_capital_lv3'
  | 'pixel_capital_lv4'
  | 'pixel_capital_lv5'
  | 'pixel_capital_lv6'
  | 'pixel_capital_lv7'
  | 'town_granary'
  | 'town_granary_t2'
  | 'town_academy'
  | 'town_academy_t2'
  | 'town_fortress'
  | 'town_fortress_t2'
  | 'town_port'
  | 'town_port_t2'
  | 'town_market'
  | 'town_foundry'
  | 'town_sanctuary'
  | 'pixel_town_metropolis'
  | 'pixel_wonder_library'
  | 'pixel_wonder_gardens';

/** Alias keys accepted by `getAsset()` in addition to canonical keys. */
export type NativeAssetLookupKey = NativeAssetKey | 'town_silk' | 'town_oracle' | 'pixel_capital_hd2d' | 'pixel_battle_arena';

export const NATIVE_ASSET_PATHS: Record<NativeAssetKey, string> = {
  title_cover: 'art/title_cover.jpg',
  continent_diorama: 'art/continent_diorama.jpg',
  battle_arena: 'art/pixel/battle_arena_pixel.jpg',
  city_age1: 'art/pixel/capital_lv1.png',
  city_age2: 'art/pixel/capital_lv2.png',
  city_age3: 'art/pixel/capital_lv3.png',
  city_age4: 'art/pixel/capital_lv4.png',
  city_age5: 'art/pixel/capital_lv5.png',
  pixel_capital_lv1: 'art/pixel/capital_lv1.png',
  pixel_capital_lv2: 'art/pixel/capital_lv2.png',
  pixel_capital_lv3: 'art/pixel/capital_lv3.png',
  pixel_capital_lv4: 'art/pixel/capital_lv4.png',
  pixel_capital_lv5: 'art/pixel/capital_lv5.png',
  pixel_capital_lv6: 'art/pixel/capital_lv6.png',
  pixel_capital_lv7: 'art/pixel/capital_lv7.png',
  town_granary: 'art/pixel/town_granary.png',
  town_granary_t2: 'art/pixel/town_granary.png',
  town_academy: 'art/pixel/town_academy.png',
  town_academy_t2: 'art/pixel/town_academy.png',
  town_fortress: 'art/pixel/town_fortress.png',
  town_fortress_t2: 'art/pixel/town_fortress.png',
  town_port: 'art/pixel/town_port.png',
  town_port_t2: 'art/pixel/town_port.png',
  town_market: 'art/pixel/town_market.png',
  town_foundry: 'art/pixel/town_foundry.png',
  town_sanctuary: 'art/pixel/town_sanctuary.png',
  pixel_town_metropolis: 'art/pixel/town_metropolis.png',
  pixel_wonder_library: 'art/pixel/wonder_library.png',
  pixel_wonder_gardens: 'art/pixel/wonder_gardens.png',
};

export interface NativeAssetStore {
  /** Shared live image dictionary (canonical + compatibility aliases). */
  images: Record<string, HTMLImageElement>;
  /** Ready-to-pass CitySpritePack for `renderDioramaTerritory(...)`. */
  citySprites: CitySpritePack;
  /** Convenience direct accessors for the 3 full-bleed backdrops. */
  title_cover: HTMLImageElement | null;
  continent_diorama: HTMLImageElement | null;
  battle_arena: HTMLImageElement | null;
  loadedCount: number;
  totalCount: number;
  ready: boolean;
  get(key: NativeAssetLookupKey): HTMLImageElement | null;
}

const imageMap: Record<string, HTMLImageElement> = {};
const pathImageCache: Record<string, HTMLImageElement> = {};
const pathPromiseCache: Record<string, Promise<HTMLImageElement> | undefined> = {};

let loadedCount = 0;
let totalCount = Object.keys(NATIVE_ASSET_PATHS).length;
let preloadPromise: Promise<NativeAssetStore> | null = null;
let cachedCitySprites: CitySpritePack | null = null;

const WEB_ART_CACHE_VER = 'hd2d2';

export function resolveArtUrl(relPath: string): string {
  const clean = relPath.replace(/^\/+/, '');
  if (isTikTokNative()) {
    return clean;
  }
  if (typeof location !== 'undefined' && /^https?:$/i.test(location.protocol)) {
    return `/assets/${clean}?v=${WEB_ART_CACHE_VER}`;
  }
  return clean;
}

function createPlatformImage(): HTMLImageElement {
  const host = getTTNativeHost();
  if (host && typeof host.createImage === 'function') {
    return host.createImage();
  }
  return new Image();
}

function bindAliases(key: NativeAssetKey, img: HTMLImageElement): void {
  imageMap[key] = img;
  if (key === 'town_market') {
    imageMap.town_silk = img;
    imageMap.pixel_town_market = img;
  }
  if (key === 'town_sanctuary') {
    imageMap.town_oracle = img;
    imageMap.pixel_town_sanctuary = img;
  }
  if (key === 'town_granary') imageMap.pixel_town_granary = img;
  if (key === 'town_academy') imageMap.pixel_town_academy = img;
  if (key === 'town_fortress') imageMap.pixel_town_fortress = img;
  if (key === 'town_port') imageMap.pixel_town_port = img;
  if (key === 'town_foundry') imageMap.pixel_town_foundry = img;
  if (key === 'pixel_capital_lv6') imageMap.pixel_capital_hd2d = img;
  if (key === 'battle_arena') imageMap.pixel_battle_arena = img;
}

function loadSingleAsset(key: NativeAssetKey, relPath: string): Promise<HTMLImageElement> {
  const existing = imageMap[key] ?? pathImageCache[relPath];
  if (existing && (existing.naturalWidth || existing.width || 0) > 0) {
    bindAliases(key, existing);
    return Promise.resolve(existing);
  }

  const inflight = pathPromiseCache[relPath];
  if (inflight) {
    return inflight.then((img) => {
      bindAliases(key, img);
      return img;
    });
  }

  const p = new Promise<HTMLImageElement>((resolve) => {
    const img = existing ?? createPlatformImage();
    pathImageCache[relPath] = img;
    bindAliases(key, img);

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(img);
    };

    const timer = setTimeout(finish, 8000);
    img.onload = finish;
    img.onerror = () => {
      console.warn(`[nativeAssets] Failed to load ${key} (${relPath})`);
      finish();
    };
    img.src = resolveArtUrl(relPath);
  });

  pathPromiseCache[relPath] = p;
  return p;
}

function buildCitySpritePack(): CitySpritePack {
  const ensure = (key: NativeAssetKey): HTMLImageElement => {
    const relPath = NATIVE_ASSET_PATHS[key];
    if (!imageMap[key]) {
      const cached = pathImageCache[relPath];
      if (cached) {
        bindAliases(key, cached);
      } else {
        const img = createPlatformImage();
        img.src = resolveArtUrl(relPath);
        pathImageCache[relPath] = img;
        bindAliases(key, img);
      }
    }
    return imageMap[key];
  };

  return {
    age1: ensure('pixel_capital_lv1'),
    age2: ensure('pixel_capital_lv2'),
    age3: ensure('pixel_capital_lv3'),
    age4: ensure('pixel_capital_lv4'),
    age5: ensure('pixel_capital_lv5'),
    capitalLv1: ensure('pixel_capital_lv1'),
    capitalLv2: ensure('pixel_capital_lv2'),
    capitalLv3: ensure('pixel_capital_lv3'),
    capitalLv4: ensure('pixel_capital_lv4'),
    capitalLv5: ensure('pixel_capital_lv5'),
    capitalLv6: ensure('pixel_capital_lv6'),
    capitalLv7: ensure('pixel_capital_lv7'),
    granary: ensure('town_granary'),
    granaryT2: ensure('town_granary'),
    academy: ensure('town_academy'),
    academyT2: ensure('town_academy'),
    fortress: ensure('town_fortress'),
    fortressT2: ensure('town_fortress'),
    port: ensure('town_port'),
    portT2: ensure('town_port'),
    market: ensure('town_market'),
    foundry: ensure('town_foundry'),
    sanctuary: ensure('town_sanctuary'),
    metropolis: ensure('pixel_town_metropolis'),
    wonderLibrary: ensure('pixel_wonder_library'),
    wonderGardens: ensure('pixel_wonder_gardens'),
  };
}

export function getAsset(key: NativeAssetLookupKey): HTMLImageElement | null {
  if (key === 'town_silk') return imageMap.town_market ?? null;
  if (key === 'town_oracle') return imageMap.town_sanctuary ?? null;
  if (key === 'pixel_capital_hd2d') return imageMap.pixel_capital_lv6 ?? imageMap.pixel_capital_hd2d ?? null;
  if (key === 'pixel_battle_arena') return imageMap.pixel_battle_arena ?? imageMap.battle_arena ?? null;
  return imageMap[key] ?? null;
}

export function getAllAssets(): Record<string, HTMLImageElement> {
  return imageMap;
}

export function getCitySpritePack(): CitySpritePack {
  if (!cachedCitySprites) {
    cachedCitySprites = buildCitySpritePack();
  }
  return cachedCitySprites;
}

export function getNativeAssetStore(): NativeAssetStore {
  return {
    images: imageMap,
    citySprites: getCitySpritePack(),
    title_cover: imageMap.title_cover ?? null,
    continent_diorama: imageMap.continent_diorama ?? null,
    battle_arena: imageMap.battle_arena ?? null,
    loadedCount,
    totalCount,
    ready: loadedCount >= totalCount,
    get: getAsset,
  };
}

export function preloadAllAssets(
  onProgress?: (loaded: number, total: number) => void
): Promise<NativeAssetStore> {
  const entries = Object.entries(NATIVE_ASSET_PATHS) as Array<[NativeAssetKey, string]>;
  totalCount = entries.length;

  if (preloadPromise) {
    if (onProgress) onProgress(loadedCount, totalCount);
    return preloadPromise;
  }

  loadedCount = 0;
  preloadPromise = Promise.all(
    entries.map(([key, relPath]) =>
      loadSingleAsset(key, relPath).then(() => {
        loadedCount += 1;
        onProgress?.(loadedCount, totalCount);
      })
    )
  ).then(() => {
    cachedCitySprites = buildCitySpritePack();
    return getNativeAssetStore();
  });

  return preloadPromise;
}
