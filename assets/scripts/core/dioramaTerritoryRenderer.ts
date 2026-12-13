import { create2DCanvas, get2DContext, isDrawableImage } from './canvas2d';
import { drawBlenderVfxStrip } from './pixelSkeletonRig';
import { GameState, SettlementId } from './types';
import { WarPixelSpriteMap } from './warMapRenderer';

export const DIORAMA_W = 792;
export const DIORAMA_H = 1000;
export type SeasonKey = 'spring' | 'summer' | 'autumn' | 'winter';

type MaybeImg = HTMLImageElement | null | undefined;
export interface CitySpritePack {
  age1?: MaybeImg; age2?: MaybeImg; age3?: MaybeImg; age4?: MaybeImg; age5?: MaybeImg;
  capitalLv1?: MaybeImg; capitalLv2?: MaybeImg; capitalLv3?: MaybeImg; capitalLv4?: MaybeImg;
  capitalLv5?: MaybeImg; capitalLv6?: MaybeImg; capitalLv7?: MaybeImg;
  granary?: MaybeImg; granaryT2?: MaybeImg; academy?: MaybeImg; academyT2?: MaybeImg;
  fortress?: MaybeImg; fortressT2?: MaybeImg; port?: MaybeImg; portT2?: MaybeImg;
  market?: MaybeImg; foundry?: MaybeImg; sanctuary?: MaybeImg;
  metropolis?: MaybeImg; wonderLibrary?: MaybeImg; wonderGardens?: MaybeImg;
}

export interface DioramaAnchor { id: SettlementId; nx: number; ny: number; }

export const DIORAMA_ANCHORS: DioramaAnchor[] = [
  { id: 'sanctuary_grove', nx: 0.26, ny: 0.30 }, { id: 'fortress_north', nx: 0.74, ny: 0.28 },
  { id: 'granary_town', nx: 0.25, ny: 0.55 }, { id: 'capital', nx: 0.46, ny: 0.47 },
  { id: 'artisan_foundry', nx: 0.76, ny: 0.57 }, { id: 'silk_market', nx: 0.37, ny: 0.67 },
  { id: 'academy_hill', nx: 0.24, ny: 0.81 }, { id: 'port_east', nx: 0.75, ny: 0.77 },
];
const ANCHOR_BY_ID = new Map(DIORAMA_ANCHORS.map((a) => [a.id, a]));

export const getMapScale = (zoom = 1): number => Math.max(1.0, Math.min(1.56, 1.18 * zoom));

export function getPanBounds(zoom = 1): { maxPanX: number; maxPanY: number } {
  const scale = getMapScale(zoom);
  return {
    maxPanX: Math.round(Math.max(0, (DIORAMA_W * scale - DIORAMA_W) / 2) / 1.4),
    maxPanY: Math.round(Math.max(0, (DIORAMA_H * scale - DIORAMA_H) / 2) / 1.4),
  };
}

export function getDioramaSettlementPos(id: SettlementId, panX = 0, panY = 0, zoom = 1): { x: number; y: number } {
  const a = ANCHOR_BY_ID.get(id) ?? DIORAMA_ANCHORS[0];
  const scale = getMapScale(zoom), baseW = DIORAMA_W * scale, baseH = DIORAMA_H * scale;
  return { x: (DIORAMA_W - baseW) / 2 + panX * 1.4 + a.nx * baseW, y: (DIORAMA_H - baseH) / 2 + panY * 1.4 + a.ny * baseH };
}

export function getSeasonWeights(seasonPhase: number): { spring: number; summer: number; autumn: number; winter: number } {
  const p = ((seasonPhase % 4) + 4) % 4, idx = Math.floor(p), f = p - idx, s = f * f * (3 - 2 * f);
  const arr = [0, 0, 0, 0]; arr[idx] = 1 - s; arr[(idx + 1) % 4] = s;
  return { spring: arr[0], summer: arr[1], autumn: arr[2], winter: arr[3] };
}

export function getDominantSeason(seasonPhase: number): SeasonKey {
  return (['spring', 'summer', 'autumn', 'winter'] as SeasonKey[])[Math.round(((seasonPhase % 4) + 4) % 4) % 4];
}

// Offscreen static layer caches eliminate per-frame ctx.filter CPU shaders & static city blits!
let terrainCacheCanvas: HTMLCanvasElement | null = null;
let terrainCacheKey = '';
let citiesCacheCanvas: HTMLCanvasElement | null = null;
let citiesCacheKey = '';

const WONDER_MAP: Record<string, { settlement: SettlementId; sprite: 'library' | 'gardens'; ox: number; oy: number }> = {
  wonder_colosseum: { settlement: 'capital', sprite: 'gardens', ox: 74, oy: -42 },
  wonder_pyramids: { settlement: 'granary_town', sprite: 'gardens', ox: 60, oy: -38 },
  wonder_library: { settlement: 'academy_hill', sprite: 'library', ox: 62, oy: -42 },
  wonder_greatwall: { settlement: 'fortress_north', sprite: 'gardens', ox: -62, oy: -38 },
  wonder_colossus: { settlement: 'port_east', sprite: 'library', ox: -62, oy: -44 },
  wonder_bazaar: { settlement: 'silk_market', sprite: 'gardens', ox: -58, oy: -36 },
  wonder_foundry: { settlement: 'artisan_foundry', sprite: 'library', ox: -60, oy: -40 },
  wonder_oracle: { settlement: 'sanctuary_grove', sprite: 'library', ox: 60, oy: -40 },
};

const RIVER_CAUSTICS: readonly [number, number, number][] = [
  [0.535, 0.275, 62], [0.57, 0.35, 48], [0.725, 0.465, 52], [0.64, 0.575, 48],
  [0.56, 0.655, 48], [0.625, 0.78, 56], [0.645, 0.875, 76], [0.74, 0.935, 72],
];

interface CityRenderItem {
  id: SettlementId;
  unlocked: boolean;
  img?: MaybeImg;
  basePx: number;
  tier: number;
  isCapital: boolean;
  cloudSeed: number;
  x: number;
  y: number;
  size: number;
  drawW: number;
  drawH: number;
}

function pRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string): void {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

const CITY_TECH_BIT: Record<string, number> = {
  clay_script: 1, flint_spears: 2, marble_ramparts: 4, irrigation: 8,
  guild_charters: 16, silk_highways: 32, maritime_banking: 64, guild_harbor: 128,
  lighthouse: 256, observatory: 512, stone_circle: 1024,
};
let cachedCityItemsKey = '';
let cachedCityItems: CityRenderItem[] = [];

function buildCityItems(state: GameState, citySprites: CitySpritePack | null, panX: number, panY: number, zoom: number): CityRenderItem[] {
  const lv = state.settlementLevels;
  const ups = state.settlementUpgrades ?? { capital: 1, granary_town: 1, academy_hill: 1, fortress_north: 1, port_east: 1, silk_market: 1, artisan_foundry: 1, sanctuary_grove: 1 };
  const capTier = Math.min(7, Math.max(1, Math.max(ups.capital ?? 1, 1 + Math.floor((Math.min(9, Math.max(0, state.ageIndex)) * 6) / 9))));
  const capSprites = citySprites
    ? [citySprites.capitalLv1 ?? citySprites.age1, citySprites.capitalLv2 ?? citySprites.age2, citySprites.capitalLv3 ?? citySprites.age3, citySprites.capitalLv4 ?? citySprites.age4, citySprites.capitalLv5 ?? citySprites.age5, citySprites.capitalLv6 ?? citySprites.age5, citySprites.capitalLv7 ?? citySprites.capitalLv6 ?? citySprites.age5]
    : [];
  const capImg = capSprites[capTier - 1];
  let techMask = 0;
  for (const id of state.unlockedTechIds) {
    const bit = CITY_TECH_BIT[id];
    if (bit) techMask |= bit;
  }
  const itemKey = `${Math.round(panX * 10)}|${Math.round(panY * 10)}|${Math.round(zoom * 100)}|${state.ageIndex}|${techMask}|${lv.sanctuary_grove},${lv.fortress_north},${lv.granary_town},${lv.artisan_foundry},${lv.silk_market},${lv.port_east},${lv.academy_hill}|${ups.capital},${ups.sanctuary_grove},${ups.fortress_north},${ups.granary_town},${ups.artisan_foundry},${ups.silk_market},${ups.port_east},${ups.academy_hill}|${getImgIdentity(capImg)},${getImgIdentity(citySprites?.sanctuary)},${getImgIdentity(citySprites?.fortress)},${getImgIdentity(citySprites?.granary)},${getImgIdentity(citySprites?.foundry)},${getImgIdentity(citySprites?.market)},${getImgIdentity(citySprites?.port)},${getImgIdentity(citySprites?.academy)}`;
  if (cachedCityItemsKey === itemKey && cachedCityItems.length === 8) return cachedCityItems;

  const has = (bit: number) => (techMask & bit) !== 0;
  const specs: { id: SettlementId; unlocked: boolean; img?: MaybeImg; basePx: number; upLv: number; isCapital?: boolean; seed: number }[] = [
    { id: 'sanctuary_grove', unlocked: lv.sanctuary_grove > 0 || has(1), img: citySprites?.sanctuary, basePx: lv.sanctuary_grove > 0 ? 156 : 126, upLv: ups.sanctuary_grove ?? 1, seed: 5 },
    { id: 'fortress_north', unlocked: lv.fortress_north > 0 || has(4 | 2), img: citySprites?.fortress, basePx: lv.fortress_north > 0 ? 158 : has(4) ? 132 : 114, upLv: (lv.fortress_north > 0 || has(4)) ? (ups.fortress_north ?? 1) : 1, seed: 1 },
    { id: 'granary_town', unlocked: lv.granary_town > 0 || has(8), img: citySprites?.granary, basePx: lv.granary_town > 0 ? 162 : 128, upLv: ups.granary_town ?? 1, seed: 2 },
    { id: 'capital', unlocked: true, img: capImg, basePx: 198 + (capTier - 1) * 6, upLv: capTier, isCapital: true, seed: 0 },
    { id: 'artisan_foundry', unlocked: lv.artisan_foundry > 0 || has(16), img: citySprites?.foundry, basePx: 158, upLv: ups.artisan_foundry ?? 1, seed: 6 },
    { id: 'silk_market', unlocked: lv.silk_market > 0 || has(32), img: citySprites?.market, basePx: 156, upLv: ups.silk_market ?? 1, seed: 7 },
    { id: 'port_east', unlocked: lv.port_east > 0 || has(64 | 128), img: citySprites?.port, basePx: 164, upLv: ups.port_east ?? 1, seed: 3 },
    { id: 'academy_hill', unlocked: lv.academy_hill > 0 || has(256 | 512 | 1024), img: citySprites?.academy, basePx: (lv.academy_hill > 0 || has(256 | 512)) ? 160 : 114, upLv: (lv.academy_hill > 0 || has(256 | 512)) ? (ups.academy_hill ?? 1) : 1, seed: 4 },
  ];

  cachedCityItems = specs.map((sp) => {
    const p = getDioramaSettlementPos(sp.id, panX, panY, zoom);
    const tier = Math.min(7, Math.max(1, sp.upLv));
    const tierScale = sp.isCapital ? 0.94 + (tier - 1) * 0.042 : 0.86 + (tier - 1) * 0.0483;
    const size = sp.basePx * tierScale * (0.76 + zoom * 0.24);
    let drawW = Math.round(size * (sp.isCapital ? 1.16 : 1.08)), drawH = Math.round(drawW * 0.9);
    if (isDrawableImage(sp.img)) {
      const iw = sp.img.naturalWidth || sp.img.width || 192, ih = sp.img.naturalHeight || sp.img.height || 176;
      drawH = Math.round(drawW * (ih / iw));
    }
    return { id: sp.id, unlocked: sp.unlocked, img: sp.img, basePx: sp.basePx, tier, isCapital: Boolean(sp.isCapital), cloudSeed: sp.seed, x: p.x, y: p.y, size, drawW, drawH };
  });
  cachedCityItemsKey = itemKey;
  return cachedCityItems;
}

function ensureStaticTerrainCache(
  bgImg: HTMLImageElement | null,
  cloudsProps: HTMLImageElement | HTMLCanvasElement | null,
  offX: number, offY: number, baseW: number, baseH: number, zoom: number,
  sw: { spring: number; summer: number; autumn: number; winter: number },
  seasonBucket: number
): HTMLCanvasElement {
  const key = `${Math.round(offX)}|${Math.round(offY)}|${Math.round(baseW)}|${seasonBucket}|${isDrawableImage(bgImg) ? 1 : 0}|${isDrawableImage(cloudsProps) ? 1 : 0}`;
  if (terrainCacheCanvas && terrainCacheKey === key) return terrainCacheCanvas;
  if (!terrainCacheCanvas) terrainCacheCanvas = create2DCanvas(DIORAMA_W, DIORAMA_H);
  const tctx = get2DContext(terrainCacheCanvas);
  tctx.clearRect(0, 0, DIORAMA_W, DIORAMA_H);

  tctx.save();
  if (isDrawableImage(bgImg)) {
    tctx.drawImage(bgImg, offX, offY, baseW, baseH);
  } else {
    const grd = tctx.createLinearGradient(0, 0, 0, DIORAMA_H);
    grd.addColorStop(0, '#5a8f49'); grd.addColorStop(1, '#3b6d3b');
    tctx.fillStyle = grd; tctx.fillRect(0, 0, DIORAMA_W, DIORAMA_H);
  }
  tctx.restore();

  if (sw.summer > 0.05) {
    tctx.fillStyle = `rgba(255,226,142,${(0.06 * sw.summer).toFixed(3)})`;
    tctx.fillRect(0, 0, DIORAMA_W, DIORAMA_H);
  }

  if (sw.winter > 0.02) {
    const g = tctx.createLinearGradient(0, 0, 0, DIORAMA_H);
    g.addColorStop(0, `rgba(224,242,254,${(0.28 * sw.winter).toFixed(3)})`);
    g.addColorStop(0.55, `rgba(186,230,253,${(0.12 * sw.winter).toFixed(3)})`);
    g.addColorStop(1, `rgba(148,197,240,${(0.18 * sw.winter).toFixed(3)})`);
    tctx.fillStyle = g; tctx.fillRect(0, 0, DIORAMA_W, DIORAMA_H);
  }
  if (sw.autumn > 0.02) {
    const g = tctx.createLinearGradient(0, 0, DIORAMA_W, DIORAMA_H);
    g.addColorStop(0, `rgba(245,158,11,${(0.10 * sw.autumn).toFixed(3)})`);
    g.addColorStop(1, `rgba(194,65,12,${(0.12 * sw.autumn).toFixed(3)})`);
    tctx.fillStyle = g; tctx.fillRect(0, 0, DIORAMA_W, DIORAMA_H);
  }

  if (isDrawableImage(cloudsProps)) {
    for (const [col, row, nx, ny, sz, sm] of [[2, 1, 0.10, 0.72, 64, 0.9], [3, 1, 0.90, 0.85, 76, 1.0]] as const) {
      const px = offX + nx * baseW, py = offY + ny * baseH, sPx = Math.round(sz * (0.78 + zoom * 0.22));
      const sg = tctx.createRadialGradient(px, py + sPx * 0.16, 4, px, py + sPx * 0.16, sPx * 0.42);
      sg.addColorStop(0, `rgba(16,22,14,${(0.38 * sm).toFixed(2)})`); sg.addColorStop(1, 'rgba(16,22,14,0)');
      tctx.fillStyle = sg; tctx.beginPath(); tctx.ellipse(px, py + sPx * 0.18, sPx * 0.42, sPx * 0.2, 0, 0, Math.PI * 2); tctx.fill();
      tctx.imageSmoothingEnabled = true;
      tctx.drawImage(cloudsProps, col * 96, row * 96, 96, 96, Math.round(px - sPx * 0.5), Math.round(py - sPx * 0.72), sPx, sPx);
    }
  }
  terrainCacheKey = key;
  return terrainCacheCanvas;
}

const imgIdentityMap = new WeakMap<object, number>();
let nextImgIdentity = 1;
const getImgIdentity = (img: MaybeImg): number => {
  if (!isDrawableImage(img)) return 0;
  let id = imgIdentityMap.get(img);
  if (!id) { id = nextImgIdentity++; imgIdentityMap.set(img, id); }
  return id;
};

function ensureStaticCitiesCache(
  items: CityRenderItem[],
  citySprites: CitySpritePack | null,
  state: GameState,
  panX: number, panY: number, zoom: number
): HTMLCanvasElement {
  const spriteMask = items.map((it) => `${it.unlocked ? 1 : 0}:${it.tier}:${it.drawW}:${getImgIdentity(it.img)}`).join(',');
  const wReady = `${getImgIdentity(citySprites?.wonderLibrary)}:${getImgIdentity(citySprites?.wonderGardens)}:${getImgIdentity(citySprites?.metropolis)}`;
  const key = `${Math.round(panX * 10)}|${Math.round(panY * 10)}|${Math.round(zoom * 100)}|${spriteMask}|${state.builtWonderIds.join(',')}|${wReady}`;
  if (citiesCacheCanvas && citiesCacheKey === key) return citiesCacheCanvas;
  if (!citiesCacheCanvas) citiesCacheCanvas = create2DCanvas(DIORAMA_W, DIORAMA_H);
  const cctx = get2DContext(citiesCacheCanvas);
  cctx.clearRect(0, 0, DIORAMA_W, DIORAMA_H);

  const px = Math.max(1.5, Math.round(zoom * 2));

  for (const it of items) {
    if (!it.unlocked) continue;
    const { x: cx, y: cy, size, drawW, drawH, tier, isCapital } = it;
    const shG = cctx.createRadialGradient(cx + 3, cy + size * 0.17, size * 0.08, cx + 3, cy + size * 0.17, size * 0.54);
    shG.addColorStop(0, 'rgba(14,20,12,0.58)'); shG.addColorStop(0.55, 'rgba(18,26,15,0.28)'); shG.addColorStop(1, 'rgba(18,26,15,0)');
    cctx.fillStyle = shG; cctx.beginPath(); cctx.ellipse(cx + 3, cy + size * 0.19, size * 0.54, size * 0.28, 0, 0, Math.PI * 2); cctx.fill();

    if (isDrawableImage(it.img)) {
      cctx.save();
      cctx.imageSmoothingEnabled = false;
      cctx.drawImage(it.img, Math.round(cx - drawW / 2), Math.round(cy - drawH * 0.6), drawW, drawH);
      cctx.restore();
    }

    // Static tier pixel masonry (palisade stakes, stone plinth, turrets, roof crest, steps, spires)
    if (!isCapital) {
      cctx.imageSmoothingEnabled = false;
      const baseY = Math.round(cy + drawH * 0.28), halfW = Math.round(drawW * 0.42);
      if (tier === 2) {
        for (let i = -2; i <= 2; i++) { pRect(cctx, cx + i * 7 * px, baseY + px, 2 * px, 4 * px, '#3b2412'); pRect(cctx, cx + i * 7 * px, baseY + px, px, 3 * px, '#854d27'); }
      }
      if (tier >= 3) { pRect(cctx, cx - halfW * 0.72, baseY + 2 * px, halfW * 1.44, 2 * px, '#475569'); pRect(cctx, cx - halfW * 0.68, baseY + px, halfW * 1.36, px, '#cbd5e1'); }
      if (tier >= 4) {
        for (const side of [-1, 1]) {
          const tx = cx + side * (halfW + 3 * px), ty = baseY - 11 * px;
          pRect(cctx, tx - 3 * px, ty, 7 * px, 12 * px, '#231715'); pRect(cctx, tx - 2 * px, ty + px, 3 * px, 10 * px, '#cbd5e1');
          pRect(cctx, tx + px, ty + px, 2 * px, 10 * px, '#94a3b8'); pRect(cctx, tx - 3 * px, ty - px, 2 * px, 2 * px, '#e2e8f0'); pRect(cctx, tx + 2 * px, ty - px, 2 * px, 2 * px, '#e2e8f0');
        }
      }
      if (tier >= 5) {
        const crestY = Math.round(cy - drawH * 0.54);
        pRect(cctx, cx - 3 * px, crestY, 7 * px, 2 * px, '#231715'); pRect(cctx, cx - 2 * px, crestY - px, 5 * px, 2 * px, '#f59e0b'); pRect(cctx, cx - px, crestY - 2 * px, 3 * px, px, '#fef08a');
        pRect(cctx, cx - 6 * px, baseY + 2 * px, 12 * px, 3 * px, '#e2e8f0'); pRect(cctx, cx - 5 * px, baseY + 3 * px, 10 * px, px, '#94a3b8');
      }
      if (tier >= 7) {
        if (isDrawableImage(citySprites?.metropolis)) {
          const mw = drawW * 0.44, mh = mw * ((citySprites!.metropolis!.naturalHeight || 176) / (citySprites!.metropolis!.naturalWidth || 192));
          cctx.drawImage(citySprites!.metropolis!, Math.round(cx + halfW * 0.52), Math.round(baseY - mh * 0.78), Math.round(mw), Math.round(mh));
        }
        for (const side of [-1, 1]) {
          const sx = cx + side * (halfW + 10 * px), sy = baseY - 17 * px;
          pRect(cctx, sx - px, sy, 3 * px, 16 * px, '#92400e'); pRect(cctx, sx, sy - 3 * px, px, 18 * px, '#fde047'); pRect(cctx, sx, sy - 5 * px, px, 2 * px, '#ffffff');
        }
      }
    }
  }

  // Static built World Wonder pixel sprites
  cctx.imageSmoothingEnabled = false;
  for (const wid of state.builtWonderIds) {
    const info = WONDER_MAP[wid];
    if (!info) continue;
    const wonderImg = info.sprite === 'library' ? citySprites?.wonderLibrary : citySprites?.wonderGardens;
    if (!isDrawableImage(wonderImg)) continue;
    const wp = getDioramaSettlementPos(info.settlement, panX, panY, zoom);
    const wx = Math.round(wp.x + info.ox * zoom), wy = Math.round(wp.y + info.oy * zoom);
    const ww = Math.round(78 * (0.78 + zoom * 0.22));
    const wh = Math.round(ww * ((wonderImg.naturalHeight || 176) / (wonderImg.naturalWidth || 192)));
    cctx.drawImage(wonderImg, Math.round(wx - ww / 2), Math.round(wy - wh / 2), ww, wh);
  }

  citiesCacheKey = key;
  return citiesCacheCanvas;
}

export function renderDioramaTerritory(
  ctx: CanvasRenderingContext2D, bgImg: HTMLImageElement | null, citySprites: CitySpritePack | null,
  state: GameState, timeSec: number, panX = 0, panY = 0, zoom = 1, seasonPhase = 0, vfxSprites?: WarPixelSpriteMap
): void {
  const w = DIORAMA_W, h = DIORAMA_H, lv = state.settlementLevels, techs = new Set(state.unlockedTechIds);
  const seasonBucket = Math.round((((seasonPhase % 4) + 4) % 4) * 6) % 24;
  const sw = getSeasonWeights(seasonBucket / 6);
  const scale = getMapScale(zoom), baseW = w * scale, baseH = h * scale;
  const offX = (w - baseW) / 2 + panX * 1.4, offY = (h - baseH) / 2 + panY * 1.4;
  const pos = (nx: number, ny: number) => ({ x: offX + nx * baseW, y: offY + ny * baseH });
  const worldSprites = vfxSprites?.pixel_realm_world_sprites ?? null;
  const cloudsProps = vfxSprites?.pixel_realm_clouds_props ?? null;

  // 1. Static Filtered Terrain + Seasonal Wash + Landmarks (1 crisp drawImage blit!)
  ctx.drawImage(ensureStaticTerrainCache(bgImg, cloudsProps, offX, offY, baseW, baseH, zoom, sw, seasonBucket), 0, 0);

  // 2. Animated Waterfall Mist, River Caustics, Bay Foam & Lighthouse Beacon
  ctx.save();
  const wf = pos(0.53, 0.255), mp = 0.26 + 0.14 * Math.sin(timeSec * 2.6);
  const mistG = ctx.createRadialGradient(wf.x, wf.y, 6, wf.x, wf.y, 58 * zoom);
  mistG.addColorStop(0, `rgba(240,253,255,${(mp * 1.2).toFixed(2)})`);
  mistG.addColorStop(0.6, `rgba(207,250,254,${(mp * 0.5).toFixed(2)})`);
  mistG.addColorStop(1, 'rgba(207,250,254,0)');
  ctx.fillStyle = mistG; ctx.beginPath(); ctx.ellipse(wf.x, wf.y, 62 * zoom, 28 * zoom, 0, 0, Math.PI * 2); ctx.fill();

  for (let i = 0; i < RIVER_CAUSTICS.length; i++) {
    const [rnx, rny, sz] = RIVER_CAUSTICS[i], p = pos(rnx, rny);
    if (!drawBlenderVfxStrip(ctx, vfxSprites, 'vfx_realm_water', (timeSec * 0.46 + i * 0.17) % 1, p.x, p.y, sz * zoom, { alpha: sw.winter > 0.5 ? 0.34 : 0.46, additive: true })) {
      ctx.strokeStyle = `rgba(224,252,255,${(0.24 + ((Math.sin(timeSec * 3.1 + i * 1.3) + 1) * 0.19)).toFixed(2)})`;
      ctx.lineWidth = 2.4 * zoom; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x - 8, p.y - 2); ctx.lineTo(p.x + 10, p.y + 3); ctx.stroke();
    }
  }
  const bayP = pos(0.70, 0.90);
  ctx.strokeStyle = `rgba(255,255,255,${(0.2 + 0.24 * Math.sin(timeSec * 2.1)).toFixed(2)})`;
  ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(bayP.x, bayP.y, 40 * zoom + Math.sin(timeSec * 2.1) * 4, Math.PI * 0.72, Math.PI * 1.24); ctx.stroke();

  if (isDrawableImage(cloudsProps)) {
    const lhP = pos(0.90, 0.85);
    ctx.save(); ctx.translate(lhP.x + 4 * zoom, lhP.y - 36 * zoom); ctx.rotate(Math.sin(timeSec * 0.9) * 0.48 + 2.65);
    const beamG = ctx.createLinearGradient(0, 0, 96 * zoom, 0);
    beamG.addColorStop(0, 'rgba(254,240,138,0.42)'); beamG.addColorStop(1, 'rgba(254,240,138,0)');
    ctx.fillStyle = beamG; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(96 * zoom, -15 * zoom); ctx.lineTo(96 * zoom, 15 * zoom); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 3. Territory Frontier Ring + Blender Sparks
  const capP = getDioramaSettlementPos('capital', panX, panY, zoom);
  const tRx = (138 + state.territoryRadius * 32) * (0.8 + zoom * 0.2), tRy = tRx * 0.72;
  ctx.save();
  const rimG = ctx.createRadialGradient(capP.x, capP.y + 6, tRx * 0.78, capP.x, capP.y + 6, tRx * 1.04);
  const rimCol = sw.winter > 0.5 ? '186,230,253' : '251,191,36';
  rimG.addColorStop(0, `rgba(${rimCol},0)`); rimG.addColorStop(0.84, `rgba(${rimCol},0.14)`); rimG.addColorStop(1, `rgba(${rimCol},0)`);
  ctx.fillStyle = rimG; ctx.beginPath(); ctx.ellipse(capP.x, capP.y + 6, tRx * 1.04, tRy * 1.04, 0, 0, Math.PI * 2); ctx.fill();
  ctx.setLineDash([18, 8]); ctx.lineDashOffset = -timeSec * 10;
  ctx.strokeStyle = 'rgba(42,26,8,0.42)'; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.ellipse(capP.x, capP.y + 7, tRx, tRy, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = sw.winter > 0.5 ? 'rgba(224,242,254,0.78)' : 'rgba(254,240,138,0.76)'; ctx.lineWidth = 1.9;
  ctx.beginPath(); ctx.ellipse(capP.x, capP.y + 6, tRx, tRy, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  for (let i = 0; i < 6; i++) {
    const ang = timeSec * 0.22 + (i * Math.PI * 2) / 6;
    drawBlenderVfxStrip(ctx, vfxSprites, 'vfx_realm_border_spark', (timeSec * 0.65 + i * 0.19) % 1, capP.x + Math.cos(ang) * tRx, capP.y + 6 + Math.sin(ang) * tRy, 26 * zoom, { alpha: 0.72, additive: true });
  }
  ctx.restore();

  // 4. Caravans, Scouts & Harbor Caravels
  const roadRoutes: { active: boolean; kind: 'caravan' | 'scout'; pts: [number, number][] }[] = [
    { active: true, kind: 'caravan', pts: [[0.46, 0.49], [0.43, 0.58], [0.37, 0.66], [0.28, 0.71]] },
    { active: true, kind: 'scout', pts: [[0.50, 0.46], [0.61, 0.44], [0.71, 0.41], [0.78, 0.34]] },
    { active: lv.granary_town > 0, kind: 'caravan', pts: [[0.26, 0.56], [0.35, 0.63], [0.43, 0.57], [0.46, 0.49]] },
    { active: lv.fortress_north > 0 || techs.has('flint_spears'), kind: 'scout', pts: [[0.50, 0.46], [0.62, 0.43], [0.71, 0.41], [0.78, 0.35], [0.74, 0.29]] },
    { active: lv.sanctuary_grove > 0, kind: 'scout', pts: [[0.27, 0.31], [0.35, 0.38], [0.44, 0.46]] },
    { active: lv.silk_market > 0, kind: 'caravan', pts: [[0.37, 0.67], [0.43, 0.59], [0.46, 0.49]] },
    { active: lv.artisan_foundry > 0, kind: 'caravan', pts: [[0.50, 0.47], [0.62, 0.44], [0.72, 0.42], [0.76, 0.55]] },
    { active: lv.academy_hill > 0 || techs.has('stone_circle'), kind: 'scout', pts: [[0.25, 0.80], [0.32, 0.74], [0.37, 0.67], [0.44, 0.53]] },
    { active: lv.port_east > 0, kind: 'caravan', pts: [[0.39, 0.67], [0.51, 0.72], [0.73, 0.77]] },
  ];
  roadRoutes.forEach((rt, rIdx) => {
    if (!rt.active) return;
    for (let i = 0; i < 2; i++) {
      const prog = (timeSec * ((rt.kind === 'scout' ? 0.13 : 0.085) + (i % 2) * 0.028) + i * 0.48 + rIdx * 0.21) % 2;
      const fwd = prog <= 1, u = fwd ? prog : 2 - prog;
      const pt = samplePolyline(rt.pts, u), ptN = samplePolyline(rt.pts, Math.max(0, Math.min(1, u + (fwd ? 0.015 : -0.015))));
      const sp = pos(pt[0], pt[1]);
      drawWorldEntitySprite(ctx, worldSprites, rt.kind, Math.floor(timeSec * (rt.kind === 'scout' ? 5.2 : 3.2) + i + rIdx) % 2, sp.x, sp.y, zoom, ptN[0] >= pt[0], timeSec + i);
    }
  });
  for (const [sIdx, sr] of [[0, { active: true, pts: [[0.52, 0.90], [0.64, 0.88], [0.76, 0.93]] as [number, number][] }], [1, { active: lv.port_east > 0 || state.ageIndex >= 2, pts: [[0.67, 0.96], [0.62, 0.85], [0.75, 0.83]] as [number, number][] }]] as const) {
    if (!sr.active) continue;
    const prog = (timeSec * (0.055 + sIdx * 0.015) + sIdx * 0.45) % 2, fwd = prog <= 1, u = fwd ? prog : 2 - prog;
    const pt = samplePolyline(sr.pts, u), ptN = samplePolyline(sr.pts, Math.max(0, Math.min(1, u + (fwd ? 0.02 : -0.02))));
    const sp = pos(pt[0], pt[1]);
    drawWorldEntitySprite(ctx, worldSprites, 'ship', Math.floor(timeSec * 2.4 + sIdx) % 2, sp.x, sp.y, zoom, ptN[0] >= pt[0], timeSec + sIdx * 2);
  }

  // 5. Static Cached Pixel Cities + Wonders Layer (1 drawImage blit!) + Dynamic City Accents & Locked Clouds
  const items = buildCityItems(state, citySprites, panX, panY, zoom);
  ctx.drawImage(ensureStaticCitiesCache(items, citySprites, state, panX, panY, zoom), 0, 0);

  const px = Math.max(1.5, Math.round(zoom * 2));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const it of items) {
    if (!it.unlocked) { drawLockedCloudPad(ctx, cloudsProps, it.x, it.y, timeSec, it.cloudSeed, zoom); continue; }
    const { x: cx, y: cy, drawW, drawH, tier, isCapital, size } = it;
    const baseY = Math.round(cy + drawH * 0.28), halfW = Math.round(drawW * 0.42);
    const flicker = Math.sin(timeSec * 9.5 + cx * 0.17) > 0, bannerWave = Math.floor(timeSec * 4.2 + cx * 0.1) % 3;
    const drawLantern = (lx: number, ly: number, gold = false) => {
      pRect(ctx, lx, ly - 5 * px, px, 6 * px, '#2b1d14'); pRect(ctx, lx - px, ly - 5 * px, 3 * px, px, gold ? '#f59e0b' : '#573c28');
      pRect(ctx, lx - px, ly - 4 * px, 2 * px, 2 * px, flicker ? '#fef08a' : '#f59e0b'); pRect(ctx, lx, ly - 4 * px, px, px, '#ffffff');
    };
    const drawBanner = (bx: number, by: number, crimson = true) => {
      pRect(ctx, bx, by - 9 * px, px, 10 * px, '#2b1d14'); pRect(ctx, bx, by - 10 * px, px, px, '#fbbf24');
      const col = crimson ? '#dc2626' : '#2563eb', off = bannerWave === 1 ? px : bannerWave === 2 ? -px : 0;
      pRect(ctx, bx + px, by - 9 * px, 4 * px, 3 * px, col); pRect(ctx, bx + 5 * px, by - 9 * px + off * 0.5, 2 * px, 2 * px, col); pRect(ctx, bx + 2 * px, by - 8 * px, 2 * px, px, '#fbbf24');
    };
    const drawBrazier = (bx: number, by: number) => {
      pRect(ctx, bx - 2 * px, by - 2 * px, 5 * px, 3 * px, '#231715'); pRect(ctx, bx - px, by - 2 * px, 3 * px, 2 * px, '#78716c');
      pRect(ctx, bx - px, by - 4 * px, 3 * px, 2 * px, '#f97316'); pRect(ctx, bx, by - (flicker ? 6 : 5) * px, px, 2 * px, '#fef08a');
    };
    if (!isCapital) {
      if (tier === 1) drawLantern(cx - halfW * 0.65, baseY + 2 * px);
      if (tier === 2) {
        const sp = (timeSec * 0.7 + cx * 0.01) % 1;
        pRect(ctx, cx + halfW * 0.25, cy - drawH * 0.42 - sp * 14 * px, 3 * px, 2 * px, 'rgba(241,245,249,0.72)');
        pRect(ctx, cx + halfW * 0.30, cy - drawH * 0.48 - sp * 18 * px, 2 * px, 2 * px, 'rgba(226,232,240,0.52)');
      }
      if (tier >= 3) { drawLantern(cx - halfW * 0.78, baseY + 2 * px, tier >= 5); drawLantern(cx + halfW * 0.74, baseY + 2 * px, tier >= 5); }
      if (tier >= 4) { drawBanner(cx - halfW - 3 * px, baseY - 12 * px, true); drawBanner(cx + halfW + 3 * px, baseY - 12 * px, false); }
      if (tier >= 6) { drawBrazier(cx - halfW * 0.55, baseY + 3 * px); drawBrazier(cx + halfW * 0.50, baseY + 3 * px); }
    } else {
      if (tier >= 4) { drawBanner(cx - halfW * 0.85, baseY - 2 * px, false); drawBanner(cx + halfW * 0.82, baseY - 2 * px, true); }
      if (tier >= 6) { drawBrazier(cx - halfW * 0.62, baseY + 3 * px); drawBrazier(cx + halfW * 0.58, baseY + 3 * px); }
      if (state.heroicSpirits.length > 0) {
        const ox = Math.round(cx + Math.cos(timeSec * 2.1) * (size * 0.3)), oy = Math.round(cy - size * 0.34 + Math.sin(timeSec * 2.1) * 7);
        const sg = ctx.createRadialGradient(ox, oy, 1, ox, oy, 15);
        sg.addColorStop(0, 'rgba(255,255,232,0.96)'); sg.addColorStop(0.5, 'rgba(251,191,36,0.62)'); sg.addColorStop(1, 'rgba(251,191,36,0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(ox, oy, 15, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (tier >= 7) {
      const cnt = isCapital ? 8 : 6;
      for (let i = 0; i < cnt; i++) {
        const ang = timeSec * 1.35 + (i * Math.PI * 2) / cnt;
        const spx = cx + Math.cos(ang) * (halfW + (isCapital ? 10 : 6) * px), spy = cy - drawH * 0.15 + Math.sin(ang) * (drawH * 0.36);
        pRect(ctx, spx - px, spy, 3 * px, px, '#fbbf24'); pRect(ctx, spx, spy - px, px, 3 * px, '#fbbf24'); pRect(ctx, spx, spy, px, px, '#ffffff');
      }
    }
    if (it.id === 'port_east') {
      ctx.save(); ctx.translate(cx - 16 * zoom, cy - 38 * zoom); ctx.rotate(Math.sin(timeSec * 1.35) * 0.6 + 0.45);
      const bg = ctx.createLinearGradient(0, 0, 92, 0);
      bg.addColorStop(0, 'rgba(254,240,138,0.58)'); bg.addColorStop(1, 'rgba(254,240,138,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(92, -16); ctx.lineTo(92, 16); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();

  // 6. Wonder Halo Star Badges
  if (state.builtWonderIds.length > 0) {
    ctx.save();
    const pulseR = 12 + Math.sin(timeSec * 3.2) * 2.2;
    ctx.font = '900 11px Inter, sans-serif'; ctx.textAlign = 'center';
    for (const wid of state.builtWonderIds) {
      const info = WONDER_MAP[wid]; if (!info) continue;
      const wp = getDioramaSettlementPos(info.settlement, panX, panY, zoom);
      const wx = Math.round(wp.x + info.ox * zoom) + 24, wy = Math.round(wp.y + info.oy * zoom) - 26;
      ctx.strokeStyle = 'rgba(254,240,138,0.92)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(wx, wy, pulseR, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(wx, wy, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fffbeb'; ctx.fillText('★', wx, wy + 4);
    }
    ctx.restore();
  }

  // 7. Soaring Eagles, High Clouds & Seasonal Weather (GPU sunbeams handled by Hd2dLightingRig)
  for (let eIdx = 0; eIdx < 3; eIdx++) {
    const ex = ((timeSec * (22 + eIdx * 5) + eIdx * 280) % (w + 180)) - 90;
    const ey = 175 + eIdx * 235 + Math.sin(timeSec * 1.15 + eIdx * 2.1) * 26;
    drawWorldEntitySprite(ctx, worldSprites, 'eagle', Math.floor(timeSec * 3.1 + eIdx * 0.9) % 2, ex, ey, zoom, true, timeSec + eIdx);
  }
  if (isDrawableImage(cloudsProps)) {
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 0.42;
    for (let i = 0; i < 2; i++) {
      const cx = ((timeSec * (8.5 + i * 3.2) + i * 440) % (w + 260)) - 130, cy = 96 + i * 68 + Math.sin(timeSec * 0.32 + i) * 10, cw = 132 + i * 24;
      ctx.drawImage(cloudsProps, (i === 0 ? 1 : 3) * 96, 0, 96, 96, cx - cw * 0.5, cy - cw * 0.42, cw, cw * 0.84);
    }
    ctx.restore();
  }
  renderSeasonAtmosphere(ctx, w, h, sw, timeSec, state.goldenAgeSec > 0);

  // 8. Celebration Pulse, Golden Age Glints & Crisis VFX
  if (state.mapPulseTimer > 0) drawMapPulseFx(ctx, state, panX, panY, zoom);
  if (state.goldenAgeSec > 0) {
    ctx.save(); ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < 6; i++) {
      const ang = timeSec * 0.72 + (i * Math.PI * 2) / 6;
      const sx = Math.round(capP.x + Math.cos(ang) * 92 * zoom), sy = Math.round(capP.y - 10 + Math.sin(ang) * 52 * zoom + Math.sin(timeSec * 3.2 + i) * 4);
      ctx.globalAlpha = 0.4 + 0.55 * ((Math.sin(timeSec * 4.5 + i * 1.4) + 1) * 0.5);
      pRect(ctx, sx - 2, sy, 6, 2, '#f5cb5c'); pRect(ctx, sx, sy - 2, 2, 6, '#f5cb5c'); pRect(ctx, sx, sy, 2, 2, '#fffdf2');
    }
    ctx.restore();
  }
  if (state.activeCrisis) {
    const p = getDioramaSettlementPos(lv[state.activeCrisis.settlement] > 0 ? state.activeCrisis.settlement : 'capital', panX, panY, zoom);
    ctx.save();
    if (state.activeCrisis.type === 'plague') {
      ctx.fillStyle = 'rgba(34,197,94,0.36)';
      for (let i = 0; i < 10; i++) { const ang = timeSec * 1.4 + i * 0.62; ctx.beginPath(); ctx.arc(p.x + Math.cos(ang) * (32 + (i % 3) * 14), p.y - 10 + Math.sin(ang) * 16 - ((timeSec * 16 + i * 9) % 26), 10 + (i % 3) * 4, 0, Math.PI * 2); ctx.fill(); }
    } else if (state.activeCrisis.type === 'raid') {
      ctx.fillStyle = 'rgba(249,115,22,0.88)';
      for (let i = 0; i < 6; i++) { const fx = p.x - 32 + i * 13, fy = p.y - 6 + (i % 2) * 8, fh = 16 + Math.sin(timeSec * 14 + i * 2) * 6; ctx.beginPath(); ctx.moveTo(fx - 5, fy); ctx.lineTo(fx, fy - fh); ctx.lineTo(fx + 5, fy); ctx.closePath(); ctx.fill(); }
    } else {
      const pulse = 56 + Math.sin(timeSec * 5.5) * 9;
      ctx.strokeStyle = 'rgba(239,68,68,0.85)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(p.x, p.y + 8, pulse, pulse * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawMapPulseFx(ctx: CanvasRenderingContext2D, state: GameState, panX: number, panY: number, zoom: number): void {
  const p = getDioramaSettlementPos(state.mapPulseSettlement, panX, panY, zoom);
  const prog = Math.max(0, Math.min(1, 1 - state.mapPulseTimer / 2.0)), el = prog * 2.0;
  const alpha = (el < 0.18 ? el / 0.18 : 1) * (el > 1.35 ? Math.max(0, (2.0 - el) / 0.65) : 1);
  ctx.save(); ctx.imageSmoothingEnabled = false;
  for (let ring = 0; ring < 2; ring++) {
    const rp = (prog * 1.45 + ring * 0.45) % 1, ra = (1 - rp) * alpha, rx = 54 + rp * 116;
    ctx.strokeStyle = ring === 0 ? `rgba(245,204,102,${(ra * 0.82).toFixed(2)})` : `rgba(125,211,252,${(ra * 0.62).toFixed(2)})`;
    ctx.lineWidth = 3 * (1 - rp) + 1.2; ctx.setLineDash([8, 4]);
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 8, rx, rx * 0.54, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let i = 0; i < 14; i++) {
    const sp = (prog * 1.4 + i * 0.13) % 1, ang = (i * Math.PI * 2) / 14 + prog * 1.6, rad = 44 + (i % 3) * 20;
    const sa = Math.sin(sp * Math.PI) * alpha; if (sa <= 0.05) continue;
    const sx = Math.round(p.x + Math.cos(ang) * rad), sy = Math.round(p.y + 4 + Math.sin(ang) * rad * 0.45 - sp * 118);
    ctx.globalAlpha = sa; const col = i % 3 === 0 ? '#fffdf0' : i % 3 === 1 ? '#f5cb5c' : '#7dd3fc';
    pRect(ctx, sx - 2, sy, 6, 2, col); pRect(ctx, sx, sy - 2, 2, 6, col); pRect(ctx, sx, sy, 2, 2, '#ffffff');
  }
  ctx.restore();
}

function renderSeasonAtmosphere(ctx: CanvasRenderingContext2D, w: number, h: number, sw: { spring: number; summer: number; autumn: number; winter: number }, timeSec: number, isGoldenAge: boolean): void {
  ctx.save();
  for (let i = 0; i < 2; i++) {
    const cx = ((timeSec * (11 + i * 4) + i * 360) % (w + 320)) - 160, cy = 210 + i * 320 + Math.sin(timeSec * 0.4 + i) * 18;
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, 130);
    g.addColorStop(0, 'rgba(18,42,34,0.11)'); g.addColorStop(1, 'rgba(18,42,34,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, 145, 62, -0.2, 0, Math.PI * 2); ctx.fill();
  }
  if (isGoldenAge) {
    const gaG = ctx.createRadialGradient(w * 0.5, h * 0.46, 80, w * 0.5, h * 0.46, 520);
    gaG.addColorStop(0, 'rgba(254,240,138,0.18)'); gaG.addColorStop(1, 'rgba(245,158,11,0.08)');
    ctx.fillStyle = gaG; ctx.fillRect(0, 0, w, h);
  }
  if (sw.spring > 0.02) {
    ctx.save(); ctx.globalAlpha = sw.spring;
    for (let i = 0; i < 22; i++) {
      const px = ((timeSec * (24 + (i % 5) * 7) + i * 73) % (w + 80)) - 40 + Math.sin(timeSec * 2.4 + i) * 14;
      const py = ((timeSec * (30 + (i % 4) * 9) + i * 97) % (h + 80)) - 40;
      ctx.save(); ctx.translate(px, py); ctx.rotate(timeSec * 1.8 + i * 0.9);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,241,242,0.9)' : 'rgba(251,182,206,0.88)';
      ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 2.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.restore();
  }
  if (sw.summer > 0.02) {
    ctx.save(); ctx.globalAlpha = sw.summer;
    const rayG = ctx.createLinearGradient(0, 0, w * 0.7, h * 0.6);
    rayG.addColorStop(0, 'rgba(254,249,195,0.14)'); rayG.addColorStop(0.5, 'rgba(254,240,138,0.05)'); rayG.addColorStop(1, 'rgba(254,240,138,0)');
    ctx.fillStyle = rayG; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const mx = ((timeSec * (10 + (i % 4) * 3) + i * 87) % (w + 40)) - 20, my = ((timeSec * (7 + (i % 3) * 2) + i * 113) % (h + 40)) - 20;
      ctx.fillStyle = `rgba(254,243,199,${((0.25 + 0.55 * ((Math.sin(timeSec * 2.8 + i * 1.4) + 1) * 0.5)) * 0.75).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(mx + Math.sin(timeSec * 1.6 + i) * 10, my, 1.5 + (i % 2) * 1.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  if (sw.autumn > 0.02) {
    ctx.save(); ctx.globalAlpha = sw.autumn;
    const cols = ['#dc2626', '#ea580c', '#f59e0b', '#b91c1c', '#d97706'];
    for (let i = 0; i < 24; i++) {
      const lx = ((timeSec * (32 + (i % 5) * 9) + i * 67) % (w + 80)) - 40 + Math.sin(timeSec * 2.2 + i * 1.4) * 18;
      const ly = ((timeSec * (36 + (i % 4) * 10) + i * 89) % (h + 80)) - 40;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(timeSec * 2.3 + i); ctx.fillStyle = cols[i % 5];
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(5, 0); ctx.lineTo(0, 6); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    ctx.restore();
  }
  if (sw.winter > 0.02) {
    ctx.save(); ctx.globalAlpha = sw.winter;
    for (let i = 0; i < 44; i++) {
      const layer = i % 3;
      const fx = (((timeSec * (12 + layer * 6) + i * 53 + Math.sin(timeSec * 1.3 + i) * 18) % (w + 40)) + (w + 40)) % (w + 40) - 20;
      const fy = ((timeSec * (34 + layer * 22 + (i % 5) * 4) + i * 71) % (h + 40)) - 20;
      ctx.fillStyle = `rgba(255,255,255,${(0.45 + layer * 0.22).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(fx, fy, 1.8 + layer * 1.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

function samplePolyline(pts: [number, number][], u: number): [number, number] {
  const segs = pts.length - 1, scaled = Math.max(0, Math.min(segs - 0.0001, u * segs)), idx = Math.floor(scaled), f = scaled - idx;
  return [pts[idx][0] + (pts[idx + 1][0] - pts[idx][0]) * f, pts[idx][1] + (pts[idx + 1][1] - pts[idx][1]) * f];
}

function drawLockedCloudPad(ctx: CanvasRenderingContext2D, cloudsProps: HTMLImageElement | HTMLCanvasElement | null, x: number, y: number, timeSec: number, seed: number, zoom = 1): void {
  const drift = Math.sin(timeSec * 0.65 + seed * 1.3) * 7, bob = Math.cos(timeSec * 0.85 + seed * 0.9) * 3, sc = 0.82 + zoom * 0.22;
  ctx.save();
  const shG = ctx.createRadialGradient(x + drift * 0.5, y + 18 * sc, 6, x + drift * 0.5, y + 18 * sc, 56 * sc);
  shG.addColorStop(0, 'rgba(18,28,36,0.26)'); shG.addColorStop(1, 'rgba(18,28,36,0)');
  ctx.fillStyle = shG; ctx.beginPath(); ctx.ellipse(x + drift * 0.5, y + 18 * sc, 56 * sc, 24 * sc, 0, 0, Math.PI * 2); ctx.fill();
  if (isDrawableImage(cloudsProps)) {
    ctx.imageSmoothingEnabled = true;
    const w1 = Math.round(124 * sc), w2 = Math.round(98 * sc);
    ctx.globalAlpha = 0.84; ctx.drawImage(cloudsProps, ((seed + 2) % 4) * 96, 0, 96, 96, Math.round(x - w2 * 0.28 + drift * 1.15), Math.round(y - w2 * 0.54 + bob * 0.8), w2, w2);
    ctx.globalAlpha = 0.96; ctx.drawImage(cloudsProps, (seed % 4) * 96, 0, 96, 96, Math.round(x - w1 * 0.56 + drift * 0.85), Math.round(y - w1 * 0.46 - bob * 0.6), w1, w1);
    ctx.globalAlpha = (0.45 + 0.45 * Math.sin(timeSec * 2.4 + seed)) * 0.72;
    ctx.fillStyle = '#fef08a'; const gx = x + drift * 0.8, gy = y + 4 * sc;
    ctx.beginPath(); ctx.moveTo(gx, gy - 5); ctx.lineTo(gx + 2, gy - 1.5); ctx.lineTo(gx + 5.5, gy); ctx.lineTo(gx + 2, gy + 1.5); ctx.lineTo(gx, gy + 5); ctx.lineTo(gx - 2, gy + 1.5); ctx.lineTo(gx - 5.5, gy); ctx.lineTo(gx - 2, gy - 1.5); ctx.closePath(); ctx.fill();
  } else {
    const g = ctx.createRadialGradient(x + drift, y, 6, x + drift, y, 48 * sc);
    g.addColorStop(0, 'rgba(255,250,238,0.86)'); g.addColorStop(0.7, 'rgba(226,232,240,0.46)'); g.addColorStop(1, 'rgba(226,232,240,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x + drift, y, 50 * sc, 26 * sc, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawWorldEntitySprite(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement | HTMLCanvasElement | null, kind: 'caravan' | 'scout' | 'ship' | 'eagle', frame: number, x: number, y: number, zoom: number, facingRight: boolean, phaseSec: number): void {
  const sc = 0.78 + zoom * 0.24;
  ctx.save();
  if (isDrawableImage(sheet)) {
    const col = (kind === 'caravan' || kind === 'ship' ? 0 : 2) + (frame & 1), row = kind === 'caravan' || kind === 'scout' ? 0 : 1;
    const drawSz = Math.round((kind === 'ship' ? 42 : kind === 'eagle' ? 32 : kind === 'caravan' ? 34 : 31) * sc);
    const bobY = kind === 'ship' ? Math.sin(phaseSec * 2.8) * 2.2 : kind === 'eagle' ? Math.sin(phaseSec * 3.8) * 3.2 : (frame & 1) * -1.2;
    if (kind === 'eagle') { ctx.fillStyle = 'rgba(18,28,22,0.16)'; ctx.beginPath(); ctx.ellipse(x + 14 * sc, y + 32 * sc, 11 * sc, 4.5 * sc, -0.2, 0, Math.PI * 2); ctx.fill(); }
    else if (kind === 'ship') { ctx.strokeStyle = 'rgba(224,247,255,0.56)'; ctx.lineWidth = 1.6; const wd = facingRight ? -1 : 1; ctx.beginPath(); ctx.moveTo(x + wd * 10 * sc, y + 4 * sc + bobY); ctx.lineTo(x + wd * 24 * sc, y + 7 * sc + bobY); ctx.stroke(); }
    else { ctx.fillStyle = 'rgba(16,22,14,0.36)'; ctx.beginPath(); ctx.ellipse(x, y + 2 * sc, (kind === 'caravan' ? 14 : 11) * sc, 4.5 * sc, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.translate(Math.round(x), Math.round(y + bobY));
    if (!facingRight) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, col * 64, row * 64, 64, 64, -Math.round(drawSz * 0.5), kind === 'eagle' ? -Math.round(drawSz * 0.5) : -Math.round(drawSz * 0.86), drawSz, drawSz);
  } else if (kind !== 'eagle' && kind !== 'ship') {
    ctx.fillStyle = 'rgba(20,28,18,0.34)'; ctx.beginPath(); ctx.ellipse(x, y + 3, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(x, y - 2, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
