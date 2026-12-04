import { GameState, SettlementId } from './types';

export const DIORAMA_W = 792;
export const DIORAMA_H = 1000;

export type SeasonKey = 'spring' | 'summer' | 'autumn' | 'winter';

export interface CitySpritePack {
  age1: HTMLImageElement;
  age2: HTMLImageElement;
  age3: HTMLImageElement;
  age4: HTMLImageElement;
  age5: HTMLImageElement;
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
}

export interface DioramaAnchor {
  id: SettlementId;
  /** Normalized 0..1 coordinates aligned precisely to sculpted clearings on continent_diorama.jpg */
  nx: number;
  ny: number;
}

export const DIORAMA_ANCHORS: DioramaAnchor[] = [
  { id: 'sanctuary_grove', nx: 0.28, ny: 0.22 },
  { id: 'fortress_north', nx: 0.80, ny: 0.25 },
  { id: 'granary_town', nx: 0.16, ny: 0.46 },
  { id: 'capital', nx: 0.49, ny: 0.51 },
  { id: 'artisan_foundry', nx: 0.82, ny: 0.54 },
  { id: 'silk_market', nx: 0.36, ny: 0.72 },
  { id: 'academy_hill', nx: 0.19, ny: 0.86 },
  { id: 'port_east', nx: 0.77, ny: 0.84 },
];

/** Base zoom scale gives a generous explorable continental canvas; zoom out lets you inspect all 5 cities! */
export function getMapScale(zoom = 1): number {
  return Math.max(1.02, Math.min(1.62, 1.38 * zoom));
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
  seasonPhase = 0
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

  // 1. Base 3D miniature continental diorama with continuous interpolated seasonal grading!
  const sepia = sw.autumn * 0.28;
  const saturate = sw.spring * 1.08 + sw.summer * 1.16 + sw.autumn * 1.22 + sw.winter * 0.44;
  const hue = sw.autumn * -14 + sw.winter * 15;
  const bright = sw.spring * 1.03 + sw.summer * 1.04 + sw.autumn * 0.98 + sw.winter * 1.06;
  const contrast = sw.spring * 1.0 + sw.summer * 1.02 + sw.autumn * 1.0 + sw.winter * 1.03;

  ctx.save();
  ctx.filter = `sepia(${sepia.toFixed(3)}) saturate(${saturate.toFixed(3)}) hue-rotate(${hue.toFixed(1)}deg) brightness(${bright.toFixed(3)}) contrast(${contrast.toFixed(3)})`;

  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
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
    frostG.addColorStop(0, `rgba(224, 242, 254, ${(0.34 * sw.winter).toFixed(3)})`);
    frostG.addColorStop(0.55, `rgba(186, 230, 253, ${(0.16 * sw.winter).toFixed(3)})`);
    frostG.addColorStop(1, `rgba(148, 197, 240, ${(0.22 * sw.winter).toFixed(3)})`);
    ctx.fillStyle = frostG;
    ctx.fillRect(0, 0, w, h);
  }
  if (sw.autumn > 0.02) {
    const autG = ctx.createLinearGradient(0, 0, w, h);
    autG.addColorStop(0, `rgba(245, 158, 11, ${(0.14 * sw.autumn).toFixed(3)})`);
    autG.addColorStop(1, `rgba(194, 65, 12, ${(0.16 * sw.autumn).toFixed(3)})`);
    ctx.fillStyle = autG;
    ctx.fillRect(0, 0, w, h);
  }

  const pos = (nx: number, ny: number) => ({ x: offX + nx * baseW, y: offY + ny * baseH });

  // 2. Animated Turquoise River Glints & Coastal Bay Waves
  ctx.save();
  const riverPts: [number, number][] = [
    [0.44, 0.27], [0.51, 0.34], [0.62, 0.39], [0.76, 0.45],
    [0.80, 0.56], [0.81, 0.68], [0.77, 0.77], [0.84, 0.87], [0.90, 0.93],
  ];
  for (let i = 0; i < riverPts.length; i++) {
    const p = pos(riverPts[i][0], riverPts[i][1]);
    const shimmer = (Math.sin(timeSec * 3.1 + i * 1.3) + 1) * 0.5;
    ctx.strokeStyle =
      sw.winter > 0.5
        ? `rgba(240, 249, 255, ${(0.35 + shimmer * 0.45).toFixed(2)})`
        : `rgba(224, 252, 255, ${(0.28 + shimmer * 0.52).toFixed(2)})`;
    ctx.lineWidth = 3 * zoom;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const dx = Math.sin(timeSec * 1.5 + i) * 5;
    ctx.moveTo(p.x - 10 + dx, p.y - 3);
    ctx.lineTo(p.x + 12 + dx, p.y + 4);
    ctx.stroke();
  }
  const foamA = 0.25 + 0.3 * Math.sin(timeSec * 2.2);
  const bayP = pos(0.84, 0.90);
  ctx.strokeStyle = `rgba(255, 255, 255, ${foamA.toFixed(2)})`;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(bayP.x, bayP.y, 44 * zoom + Math.sin(timeSec * 2.2) * 5, Math.PI * 0.65, Math.PI * 1.25);
  ctx.stroke();
  ctx.restore();

  // 3. Soft Golden Frontier Aura around Settled Territory
  const capP = getDioramaSettlementPos('capital', panX, panY, zoom);
  const territoryPx = (140 + state.territoryRadius * 34) * (0.8 + zoom * 0.2);
  ctx.save();
  ctx.strokeStyle = sw.winter > 0.5 ? 'rgba(186, 230, 253, 0.52)' : 'rgba(254, 240, 138, 0.46)';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([12, 10]);
  ctx.lineDashOffset = -timeSec * 14;
  ctx.beginPath();
  ctx.ellipse(capP.x, capP.y + 10, territoryPx, territoryPx * 0.74, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 4. Traveling Trade Caravans & Citizens along Cobblestone Roads across all 8 cities!
  const roadRoutes: { active: boolean; pts: [number, number][] }[] = [
    { active: true, pts: [[0.44, 0.54], [0.55, 0.56], [0.64, 0.63], [0.49, 0.67]] },
    { active: lv.granary_town > 0, pts: [[0.18, 0.47], [0.33, 0.52], [0.47, 0.53]] },
    { active: lv.fortress_north > 0, pts: [[0.54, 0.49], [0.70, 0.37], [0.80, 0.27]] },
    { active: lv.sanctuary_grove > 0, pts: [[0.30, 0.24], [0.40, 0.38], [0.48, 0.48]] },
    { active: lv.silk_market > 0, pts: [[0.36, 0.72], [0.43, 0.62], [0.49, 0.53]] },
    { active: lv.artisan_foundry > 0, pts: [[0.53, 0.52], [0.68, 0.53], [0.80, 0.54]] },
    { active: lv.academy_hill > 0, pts: [[0.21, 0.85], [0.36, 0.73], [0.48, 0.56]] },
    { active: lv.port_east > 0, pts: [[0.56, 0.61], [0.71, 0.71], [0.76, 0.82]] },
  ];
  roadRoutes.forEach((rt, rIdx) => {
    if (!rt.active) return;
    const count = rIdx === 0 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const prog = (timeSec * (0.11 + (i % 2) * 0.035) + i * 0.33 + rIdx * 0.19) % 2;
      const t = prog <= 1 ? prog : 2 - prog;
      const pt = samplePolyline(rt.pts, t);
      const sp = pos(pt[0], pt[1]);
      drawMiniatureCaravan(ctx, sp.x, sp.y, i % 2 === 0, rIdx === 0);
    }
  });

  // 5. Render the 5 Bespoke Blender 3D Miniature Settlements (depth-sorted top -> bottom!)
  const drawCityModel = (
    img: HTMLImageElement | undefined,
    cx: number,
    cy: number,
    basePx: number,
    upLv: number,
    hasSpiritAura = false
  ) => {
    const grow = 1 + (Math.max(1, upLv) - 1) * 0.052;
    const size = basePx * grow * (0.76 + zoom * 0.24);

    // Soft ambient-occlusion ground shadow anchoring 3D diorama base to terrain
    ctx.save();
    const shG = ctx.createRadialGradient(cx + 6, cy + size * 0.14, size * 0.1, cx + 6, cy + size * 0.14, size * 0.52);
    shG.addColorStop(0, 'rgba(18, 28, 16, 0.44)');
    shG.addColorStop(0.68, 'rgba(18, 28, 16, 0.18)');
    shG.addColorStop(1, 'rgba(18, 28, 16, 0)');
    ctx.fillStyle = shG;
    ctx.beginPath();
    ctx.ellipse(cx + 6, cy + size * 0.16, size * 0.52, size * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    if (img && img.complete && img.naturalWidth > 0) {
      const cSepia = sw.autumn * 0.14;
      const cSat = 1 - sw.winter * 0.24 + sw.autumn * 0.12;
      const cBri = 1 + sw.winter * 0.06;
      if (cSepia > 0.01 || Math.abs(cSat - 1) > 0.01 || Math.abs(cBri - 1) > 0.01) {
        ctx.filter = `sepia(${cSepia.toFixed(3)}) saturate(${cSat.toFixed(3)}) brightness(${cBri.toFixed(3)})`;
      }
      ctx.drawImage(img, cx - size / 2, cy - size * 0.58, size, size);
      ctx.filter = 'none';
    }

    // Subtle winter roof snow-sparkle or golden-age warm radiance
    if (hasSpiritAura) {
      const ox = cx + Math.cos(timeSec * 2.1) * (size * 0.28);
      const oy = cy - size * 0.34 + Math.sin(timeSec * 2.1) * 7;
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

  // 5. Render All 8 Bespoke Blender 3D Miniature Settlements (depth-sorted top -> bottom, 16 distinct 3D models!)
  // 5a. Highland Oracle Sanctuary (top-left pine highland)
  const sncP = getDioramaSettlementPos('sanctuary_grove', panX, panY, zoom);
  if (lv.sanctuary_grove > 0 || techs.has('stone_circle')) {
    drawCityModel(citySprites?.sanctuary, sncP.x, sncP.y, lv.sanctuary_grove > 0 ? 150 : 122, ups.sanctuary_grove ?? 1);
  } else {
    drawLockedCloudPad(ctx, sncP.x, sncP.y, timeSec, 5);
  }

  // 5b. Ironpass Northern Bastion (evolves into Star-Fort Artillery Citadel at Tier 2!)
  const fortP = getDioramaSettlementPos('fortress_north', panX, panY, zoom);
  if (lv.fortress_north > 0 || techs.has('flint_spears')) {
    const fortT2 = age >= 3 || (ups.fortress_north ?? 1) >= 3 || techs.has('bastion_keep');
    drawCityModel(fortT2 ? citySprites?.fortressT2 : citySprites?.fortress, fortP.x, fortP.y, lv.fortress_north > 0 ? 156 : 124, ups.fortress_north ?? 1);
  } else {
    drawLockedCloudPad(ctx, fortP.x, fortP.y, timeSec, 1);
  }

  // 5c. Westvale Granary Town (evolves into Industrial Steam Mill Town at Tier 2!)
  const granP = getDioramaSettlementPos('granary_town', panX, panY, zoom);
  if (lv.granary_town > 0 || techs.has('hearth_farming')) {
    const granT2 = age >= 3 || (ups.granary_town ?? 1) >= 3 || techs.has('steam_foundry');
    drawCityModel(granT2 ? citySprites?.granaryT2 : citySprites?.granary, granP.x, granP.y, lv.granary_town > 0 ? 158 : 124, ups.granary_town ?? 1);
  } else {
    drawLockedCloudPad(ctx, granP.x, granP.y, timeSec, 2);
  }

  // 5d. Riverheart Capital (morphs dramatically across 5 Blender 3D Age Models!)
  const capUp = ups.capital ?? 1;
  const visualEra = Math.min(4, Math.max(age, Math.floor((capUp - 1) / 2)));
  const capSprite = citySprites
    ? [citySprites.age1, citySprites.age2, citySprites.age3, citySprites.age4, citySprites.age5][visualEra]
    : undefined;
  drawCityModel(capSprite, capP.x, capP.y, 194 + visualEra * 9, capUp, state.heroicSpirits.length > 0);

  // 5e. Master Artisan Clockwork Foundry (mid-right river terrace)
  const fndP = getDioramaSettlementPos('artisan_foundry', panX, panY, zoom);
  if (lv.artisan_foundry > 0 || techs.has('aqueduct')) {
    drawCityModel(citySprites?.foundry, fndP.x, fndP.y, 152, ups.artisan_foundry ?? 1);
  } else {
    drawLockedCloudPad(ctx, fndP.x, fndP.y, timeSec, 6);
  }

  // 5f. Silk Road Grand Caravan Bazaar (mid-left crossroads)
  const mktP = getDioramaSettlementPos('silk_market', panX, panY, zoom);
  if (lv.silk_market > 0 || techs.has('clay_script')) {
    drawCityModel(citySprites?.market, mktP.x, mktP.y, 150, ups.silk_market ?? 1);
  } else {
    drawLockedCloudPad(ctx, mktP.x, mktP.y, timeSec, 7);
  }

  // 5g. Sunbay Grand Port (evolves into Imperial Admiralty Armada Port at Tier 2!)
  const portP = getDioramaSettlementPos('port_east', panX, panY, zoom);
  if (lv.port_east > 0) {
    const portT2 = age >= 4 || (ups.port_east ?? 1) >= 3 || techs.has('cannon_armada');
    drawCityModel(portT2 ? citySprites?.portT2 : citySprites?.port, portP.x, portP.y, 162, ups.port_east ?? 1);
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
    drawLockedCloudPad(ctx, portP.x, portP.y, timeSec, 3);
  }

  // 5h. Lyceum Ridge Observatory City (evolves into Grand Imperial University at Tier 2!)
  const acadP = getDioramaSettlementPos('academy_hill', panX, panY, zoom);
  if (lv.academy_hill > 0 || techs.has('observatory')) {
    const acadT2 = age >= 3 || (ups.academy_hill ?? 1) >= 3 || techs.has('observatory');
    drawCityModel(acadT2 ? citySprites?.academyT2 : citySprites?.academy, acadP.x, acadP.y, 162, ups.academy_hill ?? 1);
  } else {
    drawLockedCloudPad(ctx, acadP.x, acadP.y, timeSec, 4);
  }

  // 6. Wonder Monument Halo Badges across all 8 cities!
  const wonderMap: Record<string, SettlementId> = {
    wonder_colosseum: 'capital',
    wonder_pyramids: 'granary_town',
    wonder_library: 'academy_hill',
    wonder_greatwall: 'fortress_north',
    wonder_colossus: 'port_east',
    wonder_bazaar: 'silk_market',
    wonder_foundry: 'artisan_foundry',
    wonder_oracle: 'sanctuary_grove',
  };
  ctx.save();
  for (const wid of state.builtWonderIds) {
    const st = wonderMap[wid];
    if (!st) continue;
    const wp = getDioramaSettlementPos(st, panX, panY, zoom);
    const pulseR = 13 + Math.sin(timeSec * 3.2) * 2.5;
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(wp.x + 54, wp.y - 54, pulseR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(wp.x + 54, wp.y - 54, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffbeb';
    ctx.font = '900 12px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★', wp.x + 54, wp.y - 50);
  }
  ctx.restore();

  // 7. Continuous Crossfaded 4-Season Weather & Ambient Atmosphere!
  renderSeasonAtmosphere(ctx, w, h, sw, timeSec, state.goldenAgeSec > 0);

  // 8. GRAND CONSTRUCTION SKY-PILLAR SPOTLIGHT when Tech Unlocked / City Upgraded / Era Ascension!
  if (state.mapPulseTimer > 0) {
    const p = getDioramaSettlementPos(state.mapPulseSettlement, panX, panY, zoom);
    const totalDur = 4.0;
    const prog = Math.max(0, Math.min(1, 1 - state.mapPulseTimer / totalDur));
    const fadeIn = Math.min(1, prog * 8);
    const fadeOut = Math.min(1, state.mapPulseTimer / 0.85);
    const alpha = fadeIn * fadeOut;

    ctx.save();
    const beamW = 82 + Math.sin(timeSec * 8) * 10;
    const beamG = ctx.createLinearGradient(p.x - beamW, 0, p.x + beamW, 0);
    beamG.addColorStop(0, 'rgba(251, 191, 36, 0)');
    beamG.addColorStop(0.28, `rgba(251, 191, 36, ${(0.28 * alpha).toFixed(2)})`);
    beamG.addColorStop(0.5, `rgba(255, 253, 224, ${(0.72 * alpha).toFixed(2)})`);
    beamG.addColorStop(0.72, `rgba(251, 191, 36, ${(0.28 * alpha).toFixed(2)})`);
    beamG.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = beamG;
    ctx.fillRect(p.x - beamW, 0, beamW * 2, p.y + 18);

    const discG = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, 138);
    discG.addColorStop(0, `rgba(255, 251, 210, ${(0.72 * alpha).toFixed(2)})`);
    discG.addColorStop(0.5, `rgba(245, 158, 11, ${(0.34 * alpha).toFixed(2)})`);
    discG.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = discG;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 8, 140, 86, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let ring = 0; ring < 3; ring++) {
      const rp = (prog * 2.4 + ring * 0.33) % 1;
      const ra = (1 - rp) * alpha;
      const rx = 36 + rp * 185;
      const ry = rx * 0.62;
      ctx.strokeStyle =
        ring % 2 === 0
          ? `rgba(254, 240, 138, ${(ra * 0.95).toFixed(2)})`
          : `rgba(56, 189, 248, ${(ra * 0.85).toFixed(2)})`;
      ctx.lineWidth = 5.5 * (1 - rp) + 1.5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 4, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = 0; i < 18; i++) {
      const spProg = (timeSec * 0.85 + i * 0.17) % 1;
      const ang = timeSec * 2.4 + i * 0.9;
      const rad = 24 + (1 - spProg * 0.5) * 72;
      const sx = p.x + Math.cos(ang) * rad;
      const sy = p.y + 10 - spProg * 210;
      const sa = Math.sin(spProg * Math.PI) * alpha;
      ctx.fillStyle = i % 3 === 0 ? `rgba(255, 255, 255, ${sa.toFixed(2)})` : `rgba(254, 240, 138, ${sa.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2 + (i % 3) * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    const labelText = state.mapPulseLabel ? `✦ ${state.mapPulseLabel[state.lang]} ✦` : '✦ 建设落成 ✦';
    ctx.font = '900 22px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const textW = Math.max(220, ctx.measureText(labelText).width + 44);
    const bx = Math.max(textW / 2 + 16, Math.min(w - textW / 2 - 16, p.x));
    const by = Math.max(120, p.y - 126 - Math.sin(prog * Math.PI) * 12);

    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(22, 18, 12, 0.92)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx - textW / 2, by - 24, textW, 46, 23);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.fillText(labelText, bx, by + 7);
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

  // Summer: Diagonal warm sunlit shafts + soaring white birds (crossfaded by sw.summer!)
  if (sw.summer > 0.02) {
    ctx.save();
    ctx.globalAlpha = sw.summer;
    const rayG = ctx.createLinearGradient(0, 0, w * 0.7, h * 0.6);
    rayG.addColorStop(0, 'rgba(254, 249, 195, 0.16)');
    rayG.addColorStop(0.5, 'rgba(254, 240, 138, 0.06)');
    rayG.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = rayG;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255, 252, 240, 0.88)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const bx = ((timeSec * (28 + i * 5) + i * 210) % (w + 120)) - 60;
      const by = 180 + i * 150 + Math.sin(timeSec * 1.4 + i * 2) * 18;
      const flap = Math.sin(timeSec * 7 + i * 1.7) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by + flap);
      ctx.quadraticCurveTo(bx - 3, by - 3, bx, by);
      ctx.quadraticCurveTo(bx + 3, by - 3, bx + 8, by + flap);
      ctx.stroke();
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

function drawLockedCloudPad(ctx: CanvasRenderingContext2D, x: number, y: number, timeSec: number, seed: number): void {
  const drift = Math.sin(timeSec * 0.7 + seed) * 6;
  ctx.save();
  for (const [ox, oy, rx, ry] of [
    [-26, 4, 42, 22],
    [22, 6, 44, 23],
    [0, -8, 48, 25],
  ] as [number, number, number, number][]) {
    const g = ctx.createRadialGradient(x + ox + drift, y + oy, 4, x + ox + drift, y + oy, rx);
    g.addColorStop(0, 'rgba(250, 252, 255, 0.88)');
    g.addColorStop(0.7, 'rgba(226, 236, 244, 0.56)');
    g.addColorStop(1, 'rgba(226, 236, 244, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x + ox + drift, y + oy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMiniatureCaravan(ctx: CanvasRenderingContext2D, x: number, y: number, isWagon: boolean, isCivic: boolean): void {
  ctx.fillStyle = 'rgba(20, 28, 18, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, isWagon ? 7 : 4, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isWagon) {
    ctx.fillStyle = '#92400e';
    ctx.fillRect(x - 6, y - 3, 12, 5);
    ctx.fillStyle = isCivic ? '#fef3c7' : '#fde047';
    ctx.beginPath();
    ctx.arc(x, y - 3, 5, Math.PI, 0);
    ctx.fill();
  } else {
    ctx.fillStyle = isCivic ? '#2563eb' : '#dc2626';
    ctx.fillRect(x - 2, y - 4, 4, 5);
    ctx.fillStyle = '#f6d2ad';
    ctx.beginPath();
    ctx.arc(x, y - 6, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}
