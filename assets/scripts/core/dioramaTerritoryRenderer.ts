import { isDrawableImage } from './canvas2d';
import { t } from './i18n';
import { drawBlenderVfxStrip } from './pixelSkeletonRig';
import { GameState, SettlementId } from './types';
import { WarPixelSpriteMap } from './warMapRenderer';

export const DIORAMA_W = 792;
export const DIORAMA_H = 1000;

export type SeasonKey = 'spring' | 'summer' | 'autumn' | 'winter';

export interface CitySpritePack {
  age1: HTMLImageElement;
  age2: HTMLImageElement;
  age3: HTMLImageElement;
  age4: HTMLImageElement;
  age5: HTMLImageElement;
  capitalLv1?: HTMLImageElement;
  capitalLv2?: HTMLImageElement;
  capitalLv3?: HTMLImageElement;
  capitalLv4?: HTMLImageElement;
  capitalLv5?: HTMLImageElement;
  capitalLv6?: HTMLImageElement;
  capitalLv7?: HTMLImageElement;
  granary: HTMLImageElement;
  granaryT2: HTMLImageElement;
  academy: HTMLImageElement;
  academyT2: HTMLImageElement;
  fortress: HTMLImageElement;
  fortressT2: HTMLImageElement;
  port: HTMLImageElement;
  portT2: HTMLImageElement;
  market: HTMLImageElement;
  foundry: HTMLImageElement;
  sanctuary: HTMLImageElement;
  metropolis?: HTMLImageElement;
  wonderLibrary?: HTMLImageElement;
  wonderGardens?: HTMLImageElement;
}

export interface DioramaAnchor {
  id: SettlementId;
  /** Normalized 0..1 coordinates aligned precisely to sculpted clearings on continent_diorama.jpg */
  nx: number;
  ny: number;
}

export const DIORAMA_ANCHORS: DioramaAnchor[] = [
  { id: 'sanctuary_grove', nx: 0.26, ny: 0.30 },
  { id: 'fortress_north', nx: 0.74, ny: 0.28 },
  { id: 'granary_town', nx: 0.25, ny: 0.55 },
  { id: 'capital', nx: 0.46, ny: 0.47 },
  { id: 'artisan_foundry', nx: 0.76, ny: 0.57 },
  { id: 'silk_market', nx: 0.37, ny: 0.67 },
  { id: 'academy_hill', nx: 0.24, ny: 0.81 },
  { id: 'port_east', nx: 0.75, ny: 0.77 },
];

/** Balanced continental camera scale so all 8 settlements fit cleanly inside portrait viewports without bezel clipping. */
export function getMapScale(zoom = 1): number {
  return Math.max(1.0, Math.min(1.56, 1.18 * zoom));
}

export function getPanBounds(zoom = 1): { maxPanX: number; maxPanY: number } {
  const scale = getMapScale(zoom);
  const extraW = Math.max(0, (DIORAMA_W * scale - DIORAMA_W) / 2);
  const extraH = Math.max(0, (DIORAMA_H * scale - DIORAMA_H) / 2);
  return {
    maxPanX: Math.round(extraW / 1.4),
    maxPanY: Math.round(extraH / 1.4),
  };
}

export function getDioramaSettlementPos(
  id: SettlementId,
  panX = 0,
  panY = 0,
  zoom = 1
): { x: number; y: number } {
  const a = DIORAMA_ANCHORS.find((item) => item.id === id) ?? DIORAMA_ANCHORS[0];
  const scale = getMapScale(zoom);
  const baseW = DIORAMA_W * scale;
  const baseH = DIORAMA_H * scale;
  const offX = (DIORAMA_W - baseW) / 2 + panX * 1.4;
  const offY = (DIORAMA_H - baseH) / 2 + panY * 1.4;
  return {
    x: offX + a.nx * baseW,
    y: offY + a.ny * baseH,
  };
}

/** Smoothly computes normalized blending weights [spring, summer, autumn, winter] from continuous seasonPhase in [0, 4). */
export function getSeasonWeights(seasonPhase: number): { spring: number; summer: number; autumn: number; winter: number } {
  const p = ((seasonPhase % 4) + 4) % 4;
  const idx = Math.floor(p);
  const f = p - idx;
  // Smooth ease-in-out curve so transitions feel organic and gentle
  const s = f * f * (3 - 2 * f);
  const arr = [0, 0, 0, 0];
  arr[idx] = 1 - s;
  arr[(idx + 1) % 4] = s;
  return { spring: arr[0], summer: arr[1], autumn: arr[2], winter: arr[3] };
}

export function getDominantSeason(seasonPhase: number): SeasonKey {
  const keys: SeasonKey[] = ['spring', 'summer', 'autumn', 'winter'];
  const idx = Math.round(((seasonPhase % 4) + 4) % 4) % 4;
  return keys[idx];
}

/**
 * Renders the sunlit Blender-miniature 3D continental diorama with:
 * - 9 bespoke transparent Blender 3D miniature settlement sprites (Age I–V Capital + 4 specialized cities)
 * - Continuous Smooth-Blended 4-Season Atmospheric Cycle (gradual color grading + crossfaded weather particles!)
 * - Wider explorable pan/zoom camera, animated river glints, caravans, soaring birds & golden construction sky-beam!
 */
export function renderDioramaTerritory(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null,
  citySprites: CitySpritePack | null,
  state: GameState,
  timeSec: number,
  panX = 0,
  panY = 0,
  zoom = 1,
  seasonPhase = 0,
  vfxSprites?: WarPixelSpriteMap
): void {
  const w = DIORAMA_W;
  const h = DIORAMA_H;
  const age = state.ageIndex;
  const techs = new Set(state.unlockedTechIds);
  const lv = state.settlementLevels;
  const ups = state.settlementUpgrades ?? {
    capital: 1,
    granary_town: 1,
    academy_hill: 1,
    fortress_north: 1,
    port_east: 1,
    silk_market: 1,
    artisan_foundry: 1,
    sanctuary_grove: 1,
  };
  const sw = getSeasonWeights(seasonPhase);

  const scale = getMapScale(zoom);
  const baseW = w * scale;
  const baseH = h * scale;
  const offX = (w - baseW) / 2 + panX * 1.4;
  const offY = (h - baseH) / 2 + panY * 1.4;

  // 1. Base Painterly HD-2D Continental Landscape with refined seasonal color grading
  const sepia = sw.autumn * 0.16;
  const saturate = sw.spring * 1.04 + sw.summer * 1.09 + sw.autumn * 1.12 + sw.winter * 0.58;
  const hue = sw.autumn * -9 + sw.winter * 12;
  const bright = sw.spring * 1.01 + sw.summer * 1.03 + sw.autumn * 0.99 + sw.winter * 1.05;
  const contrast = sw.spring * 1.02 + sw.summer * 1.04 + sw.autumn * 1.02 + sw.winter * 1.04;

  ctx.save();
  ctx.filter = `sepia(${sepia.toFixed(3)}) saturate(${saturate.toFixed(3)}) hue-rotate(${hue.toFixed(1)}deg) brightness(${bright.toFixed(3)}) contrast(${contrast.toFixed(3)})`;

  if (isDrawableImage(bgImg)) {
    ctx.drawImage(bgImg, offX, offY, baseW, baseH);
  } else {
    const grd = ctx.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#5a8f49');
    grd.addColorStop(1, '#3b6d3b');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  // Smoothly crossfaded seasonal atmospheric ground wash (Winter frost / Autumn amber)
  if (sw.winter > 0.02) {
    const frostG = ctx.createLinearGradient(0, 0, 0, h);
    frostG.addColorStop(0, `rgba(224, 242, 254, ${(0.28 * sw.winter).toFixed(3)})`);
    frostG.addColorStop(0.55, `rgba(186, 230, 253, ${(0.12 * sw.winter).toFixed(3)})`);
    frostG.addColorStop(1, `rgba(148, 197, 240, ${(0.18 * sw.winter).toFixed(3)})`);
    ctx.fillStyle = frostG;
    ctx.fillRect(0, 0, w, h);
  }
  if (sw.autumn > 0.02) {
    const autG = ctx.createLinearGradient(0, 0, w, h);
    autG.addColorStop(0, `rgba(245, 158, 11, ${(0.10 * sw.autumn).toFixed(3)})`);
    autG.addColorStop(1, `rgba(194, 65, 12, ${(0.12 * sw.autumn).toFixed(3)})`);
    ctx.fillStyle = autG;
    ctx.fillRect(0, 0, w, h);
  }

  const pos = (nx: number, ny: number) => ({ x: offX + nx * baseW, y: offY + ny * baseH });
  const worldSprites = vfxSprites?.pixel_realm_world_sprites ?? null;
  const cloudsProps = vfxSprites?.pixel_realm_clouds_props ?? null;

  // 2. Animated Waterfall Plunge Mist, Blender 3D Water Caustics & Coastal Bay Foam
  ctx.save();
  const waterfallPool = pos(0.53, 0.255);
  const mistPulse = 0.26 + 0.14 * Math.sin(timeSec * 2.6);
  const mistG = ctx.createRadialGradient(
    waterfallPool.x,
    waterfallPool.y,
    6,
    waterfallPool.x,
    waterfallPool.y,
    58 * zoom
  );
  mistG.addColorStop(0, `rgba(240, 253, 255, ${(mistPulse * 1.2).toFixed(2)})`);
  mistG.addColorStop(0.6, `rgba(207, 250, 254, ${(mistPulse * 0.5).toFixed(2)})`);
  mistG.addColorStop(1, 'rgba(207, 250, 254, 0)');
  ctx.fillStyle = mistG;
  ctx.beginPath();
  ctx.ellipse(waterfallPool.x, waterfallPool.y, 62 * zoom, 28 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();

  const riverCausticNodes: [number, number, number][] = [
    [0.535, 0.275, 62],
    [0.57, 0.35, 48],
    [0.725, 0.465, 52],
    [0.64, 0.575, 48],
    [0.56, 0.655, 48],
    [0.625, 0.78, 56],
    [0.645, 0.875, 76],
    [0.74, 0.935, 72],
  ];
  for (let i = 0; i < riverCausticNodes.length; i++) {
    const [rnx, rny, sz] = riverCausticNodes[i];
    const p = pos(rnx, rny);
    const drawn = drawBlenderVfxStrip(
      ctx,
      vfxSprites,
      'vfx_realm_water',
      (timeSec * 0.46 + i * 0.17) % 1,
      p.x,
      p.y,
      sz * zoom,
      { alpha: sw.winter > 0.5 ? 0.34 : 0.46, additive: true }
    );
    if (!drawn) {
      const shimmer = (Math.sin(timeSec * 3.1 + i * 1.3) + 1) * 0.5;
      ctx.strokeStyle = `rgba(224, 252, 255, ${(0.24 + shimmer * 0.38).toFixed(2)})`;
      ctx.lineWidth = 2.4 * zoom;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - 8, p.y - 2);
      ctx.lineTo(p.x + 10, p.y + 3);
      ctx.stroke();
    }
  }
  const foamA = 0.2 + 0.24 * Math.sin(timeSec * 2.1);
  const bayP = pos(0.70, 0.90);
  ctx.strokeStyle = `rgba(255, 255, 255, ${foamA.toFixed(2)})`;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(bayP.x, bayP.y, 40 * zoom + Math.sin(timeSec * 2.1) * 4, Math.PI * 0.72, Math.PI * 1.24);
  ctx.stroke();
  ctx.restore();

  // 2b. Subtle World Scenery Landmarks (Ancient Ruin Archway + Coastal Stone Lighthouse & Pier)
  if (isDrawableImage(cloudsProps)) {
    const drawPropCell = (col: number, row: number, nx: number, ny: number, sizePx: number, shadowMul = 1) => {
      const p = pos(nx, ny);
      const sPx = Math.round(sizePx * (0.78 + zoom * 0.22));
      ctx.save();
      const sg = ctx.createRadialGradient(p.x, p.y + sPx * 0.16, 4, p.x, p.y + sPx * 0.16, sPx * 0.42);
      sg.addColorStop(0, `rgba(16, 22, 14, ${(0.38 * shadowMul).toFixed(2)})`);
      sg.addColorStop(1, 'rgba(16, 22, 14, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + sPx * 0.18, sPx * 0.42, sPx * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(cloudsProps, col * 96, row * 96, 96, 96, Math.round(p.x - sPx * 0.5), Math.round(p.y - sPx * 0.72), sPx, sPx);
      ctx.restore();
    };
    // Ancient marble archway & obelisk on quiet western roadside knoll
    drawPropCell(2, 1, 0.10, 0.72, 64, 0.9);
    // Coastal stone lighthouse & wooden pier on southeastern rocky headland
    drawPropCell(3, 1, 0.90, 0.85, 76, 1.0);
    // Warm rotating lighthouse beacon sweeping over the sapphire harbor
    const lhP = pos(0.90, 0.85);
    ctx.save();
    ctx.translate(lhP.x + 4 * zoom, lhP.y - 36 * zoom);
    ctx.rotate(Math.sin(timeSec * 0.9) * 0.48 + 2.65);
    const beamG = ctx.createLinearGradient(0, 0, 96 * zoom, 0);
    beamG.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
    beamG.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = beamG;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(96 * zoom, -15 * zoom);
    ctx.lineTo(96 * zoom, 15 * zoom);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 3. Imperial Civilization V Territory Frontier Aura + Blender 3D Frontier Sparks
  const capP = getDioramaSettlementPos('capital', panX, panY, zoom);
  const territoryRx = (138 + state.territoryRadius * 32) * (0.8 + zoom * 0.2);
  const territoryRy = territoryRx * 0.72;
  ctx.save();
  // Subtle warm inner border band (soft rim glow, never muddies the painted meadow!)
  const rimGlow = ctx.createRadialGradient(
    capP.x,
    capP.y + 6,
    territoryRx * 0.78,
    capP.x,
    capP.y + 6,
    territoryRx * 1.04
  );
  if (sw.winter > 0.5) {
    rimGlow.addColorStop(0, 'rgba(186, 230, 253, 0)');
    rimGlow.addColorStop(0.84, 'rgba(186, 230, 253, 0.14)');
    rimGlow.addColorStop(1, 'rgba(186, 230, 253, 0)');
  } else {
    rimGlow.addColorStop(0, 'rgba(251, 191, 36, 0)');
    rimGlow.addColorStop(0.84, 'rgba(251, 191, 36, 0.14)');
    rimGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
  }
  ctx.fillStyle = rimGlow;
  ctx.beginPath();
  ctx.ellipse(capP.x, capP.y + 6, territoryRx * 1.04, territoryRy * 1.04, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer carved bronze shadow ring
  ctx.strokeStyle = 'rgba(42, 26, 8, 0.42)';
  ctx.lineWidth = 4.2;
  ctx.setLineDash([18, 8]);
  ctx.lineDashOffset = -timeSec * 10;
  ctx.beginPath();
  ctx.ellipse(capP.x, capP.y + 7, territoryRx, territoryRy, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Inner luminous burnished gold imperial frontier line
  ctx.strokeStyle = sw.winter > 0.5 ? 'rgba(224, 242, 254, 0.78)' : 'rgba(254, 240, 138, 0.76)';
  ctx.lineWidth = 1.9;
  ctx.setLineDash([18, 8]);
  ctx.lineDashOffset = -timeSec * 10;
  ctx.beginPath();
  ctx.ellipse(capP.x, capP.y + 6, territoryRx, territoryRy, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Orbiting Blender 3D golden frontier diamond sparks along territory border
  for (let i = 0; i < 6; i++) {
    const ang = timeSec * 0.22 + (i * Math.PI * 2) / 6;
    const sx = capP.x + Math.cos(ang) * territoryRx;
    const sy = capP.y + 6 + Math.sin(ang) * territoryRy;
    drawBlenderVfxStrip(
      ctx,
      vfxSprites,
      'vfx_realm_border_spark',
      (timeSec * 0.65 + i * 0.19) % 1,
      sx,
      sy,
      26 * zoom,
      { alpha: 0.72, additive: true }
    );
  }
  ctx.restore();

  // 4. Living HD-2D Overworld Entities (Animated Caravans, Mounted Scouts & Sailing Caravels!)
  const roadRoutes: { active: boolean; kind: 'caravan' | 'scout'; pts: [number, number][] }[] = [
    // Capital <-> Crossroads merchant caravan (always alive on Turn 1!)
    { active: true, kind: 'caravan', pts: [[0.46, 0.49], [0.43, 0.58], [0.37, 0.66], [0.28, 0.71]] },
    // Capital <-> Stone Arch Bridge imperial scout patrol (rides RIGHT over the stone bridge!)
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
    const count = rIdx <= 1 ? 2 : 2;
    for (let i = 0; i < count; i++) {
      const speed = rt.kind === 'scout' ? 0.13 + (i % 2) * 0.03 : 0.085 + (i % 2) * 0.025;
      const prog = (timeSec * speed + i * 0.48 + rIdx * 0.21) % 2;
      const goingForward = prog <= 1;
      const u = goingForward ? prog : 2 - prog;
      const uNext = Math.max(0, Math.min(1, u + (goingForward ? 0.015 : -0.015)));
      const pt = samplePolyline(rt.pts, u);
      const ptNext = samplePolyline(rt.pts, uNext);
      const sp = pos(pt[0], pt[1]);
      const facingRight = ptNext[0] >= pt[0];
      const frame = Math.floor(timeSec * (rt.kind === 'scout' ? 5.2 : 3.2) + i + rIdx) % 2;
      drawWorldEntitySprite(ctx, worldSprites, rt.kind, frame, sp.x, sp.y, zoom, facingRight, timeSec + i);
    }
  });

  // Harbor Sailing Caravels gliding gently across the sapphire bay
  const seaRoutes: { active: boolean; pts: [number, number][] }[] = [
    { active: true, pts: [[0.52, 0.90], [0.64, 0.88], [0.76, 0.93]] },
    { active: lv.port_east > 0 || age >= 2, pts: [[0.67, 0.96], [0.62, 0.85], [0.75, 0.83]] },
  ];
  seaRoutes.forEach((sr, sIdx) => {
    if (!sr.active) return;
    const prog = (timeSec * (0.055 + sIdx * 0.015) + sIdx * 0.45) % 2;
    const goingForward = prog <= 1;
    const u = goingForward ? prog : 2 - prog;
    const uNext = Math.max(0, Math.min(1, u + (goingForward ? 0.02 : -0.02)));
    const pt = samplePolyline(sr.pts, u);
    const ptNext = samplePolyline(sr.pts, uNext);
    const sp = pos(pt[0], pt[1]);
    const facingRight = ptNext[0] >= pt[0];
    const frame = Math.floor(timeSec * 2.4 + sIdx) % 2;
    drawWorldEntitySprite(ctx, worldSprites, 'ship', frame, sp.x, sp.y, zoom, facingRight, timeSec + sIdx * 2);
  });

  // 5. Render All 8 Crisp HD-2D Pixel Settlements with 7-Tier Architectural Evolution (depth-sorted top -> bottom!)
  const drawPixelTownTierEvolution = (
    cx: number,
    cy: number,
    drawW: number,
    drawH: number,
    tier: number,
    isCapital: boolean,
    metropolisImg?: HTMLImageElement
  ) => {
    const tLv = Math.min(7, Math.max(1, tier));
    const px = Math.max(1.5, Math.round(zoom * 2));
    const baseY = Math.round(cy + drawH * 0.28);
    const halfW = Math.round(drawW * 0.42);
    const flicker = Math.sin(timeSec * 9.5 + cx * 0.17) > 0;
    const bannerWave = Math.floor(timeSec * 4.2 + cx * 0.1) % 3;

    const pRect = (x: number, y: number, w: number, h: number, col: string) => {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };

    const drawPixelLantern = (lx: number, ly: number, gold = false) => {
      pRect(lx, ly - 5 * px, px, 6 * px, '#2b1d14');
      pRect(lx - px, ly - 5 * px, 3 * px, px, gold ? '#f59e0b' : '#573c28');
      pRect(lx - px, ly - 4 * px, 2 * px, 2 * px, flicker ? '#fef08a' : '#f59e0b');
      pRect(lx, ly - 4 * px, px, px, '#ffffff');
    };

    const drawPixelBanner = (bx: number, by: number, crimson = true) => {
      pRect(bx, by - 9 * px, px, 10 * px, '#2b1d14');
      pRect(bx, by - 10 * px, px, px, '#fbbf24');
      const mainC = crimson ? '#dc2626' : '#2563eb';
      const trimC = '#fbbf24';
      const tipOff = bannerWave === 1 ? px : bannerWave === 2 ? -px : 0;
      pRect(bx + px, by - 9 * px, 4 * px, 3 * px, mainC);
      pRect(bx + 5 * px, by - 9 * px + tipOff * 0.5, 2 * px, 2 * px, mainC);
      pRect(bx + 2 * px, by - 8 * px, 2 * px, px, trimC);
    };

    const drawPixelBrazier = (bx: number, by: number) => {
      pRect(bx - 2 * px, by - 2 * px, 5 * px, 3 * px, '#231715');
      pRect(bx - px, by - 2 * px, 3 * px, 2 * px, '#78716c');
      pRect(bx - px, by - 4 * px, 3 * px, 2 * px, '#f97316');
      pRect(bx, by - (flicker ? 6 : 5) * px, px, 2 * px, '#fef08a');
    };

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (!isCapital) {
      // Lv.1: Frontier camp lantern
      if (tLv === 1) {
        drawPixelLantern(cx - halfW * 0.65, baseY + 2 * px, false);
      }

      // Lv.2: Timber palisade stakes + hearth smoke puffs
      if (tLv === 2) {
        for (let i = -2; i <= 2; i++) {
          const sx = cx + i * 7 * px;
          pRect(sx, baseY + 1 * px, 2 * px, 4 * px, '#3b2412');
          pRect(sx, baseY + 1 * px, px, 3 * px, '#854d27');
        }
        const smokeP = (timeSec * 0.7 + cx * 0.01) % 1;
        pRect(cx + halfW * 0.25, cy - drawH * 0.42 - smokeP * 14 * px, 3 * px, 2 * px, 'rgba(241, 245, 249, 0.72)');
        pRect(cx + halfW * 0.30, cy - drawH * 0.48 - smokeP * 18 * px, 2 * px, 2 * px, 'rgba(226, 232, 240, 0.52)');
      }

      // Lv.3+: Stone terrace plinth + twin warm pixel lanterns
      if (tLv >= 3) {
        pRect(cx - halfW * 0.72, baseY + 2 * px, halfW * 1.44, 2 * px, '#475569');
        pRect(cx - halfW * 0.68, baseY + 1 * px, halfW * 1.36, px, '#cbd5e1');
        drawPixelLantern(cx - halfW * 0.78, baseY + 2 * px, tLv >= 5);
        drawPixelLantern(cx + halfW * 0.74, baseY + 2 * px, tLv >= 5);
      }

      // Lv.4+: Twin fortified stone watch-turrets + fluttering banners
      if (tLv >= 4) {
        for (const side of [-1, 1]) {
          const tx = cx + side * (halfW + 3 * px);
          const ty = baseY - 11 * px;
          pRect(tx - 3 * px, ty, 7 * px, 12 * px, '#231715');
          pRect(tx - 2 * px, ty + px, 3 * px, 10 * px, '#cbd5e1');
          pRect(tx + px, ty + px, 2 * px, 10 * px, '#94a3b8');
          pRect(tx - 3 * px, ty - px, 2 * px, 2 * px, '#e2e8f0');
          pRect(tx + 2 * px, ty - px, 2 * px, 2 * px, '#e2e8f0');
          drawPixelBanner(tx, ty - px, side < 0);
        }
      }

      // Lv.5+: Golden roof crest finial + marble steps
      if (tLv >= 5) {
        const crestY = Math.round(cy - drawH * 0.54);
        pRect(cx - 3 * px, crestY, 7 * px, 2 * px, '#231715');
        pRect(cx - 2 * px, crestY - px, 5 * px, 2 * px, '#f59e0b');
        pRect(cx - px, crestY - 2 * px, 3 * px, px, '#fef08a');
        // Grand marble front steps
        pRect(cx - 6 * px, baseY + 2 * px, 12 * px, 3 * px, '#e2e8f0');
        pRect(cx - 5 * px, baseY + 3 * px, 10 * px, px, '#94a3b8');
      }

      // Lv.6+: Glowing imperial braziers with rising embers
      if (tLv >= 6) {
        drawPixelBrazier(cx - halfW * 0.55, baseY + 3 * px);
        drawPixelBrazier(cx + halfW * 0.50, baseY + 3 * px);
      }

      // Lv.7: Celestial golden aura + twin starlight spires + pixel metropolis district annex!
      if (tLv >= 7) {
        if (isDrawableImage(metropolisImg)) {
          const mw = drawW * 0.44;
          const mh = mw * ((metropolisImg.naturalHeight || metropolisImg.height || 176) / (metropolisImg.naturalWidth || metropolisImg.width || 192));
          ctx.drawImage(metropolisImg, Math.round(cx + halfW * 0.52), Math.round(baseY - mh * 0.78), Math.round(mw), Math.round(mh));
        }
        for (const side of [-1, 1]) {
          const sx = cx + side * (halfW + 10 * px);
          const sy = baseY - 17 * px;
          pRect(sx - px, sy, 3 * px, 16 * px, '#92400e');
          pRect(sx, sy - 3 * px, px, 18 * px, '#fde047');
          pRect(sx, sy - 5 * px, px, 2 * px, '#ffffff');
        }
        // Orbiting stepped pixel starlight sparkles
        for (let i = 0; i < 6; i++) {
          const ang = timeSec * 1.4 + (i * Math.PI) / 3;
          const spx = cx + Math.cos(ang) * (halfW + 6 * px);
          const spy = cy - drawH * 0.14 + Math.sin(ang) * (drawH * 0.34);
          pRect(spx - px, spy, 3 * px, px, '#fbbf24');
          pRect(spx, spy - px, px, 3 * px, '#fbbf24');
          pRect(spx, spy, px, px, '#ffffff');
        }
      }
    } else {
      // Capital subtle pixel-era atmosphere (Campfire sparks Lv.1 -> Banners Lv.4+ -> Celestial sparkles Lv.6-7)
      if (tLv >= 4) {
        drawPixelBanner(cx - halfW * 0.85, baseY - 2 * px, false);
        drawPixelBanner(cx + halfW * 0.82, baseY - 2 * px, true);
      }
      if (tLv >= 6) {
        drawPixelBrazier(cx - halfW * 0.62, baseY + 3 * px);
        drawPixelBrazier(cx + halfW * 0.58, baseY + 3 * px);
      }
      if (tLv >= 7) {
        for (let i = 0; i < 8; i++) {
          const ang = timeSec * 1.3 + (i * Math.PI) / 4;
          const spx = cx + Math.cos(ang) * (halfW + 10 * px);
          const spy = cy - drawH * 0.16 + Math.sin(ang) * (drawH * 0.38);
          pRect(spx - px, spy, 3 * px, px, '#fbbf24');
          pRect(spx, spy - px, px, 3 * px, '#fbbf24');
          pRect(spx, spy, px, px, '#ffffff');
        }
      }
    }

    ctx.restore();
  };

  const drawCityModel = (
    img: HTMLImageElement | undefined,
    cx: number,
    cy: number,
    basePx: number,
    upLv: number,
    hasSpiritAura = false,
    isCapital = false
  ) => {
    const tier = Math.min(7, Math.max(1, upLv));
    // Crisp 7-tier scale progression: Lv.1 (0.86×) -> Lv.7 (1.15×)
    const tierScale = isCapital ? 0.94 + (tier - 1) * 0.042 : 0.86 + (tier - 1) * 0.0483;
    const size = basePx * tierScale * (0.76 + zoom * 0.24);

    // Rich warm contact ambient-occlusion shadow + subtle hearth glow grounding city to terrain!
    ctx.save();
    const shG = ctx.createRadialGradient(cx + 3, cy + size * 0.17, size * 0.08, cx + 3, cy + size * 0.17, size * 0.54);
    shG.addColorStop(0, 'rgba(14, 20, 12, 0.58)');
    shG.addColorStop(0.55, 'rgba(18, 26, 15, 0.28)');
    shG.addColorStop(1, 'rgba(18, 26, 15, 0)');
    ctx.fillStyle = shG;
    ctx.beginPath();
    ctx.ellipse(cx + 3, cy + size * 0.19, size * 0.54, size * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    // Whisper-soft warm lantern tint at city base (never obscures crisp pixel buildings)
    const hearthPulse = 0.055 + Math.sin(timeSec * 3.1 + cx * 0.05) * 0.015;
    const hG = ctx.createRadialGradient(cx, cy + size * 0.08, size * 0.08, cx, cy + size * 0.08, size * 0.52);
    hG.addColorStop(0, `rgba(254, 215, 110, ${(hearthPulse * (isCapital ? 1.15 : 0.85)).toFixed(3)})`);
    hG.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = hG;
    ctx.beginPath();
    ctx.ellipse(cx, cy + size * 0.1, size * 0.52, size * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    let drawW = size * 1.08;
    let drawH = drawW * 0.9;

    if (isDrawableImage(img)) {
      const cSepia = sw.autumn * 0.14;
      const cSat = 1 - sw.winter * 0.24 + sw.autumn * 0.12;
      const cBri = 1 + sw.winter * 0.06;
      if (cSepia > 0.01 || Math.abs(cSat - 1) > 0.01 || Math.abs(cBri - 1) > 0.01) {
        ctx.filter = `sepia(${cSepia.toFixed(3)}) saturate(${cSat.toFixed(3)}) brightness(${cBri.toFixed(3)})`;
      }
      const iw = img.naturalWidth || img.width || 192;
      const ih = img.naturalHeight || img.height || 176;
      // 100% HD-2D crisp nearest-neighbor pixel rendering across ALL 8 cities!
      ctx.imageSmoothingEnabled = false;
      drawW = Math.round(size * (isCapital ? 1.16 : 1.08));
      drawH = Math.round(drawW * (ih / iw));
      ctx.drawImage(img, Math.round(cx - drawW / 2), Math.round(cy - drawH * 0.6), drawW, drawH);
      ctx.filter = 'none';
    }

    // Crisp 7-tier progressive architectural pixel evolution accents
    drawPixelTownTierEvolution(cx, cy, drawW, drawH, tier, isCapital, citySprites?.metropolis);

    // Subtle golden-age / heroic spirit orbiting pixel radiance
    if (hasSpiritAura) {
      const ox = Math.round(cx + Math.cos(timeSec * 2.1) * (size * 0.3));
      const oy = Math.round(cy - size * 0.34 + Math.sin(timeSec * 2.1) * 7);
      const sg = ctx.createRadialGradient(ox, oy, 1, ox, oy, 15);
      sg.addColorStop(0, 'rgba(255, 255, 232, 0.96)');
      sg.addColorStop(0.5, 'rgba(251, 191, 36, 0.62)');
      sg.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(ox, oy, 15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  // 5a. Highland Oracle Sanctuary (top-left cherry-blossom highland)
  const sncP = getDioramaSettlementPos('sanctuary_grove', panX, panY, zoom);
  if (lv.sanctuary_grove > 0 || techs.has('clay_script')) {
    drawCityModel(citySprites?.sanctuary, sncP.x, sncP.y, lv.sanctuary_grove > 0 ? 156 : 126, ups.sanctuary_grove ?? 1);
  } else {
    drawLockedCloudPad(ctx, cloudsProps, sncP.x, sncP.y, timeSec, 5, zoom);
  }

  // 5b. Ironpass Northern Bastion (shows Frontier Outpost on `flint_spears`, full Citadel on `marble_ramparts` / Age 3!)
  const fortP = getDioramaSettlementPos('fortress_north', panX, panY, zoom);
  if (lv.fortress_north > 0 || techs.has('marble_ramparts')) {
    drawCityModel(citySprites?.fortress, fortP.x, fortP.y, lv.fortress_north > 0 ? 158 : 132, ups.fortress_north ?? 1);
  } else if (techs.has('flint_spears')) {
    drawCityModel(citySprites?.fortress, fortP.x, fortP.y, 114, 1);
  } else {
    drawLockedCloudPad(ctx, cloudsProps, fortP.x, fortP.y, timeSec, 1, zoom);
  }

  // 5c. Westvale Granary Town
  const granP = getDioramaSettlementPos('granary_town', panX, panY, zoom);
  if (lv.granary_town > 0 || techs.has('irrigation')) {
    drawCityModel(citySprites?.granary, granP.x, granP.y, lv.granary_town > 0 ? 162 : 128, ups.granary_town ?? 1);
  } else {
    drawLockedCloudPad(ctx, cloudsProps, granP.x, granP.y, timeSec, 2, zoom);
  }

  // 5d. Riverheart Capital (morphs smoothly across ALL 7 Distinct HD-2D Pixel Tiers across 10 Ages: Lv.1 -> Lv.7!)
  const capUp = ups.capital ?? 1;
  const ageTier = 1 + Math.floor((Math.min(9, Math.max(0, age)) * 6) / 9);
  const capVisualTier = Math.min(7, Math.max(1, Math.max(capUp, ageTier)));
  const capTierSprites = citySprites
    ? [
        citySprites.capitalLv1 ?? citySprites.age1,
        citySprites.capitalLv2 ?? citySprites.age2,
        citySprites.capitalLv3 ?? citySprites.age3,
        citySprites.capitalLv4 ?? citySprites.age4,
        citySprites.capitalLv5 ?? citySprites.age5,
        citySprites.capitalLv6 ?? citySprites.age5,
        citySprites.capitalLv7 ?? citySprites.capitalLv6 ?? citySprites.age5,
      ]
    : [];
  const capSprite = capTierSprites[capVisualTier - 1];
  drawCityModel(capSprite, capP.x, capP.y, 198 + (capVisualTier - 1) * 6, capVisualTier, state.heroicSpirits.length > 0, true);

  // 5e. Master Artisan Clockwork Foundry (mid-right sandstone terrace)
  const fndP = getDioramaSettlementPos('artisan_foundry', panX, panY, zoom);
  if (lv.artisan_foundry > 0 || techs.has('guild_charters')) {
    drawCityModel(citySprites?.foundry, fndP.x, fndP.y, 158, ups.artisan_foundry ?? 1);
  } else {
    drawLockedCloudPad(ctx, cloudsProps, fndP.x, fndP.y, timeSec, 6, zoom);
  }

  // 5f. Silk Road Grand Caravan Bazaar (mid-left crossroads)
  const mktP = getDioramaSettlementPos('silk_market', panX, panY, zoom);
  if (lv.silk_market > 0 || techs.has('silk_highways')) {
    drawCityModel(citySprites?.market, mktP.x, mktP.y, 156, ups.silk_market ?? 1);
  } else {
    drawLockedCloudPad(ctx, cloudsProps, mktP.x, mktP.y, timeSec, 7, zoom);
  }

  // 5g. Sunbay Grand Port
  const portP = getDioramaSettlementPos('port_east', panX, panY, zoom);
  if (lv.port_east > 0 || techs.has('maritime_banking') || techs.has('guild_harbor')) {
    drawCityModel(citySprites?.port, portP.x, portP.y, 164, ups.port_east ?? 1);
    ctx.save();
    ctx.translate(portP.x - 16 * zoom, portP.y - 38 * zoom);
    ctx.rotate(Math.sin(timeSec * 1.35) * 0.6 + 0.45);
    const bg = ctx.createLinearGradient(0, 0, 92, 0);
    bg.addColorStop(0, 'rgba(254, 240, 138, 0.58)');
    bg.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(92, -16);
    ctx.lineTo(92, 16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else {
    drawLockedCloudPad(ctx, cloudsProps, portP.x, portP.y, timeSec, 3, zoom);
  }

  // 5h. Lyceum Ridge Observatory City (shows Highland Megaliths on `stone_circle`, full Observatory on `lighthouse` / Age 3!)
  const acadP = getDioramaSettlementPos('academy_hill', panX, panY, zoom);
  if (lv.academy_hill > 0 || techs.has('lighthouse') || techs.has('observatory')) {
    drawCityModel(citySprites?.academy, acadP.x, acadP.y, 160, ups.academy_hill ?? 1);
  } else if (techs.has('stone_circle')) {
    drawCityModel(citySprites?.academy, acadP.x, acadP.y, 114, 1);
  } else {
    drawLockedCloudPad(ctx, cloudsProps, acadP.x, acadP.y, timeSec, 4, zoom);
  }

  // 6. Built World Wonders — Crisp HD-2D Pixel Monument Sprites (`wonder_library.png` & `wonder_gardens.png`) + Halo Badges!
  const wonderMap: Record<string, { settlement: SettlementId; sprite: 'library' | 'gardens'; ox: number; oy: number }> = {
    wonder_colosseum: { settlement: 'capital', sprite: 'gardens', ox: 74, oy: -42 },
    wonder_pyramids: { settlement: 'granary_town', sprite: 'gardens', ox: 60, oy: -38 },
    wonder_library: { settlement: 'academy_hill', sprite: 'library', ox: 62, oy: -42 },
    wonder_greatwall: { settlement: 'fortress_north', sprite: 'gardens', ox: -62, oy: -38 },
    wonder_colossus: { settlement: 'port_east', sprite: 'library', ox: -62, oy: -44 },
    wonder_bazaar: { settlement: 'silk_market', sprite: 'gardens', ox: -58, oy: -36 },
    wonder_foundry: { settlement: 'artisan_foundry', sprite: 'library', ox: -60, oy: -40 },
    wonder_oracle: { settlement: 'sanctuary_grove', sprite: 'library', ox: 60, oy: -40 },
  };
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const wid of state.builtWonderIds) {
    const info = wonderMap[wid];
    if (!info) continue;
    const wp = getDioramaSettlementPos(info.settlement, panX, panY, zoom);
    const wonderImg = info.sprite === 'library' ? citySprites?.wonderLibrary : citySprites?.wonderGardens;
    const wx = Math.round(wp.x + info.ox * zoom);
    const wy = Math.round(wp.y + info.oy * zoom);

    if (isDrawableImage(wonderImg)) {
      const ww = Math.round(78 * (0.78 + zoom * 0.22));
      const wh = Math.round(ww * ((wonderImg.naturalHeight || wonderImg.height || 176) / (wonderImg.naturalWidth || wonderImg.width || 192)));
      ctx.drawImage(wonderImg, Math.round(wx - ww / 2), Math.round(wy - wh / 2), ww, wh);
    }

    const pulseR = 12 + Math.sin(timeSec * 3.2) * 2.2;
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(wx + 24, wy - 26, pulseR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(wx + 24, wy - 26, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffbeb';
    ctx.font = '900 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★', wx + 24, wy - 22);
  }
  ctx.restore();

  // 7. Soaring Golden-Winged Sea Eagles, Blender 3D Sunbeams & 4-Season Weather!
  for (let eIdx = 0; eIdx < 3; eIdx++) {
    const ex = ((timeSec * (22 + eIdx * 5) + eIdx * 280) % (w + 180)) - 90;
    const ey = 175 + eIdx * 235 + Math.sin(timeSec * 1.15 + eIdx * 2.1) * 26;
    const flapFrame = Math.floor(timeSec * 3.1 + eIdx * 0.9) % 2;
    drawWorldEntitySprite(ctx, worldSprites, 'eagle', flapFrame, ex, ey, zoom, true, timeSec + eIdx);
  }

  // Blender 5.3 Volumetric Golden-Hour Sunbeams drifting delicately from the alpine sun
  const sunbeamAlpha = Math.max(0.05, (1 - sw.winter * 0.72) * (state.goldenAgeSec > 0 ? 0.26 : 0.18 + sw.summer * 0.06));
  const beam1 = pos(0.22, 0.22);
  const beam2 = pos(0.42, 0.30);
  drawBlenderVfxStrip(ctx, vfxSprites, 'vfx_realm_sunbeams', (timeSec * 0.16) % 1, beam1.x, beam1.y, 300 * zoom, {
    alpha: sunbeamAlpha,
    additive: true,
    rotation: 0.18,
  });
  drawBlenderVfxStrip(ctx, vfxSprites, 'vfx_realm_sunbeams', (timeSec * 0.16 + 0.45) % 1, beam2.x, beam2.y, 240 * zoom, {
    alpha: sunbeamAlpha * 0.55,
    additive: true,
    rotation: 0.14,
  });

  // High-altitude atmospheric painterly clouds drifting gently along the snowpeaks
  if (isDrawableImage(cloudsProps)) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    for (let i = 0; i < 2; i++) {
      const cx = ((timeSec * (8.5 + i * 3.2) + i * 440) % (w + 260)) - 130;
      const cy = 96 + i * 68 + Math.sin(timeSec * 0.32 + i) * 10;
      const cw = 132 + i * 24;
      ctx.globalAlpha = 0.42;
      ctx.drawImage(cloudsProps, (i === 0 ? 1 : 3) * 96, 0, 96, 96, cx - cw * 0.5, cy - cw * 0.42, cw, cw * 0.84);
    }
    ctx.restore();
  }

  renderSeasonAtmosphere(ctx, w, h, sw, timeSec, state.goldenAgeSec > 0);

  // 8. CRISP HD-2D PIXEL CELEBRATION VFX (Expanding Perimeter Rings + Rising Pixel Cross-Stars, NEVER blocks city art!)
  if (state.mapPulseTimer > 0) {
    const p = getDioramaSettlementPos(state.mapPulseSettlement, panX, panY, zoom);
    const totalDur = 2.0;
    const prog = Math.max(0, Math.min(1, 1 - state.mapPulseTimer / totalDur));
    const elapsed = prog * totalDur;
    const fadeIn = elapsed < 0.18 ? elapsed / 0.18 : 1;
    const fadeOut = elapsed > 1.35 ? Math.max(0, (2.0 - elapsed) / 0.65) : 1;
    const alpha = fadeIn * fadeOut;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 2 crisp expanding antique-gold & sky-azure perimeter rings around city foundation
    for (let ring = 0; ring < 2; ring++) {
      const rp = (prog * 1.45 + ring * 0.45) % 1;
      const ra = (1 - rp) * alpha;
      const rx = 54 + rp * 116;
      const ry = rx * 0.54;
      ctx.strokeStyle =
        ring === 0
          ? `rgba(245, 204, 102, ${(ra * 0.82).toFixed(2)})`
          : `rgba(125, 211, 252, ${(ra * 0.62).toFixed(2)})`;
      ctx.lineWidth = 3 * (1 - rp) + 1.2;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 8, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 14 crisp stepped HD-2D pixel cross-stars (`+`) & diamond glints rising from city eaves
    const px = 2;
    for (let i = 0; i < 14; i++) {
      const spProg = (prog * 1.4 + i * 0.13) % 1;
      const ang = (i * Math.PI * 2) / 14 + prog * 1.6;
      const rad = 44 + (i % 3) * 20;
      const sx = Math.round(p.x + Math.cos(ang) * rad);
      const sy = Math.round(p.y + 4 + Math.sin(ang) * rad * 0.45 - spProg * 118);
      const sa = Math.sin(spProg * Math.PI) * alpha;
      if (sa <= 0.05) continue;
      ctx.globalAlpha = sa;
      const col = i % 3 === 0 ? '#fffdf0' : i % 3 === 1 ? '#f5cb5c' : '#7dd3fc';
      ctx.fillStyle = col;
      ctx.fillRect(sx - px, sy, px * 3, px);
      ctx.fillRect(sx, sy - px, px, px * 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, px, px);
    }

    // Crisp stepped pixel-framed heraldry ribbon cleanly above the city
    // Skip duplicate ribbon text when top Proclamation Scroll (`state.fxBanner`) is already displaying!
    if (!state.fxBanner) {
      const fallbackLabel = t({ en: 'Construction Complete', zh: '建设落成', es: 'Construcción completa' }, state.lang);
      const rawPulseText = state.mapPulseLabel ? `◆ ${t(state.mapPulseLabel, state.lang)} ◆` : `◆ ${fallbackLabel} ◆`;
      ctx.font = '800 16px "PingFang SC", -apple-system, sans-serif';
      ctx.textAlign = 'center';
      // Clamp cleanly inside visible portrait crop around map center (never clips off left/right screen bezels!)
      const safeHalfViewport = Math.min(w * 0.5 - 24, 192);
      const maxPillW = Math.min(340, safeHalfViewport * 2 - 12);
      let labelText = rawPulseText;
      if (ctx.measureText(labelText).width + 32 > maxPillW) {
        let trimmed = rawPulseText.replace(/\s*◆$/, '');
        while (trimmed.length > 4 && ctx.measureText(`${trimmed}… ◆`).width + 32 > maxPillW) {
          trimmed = trimmed.slice(0, -1);
        }
        labelText = `${trimmed}… ◆`;
      }
      const textW = Math.min(maxPillW, Math.max(170, Math.ceil(ctx.measureText(labelText).width) + 32));
      const pillH = 34;
      const minBx = w * 0.5 - safeHalfViewport + textW / 2;
      const maxBx = w * 0.5 + safeHalfViewport - textW / 2;
      const bx = Math.round(Math.max(minBx, Math.min(maxBx, p.x)));
      const by = Math.round(Math.max(168, p.y - 112 - Math.sin(prog * Math.PI) * 8));
      const rx0 = Math.round(bx - textW / 2);
      const ry0 = Math.round(by - pillH / 2);

      ctx.globalAlpha = alpha;
      // Stepped pixel border box (outer dark ink -> inner antique gold -> dark oak fill)
      ctx.fillStyle = '#0d0905';
      ctx.fillRect(rx0 + 4, ry0, textW - 8, pillH);
      ctx.fillRect(rx0, ry0 + 4, textW, pillH - 8);
      ctx.fillStyle = '#c9983e';
      ctx.fillRect(rx0 + 4, ry0 + 2, textW - 8, pillH - 4);
      ctx.fillRect(rx0 + 2, ry0 + 4, textW - 4, pillH - 8);
      ctx.fillStyle = 'rgba(26, 19, 13, 0.96)';
      ctx.fillRect(rx0 + 6, ry0 + 4, textW - 12, pillH - 8);
      ctx.fillRect(rx0 + 4, ry0 + 6, textW - 8, pillH - 12);

      ctx.fillStyle = '#fef3c7';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, bx, by + 1);
    }
    ctx.restore();
  }

  // Refined Golden Age Perimeter Pixel Glints around Riverheart Capital (NEVER washes out the capital sprite!)
  if (state.goldenAgeSec > 0) {
    const capPos = getDioramaSettlementPos('capital', panX, panY, zoom);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const px = 2;
    for (let i = 0; i < 6; i++) {
      const ang = timeSec * 0.72 + (i * Math.PI * 2) / 6;
      const sx = Math.round(capPos.x + Math.cos(ang) * 92 * zoom);
      const sy = Math.round(capPos.y - 10 + Math.sin(ang) * 52 * zoom + Math.sin(timeSec * 3.2 + i) * 4);
      const twinkle = 0.4 + 0.55 * ((Math.sin(timeSec * 4.5 + i * 1.4) + 1) * 0.5);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = '#f5cb5c';
      ctx.fillRect(sx - px, sy, px * 3, px);
      ctx.fillRect(sx, sy - px, px, px * 3);
      ctx.fillStyle = '#fffdf2';
      ctx.fillRect(sx, sy, px, px);
    }
    ctx.restore();
  }

  // 9. Crisis VFX right over endangered Settlement
  if (state.activeCrisis) {
    const st = lv[state.activeCrisis.settlement] > 0 ? state.activeCrisis.settlement : 'capital';
    const p = getDioramaSettlementPos(st, panX, panY, zoom);
    ctx.save();
    if (state.activeCrisis.type === 'plague') {
      for (let i = 0; i < 10; i++) {
        const ang = timeSec * 1.4 + i * 0.62;
        const px = p.x + Math.cos(ang) * (32 + (i % 3) * 14);
        const py = p.y - 10 + Math.sin(ang) * 16 - ((timeSec * 16 + i * 9) % 26);
        ctx.fillStyle = 'rgba(34, 197, 94, 0.36)';
        ctx.beginPath();
        ctx.arc(px, py, 10 + (i % 3) * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (state.activeCrisis.type === 'raid') {
      for (let i = 0; i < 6; i++) {
        const fx = p.x - 32 + i * 13;
        const fy = p.y - 6 + (i % 2) * 8;
        const fh = 16 + Math.sin(timeSec * 14 + i * 2) * 6;
        ctx.fillStyle = 'rgba(249, 115, 22, 0.88)';
        ctx.beginPath();
        ctx.moveTo(fx - 5, fy);
        ctx.lineTo(fx, fy - fh);
        ctx.lineTo(fx + 5, fy);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      const pulse = 56 + Math.sin(timeSec * 5.5) * 9;
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 8, pulse, pulse * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// =========================================================================
// 4-Season Atmospheric Effects (Spring Petals / Summer Sun / Autumn Leaves / Winter Snow)
// =========================================================================

function renderSeasonAtmosphere(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sw: { spring: number; summer: number; autumn: number; winter: number },
  timeSec: number,
  isGoldenAge: boolean
): void {
  ctx.save();

  // Soft drifting cloud shadows
  for (let i = 0; i < 2; i++) {
    const cx = ((timeSec * (11 + i * 4) + i * 360) % (w + 320)) - 160;
    const cy = 210 + i * 320 + Math.sin(timeSec * 0.4 + i) * 18;
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, 130);
    g.addColorStop(0, 'rgba(18, 42, 34, 0.11)');
    g.addColorStop(1, 'rgba(18, 42, 34, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 145, 62, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Golden Age radiant atmosphere
  if (isGoldenAge) {
    const gaG = ctx.createRadialGradient(w * 0.5, h * 0.46, 80, w * 0.5, h * 0.46, 520);
    gaG.addColorStop(0, 'rgba(254, 240, 138, 0.18)');
    gaG.addColorStop(1, 'rgba(245, 158, 11, 0.08)');
    ctx.fillStyle = gaG;
    ctx.fillRect(0, 0, w, h);
  }

  // Spring: Drifting soft pink & ivory cherry blossom petals (crossfaded by sw.spring!)
  if (sw.spring > 0.02) {
    ctx.save();
    ctx.globalAlpha = sw.spring;
    for (let i = 0; i < 26; i++) {
      const speedX = 24 + (i % 5) * 7;
      const speedY = 30 + (i % 4) * 9;
      const px = ((timeSec * speedX + i * 73) % (w + 80)) - 40;
      const py = ((timeSec * speedY + i * 97) % (h + 80)) - 40;
      const rot = timeSec * 1.8 + i * 0.9;
      const sway = Math.sin(timeSec * 2.4 + i) * 14;
      ctx.save();
      ctx.translate(px + sway, py);
      ctx.rotate(rot);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 241, 242, 0.9)' : 'rgba(251, 182, 206, 0.88)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // Summer: Diagonal warm sunlit shafts + drifting golden sun-motes (crossfaded by sw.summer!)
  if (sw.summer > 0.02) {
    ctx.save();
    ctx.globalAlpha = sw.summer;
    const rayG = ctx.createLinearGradient(0, 0, w * 0.7, h * 0.6);
    rayG.addColorStop(0, 'rgba(254, 249, 195, 0.14)');
    rayG.addColorStop(0.5, 'rgba(254, 240, 138, 0.05)');
    rayG.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = rayG;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 18; i++) {
      const mx = ((timeSec * (10 + (i % 4) * 3) + i * 87) % (w + 40)) - 20;
      const my = ((timeSec * (7 + (i % 3) * 2) + i * 113) % (h + 40)) - 20;
      const pulse = 0.25 + 0.55 * ((Math.sin(timeSec * 2.8 + i * 1.4) + 1) * 0.5);
      ctx.fillStyle = `rgba(254, 243, 199, ${(pulse * 0.75).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(mx + Math.sin(timeSec * 1.6 + i) * 10, my, 1.5 + (i % 2) * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Autumn: Swirling crimson, orange & gold maple leaves (crossfaded by sw.autumn!)
  if (sw.autumn > 0.02) {
    ctx.save();
    ctx.globalAlpha = sw.autumn;
    const leafColors = ['#dc2626', '#ea580c', '#f59e0b', '#b91c1c', '#d97706'];
    for (let i = 0; i < 28; i++) {
      const sx = 32 + (i % 5) * 9;
      const sy = 36 + (i % 4) * 10;
      const lx = ((timeSec * sx + i * 67) % (w + 80)) - 40;
      const ly = ((timeSec * sy + i * 89) % (h + 80)) - 40;
      const sway = Math.sin(timeSec * 2.2 + i * 1.4) * 18;
      ctx.save();
      ctx.translate(lx + sway, ly);
      ctx.rotate(timeSec * 2.3 + i);
      ctx.fillStyle = leafColors[i % leafColors.length];
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 6);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // Winter: 56 layered snowflakes drifting softly across the frosted continent (crossfaded by sw.winter!)
  if (sw.winter > 0.02) {
    ctx.save();
    ctx.globalAlpha = sw.winter;
    for (let i = 0; i < 56; i++) {
      const layer = i % 3;
      const speedY = 34 + layer * 22 + (i % 5) * 4;
      const speedX = 12 + layer * 6;
      const fx = (((timeSec * speedX + i * 53 + Math.sin(timeSec * 1.3 + i) * 18) % (w + 40)) + (w + 40)) % (w + 40) - 20;
      const fy = ((timeSec * speedY + i * 71) % (h + 40)) - 20;
      const r = 1.8 + layer * 1.3;
      const alpha = 0.45 + layer * 0.22;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(fx, fy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

function samplePolyline(pts: [number, number][], t: number): [number, number] {
  const segs = pts.length - 1;
  const scaled = Math.max(0, Math.min(segs - 0.0001, t * segs));
  const idx = Math.floor(scaled);
  const f = scaled - idx;
  return [
    pts[idx][0] + (pts[idx + 1][0] - pts[idx][0]) * f,
    pts[idx][1] + (pts[idx + 1][1] - pts[idx][1]) * f,
  ];
}

function drawLockedCloudPad(
  ctx: CanvasRenderingContext2D,
  cloudsProps: HTMLImageElement | HTMLCanvasElement | null,
  x: number,
  y: number,
  timeSec: number,
  seed: number,
  zoom = 1
): void {
  const drift = Math.sin(timeSec * 0.65 + seed * 1.3) * 7;
  const bob = Math.cos(timeSec * 0.85 + seed * 0.9) * 3;
  const sc = 0.82 + zoom * 0.22;

  ctx.save();
  // Soft sunlit cloud shadow on the unexplored clearing beneath
  const shG = ctx.createRadialGradient(x + drift * 0.5, y + 18 * sc, 6, x + drift * 0.5, y + 18 * sc, 56 * sc);
  shG.addColorStop(0, 'rgba(18, 28, 36, 0.26)');
  shG.addColorStop(1, 'rgba(18, 28, 36, 0)');
  ctx.fillStyle = shG;
  ctx.beginPath();
  ctx.ellipse(x + drift * 0.5, y + 18 * sc, 56 * sc, 24 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isDrawableImage(cloudsProps)) {
    ctx.imageSmoothingEnabled = true;
    const c1 = seed % 4;
    const c2 = (seed + 2) % 4;
    const w1 = Math.round(124 * sc);
    const w2 = Math.round(98 * sc);

    // Back flanking volumetric cloud
    ctx.globalAlpha = 0.84;
    ctx.drawImage(
      cloudsProps,
      c2 * 96,
      0,
      96,
      96,
      Math.round(x - w2 * 0.28 + drift * 1.15),
      Math.round(y - w2 * 0.54 + bob * 0.8),
      w2,
      w2
    );

    // Main sunlit foreground volumetric cumulus cloud
    ctx.globalAlpha = 0.96;
    ctx.drawImage(
      cloudsProps,
      c1 * 96,
      0,
      96,
      96,
      Math.round(x - w1 * 0.56 + drift * 0.85),
      Math.round(y - w1 * 0.46 - bob * 0.6),
      w1,
      w1
    );

    // Subtle enchanted golden discovery glint peeking through cloud bank
    const glint = 0.45 + 0.45 * Math.sin(timeSec * 2.4 + seed);
    ctx.globalAlpha = glint * 0.72;
    ctx.fillStyle = '#fef08a';
    const gx = x + drift * 0.8;
    const gy = y + 4 * sc;
    ctx.beginPath();
    ctx.moveTo(gx, gy - 5);
    ctx.lineTo(gx + 2, gy - 1.5);
    ctx.lineTo(gx + 5.5, gy);
    ctx.lineTo(gx + 2, gy + 1.5);
    ctx.lineTo(gx, gy + 5);
    ctx.lineTo(gx - 2, gy + 1.5);
    ctx.lineTo(gx - 5.5, gy);
    ctx.lineTo(gx - 2, gy - 1.5);
    ctx.closePath();
    ctx.fill();
  } else {
    // Graceful fallback before clouds sprite finishes loading
    const g = ctx.createRadialGradient(x + drift, y, 6, x + drift, y, 48 * sc);
    g.addColorStop(0, 'rgba(255, 250, 238, 0.86)');
    g.addColorStop(0.7, 'rgba(226, 232, 240, 0.46)');
    g.addColorStop(1, 'rgba(226, 232, 240, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x + drift, y, 50 * sc, 26 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWorldEntitySprite(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement | HTMLCanvasElement | null,
  kind: 'caravan' | 'scout' | 'ship' | 'eagle',
  frame: number,
  x: number,
  y: number,
  zoom: number,
  facingRight: boolean,
  phaseSec: number
): void {
  const sc = 0.78 + zoom * 0.24;
  ctx.save();

  if (isDrawableImage(sheet)) {
    const col = (kind === 'caravan' || kind === 'ship' ? 0 : 2) + (frame & 1);
    const row = kind === 'caravan' || kind === 'scout' ? 0 : 1;
    const drawSz = Math.round((kind === 'ship' ? 42 : kind === 'eagle' ? 32 : kind === 'caravan' ? 34 : 31) * sc);
    const bobY =
      kind === 'ship'
        ? Math.sin(phaseSec * 2.8) * 2.2
        : kind === 'eagle'
        ? Math.sin(phaseSec * 3.8) * 3.2
        : (frame & 1) * -1.2;

    // Ground/water contact shadow
    if (kind === 'eagle') {
      ctx.fillStyle = 'rgba(18, 28, 22, 0.16)';
      ctx.beginPath();
      ctx.ellipse(x + 14 * sc, y + 32 * sc, 11 * sc, 4.5 * sc, -0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'ship') {
      // Soft sparkling wake behind ship hull
      ctx.strokeStyle = 'rgba(224, 247, 255, 0.56)';
      ctx.lineWidth = 1.6;
      const wakeDir = facingRight ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(x + wakeDir * 10 * sc, y + 4 * sc + bobY);
      ctx.lineTo(x + wakeDir * 24 * sc, y + 7 * sc + bobY);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(16, 22, 14, 0.36)';
      ctx.beginPath();
      ctx.ellipse(x, y + 2 * sc, (kind === 'caravan' ? 14 : 11) * sc, 4.5 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(Math.round(x), Math.round(y + bobY));
    if (!facingRight) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      sheet,
      col * 64,
      row * 64,
      64,
      64,
      -Math.round(drawSz * 0.5),
      kind === 'eagle' ? -Math.round(drawSz * 0.5) : -Math.round(drawSz * 0.86),
      drawSz,
      drawSz
    );
  } else if (kind !== 'eagle' && kind !== 'ship') {
    // Minimal fallback while spritesheet loads
    ctx.fillStyle = 'rgba(20, 28, 18, 0.34)';
    ctx.beginPath();
    ctx.ellipse(x, y + 3, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(x, y - 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
