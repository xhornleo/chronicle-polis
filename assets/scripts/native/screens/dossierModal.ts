import { formatNum, HEROIC_SPIRITS, REGION_NAMES } from '../../core/gameData';
import { buildEnemyGeneralCard, getAgeMultiplier, shardsNeededForLevel } from '../../core/gameEngine';
import { renderAgeCurveCanvas, renderFullRadarCanvas } from '../../core/portraitRenderer';
import { Lang, PersonCard, Rarity } from '../../core/types';
import { isRewardedAdUiEnabled } from '../../core/webAdProvider';
import {
  hasPixelArchetypeImage,
  renderPixelFullBodyCanvas,
} from '../../hd2d/pixelPortraitEngine';
import {
  drawPixelDivider,
  drawPixelOrnamentFrame,
  PixelFrameTheme,
} from '../../hd2d/pixelUiSkin';
import { getAllAssets } from '../nativeAssets';
import { NativeAppContext } from '../nativeTypes';
import {
  drawGlossyButton,
  drawLinearPill,
  drawPixelFrame,
  drawShadowCard,
  fontSpec,
  traceChamferedRect,
  truncateText,
  wrapTextLines,
} from '../uiPrimitives';
import { drawVectorIcon } from '../vectorIcons';

/**
 * Chronicle Polis — 1:1 Pixel-Identical Hero Dossier Modal
 * Matches `web_05_dossier.png` with dynamic exact cumulative `cursorY` layout (ZERO overlaps):
 * - Dark scrim backdrop + warm parchment rounded card (`#FAF5EB`, `borderRadius: 22`)
 * - Fixed non-scrolling top header with tightly-sized rarity pill + right circular `✕` close button
 * - Hero header row: full-body LEGO portrait left + Name, Vocation, wrapped `#LEGO` tags, Trait, & 2×2 white meta cards right
 * - Amber Historical Milestone box, white Biography card, 6-Stat Radar card, Age Peak Curve card
 * - Bottom action cards: Train +Lv (gold gradient), Star Up (violet gradient), & Extend Reign ▶ AD
 */

const CHART_CACHE_MAX = 12;
const radarCache = new Map<string, HTMLCanvasElement>();
const curveCache = new Map<string, HTMLCanvasElement>();

function cacheGet<V>(map: Map<string, V>, key: string): V | undefined {
  const v = map.get(key);
  if (v !== undefined) {
    map.delete(key);
    map.set(key, v);
  }
  return v;
}

function cacheSet<V>(map: Map<string, V>, key: string, val: V): void {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  while (map.size > CHART_CACHE_MAX) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
    else break;
  }
}

function fmtCompact(n: number): string {
  return formatNum(n);
}

export function findCardInApp(app: NativeAppContext, uid: string): PersonCard | null {
  const s = app.state;
  return (
    s.livingRoster.find((c) => c.uid === uid) ??
    s.heroicSpirits.find((c) => c.uid === uid) ??
    s.lastPull?.find((c) => c.uid === uid) ??
    null
  );
}

function getRarityPillStyle(rarity: Rarity): { colors: readonly string[]; text: string } {
  switch (rarity) {
    case 'SS':
      return { colors: ['#f59e0b', '#fde047'], text: '#1c1306' };
    case 'S':
      return { colors: ['#9333ea', '#c084fc'], text: '#ffffff' };
    case 'A':
      return { colors: ['#06b6d4', '#67e8f9'], text: '#082f49' };
    case 'B':
      return { colors: ['#bae6fd', '#93c5fd'], text: '#0369a1' };
    default:
      return { colors: ['#e2ddd2', '#dcd6c8'], text: '#475569' };
  }
}

function getDossierFrameTheme(rarity: Rarity): PixelFrameTheme {
  switch (rarity) {
    case 'SS':
      return 'gold';
    case 'S':
      return 'amethyst';
    case 'A':
      return 'teal';
    default:
      return 'bronze';
  }
}

function getCachedRadarCanvas(card: PersonCard, lang: Lang): HTMLCanvasElement {
  const pk = Object.values(card.peakStats).join(',');
  const cur = Object.values(card.stats).join(',');
  const key = `${card.uid}|${card.rarity}|${pk}|${cur}|${lang}`;
  let c = cacheGet(radarCache, key);
  if (!c) {
    c = renderFullRadarCanvas(card, lang, 512, 372);
    cacheSet(radarCache, key, c);
  }
  return c;
}

function getCachedCurveCanvas(card: PersonCard, lang: Lang): HTMLCanvasElement {
  const key = `${card.uid}|${card.currentAge}|${card.lifespan}|${card.peakStart}|${card.peakEnd}|${card.isAscendedSpirit ? 1 : 0}|${lang}`;
  let c = cacheGet(curveCache, key);
  if (!c) {
    c = renderAgeCurveCanvas(card, 580, 152, lang);
    cacheSet(curveCache, key, c);
  }
  return c;
}

interface PendingScrollHit {
  id: string;
  x: number;
  localY: number;
  w: number;
  h: number;
  onTap: () => void;
}

/**
 * Renders the complete Hero Dossier Modal onto `ctx`, registering scroll & clipped tap hits.
 */
export function renderDossierModal(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  if (!app.dossierCardId) return;
  const card = findCardInApp(app, app.dossierCardId);
  if (!card) {
    app.openDossier(null);
    return;
  }

  const { width: w, height: h } = app.viewport;
  const safe = app.safe;
  const s = app.state;

  const closeDossier = () => {
    app.audio.playClick();
    app.openDossier(null);
  };

  // 1. Dark scrim backdrop
  app.hits.addModalBarrier('dossier-backdrop', w, h, closeDossier);
  ctx.save();
  ctx.fillStyle = 'rgba(8, 10, 18, 0.74)';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // 2. Bottom-Anchored, Top-Rounded (`[22, 22, 0, 0]`) Full-Width Bottom Sheet strictly below TT capsule
  const maxTopY = Math.max(safe.capsuleTop + safe.capsuleHeight + 16, safe.topInset + 56);
  const maxSheetH = Math.max(260, h - maxTopY);
  const cardX = 0;
  const cardW = w;
  const cardH = maxSheetH;
  const cardTop = h - cardH;
  const sheetRadii: [number, number, number, number] = [6, 6, 0, 0];

  drawShadowCard(ctx, cardX, cardTop, cardW, cardH, {
    bg: '#f3ebd8',
    borderColor: '#B8893A',
    borderWidth: 1.5,
    radius: sheetRadii,
    shadowColor: 'rgba(0, 0, 0, 0.55)',
    shadowBlur: 24,
    shadowOffsetY: -6,
  });

  // Absorb taps inside the modal sheet so backdrop scrim above `cardTop` cleanly dismisses
  app.hits.addHit('dossier-card-surface', cardX, cardTop, cardW, cardH, () => {});

  // 3. Carved Dark-Oak & Antique-Gold Dossier Header (NO iOS drag bar!)
  const headerH = 50;
  const pctOfPeak = Math.round(getAgeMultiplier(card) * 100);
  const badgeText = card.isAscendedSpirit
    ? `SS · ${app.tr('card.eternal_spirit')} Lv.${card.level}`
    : `${card.rarity} · Lv.${card.level} · ${card.currentAge}/${card.lifespan}y (${pctOfPeak}%)`;
  const pillStyle = getRarityPillStyle(card.rarity);

  ctx.save();
  traceChamferedRect(ctx, cardX + 1, cardTop + 1, cardW - 2, headerH - 1, [5, 5, 0, 0]);
  ctx.clip();
  const hGrad = ctx.createLinearGradient(cardX, cardTop, cardX, cardTop + headerH);
  hGrad.addColorStop(0, '#2c1f14');
  hGrad.addColorStop(1, '#1a120b');
  ctx.fillStyle = hGrad;
  ctx.fillRect(cardX, cardTop, cardW, headerH);
  ctx.fillStyle = '#D4A24C';
  ctx.fillRect(cardX, cardTop + 1, cardW, 2);

  const headerRowMidY = cardTop + headerH * 0.5 + 1;

  // Compact left rarity crest sized tightly to text
  ctx.font = fontSpec(900, 9.2);
  const maxBadgeW = cardW - 76;
  const badgeTextW = ctx.measureText(badgeText).width;
  const badgeW = Math.min(maxBadgeW, Math.ceil(badgeTextW) + 14);
  const badgeH = 22;
  const badgeX = cardX + 14;
  const badgeY = headerRowMidY - badgeH * 0.5;
  drawLinearPill(ctx, badgeX, badgeY, badgeW, badgeH, pillStyle.colors, {
    radius: 3,
    borderColor: '#FDE68A',
    borderWidth: 1,
  });
  ctx.fillStyle = pillStyle.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, badgeText, badgeW - 8), badgeX + badgeW * 0.5, badgeY + badgeH * 0.52);

  // Crisp square pixel-beveled `✕` close button
  const closeW = 24;
  const closeH = 24;
  const closeX = cardX + cardW - 14 - closeW;
  const closeY = headerRowMidY - closeH * 0.5;
  drawPixelFrame(ctx, closeX, closeY, closeW, closeH, {
    cut: 2,
    bgTop: '#382819',
    bgBottom: '#1c130b',
    borderColor: '#C9983E',
    borderWidth: 1.1,
    offsetShadow: false,
  });
  drawVectorIcon(ctx, 'close', closeX + closeW * 0.5, closeY + closeH * 0.5, 10.5, '#F5DFA4', 2.1);

  // Header bottom engraved gold rule + Octopath pixel filigree jewel
  ctx.fillStyle = '#C9983E';
  ctx.fillRect(cardX, cardTop + headerH - 2, cardW, 1.8);
  drawPixelDivider(
    ctx,
    cardX + 18,
    cardTop + headerH - 1,
    cardW - 36,
    getDossierFrameTheme(card.rarity),
    1.5
  );
  ctx.restore();

  app.hits.addHit('dossier-close', closeX - 6, closeY - 6, closeW + 12, closeH + 12, closeDossier);

  // 4. Scrollable Body Viewport (flush to bottom edge)
  const bodyY = cardTop + headerH;
  const bodyH = Math.max(120, cardH - headerH);
  const scrollKey = 'dossier';
  const scrollState = app.scrolls.getScroll(scrollKey);
  const scrollOffset = scrollState.offset;

  const padX = 14;
  const innerX = cardX + padX;
  const innerW = cardW - padX * 2;
  const pendingHits: PendingScrollHit[] = [];

  ctx.save();
  ctx.beginPath();
  ctx.rect(cardX, bodyY, cardW, bodyH);
  ctx.clip();

  ctx.translate(0, bodyY - scrollOffset);

  let cursorY = 12;

  // ── SECTION A: Hero Header Row (Full-Body Portrait Left + Info & 2×2 Meta Cards Right) ──
  const portW = Math.min(112, Math.round(innerW * 0.34));
  const portH = Math.round(portW * (152 / 112));
  const portX = innerX;
  const portY = cursorY;

  // Portrait drop shadow + stepped-flush clipped Full-Body HD-2D pixel illustration
  ctx.save();
  ctx.shadowColor = 'rgba(24, 20, 12, 0.22)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#e5ded0';
  ctx.beginPath();
  ctx.roundRect(portX, portY, portW, portH, 5);
  ctx.fill();
  ctx.restore();

  const assetImages = app.assets?.images ?? getAllAssets();
  const usePixelFullBody = hasPixelArchetypeImage(card, assetImages);
  const fullBody = usePixelFullBody
    ? renderPixelFullBodyCanvas(card, assetImages, 224, 280)
    : app.getPortraitCanvas(card, 'fullbody');
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(portX, portY, portW, portH, 5);
  ctx.clip();
  const fbW = fullBody.width || 224;
  const fbH = fullBody.height || 280;
  const fbScale = Math.max(portW / fbW, portH / fbH);
  const fdw = fbW * fbScale;
  const fdh = fbH * fbScale;
  ctx.imageSmoothingEnabled = !usePixelFullBody;
  ctx.drawImage(fullBody, portX + (portW - fdw) * 0.5, portY + (portH - fdh) * 0.5, fdw, fdh);
  ctx.restore();

  drawPixelOrnamentFrame(ctx, portX, portY, portW, portH, card.rarity, {
    compact: true,
    pixelSize: 1.5,
    cornerStep: 2,
    innerInset: 3,
    showRivets: true,
    showFiligree: true,
    showInnerLine: true,
  });

  const portraitBottom = portY + portH;

  // Right Column (exact cumulative `ry`)
  const rx = portX + portW + 12;
  const rw = Math.max(100, innerX + innerW - rx);
  let ry = cursorY;

  // Hero Name
  ctx.font = fontSpec(900, 16);
  const nameLines = wrapTextLines(ctx, app.t(card.name), rw, 2);
  ctx.fillStyle = '#18202f';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const line of nameLines) {
    ctx.fillText(line, rx, ry);
    ry += 19;
  }
  ry += 2;

  // Vocation / Title subtitle
  ctx.font = fontSpec(700, 10.8);
  const titleLines = wrapTextLines(ctx, app.t(card.title), rw, 2);
  ctx.fillStyle = '#64748b';
  for (const line of titleLines) {
    ctx.fillText(line, rx, ry);
    ry += 14.5;
  }
  ry += 5;

  // Wrapped `#LEGO` warm-beige tag pills
  if (card.tags && card.tags.length > 0) {
    ctx.font = fontSpec(800, 9);
    const tagH = 18;
    const tagGapX = 5;
    const tagGapY = 5;
    let tx = rx;
    let ty = ry;

    for (const tg of card.tags) {
      const label = `#${app.t(tg)}`;
      const tw = Math.min(rw, Math.ceil(ctx.measureText(label).width) + 12);
      if (tx > rx && tx + tw > rx + rw + 0.5) {
        tx = rx;
        ty += tagH + tagGapY;
      }
      ctx.save();
      ctx.fillStyle = '#f1ece0';
      ctx.strokeStyle = '#dfd3bc';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, tagH, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, label, tw - 8), tx + tw * 0.5, ty + tagH * 0.53);
      ctx.restore();
      tx += tw + tagGapX;
    }
    ry = ty + tagH + 8;
  }

  // Trait Kicker, Title & Description (Unifies C/B/A/S Governance-Only vs SS Eternal Spirit Rule)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const traitKicker =
    card.rarity !== 'SS'
      ? app.tr('card.council_trait_kicker')
      : card.isAscendedSpirit
      ? app.tr('card.spirit_trait_kicker')
      : app.tr('card.ss_trait_kicker');
  ctx.font = fontSpec(800, 8.6);
  ctx.fillStyle = card.rarity === 'SS' ? '#b45309' : '#64748b';
  ctx.fillText(truncateText(ctx, traitKicker, rw), rx, ry);
  ry += 12.5;

  ctx.font = fontSpec(800, 11);
  const traitNameLines = wrapTextLines(ctx, app.t(card.trait.name), rw, 2);
  ctx.fillStyle = '#9a5d0a';
  for (const line of traitNameLines) {
    ctx.fillText(line, rx, ry);
    ry += 14;
  }
  ry += 2;

  ctx.font = fontSpec(500, 10);
  const traitDescLines = wrapTextLines(ctx, app.t(card.trait.desc), rw, 3);
  ctx.fillStyle = '#475569';
  for (const line of traitDescLines) {
    ctx.fillText(line, rx, ry);
    ry += 13.5;
  }
  ry += 8;

  // 2×2 Grid of White Rounded Meta Cards (ERA, LIFESPAN, ORIGIN, PEAK)
  const regionMeta = REGION_NAMES[card.region];
  const metaItems: Array<{ label: string; value: string }> = [
    { label: app.tr('card.era'), value: app.t(card.eraLabel) },
    { label: app.tr('card.lifespan'), value: app.tr('card.lifespan_val', { years: card.lifespan }) },
    { label: app.tr('card.origin'), value: regionMeta ? app.t(regionMeta.label) : card.region },
    {
      label: app.tr('card.peak'),
      value: app.tr('card.peak_range', { start: card.peakStart, end: card.peakEnd }),
    },
  ];

  const metaGap = 6;
  const metaColW = (rw - metaGap) * 0.5;
  const metaPadX = 7;
  const metaPadY = 6;

  for (let row = 0; row < 2; row++) {
    const leftItem = metaItems[row * 2];
    const rightItem = metaItems[row * 2 + 1];

    ctx.font = fontSpec(800, 10.5);
    const leftValLines = wrapTextLines(ctx, leftItem.value, metaColW - metaPadX * 2, 2);
    const rightValLines = wrapTextLines(ctx, rightItem.value, metaColW - metaPadX * 2, 2);
    const maxValLines = Math.max(1, leftValLines.length, rightValLines.length);
    const cellH = Math.max(38, metaPadY * 2 + 12 + maxValLines * 13);

    const cells: Array<{ x: number; item: { label: string; value: string }; valLines: string[] }> = [
      { x: rx, item: leftItem, valLines: leftValLines },
      { x: rx + metaColW + metaGap, item: rightItem, valLines: rightValLines },
    ];

    for (const c of cells) {
      drawShadowCard(ctx, c.x, ry, metaColW, cellH, {
        bg: '#ffffff',
        borderColor: '#e5ded0',
        borderWidth: 1,
        radius: 9,
        shadowColor: 'rgba(24, 32, 47, 0.05)',
        shadowBlur: 6,
        shadowOffsetY: 2,
      });

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = fontSpec(700, 8.5);
      ctx.fillStyle = '#64748b';
      ctx.fillText(truncateText(ctx, c.item.label, metaColW - metaPadX * 2), c.x + metaPadX, ry + metaPadY);

      ctx.font = fontSpec(800, 10.5);
      ctx.fillStyle = '#18202f';
      let vy = ry + metaPadY + 12.5;
      for (const vl of c.valLines) {
        ctx.fillText(vl, c.x + metaPadX, vy);
        vy += 13;
      }
    }

    ry += cellH + metaGap;
  }

  const rightColBottom = ry - metaGap;
  cursorY = Math.max(portraitBottom, rightColBottom) + 14;

  // ── SECTION B: Full-Width Warm Amber `✦ HISTORICAL MILESTONE` Box ──
  if (card.milestone) {
    const msText = app.t(card.milestone);
    const msPadX = 11;
    const msPadY = 9;
    ctx.font = fontSpec(500, 11);
    const msLines = wrapTextLines(ctx, msText, innerW - msPadX * 2);
    const msLineH = 16;
    const msBoxH = msPadY * 2 + 15 + 3 + msLines.length * msLineH;

    ctx.save();
    const msGrad = ctx.createLinearGradient(innerX, cursorY, innerX + innerW, cursorY + msBoxH);
    msGrad.addColorStop(0, '#fffbeb');
    msGrad.addColorStop(0.55, '#fef3c7');
    msGrad.addColorStop(1, '#fde68a');
    ctx.fillStyle = msGrad;
    ctx.beginPath();
    ctx.roundRect(innerX, cursorY, innerW, msBoxH, 11);
    ctx.fill();

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(innerX + 0.6, cursorY + 0.6, innerW - 1.2, msBoxH - 1.2, 10.4);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = fontSpec(900, 9.6);
    ctx.fillStyle = '#b45309';
    ctx.fillText(`✦ ${app.tr('card.milestone')}`, innerX + msPadX, cursorY + msPadY);

    ctx.font = fontSpec(500, 11);
    ctx.fillStyle = '#78350f';
    let my = cursorY + msPadY + 18;
    for (const line of msLines) {
      ctx.fillText(line, innerX + msPadX, my);
      my += msLineH;
    }
    ctx.restore();

    cursorY += msBoxH + 10;
  }

  // ── SECTION C: Full-Width White `BIOGRAPHY` Card ──
  {
    const bioPadX = 11;
    const bioPadY = 10;
    const bioLineH = 16.5;
    ctx.font = fontSpec(500, 11);
    const bioLines = wrapTextLines(ctx, app.t(card.bio), innerW - bioPadX * 2);
    const bioBoxH = bioPadY * 2 + 15 + 4 + bioLines.length * bioLineH;

    drawShadowCard(ctx, innerX, cursorY, innerW, bioBoxH, {
      bg: '#ffffff',
      borderColor: '#e4ddd0',
      borderWidth: 1,
      radius: 13,
      shadowColor: 'rgba(32, 26, 16, 0.06)',
      shadowBlur: 10,
      shadowOffsetY: 3,
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = fontSpec(900, 9.6);
    ctx.fillStyle = '#64748b';
    ctx.fillText(app.tr('card.biography'), innerX + bioPadX, cursorY + bioPadY);

    ctx.font = fontSpec(500, 11);
    ctx.fillStyle = '#334155';
    let by = cursorY + bioPadY + 19;
    for (const line of bioLines) {
      ctx.fillText(line, innerX + bioPadX, by);
      by += bioLineH;
    }

    cursorY += bioBoxH + 10;
  }

  // ── SECTION C2: SS-ONLY Spirit Combat Skill Banner (NEVER shown for C/B/A/S mortal figures!) ──
  if (card.rarity === 'SS' && card.activeSkill) {
    const skPadX = 11;
    const skPadY = 9;
    const skTextW = innerW - skPadX * 2;
    const skName = app.t(card.activeSkill.name);
    const skHeadline = card.isAscendedSpirit
      ? app.tr('card.spirit_skill_active', { skill: skName })
      : app.tr('card.spirit_skill_locked', { skill: skName });
    const skDesc = app.t(card.activeSkill.desc);

    ctx.font = fontSpec(900, 10.6);
    const headLines = wrapTextLines(ctx, skHeadline, skTextW, 2);
    ctx.font = fontSpec(600, 10.2);
    const descLines = wrapTextLines(ctx, skDesc, skTextW, 3);
    const skBoxH = skPadY * 2 + headLines.length * 14.5 + 4 + descLines.length * 14;

    if (card.isAscendedSpirit) {
      drawLinearPill(ctx, innerX, cursorY, innerW, skBoxH, ['#241709', '#151226'], {
        radius: 12,
        borderColor: '#f59e0b',
        borderWidth: 1.5,
        shadowColor: 'rgba(245, 158, 11, 0.24)',
        shadowBlur: 12,
        shadowOffsetY: 3,
      });
    } else {
      drawLinearPill(ctx, innerX, cursorY, innerW, skBoxH, ['#fffbeb', '#fef3c7'], {
        radius: 12,
        borderColor: '#d97706',
        borderWidth: 1.2,
        shadowColor: 'rgba(217, 119, 6, 0.1)',
        shadowBlur: 8,
        shadowOffsetY: 2,
      });
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let sy = cursorY + skPadY;
    ctx.font = fontSpec(900, 10.6);
    ctx.fillStyle = card.isAscendedSpirit ? '#fde047' : '#92400e';
    for (const hl of headLines) {
      ctx.fillText(hl, innerX + skPadX, sy);
      sy += 14.5;
    }
    sy += 4;
    ctx.font = fontSpec(600, 10.2);
    ctx.fillStyle = card.isAscendedSpirit ? '#fef3c7' : '#78350f';
    for (const dl of descLines) {
      ctx.fillText(dl, innerX + skPadX, sy);
      sy += 14;
    }

    cursorY += skBoxH + 10;
  }

  // ── SECTION C3: Interactive Hero Relationship Network (Historical Bonds & Combo Partners!) ──
  const heroBonds = card.templateId ? app.engine.getBondsForHero(card.templateId) : [];
  if (heroBonds.length > 0) {
    const relTitle =
      app.lang === 'zh'
        ? '人物历史关联 · 羁绊共鸣网络'
        : app.lang === 'es'
        ? 'VÍNCULOS HISTÓRICOS Y SINERGIA'
        : 'HISTORICAL RELATIONS & SYNERGY';
    const itemH = 82;
    const relBoxH = 30 + heroBonds.length * itemH + (heroBonds.length - 1) * 8 + 10;

    drawShadowCard(ctx, innerX, cursorY, innerW, relBoxH, {
      bg: '#ffffff',
      borderColor: '#e4ddd0',
      borderWidth: 1,
      radius: 13,
      shadowColor: 'rgba(32, 26, 16, 0.06)',
      shadowBlur: 10,
      shadowOffsetY: 3,
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = fontSpec(900, 9.5);
    ctx.fillStyle = '#b45309';
    ctx.fillText(relTitle, innerX + 11, cursorY + 10);

    let rY = cursorY + 28;
    const ownedSet = new Set(s.everOwnedTemplateIds);

    for (const hb of heroBonds) {
      const b = hb.bond;
      const relColor =
        b.relationType === 'rivalry'
          ? '#dc2626'
          : b.relationType === 'mentorship'
          ? '#0284c7'
          : '#d97706';
      const relLabel =
        b.relationType === 'rivalry'
          ? app.lang === 'zh'
            ? '宿敌交锋'
            : app.lang === 'es'
            ? 'RIVALIDAD'
            : 'RIVALRY'
          : b.relationType === 'mentorship'
          ? app.lang === 'zh'
            ? '跨世师承'
            : app.lang === 'es'
            ? 'LEGADO'
            : 'MENTOR'
          : app.lang === 'zh'
          ? '历史同盟'
          : app.lang === 'es'
          ? 'ALIANZA'
          : 'ALLIANCE';

      drawLinearPill(
        ctx,
        innerX + 9,
        rY,
        innerW - 18,
        itemH,
        hb.active ? ['#fffbeb', '#fef3c7'] : ['#f8fafc', '#f1f5f9'],
        {
          radius: 10,
          borderColor: hb.active ? '#f59e0b' : '#cbd5e1',
          borderWidth: hb.active ? 1.4 : 1,
        }
      );

      // Header: Bond Name + Relation pill + Effect
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = fontSpec(900, 10.6);
      ctx.fillStyle = '#18202f';
      ctx.fillText(truncateText(ctx, `${app.t(b.name)}`, innerW - 140), innerX + 17, rY + 14);

      ctx.font = fontSpec(800, 8.6);
      ctx.fillStyle = relColor;
      ctx.textAlign = 'right';
      ctx.fillText(
        `${relLabel} · ${hb.active ? '✓' : `${hb.ownedMembers.length}/${b.memberIds.length}`}`,
        innerX + innerW - 17,
        rY + 14
      );

      // Interactive Visual Node Chain (Portrait Medallions linked by colored synergy lines!)
      const nodeCount = b.memberIds.length;
      const nodeAreaX = innerX + 20;
      const nodeAreaW = innerW - 40;
      const spacing = nodeCount > 1 ? Math.min(108, (nodeAreaW - 32) / (nodeCount - 1)) : 0;
      const startX = nodeAreaX + (nodeAreaW - spacing * (nodeCount - 1)) * 0.5;
      const nodeCy = rY + 46;

      // Connecting synergy filaments between medallions
      if (nodeCount > 1) {
        ctx.save();
        ctx.strokeStyle = hb.active ? relColor : '#94a3b8';
        ctx.lineWidth = hb.active ? 2.2 : 1.5;
        ctx.setLineDash(hb.active ? [] : [4, 3]);
        ctx.beginPath();
        ctx.moveTo(startX, nodeCy - 4);
        ctx.lineTo(startX + spacing * (nodeCount - 1), nodeCy - 4);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      b.memberIds.forEach((mId, mIdx) => {
        const nx = startX + mIdx * spacing;
        const isSelf = mId === card.templateId;
        const isOwned = ownedSet.has(mId);
        const liveCard =
          s.livingRoster.find((c) => c.templateId === mId) ??
          s.heroicSpirits.find((c) => c.templateId === mId) ??
          null;
        const tpl = HEROIC_SPIRITS.find((h) => h.id === mId);
        const portSource = liveCard ?? buildEnemyGeneralCard(mId);
        const avSize = 28;
        const avX = nx - avSize * 0.5;
        const avY = nodeCy - 4 - avSize * 0.5;

        ctx.save();
        if (!isOwned) ctx.globalAlpha = 0.42;
        ctx.beginPath();
        ctx.arc(nx, nodeCy - 4, avSize * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = isOwned ? '#fef3c7' : '#cbd5e1';
        ctx.fill();
        if (portSource) {
          const hs = app.getPortraitCanvas(portSource, 'headshot');
          ctx.save();
          ctx.beginPath();
          ctx.arc(nx, nodeCy - 4, avSize * 0.5 - 1, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(hs, 0, 0, hs.width, hs.height, avX, avY, avSize, avSize);
          ctx.restore();
        }
        ctx.lineWidth = isSelf ? 2.4 : 1.6;
        ctx.strokeStyle = isSelf ? '#f59e0b' : isOwned ? relColor : '#94a3b8';
        ctx.beginPath();
        ctx.arc(nx, nodeCy - 4, avSize * 0.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Name label under medallion
        ctx.font = fontSpec(isSelf ? 900 : 700, 8.2);
        ctx.fillStyle = isOwned ? '#1e293b' : '#94a3b8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const nm = tpl ? app.t(tpl.name) : mId;
        ctx.fillText(truncateText(ctx, nm, Math.max(52, spacing - 4)), nx, nodeCy + 11);

        // Tap any owned partner medallion to jump directly to their Dossier!
        if (!isSelf && liveCard) {
          pendingHits.push({
            id: `dossier-rel-${b.id}-${mId}`,
            x: avX - 6,
            localY: avY - 4,
            w: avSize + 12,
            h: avSize + 20,
            onTap: () => {
              app.audio.playClick();
              app.openDossier(liveCard.uid);
            },
          });
        }
      });

      // Effect + Combo line at bottom of relation card
      ctx.font = fontSpec(800, 8.6);
      ctx.fillStyle = '#92400e';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const comboPct = b.comboBonusPct ? Math.round(b.comboBonusPct * 100) : 0;
      const comboTag = comboPct
        ? app.lang === 'zh'
          ? ` · 合击大招 +${comboPct}%`
          : app.lang === 'es'
          ? ` · Definitiva +${comboPct}%`
          : ` · Combo Ult +${comboPct}%`
        : '';
      ctx.fillText(
        truncateText(ctx, `✦ ${app.t(b.desc)}${comboTag}`, innerW - 30),
        innerX + innerW * 0.5,
        rY + itemH - 4
      );

      rY += itemH + 8;
    }

    cursorY += relBoxH + 10;
  }

  // ── SECTION D: Full-Width White `6-STAT RADAR` Card ──
  {
    const radarPadY = 10;
    const radarDrawW = Math.min(266, innerW - 14);
    const radarDrawH = Math.round(radarDrawW * (372 / 512));
    const radarBoxH = radarPadY * 2 + 16 + 4 + radarDrawH;

    drawShadowCard(ctx, innerX, cursorY, innerW, radarBoxH, {
      bg: '#ffffff',
      borderColor: '#e4ddd0',
      borderWidth: 1,
      radius: 13,
      shadowColor: 'rgba(32, 26, 16, 0.06)',
      shadowBlur: 10,
      shadowOffsetY: 3,
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = fontSpec(800, 9.5);
    ctx.fillStyle = '#64748b';
    ctx.fillText(
      truncateText(ctx, app.tr('card.radar_legend'), innerW - 16),
      innerX + innerW * 0.5,
      cursorY + radarPadY
    );

    const radarCanvas = getCachedRadarCanvas(card, app.lang);
    ctx.drawImage(
      radarCanvas,
      innerX + (innerW - radarDrawW) * 0.5,
      cursorY + radarPadY + 20,
      radarDrawW,
      radarDrawH
    );

    cursorY += radarBoxH + 10;
  }

  // ── SECTION E: Full-Width White Age Peak Curve Card ──
  {
    const curvePadY = 10;
    const curveDrawW = innerW - 16;
    const curveDrawH = Math.round(curveDrawW * (152 / 580));
    const curveBoxH = curvePadY * 2 + 16 + 4 + curveDrawH;

    drawShadowCard(ctx, innerX, cursorY, innerW, curveBoxH, {
      bg: '#ffffff',
      borderColor: '#e4ddd0',
      borderWidth: 1,
      radius: 13,
      shadowColor: 'rgba(32, 26, 16, 0.06)',
      shadowBlur: 10,
      shadowOffsetY: 3,
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = fontSpec(800, 10);
    ctx.fillStyle = '#9a5d0a';
    ctx.fillText(
      truncateText(ctx, app.t(card.peakNote), innerW - 16),
      innerX + innerW * 0.5,
      cursorY + curvePadY
    );

    const curveCanvas = getCachedCurveCanvas(card, app.lang);
    ctx.drawImage(
      curveCanvas,
      innerX + (innerW - curveDrawW) * 0.5,
      cursorY + curvePadY + 20,
      curveDrawW,
      curveDrawH
    );

    cursorY += curveBoxH + 10;
  }

  // ── SECTION F: Bottom Action Controls (Train +Lv, Star Up, Extend Reign ▶ AD) ──
  if (card.kind !== 'citizen' && !card.isDuplicateShard) {
    const trainCost = app.engine.getTrainCost(card);
    const canTrain = s.gold >= trainCost && card.level < 30;
    const need = shardsNeededForLevel(card.level);
    const canStar = card.shards >= need;

    // 1) Gold Training Row (`Train +Lv` gold gradient button)
    const trainBoxH = 54;
    drawShadowCard(ctx, innerX, cursorY, innerW, trainBoxH, {
      bg: '#f0fdf4',
      borderColor: '#86efac',
      borderWidth: 1.2,
      radius: 12,
      shadowColor: 'rgba(21, 128, 61, 0.06)',
      shadowBlur: 8,
      shadowOffsetY: 2,
    });

    const tBtnW = 94;
    const tBtnH = 34;
    const tBtnX = innerX + innerW - 10 - tBtnW;
    const tBtnY = cursorY + (trainBoxH - tBtnH) * 0.5;
    const tTextMaxW = tBtnX - innerX - 18;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = fontSpec(900, 11);
    ctx.fillStyle = '#15803d';
    ctx.fillText(
      truncateText(
        ctx,
        app.tr('card.train_title', { cur: card.level, next: card.level + 1 }),
        tTextMaxW
      ),
      innerX + 11,
      cursorY + 11
    );
    ctx.font = fontSpec(500, 9.5);
    ctx.fillStyle = '#475569';
    ctx.fillText(
      truncateText(ctx, app.tr('card.train_sub'), tTextMaxW),
      innerX + 11,
      cursorY + 29
    );

    drawGlossyButton(ctx, tBtnX, tBtnY, tBtnW, tBtnH, {
      label: app.tr('card.train_btn', { cost: fmtCompact(trainCost) }),
      colors: ['#f59e0b', '#d97706', '#b45309'],
      textColor: '#ffffff',
      borderColor: '#fef08a',
      glowColor: 'rgba(217, 119, 6, 0.35)',
      glowBlur: 10,
      radius: 9,
      fontSize: 10.5,
      fontWeight: 900,
      vertical: true,
      disabled: !canTrain,
    });

    pendingHits.push({
      id: 'dossier-train',
      x: tBtnX,
      localY: tBtnY,
      w: tBtnW,
      h: tBtnH,
      onTap: () => {
        if (card.level >= 30) {
          app.audio.playClick();
          app.showToast(app.tr('card.train_max'), 'rgba(245, 158, 11, 0.88)', 1.8);
          return;
        }
        if (app.state.gold < trainCost) {
          app.audio.playClick();
          app.showToast(
            app.tr('card.train_need_gold', { cost: fmtCompact(trainCost) }),
            'rgba(239, 68, 68, 0.90)',
            1.8
          );
          return;
        }
        const before = app.engine.getArmyPower();
        if (app.engine.trainCard(card.uid)) {
          app.audio.playTrainUp();
          app.spawnParticles(w * 0.5, h * 0.45, 20, ['#4ade80', '#fef08a', '#fbbf24'], 180);
          app.spawnFloatText(
            w * 0.5,
            h * 0.42,
            app.tr('fx.train_lv_pop', { level: card.level }),
            '#4ade80',
            1.1
          );
          const diff = app.engine.getArmyPower() - before;
          if (diff > 0) {
            app.showPowerSurge(diff, app.tr('fx.power_surge', { delta: fmtCompact(diff) }));
          }
          app.saveNow(false);
          app.markDirty();
        }
      },
    });

    cursorY += trainBoxH + 8;

    // 2) Star Up Row (violet gradient button when shards available)
    const starBoxH = 54;
    drawShadowCard(ctx, innerX, cursorY, innerW, starBoxH, {
      bg: '#ffffff',
      borderColor: canStar ? '#c084fc' : '#e4ddd0',
      borderWidth: canStar ? 1.4 : 1,
      radius: 12,
      shadowColor: canStar ? 'rgba(147, 51, 234, 0.14)' : 'rgba(32, 26, 16, 0.05)',
      shadowBlur: 8,
      shadowOffsetY: 2,
    });

    const sBtnW = 88;
    const sBtnH = 34;
    const sBtnX = innerX + innerW - 10 - sBtnW;
    const sBtnY = cursorY + (starBoxH - sBtnH) * 0.5;
    const sBarW = Math.max(60, sBtnX - innerX - 20);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = fontSpec(800, 10.5);
    ctx.fillStyle = '#18202f';
    ctx.fillText(
      truncateText(ctx, app.tr('card.star_title', { cur: card.shards, need }), sBarW),
      innerX + 11,
      cursorY + 11
    );

    // Shard progress track
    const barY = cursorY + 32;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.beginPath();
    ctx.roundRect(innerX + 11, barY, sBarW, 6, 3);
    ctx.fill();
    const fillW = sBarW * Math.min(1, card.shards / Math.max(1, need));
    if (fillW > 1) {
      drawLinearPill(ctx, innerX + 11, barY, fillW, 6, ['#9333ea', '#f59e0b', '#fde047'], {
        radius: 3,
      });
    }

    drawGlossyButton(ctx, sBtnX, sBtnY, sBtnW, sBtnH, {
      label: app.tr('card.star_btn'),
      colors: ['#9333ea', '#7c3aed', '#6d28d9'],
      textColor: '#ffffff',
      borderColor: '#e9d5ff',
      glowColor: 'rgba(147, 51, 234, 0.45)',
      glowBlur: 12,
      radius: 9,
      fontSize: 10.5,
      fontWeight: 900,
      vertical: true,
      disabled: !canStar,
    });

    pendingHits.push({
      id: 'dossier-star-up',
      x: sBtnX,
      localY: sBtnY,
      w: sBtnW,
      h: sBtnH,
      onTap: () => {
        const curNeed = shardsNeededForLevel(card.level);
        if (card.shards < curNeed) {
          app.audio.playClick();
          app.showToast(
            app.tr('card.star_need_shards', { cur: card.shards, need: curNeed }),
            'rgba(147, 51, 234, 0.88)',
            1.8
          );
          return;
        }
        const before = app.engine.getArmyPower();
        if (app.engine.upgradeCard(card.uid)) {
          app.audio.playTrainUp();
          app.spawnParticles(w * 0.5, h * 0.45, 24, ['#c084fc', '#fde047', '#ffffff'], 200);
          const diff = app.engine.getArmyPower() - before;
          app.showPowerSurge(
            diff > 0 ? diff : 1,
            diff > 0
              ? app.tr('fx.power_surge', { delta: fmtCompact(diff) })
              : app.tr('fx.star_breakthrough')
          );
          app.saveNow(false);
          app.markDirty();
        }
      },
    });

    cursorY += starBoxH + 8;

    // 3) Extend Reign ▶ AD (emerald/dark pill with `▶ AD` badge, living heroes only, optional when ads enabled)
    if (!card.isAscendedSpirit && isRewardedAdUiEnabled()) {
      const extH = 42;
      const canExt = s.adExtendReignLeft > 0;
      ctx.save();
      if (!canExt) ctx.globalAlpha = 0.46;

      drawLinearPill(ctx, innerX, cursorY, innerW, extH, ['#113026', '#14532d'], {
        radius: 11,
        borderColor: 'rgba(74, 222, 128, 0.45)',
        borderWidth: 1.2,
        shadowColor: 'rgba(15, 23, 42, 0.14)',
        shadowBlur: 8,
        shadowOffsetY: 2,
      });

      const adPillW = 48;
      const adPillH = 22;
      const adPillX = innerX + innerW - 10 - adPillW;
      const adPillY = cursorY + (extH - adPillH) * 0.5;
      drawLinearPill(ctx, adPillX, adPillY, adPillW, adPillH, ['#3b82f6', '#2563eb'], {
        radius: 11,
      });

      drawVectorIcon(ctx, 'play', adPillX + 13, adPillY + adPillH * 0.5, 8, '#ffffff');
      ctx.font = fontSpec(800, 9.5);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('AD', adPillX + 20, adPillY + adPillH * 0.52);

      ctx.font = fontSpec(800, 11);
      ctx.fillStyle = '#ecfdf5';
      ctx.textAlign = 'left';
      ctx.fillText(
        truncateText(ctx, app.tr('card.extend_life'), adPillX - innerX - 18),
        innerX + 12,
        cursorY + extH * 0.52
      );
      ctx.restore();

      pendingHits.push({
        id: 'dossier-extend-reign',
        x: innerX,
        localY: cursorY,
        w: innerW,
        h: extH,
        onTap: () => {
          if (app.state.adExtendReignLeft <= 0) {
            app.audio.playClick();
            app.showToast(app.tr('card.extend_limit'), 'rgba(100, 116, 139, 0.90)', 1.8);
            return;
          }
          app.audio.playClick();
          app.triggerRewardedAd(
            'extend_reign',
            () => {
              app.engine.rewardAdExtendReign(card.uid);
            },
            {
              rewardBadges: [app.tr('ad_reward.extend_reign')],
            }
          );
        },
      });

      cursorY += extH + 8;
    }
  }

  cursorY += Math.max(14, safe.bottomInset + 14); // safe-area bottom breathing margin
  ctx.restore(); // end scrollable viewport clip

  // 5. Configure scroll physics & register visible clipped hits inside [bodyY, bodyY + bodyH]
  app.scrolls.configure(scrollKey, { x: cardX, y: bodyY, w: cardW, h: bodyH }, cursorY);
  app.scrolls.drawScrollbar(ctx, scrollKey, 'rgba(24, 32, 47, 0.25)');

  const curOff = app.scrolls.getScroll(scrollKey).offset;
  if (Math.abs(curOff - scrollOffset) > 0.5) {
    app.markDirty();
  }
  for (const ph of pendingHits) {
    const sy = bodyY + ph.localY - curOff;
    const clippedTop = Math.max(bodyY, sy);
    const clippedBot = Math.min(bodyY + bodyH, sy + ph.h);
    if (clippedBot > clippedTop + 4) {
      app.hits.addHit(ph.id, ph.x, clippedTop, ph.w, clippedBot - clippedTop, ph.onTap);
    }
  }
}
