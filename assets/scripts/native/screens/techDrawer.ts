import { AGES, formatNum, TECH_NODES } from '../../core/gameData';
import { SettlementId, TechLane, TechNodeDef } from '../../core/types';
import { createOffscreenCanvas } from '../nativeEnv';
import { NativeAppContext } from '../nativeTypes';
import {
  drawGlossyButton,
  drawLinearPill,
  drawShadowCard,
  drawWrappedText,
  fillRoundRect,
  fontSpec,
  strokeRoundRect,
  truncateText,
  UI_COLORS,
  wrapTextLines,
} from '../uiPrimitives';
import { drawVectorIcon, VectorIconName } from '../vectorIcons';
import { getRealmHudLayout } from './realmHud';

/**
 * Chronicle Polis — Tech Tree Drawer (10 Full Ages · 30 Techs across 3 Lanes).
 * - Edge-to-edge top-rounded warm parchment sheet (`x = 0, w = viewport.width`)
 * - Sticky 3-lane header (`Civic & Cities | Science | Military`)
 * - 10 Age progression bands connected by crisp vertical lane connectors & momentum scrolling
 * - Shared layout & per-band drawing helpers powering BOTH the 60fps GPU-scrolled `TechGpuScroller`
 *   (0 `uiSurface` uploads during scroll!) AND the standalone Canvas2D fallback.
 */

export const TECH_SCROLL_KEY = 'drawer:tech';
export const TECH_STICKY_HEADER_H = 30;
export const TECH_BAND_MARGIN_X = 6;
export const TECH_BAND_SHADOW_PAD_BOTTOM = 8;

const ROMAN_AGES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'] as const;

const LANES: readonly TechLane[] = ['civic', 'science', 'military'];

const LANE_KEYS: Record<TechLane, string> = {
  civic: 'tech.lane_civic',
  science: 'tech.lane_science',
  military: 'tech.lane_military',
};

const ICON_MAP: Record<TechNodeDef['icon'], VectorIconName> = {
  wheat: 'wheat',
  wall: 'wall',
  book: 'book',
  ship: 'ship',
  sword: 'sword',
  dome: 'dome',
  gear: 'gear',
  cannon: 'cannon',
  aqueduct: 'aqueduct',
  lighthouse: 'lighthouse',
  scroll: 'scroll',
  spear: 'spear',
  irrigation: 'irrigation',
  archive: 'archive',
  fortress: 'fortress',
  citadel: 'citadel',
  phalanx: 'phalanx',
  cavalry: 'cavalry',
  archer: 'archer',
  compass: 'compass',
  coin: 'coin',
  crown: 'crown',
  star: 'star',
  sparkle: 'sparkle',
  sci: 'sci',
  army: 'army',
};

function fmtCompact(n: number): string {
  return formatNum(n);
}

export function resolveTechTargetSettlement(nodeId: string): SettlementId {
  if (nodeId === 'irrigation') return 'granary_town';
  if (nodeId === 'clay_script' || nodeId === 'aether_astrolabe') return 'sanctuary_grove';
  if (
    nodeId === 'stone_circle' ||
    nodeId === 'lighthouse' ||
    nodeId === 'observatory' ||
    nodeId === 'scholastic_abbey' ||
    nodeId === 'printing_press' ||
    nodeId === 'precision_horology' ||
    nodeId === 'royal_encyclopedia'
  ) {
    return 'academy_hill';
  }
  if (
    nodeId === 'flint_spears' ||
    nodeId === 'marble_ramparts' ||
    nodeId === 'steel_chivalry' ||
    nodeId === 'star_fortress' ||
    nodeId === 'grand_corps' ||
    nodeId === 'aegis_vanguard'
  ) {
    return 'fortress_north';
  }
  if (nodeId === 'silk_highways') return 'silk_market';
  if (nodeId === 'guild_charters' || nodeId === 'steam_foundry' || nodeId === 'rifled_artillery') {
    return 'artisan_foundry';
  }
  if (
    nodeId === 'maritime_banking' ||
    nodeId === 'guild_harbor' ||
    nodeId === 'celestial_nav' ||
    nodeId === 'cannon_armada'
  ) {
    return 'port_east';
  }
  return 'capital';
}

export function getDrawerMetrics(app: NativeAppContext): {
  sheetTop: number;
  sheetBottom: number;
  sheetH: number;
} {
  const layout = getRealmHudLayout(app);
  const sheetTop = layout.drawerTopY;
  const sheetBottom = Math.max(sheetTop + 120, layout.navBar.y + 2);
  return {
    sheetTop,
    sheetBottom,
    sheetH: sheetBottom - sheetTop,
  };
}

export interface TechNodePlan {
  node: TechNodeDef;
  done: boolean;
  prereqMet: boolean;
  canBuy: boolean;
  hasEureka: boolean;
  sciCost: number;
  goldCost: number;
  costLabel: string;
  titleLines: string[];
  unlockLines: string[];
  eurekaLines: string[];
  height: number;
}

export interface TechBandPlan {
  ageIdx: number;
  nodes: TechNodePlan[];
  rowH: number;
  bandH: number;
  connectorH: number;
  /** Y coordinate of this band's top (connectors start here) relative to scroll content top (0). */
  slotY: number;
  /** Total height of this band slot (`connectorH + bandH`). */
  slotH: number;
  /** Strict visual cache key `(ageIdx, stateMask, lang, width, dpr)`. */
  cacheKey: string;
}

export interface TechTreeLayout {
  vw: number;
  sheetTop: number;
  sheetBottom: number;
  sheetH: number;
  viewportTop: number;
  viewportBottom: number;
  viewportH: number;
  padX: number;
  innerW: number;
  bandPad: number;
  colGap: number;
  nodeW: number;
  nodeTextW: number;
  bandSurfX: number;
  bandSurfW: number;
  totalContentH: number;
  layoutKey: string;
  bands: TechBandPlan[];
}

// Fast O(1) lookup table for the 30 tech nodes by `[ageIdx][laneIdx]`
const TECH_GRID: readonly (readonly TechNodeDef[])[] = AGES.map((_age, ageIdx) =>
  LANES.map((lane) => TECH_NODES.find((n) => n.ageIndex === ageIdx && n.lane === lane)!)
);

let scratchMeasureCtx: CanvasRenderingContext2D | null = null;
let cachedTechLayout: TechTreeLayout | null = null;

function getMeasureCtx(provided?: CanvasRenderingContext2D | null): CanvasRenderingContext2D {
  if (provided) return provided;
  if (!scratchMeasureCtx) {
    scratchMeasureCtx = createOffscreenCanvas(4, 4).ctx;
  }
  return scratchMeasureCtx;
}

/**
 * Computes (and memoizes) the full 10-Age Tech Tree layout & per-band visual cache keys.
 * Returns in O(1) with ZERO text-wrapping when called during active scrolling.
 */
export function computeTechTreeLayout(
  app: NativeAppContext,
  dpr = app.viewport.dpr || 2,
  providedCtx?: CanvasRenderingContext2D | null
): TechTreeLayout {
  const { width: vw } = app.viewport;
  const { sheetTop, sheetBottom, sheetH } = getDrawerMetrics(app);
  const s = app.state;
  const unlockedSet = new Set(s.unlockedTechIds);

  // Build compact 30-nibble state signature so layout memoization hits O(1) on every scroll frame
  let fullMask = '';
  const bandMasks: string[] = new Array(AGES.length);
  for (let ageIdx = 0; ageIdx < AGES.length; ageIdx++) {
    const row = TECH_GRID[ageIdx];
    let bMask = '';
    for (let li = 0; li < row.length; li++) {
      const node = row[li];
      const done = unlockedSet.has(node.id);
      const prereqMet = !node.prereqId || unlockedSet.has(node.prereqId);
      const { sciCost, goldCost, hasEureka } = app.engine.getTechEffectiveCost(node);
      const canBuy = !done && prereqMet && s.science >= sciCost && s.gold >= goldCost;
      const bits = (done ? 1 : 0) | (prereqMet ? 2 : 0) | (canBuy ? 4 : 0) | (hasEureka ? 8 : 0);
      bMask += bits.toString(16);
    }
    bandMasks[ageIdx] = bMask;
    fullMask += bMask;
  }

  const effDpr = Math.round(dpr * 100);
  const layoutKey = `${vw}|${sheetTop}|${sheetBottom}|${app.lang}|${effDpr}|${fullMask}`;
  if (cachedTechLayout && cachedTechLayout.layoutKey === layoutKey) {
    return cachedTechLayout;
  }

  const ctx = getMeasureCtx(providedCtx);
  const padX = 12;
  const innerW = vw - padX * 2;
  const bandPad = 8;
  const colGap = 6;
  const nodeW = (innerW - bandPad * 2 - colGap * 2) / 3;
  const nodeTextW = nodeW - 10;
  const viewportTop = sheetTop + TECH_STICKY_HEADER_H;
  const viewportBottom = sheetBottom;
  const viewportH = Math.max(60, viewportBottom - viewportTop);

  const bands: TechBandPlan[] = [];
  let curY = 6; // clean breathing pad under sticky 3-lane header

  for (let ageIdx = 0; ageIdx < AGES.length; ageIdx++) {
    const row = TECH_GRID[ageIdx];
    const rowNodes: TechNodePlan[] = row.map((node) => {
      const done = unlockedSet.has(node.id);
      const prereqMet = !node.prereqId || unlockedSet.has(node.prereqId);
      const { sciCost, goldCost, hasEureka } = app.engine.getTechEffectiveCost(node);
      const canBuy = !done && prereqMet && s.science >= sciCost && s.gold >= goldCost;
      const costLabel = `${fmtCompact(sciCost)}S · ${fmtCompact(goldCost)}G`;

      ctx.font = fontSpec(800, 10);
      const titleLines = wrapTextLines(ctx, app.t(node.name), nodeTextW, 2);

      ctx.font = fontSpec(700, 8.2);
      const unlockLines = wrapTextLines(ctx, app.t(node.mapUnlockLabel), nodeTextW, 2);

      ctx.font = fontSpec(600, 7.6);
      const eurekaLines =
        !done && !hasEureka ? wrapTextLines(ctx, app.t(node.eurekaHint), nodeTextW, 2) : [];

      let h = 8; // top pad
      if (hasEureka && !done) h += 17; // eureka pill
      h += 28; // icon box
      h += 5;
      h += titleLines.length * 12;
      h += 3;
      h += unlockLines.length * 10.5;
      if (eurekaLines.length > 0) {
        h += 4;
        h += eurekaLines.length * 9.5;
      }
      h += 6;
      h += canBuy ? 21 : 14; // emerald button or cost text
      h += 7; // bottom pad

      return {
        node,
        done,
        prereqMet,
        canBuy,
        hasEureka,
        sciCost,
        goldCost,
        costLabel,
        titleLines,
        unlockLines,
        eurekaLines,
        height: Math.ceil(h),
      };
    });

    const rowH = Math.max(114, ...rowNodes.map((n) => n.height));
    const bandH = 26 + rowH + bandPad;
    const connectorH = ageIdx > 0 ? 14 : 0;
    const slotH = connectorH + bandH;
    const cacheKey = `${ageIdx}|${bandMasks[ageIdx]}|${app.lang}|${vw}|${effDpr}`;

    bands.push({
      ageIdx,
      nodes: rowNodes,
      rowH,
      bandH,
      connectorH,
      slotY: curY,
      slotH,
      cacheKey,
    });
    curY += slotH;
  }

  const totalContentH = curY + 24; // clean bottom pad clearing raised PACKS button

  cachedTechLayout = {
    vw,
    sheetTop,
    sheetBottom,
    sheetH,
    viewportTop,
    viewportBottom,
    viewportH,
    padX,
    innerW,
    bandPad,
    colGap,
    nodeW,
    nodeTextW,
    bandSurfX: padX - TECH_BAND_MARGIN_X,
    bandSurfW: innerW + TECH_BAND_MARGIN_X * 2,
    totalContentH,
    layoutKey,
    bands,
  };

  return cachedTechLayout;
}

/**
 * Draws a single Age Band (top lane connectors + rounded Age card + 3 Tech Node cards)
 * into a local surface positioned at `(bandOriginX, bandOriginY)`.
 * Used BOTH by `TechGpuScroller` (renders ONCE per Age band into a cached 2× DPR GPU sprite!)
 * AND by the standalone Canvas2D fallback.
 */
export function drawTechBandAt(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  layout: TechTreeLayout,
  plan: TechBandPlan,
  bandOriginX: number,
  slotOriginY: number
): void {
  const { innerW, bandPad, colGap, nodeW, nodeTextW } = layout;
  const age = AGES[plan.ageIdx];
  const s = app.state;

  // Vertical connector bars above this Age band
  if (plan.connectorH > 0) {
    for (let i = 0; i < plan.nodes.length; i++) {
      const nd = plan.nodes[i].node;
      const lit = Boolean(nd.prereqId && s.unlockedTechIds.includes(nd.prereqId));
      const cx = bandOriginX + bandPad + i * (nodeW + colGap) + nodeW * 0.5;
      ctx.fillStyle = lit ? '#22c55e' : '#d5cbb8';
      ctx.fillRect(cx - 1.25, slotOriginY, 2.5, plan.connectorH);
    }
  }

  const bandY = slotOriginY + plan.connectorH;

  // Age Band container
  drawShadowCard(ctx, bandOriginX, bandY, innerW, plan.bandH, {
    bg: 'rgba(255, 255, 255, 0.74)',
    borderColor: '#e5ded0',
    borderWidth: 1,
    radius: 13,
    shadowColor: 'rgba(32, 26, 16, 0.04)',
    shadowBlur: 6,
    shadowOffsetY: 2,
  });

  // Age Header row: left = Roman + Name + Cities, right = Pop & Tech requirements
  const headerY = bandY + 13;
  ctx.font = fontSpec(800, 9.8);
  ctx.fillStyle = '#9a5d0a';
  ctx.textBaseline = 'middle';

  const rightText = app.tr('tech.age_req', {
    pop: fmtCompact(age.reqPop),
    tech: age.reqTechCount,
  });
  const rightW = ctx.measureText(rightText).width;
  const leftMaxW = Math.max(80, innerW - bandPad * 2 - rightW - 8);
  const roman = ROMAN_AGES[plan.ageIdx] ?? String(plan.ageIdx + 1);
  const leftText = `${roman} · ${app.t(age.name)} · ${age.gridLabel}`;

  ctx.textAlign = 'left';
  ctx.fillText(truncateText(ctx, leftText, leftMaxW), bandOriginX + bandPad, headerY);
  ctx.textAlign = 'right';
  ctx.fillText(rightText, bandOriginX + innerW - bandPad, headerY);

  // 3 Tech Node Cards
  const rowY = bandY + 25;
  for (let i = 0; i < plan.nodes.length; i++) {
    const item = plan.nodes[i];
    const nx = bandOriginX + bandPad + i * (nodeW + colGap);
    const ny = rowY;
    const nh = plan.rowH;
    const cx = nx + nodeW * 0.5;

    ctx.save();
    if (!item.done && !item.canBuy && !item.prereqMet) {
      ctx.globalAlpha = 0.62;
    }

    const bg = item.done ? '#f0fdf4' : '#ffffff';
    const borderCol = item.done
      ? '#22c55e'
      : item.canBuy
      ? '#f59e0b'
      : '#dcd4c4';

    drawShadowCard(ctx, nx, ny, nodeW, nh, {
      bg,
      borderColor: borderCol,
      borderWidth: 1.5,
      radius: 10,
      shadowColor: item.canBuy ? 'rgba(245, 158, 11, 0.28)' : 'rgba(24, 32, 47, 0.04)',
      shadowBlur: item.canBuy ? 10 : 4,
      shadowOffsetY: item.canBuy ? 3 : 1,
    });

    let ty = ny + 8;

    // Golden Eureka -40% floating badge
    if (item.hasEureka && !item.done) {
      const badgeTxt = app.tr('tech.eureka_badge');
      ctx.font = fontSpec(900, 7.6);
      const bw = Math.min(nodeW - 10, ctx.measureText(badgeTxt).width + 12);
      drawLinearPill(ctx, cx - bw * 0.5, ty, bw, 14, ['#f59e0b', '#fde047'], {
        radius: 7,
      });
      ctx.fillStyle = '#1c1306';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, badgeTxt, bw - 6), cx, ty + 7.2);
      ty += 17;
    }

    // Monochrome vector icon inside soft warm-beige / mint rounded square
    const iconSize = 26;
    fillRoundRect(
      ctx,
      cx - iconSize * 0.5,
      ty,
      iconSize,
      iconSize,
      7,
      item.done ? '#dcfce7' : '#f5ecda'
    );
    drawVectorIcon(
      ctx,
      ICON_MAP[item.node.icon] ?? 'book',
      cx,
      ty + iconSize * 0.5,
      14.5,
      item.done ? '#15803d' : '#9a5d0a',
      2
    );
    ty += iconSize + 5;

    // Bold Tech Title
    ctx.font = fontSpec(800, 10);
    ctx.fillStyle = UI_COLORS.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const line of item.titleLines) {
      ctx.fillText(line, cx, ty);
      ty += 12;
    }
    ty += 2;

    // Crisp Blue Unlock Subtitle
    ty += drawWrappedText(ctx, app.t(item.node.mapUnlockLabel), cx, ty, nodeTextW, 10.5, {
      align: 'center',
      color: '#2563eb',
      font: fontSpec(700, 8.2),
      maxLines: 2,
    });

    // Warm-amber Eureka Condition Hint (when not researched & not yet Eureka'd)
    if (item.eurekaLines.length > 0) {
      ty += 3;
      ctx.font = fontSpec(600, 7.6);
      ctx.fillStyle = '#b45309';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const line of item.eurekaLines) {
        ctx.fillText(line, cx, ty);
        ty += 9.5;
      }
    }

    // Bottom Status / Emerald Action Button
    const botAreaY = ny + nh - 7;
    const costLabel = item.costLabel;
    if (item.done) {
      const builtTxt = app.tr('tech.built').replace(/^✓\s*/, '');
      ctx.font = fontSpec(900, 8.4);
      const tw = ctx.measureText(builtTxt).width;
      const totalW = 11 + tw;
      const sx = cx - totalW * 0.5;
      drawVectorIcon(ctx, 'check', sx + 4, botAreaY - 6, 9, '#15803d', 2.4);
      ctx.fillStyle = '#15803d';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(builtTxt, sx + 11, botAreaY - 6);
    } else if (item.canBuy) {
      const btnW = nodeW - 8;
      const btnH = 20;
      const btnY = botAreaY - btnH;
      const costFontSize = costLabel.length >= 13 ? 7.6 : 8.3;
      drawGlossyButton(ctx, nx + 4, btnY, btnW, btnH, {
        label: costLabel,
        colors: ['#22c55e', '#15803d'],
        textColor: '#ffffff',
        borderColor: 'rgba(187, 247, 208, 0.85)',
        glowColor: 'rgba(21, 128, 61, 0.35)',
        glowBlur: 8,
        radius: 6,
        fontSize: costFontSize,
        fontWeight: 900,
        vertical: true,
      });
    } else {
      const costFontSize = costLabel.length >= 13 ? 7.6 : 8.2;
      ctx.font = fontSpec(800, costFontSize);
      ctx.fillStyle = item.hasEureka ? '#d97706' : '#64748b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(truncateText(ctx, costLabel, nodeW - 8), cx, botAreaY);
    }

    ctx.restore();
  }
}

/**
 * Pure math-only hit registration for all visible Tech Node cards at `scrollOffset`.
 * Runs in <0.02ms with ZERO Canvas2D draw calls!
 */
export function registerTechDrawerHits(
  app: NativeAppContext,
  layout: TechTreeLayout,
  scrollOffset: number,
  includeSheetBg = true
): void {
  const { vw, sheetTop, sheetH, viewportTop, viewportBottom, padX, bandPad, colGap, nodeW } = layout;

  if (includeSheetBg) {
    app.hits.addHit('tech-sheet-bg', 0, sheetTop, vw, sheetH, () => {
      // sheet background absorber so map underneath is never tapped
    });
  }

  for (let b = 0; b < layout.bands.length; b++) {
    const plan = layout.bands[b];
    const rowY = viewportTop + plan.slotY + plan.connectorH + 25 - scrollOffset;
    const nh = plan.rowH;
    if (rowY + nh < viewportTop || rowY > viewportBottom) continue;

    const hitTop = Math.max(viewportTop, rowY);
    const hitBot = Math.min(viewportBottom, rowY + nh);
    if (hitBot <= hitTop + 4) continue;

    for (let i = 0; i < plan.nodes.length; i++) {
      const item = plan.nodes[i];
      const nx = padX + bandPad + i * (nodeW + colGap);
      const techId = item.node.id;
      const techNode = item.node;
      const costLabel = item.costLabel;

      app.hits.addHit(`tech-node-${techId}`, nx, hitTop, nodeW, hitBot - hitTop, () => {
        if (item.done) {
          app.audio.playClick();
          const targetSt = resolveTechTargetSettlement(techId);
          app.openTab('realm');
          app.triggerSkyPillar(targetSt, '#fde047', app.t(techNode.mapUnlockLabel));
          return;
        }
        if (!item.canBuy) {
          app.audio.playClick();
          app.showToast(
            `${app.t(techNode.name)}: ${costLabel}`,
            'rgba(245, 158, 11, 0.8)',
            1.8
          );
          return;
        }
        const prevAge = app.state.ageIndex;
        if (app.engine.unlockTech(techId)) {
          if (app.state.ageIndex > prevAge) {
            app.audio.playEraUp();
          } else {
            app.audio.playBuild();
          }
          app.openModal({ kind: 'techUnlock', tech: techNode });
          app.saveNow(false);
        }
      });
    }
  }
}

/**
 * Draws the static Tech Drawer header chrome onto `uiSurface` when `TechGpuScroller` handles
 * the 60fps scrollable Age bands underneath:
 * - Rounded top parchment cap (`[sheetTop .. sheetTop + TECH_STICKY_HEADER_H]`) with upward shadow
 * - Sticky 3-Lane Header (`CIVIC & CITIES | SCIENCE | MILITARY`) + warm hairline divider
 * - Leaves `[viewportTop .. sheetBottom]` transparent so `TechGpuScroller` shows cleanly through
 *   while `renderBottomNav`'s raised golden `PACKS` button composites naturally on top!
 * - When `fillBodyBackdrop` is true (e.g. a modal is open and `TechGpuScroller` is hidden), fills
 *   the parchment sheet backdrop cleanly behind the dimmed modal scrim.
 */
export function renderTechDrawerChrome(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  fillBodyBackdrop = false
): TechTreeLayout {
  const layout = computeTechTreeLayout(app, app.viewport.dpr || 2, ctx);
  const { vw, sheetTop, sheetH, viewportTop, viewportH, padX, bandPad, colGap, nodeW } = layout;

  // Register scroll region matching the exact clipped scrollable viewport
  app.scrolls.configure(
    TECH_SCROLL_KEY,
    { x: 0, y: viewportTop, w: vw, h: viewportH },
    layout.totalContentH
  );

  if (fillBodyBackdrop) {
    drawShadowCard(ctx, 0, sheetTop, vw, sheetH, {
      bg: UI_COLORS.sheetBg,
      borderColor: 'rgba(228, 221, 208, 0.85)',
      borderWidth: 1,
      radius: [22, 22, 0, 0],
      shadowColor: 'rgba(8, 16, 28, 0.38)',
      shadowBlur: 24,
      shadowOffsetY: -6,
    });
  } else {
    // Draw rounded top sheet cap with upward shadow ONLY (strictly clipped at `viewportTop` so ZERO
    // downward shadow bleeds over the GPU-scrolled Age bands!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, Math.max(0, sheetTop - 32), vw, TECH_STICKY_HEADER_H + 32);
    ctx.clip();

    drawShadowCard(ctx, 0, sheetTop, vw, TECH_STICKY_HEADER_H + 16, {
      bg: UI_COLORS.sheetBg,
      borderColor: 'rgba(228, 221, 208, 0.85)',
      borderWidth: 1,
      radius: [22, 22, 0, 0],
      shadowColor: 'rgba(8, 16, 28, 0.38)',
      shadowBlur: 24,
      shadowOffsetY: -6,
    });
    ctx.restore();
  }

  // Sticky 3-Lane Header (`CIVIC & CITIES | SCIENCE | MILITARY`)
  ctx.save();
  ctx.font = fontSpec(900, 10);
  ctx.fillStyle = '#6b5a3e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const labelY = sheetTop + TECH_STICKY_HEADER_H * 0.5 + 1;
  for (let i = 0; i < LANES.length; i++) {
    const colCx = padX + bandPad + i * (nodeW + colGap) + nodeW * 0.5;
    const label = app.tr(LANE_KEYS[LANES[i]]).toUpperCase();
    ctx.fillText(truncateText(ctx, label, nodeW + 4), colCx, labelY);
  }

  // Crisp subtle bottom hairline separating sticky header from GPU-scrolled bands
  ctx.fillStyle = 'rgba(213, 203, 184, 0.78)';
  ctx.fillRect(padX, viewportTop - 1, layout.innerW, 1);
  ctx.restore();

  // Subtle top rounded sheet rim highlight
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, sheetTop, vw, TECH_STICKY_HEADER_H);
  ctx.clip();
  strokeRoundRect(
    ctx,
    0.5,
    sheetTop + 0.5,
    vw - 1,
    sheetH,
    [22, 22, 0, 0],
    'rgba(255,255,255,0.55)',
    1
  );
  ctx.restore();

  return layout;
}

/**
 * Standalone Canvas2D Tech Drawer renderer (fallback when `TechGpuScroller` is not mounted).
 */
export function renderTechDrawer(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const layout = computeTechTreeLayout(app, app.viewport.dpr || 2, ctx);
  const { vw, sheetTop, sheetH, viewportTop, viewportBottom, viewportH, padX } = layout;

  // Full parchment sheet + sticky 3-lane header
  renderTechDrawerChrome(ctx, app, true);

  const scrollState = app.scrolls.getScroll(TECH_SCROLL_KEY);

  // Clip scrollable Age bands strictly below sticky header & above bottom nav
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, viewportTop, vw, viewportH);
  ctx.clip();

  for (let i = 0; i < layout.bands.length; i++) {
    const plan = layout.bands[i];
    const slotY = viewportTop + plan.slotY - scrollState.offset;
    if (slotY + plan.slotH >= viewportTop - 30 && slotY <= viewportBottom + 30) {
      drawTechBandAt(ctx, app, layout, plan, padX, slotY);
    }
  }

  app.scrolls.drawScrollbar(ctx, TECH_SCROLL_KEY);
  ctx.restore();

  registerTechDrawerHits(app, layout, scrollState.offset, true);

  // Subtle top rounded sheet rim highlight
  strokeRoundRect(
    ctx,
    0.5,
    sheetTop + 0.5,
    vw - 1,
    sheetH,
    [22, 22, 0, 0],
    'rgba(255,255,255,0.55)',
    1
  );
}
