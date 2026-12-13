import { CitySpritePack } from '../core/dioramaTerritoryRenderer';

/**
 * Deduplicated Web Art Asset Store.
 * Shares a single path-keyed image cache across Canvas2D renderers & PixiJS WebGL textures,
 * eliminating duplicate HTTP requests and double image decoding.
 */

export type NativeAssetKey =
  | 'title_cover' | 'continent_diorama' | 'battle_arena'
  | 'city_age1' | 'city_age2' | 'city_age3' | 'city_age4' | 'city_age5'
  | 'pixel_capital_lv1' | 'pixel_capital_lv2' | 'pixel_capital_lv3' | 'pixel_capital_lv4'
  | 'pixel_capital_lv5' | 'pixel_capital_lv6' | 'pixel_capital_lv7'
  | 'town_granary' | 'town_granary_t2' | 'town_academy' | 'town_academy_t2'
  | 'town_fortress' | 'town_fortress_t2' | 'town_port' | 'town_port_t2'
  | 'town_market' | 'town_foundry' | 'town_sanctuary'
  | 'pixel_town_metropolis' | 'pixel_wonder_library' | 'pixel_wonder_gardens';

export type NativeAssetLookupKey =
  | NativeAssetKey | 'town_silk' | 'town_oracle' | 'pixel_capital_hd2d' | 'pixel_battle_arena';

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
  images: Record<string, HTMLImageElement>;
  citySprites: CitySpritePack;
  title_cover: HTMLImageElement | null;
  continent_diorama: HTMLImageElement | null;
  battle_arena: HTMLImageElement | null;
  loadedCount: number;
  totalCount: number;
  ready: boolean;
  get(key: NativeAssetLookupKey): HTMLImageElement | null;
}

const WEB_ART_CACHE_VER = 'hd2d2';
const imageMap: Record<string, HTMLImageElement> = {};
const pathImgCache: Record<string, HTMLImageElement> = {};
const pathPromiseCache: Record<string, Promise<HTMLImageElement | null>> = {};

let loadedCount = 0;
let totalCount = Object.keys(NATIVE_ASSET_PATHS).length;
let cachedPack: CitySpritePack | null = null;

export const resolveArtUrl = (relPath: string): string =>
  `/assets/${relPath.replace(/^\/+/, '')}?v=${WEB_ART_CACHE_VER}`;

const ALIAS_MAP: Record<string, readonly string[]> = {
  town_market: ['town_silk', 'pixel_town_market'],
  town_sanctuary: ['town_oracle', 'pixel_town_sanctuary'],
  town_granary: ['pixel_town_granary'],
  town_academy: ['pixel_town_academy'],
  town_fortress: ['pixel_town_fortress'],
  town_port: ['pixel_town_port'],
  town_foundry: ['pixel_town_foundry'],
  pixel_capital_lv6: ['pixel_capital_hd2d'],
  battle_arena: ['pixel_battle_arena'],
  pixel_faces_atlas: ['faces_atlas'],
  pixel_bodies_atlas: ['bodies_atlas'],
};

export function bindImageKey(key: string, img: HTMLImageElement): void {
  imageMap[key] = img;
  const aliases = ALIAS_MAP[key];
  if (aliases) for (const a of aliases) imageMap[a] = img;
  if (key.startsWith('pixel_unit_')) imageMap[key.slice(6)] = img;
  if (key.startsWith('pixel_stronghold_')) imageMap[`war_${key.slice(6)}`] = img;
}

export function loadImageByPath(key: string, relPath: string): Promise<HTMLImageElement | null> {
  const existing = imageMap[key] ?? pathImgCache[relPath];
  if (existing && (existing.naturalWidth || existing.width) > 0) {
    bindImageKey(key, existing);
    return Promise.resolve(existing);
  }
  const inflight = pathPromiseCache[relPath];
  if (inflight) {
    return inflight.then((img) => {
      if (img) bindImageKey(key, img);
      return img;
    });
  }
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = existing ?? new Image();
    img.decoding = 'async';
    pathImgCache[relPath] = img;
    bindImageKey(key, img);
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (ok && (img.naturalWidth || img.width) > 0) {
        bindImageKey(key, img);
        resolve(img);
      } else {
        resolve(null);
      }
    };
    const timer = setTimeout(() => done(false), 7000);
    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = resolveArtUrl(relPath);
  });
  pathPromiseCache[relPath] = p;
  return p;
}

export function getAsset(key: NativeAssetLookupKey): HTMLImageElement | null {
  if (key === 'town_silk') return imageMap.town_market ?? null;
  if (key === 'town_oracle') return imageMap.town_sanctuary ?? null;
  if (key === 'pixel_capital_hd2d') return imageMap.pixel_capital_lv6 ?? imageMap.pixel_capital_hd2d ?? null;
  return imageMap[key] ?? null;
}

export function getAllAssets(): Record<string, HTMLImageElement> {
  return imageMap;
}

export function getCitySpritePack(): CitySpritePack {
  if (cachedPack) return cachedPack;
  const get = (k: NativeAssetKey): HTMLImageElement | null => imageMap[k] ?? null;
  cachedPack = {
    age1: get('pixel_capital_lv1'), age2: get('pixel_capital_lv2'), age3: get('pixel_capital_lv3'),
    age4: get('pixel_capital_lv4'), age5: get('pixel_capital_lv5'),
    capitalLv1: get('pixel_capital_lv1'), capitalLv2: get('pixel_capital_lv2'), capitalLv3: get('pixel_capital_lv3'),
    capitalLv4: get('pixel_capital_lv4'), capitalLv5: get('pixel_capital_lv5'), capitalLv6: get('pixel_capital_lv6'),
    capitalLv7: get('pixel_capital_lv7'),
    granary: get('town_granary'), granaryT2: get('town_granary'),
    academy: get('town_academy'), academyT2: get('town_academy'),
    fortress: get('town_fortress'), fortressT2: get('town_fortress'),
    port: get('town_port'), portT2: get('town_port'),
    market: get('town_market'), foundry: get('town_foundry'), sanctuary: get('town_sanctuary'),
    metropolis: get('pixel_town_metropolis'),
    wonderLibrary: get('pixel_wonder_library'), wonderGardens: get('pixel_wonder_gardens'),
  };
  return cachedPack;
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

export function setAssetLoadCounts(loaded: number, total: number): void {
  loadedCount = loaded;
  totalCount = total;
}

export function invalidateCitySpritePack(): void {
  cachedPack = null;
}
