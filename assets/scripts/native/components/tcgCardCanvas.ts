import { STAT_META } from '../../core/gameData';
import { getLifePhase } from '../../core/gameEngine';
import { t, tr } from '../../core/i18n';
import {
  getStablePortraitKey,
  renderHeadshotCanvas,
  renderMiniRadarCanvas,
} from '../../core/portraitRenderer';
import { Lang, PersonCard, Rarity, StatKey } from '../../core/types';
import {
  hasPixelArchetypeImage,
  renderPixelHeadshotCanvas,
  resolvePaperDoll,
} from '../../hd2d/pixelPortraitEngine';
import {
  drawPixelDivider,
  drawPixelOrnamentFrame,
} from '../../hd2d/pixelUiSkin';
import { getAllAssets } from '../nativeAssets';
import { createOffscreenCanvas, OffscreenCanvasHandle } from '../nativeEnv';
import {
  drawDualToneText,
  drawLinearPill,
  fontSpec,
  truncateText,
} from '../uiPrimitives';
import { drawVectorIcon } from '../vectorIcons';

/**
 * Chronicle Polis — 2× Retina Offscreen-Cached Collectible TCG Card Compositor
 * Matches `web_04_pack_reveal.png` & `web_06_council_living.png` 1:1 down to the pixel:
 * - Outer rarity aura glow drawn onto main ctx (`shadowColor` + `shadowBlur`)
 * - Rounded-corner clipping so portraits NEVER show sharp 90° corners
 * - Smooth bottom linear-gradient scrim over portrait (NEVER a hard opaque box)
 * - Mini hexagonal 6-stat radar + 3 dual-tone peak/current stat pills + trait capsule
 * - Face-down metallic violet/gold mystery card back for unrevealed S / SS legends
 */

export interface TcgCardDrawOpts {
  lang?: Lang;
  compact?: boolean;
  showGlow?: boolean;
  alpha?: number;
  scale?: number;
  scaleX?: number;
  /**
   * Optional reserved footer height (in CSS px) inside the card frame below the trait capsule,
   * allowing Council cards to render in-frame Train / Star buttons matching `web_06_council_living.png`.
   */
  extraFooterHeight?: number;
  /** Optional custom portrait canvas provider (e.g. app.getPortraitCanvas) to avoid re-rendering headshots */
  getHeadshot?: (card: PersonCard) => HTMLCanvasElement;
}

interface RarityCardTheme {
  bodyTop: string;
  bodyBot: string;
  border: string;
  isDark: boolean;
  glowColor: string;
  glowBlur: number;
  glowOffsetY: number;
  tagColors: readonly string[];
  tagText: string;
  ageBg: string;
  ageText: string;
  statBg: string;
  statPrimary: string;
  statDim: string;
  statHiBg: string;
  statHiPrimary: string;
  statHiDim: string;
  traitBg: string;
  traitText: string;
  dividerColor: string;
  scrimEnd: string;
  subtitleColor: string;
}

const RARITY_THEMES: Record<Rarity, RarityCardTheme> = {
  C: {
    bodyTop: '#ffffff',
    bodyBot: '#f4efe6',
    border: '#d6cfc2',
    isDark: false,
    glowColor: 'rgba(24, 32, 47, 0.24)',
    glowBlur: 12,
    glowOffsetY: 4,
    tagColors: ['#e2ddd2', '#d7d1c5'],
    tagText: '#475569',
    ageBg: 'rgba(15, 23, 38, 0.13)',
    ageText: '#18202f',
    statBg: 'rgba(148, 163, 184, 0.19)',
    statPrimary: '#18202f',
    statDim: 'rgba(24, 32, 47, 0.50)',
    statHiBg: 'rgba(245, 158, 11, 0.25)',
    statHiPrimary: '#b45309',
    statHiDim: 'rgba(180, 83, 9, 0.56)',
    traitBg: 'rgba(0, 0, 0, 0.08)',
    traitText: '#18202f',
    dividerColor: 'rgba(0, 0, 0, 0.12)',
    scrimEnd: 'rgba(12, 16, 26, 0.86)',
    subtitleColor: '#fde68a',
  },
  B: {
    bodyTop: '#eaf4fe',
    bodyBot: '#d6eafd',
    border: '#60a5fa',
    isDark: false,
    glowColor: 'rgba(56, 189, 248, 0.34)',
    glowBlur: 14,
    glowOffsetY: 4,
    tagColors: ['#bae6fd', '#93c5fd'],
    tagText: '#0369a1',
    ageBg: 'rgba(15, 23, 38, 0.13)',
    ageText: '#18202f',
    statBg: 'rgba(148, 163, 184, 0.19)',
    statPrimary: '#18202f',
    statDim: 'rgba(24, 32, 47, 0.50)',
    statHiBg: 'rgba(245, 158, 11, 0.25)',
    statHiPrimary: '#b45309',
    statHiDim: 'rgba(180, 83, 9, 0.56)',
    traitBg: 'rgba(15, 23, 42, 0.08)',
    traitText: '#18202f',
    dividerColor: 'rgba(15, 23, 42, 0.12)',
    scrimEnd: 'rgba(12, 16, 26, 0.86)',
    subtitleColor: '#fde68a',
  },
  A: {
    bodyTop: '#0f3a4a',
    bodyBot: '#0b2532',
    border: '#22d3ee',
    isDark: true,
    glowColor: 'rgba(34, 211, 238, 0.46)',
    glowBlur: 16,
    glowOffsetY: 4,
    tagColors: ['#06b6d4', '#67e8f9'],
    tagText: '#082f49',
    ageBg: 'rgba(10, 22, 34, 0.74)',
    ageText: '#fde68a',
    statBg: 'rgba(148, 163, 184, 0.18)',
    statPrimary: '#ecfeff',
    statDim: 'rgba(236, 254, 255, 0.52)',
    statHiBg: 'rgba(251, 191, 36, 0.29)',
    statHiPrimary: '#fde047',
    statHiDim: 'rgba(253, 224, 71, 0.56)',
    traitBg: 'rgba(255, 255, 255, 0.11)',
    traitText: '#ecfeff',
    dividerColor: 'rgba(34, 211, 238, 0.22)',
    scrimEnd: 'rgba(8, 22, 32, 0.88)',
    subtitleColor: '#fde68a',
  },
  S: {
    bodyTop: '#2d1458',
    bodyBot: '#180b30',
    border: '#a855f7',
    isDark: true,
    glowColor: 'rgba(168, 85, 247, 0.75)',
    glowBlur: 20,
    glowOffsetY: 4,
    tagColors: ['#9333ea', '#c084fc'],
    tagText: '#ffffff',
    ageBg: 'rgba(18, 8, 34, 0.78)',
    ageText: '#fde68a',
    statBg: 'rgba(148, 163, 184, 0.18)',
    statPrimary: '#faf5ff',
    statDim: 'rgba(250, 245, 255, 0.52)',
    statHiBg: 'rgba(251, 191, 36, 0.30)',
    statHiPrimary: '#fde047',
    statHiDim: 'rgba(253, 224, 71, 0.58)',
    traitBg: 'rgba(255, 255, 255, 0.11)',
    traitText: '#faf5ff',
    dividerColor: 'rgba(192, 132, 252, 0.22)',
    scrimEnd: 'rgba(20, 10, 40, 0.88)',
    subtitleColor: '#fde68a',
  },
  SS: {
    bodyTop: '#3b2808',
    bodyBot: '#171005',
    border: '#f59e0b',
    isDark: true,
    glowColor: 'rgba(245, 158, 11, 0.78)',
    glowBlur: 24,
    glowOffsetY: 4,
    tagColors: ['#f59e0b', '#fde047'],
    tagText: '#1c1306',
    ageBg: 'rgba(18, 12, 6, 0.80)',
    ageText: '#fde68a',
    statBg: 'rgba(148, 163, 184, 0.18)',
    statPrimary: '#fffbeb',
    statDim: 'rgba(255, 251, 235, 0.52)',
    statHiBg: 'rgba(251, 191, 36, 0.31)',
    statHiPrimary: '#fde047',
    statHiDim: 'rgba(253, 224, 71, 0.58)',
    traitBg: 'rgba(255, 255, 255, 0.12)',
    traitText: '#fffbeb',
    dividerColor: 'rgba(251, 191, 36, 0.25)',
    scrimEnd: 'rgba(22, 14, 5, 0.88)',
    subtitleColor: '#fde68a',
  },
};

const STAT_KEYS: readonly StatKey[] = [
  'leadership',
  'might',
  'intellect',
  'craft',
  'commerce',
  'vitality',
];

const CARD_CACHE_MAX = 64;
const HEADSHOT_CACHE_MAX = 64;

const cardSurfaceCache = new Map<string, OffscreenCanvasHandle>();
const localHeadshotCache = new Map<string, HTMLCanvasElement>();

function lruGet<K, V>(map: Map<K, V>, key: K): V | undefined {
  const val = map.get(key);
  if (val !== undefined) {
    map.delete(key);
    map.set(key, val);
  }
  return val;
}

function lruSet<K, V>(map: Map<K, V>, key: K, val: V, maxSize: number): void {
  if (map.has(key)) {
    map.delete(key);
  }
  map.set(key, val);
  while (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
    else break;
  }
}

export function clearTcgCardCache(): void {
  cardSurfaceCache.clear();
  localHeadshotCache.clear();
}

function getOrRenderHeadshot(
  card: PersonCard,
  customGetter?: (c: PersonCard) => HTMLCanvasElement
): { canvas: HTMLCanvasElement; isPixel: boolean } {
  const assets = getAllAssets();
  const isPixel = hasPixelArchetypeImage(card, assets);
  if (customGetter) {
    return { canvas: customGetter(card), isPixel };
  }
  if (isPixel) {
    return {
      canvas: renderPixelHeadshotCanvas(card, assets, 192),
      isPixel: true,
    };
  }
  const key = getStablePortraitKey(card);
  const cached = lruGet(localHeadshotCache, key);
  if (cached) return { canvas: cached, isPixel: false };
  const fresh = renderHeadshotCanvas(card, 240);
  lruSet(localHeadshotCache, key, fresh, HEADSHOT_CACHE_MAX);
  return { canvas: fresh, isPixel: false };
}

function buildCardCacheKey(
  card: PersonCard,
  w: number,
  h: number,
  lang: Lang,
  compact: boolean,
  extraFooterH: number,
  pixelReady: boolean
): string {
  const pk = STAT_KEYS.map((k) => card.peakStats[k]).join(',');
  const cur = STAT_KEYS.map((k) => card.stats[k]).join(',');
  const doll = pixelReady ? resolvePaperDoll(card) : null;
  const dollKey = doll ? `${doll.faceIdx}.${doll.bodyIdx}.${doll.headgear}.${doll.harmonyIdx}` : 'np';
  return [
    card.uid,
    card.rarity,
    card.level,
    card.currentAge,
    card.lifespan,
    card.isAscendedSpirit ? 1 : 0,
    card.isDuplicateShard ? 1 : 0,
    pk,
    cur,
    lang,
    Math.round(w),
    Math.round(h),
    compact ? 1 : 0,
    Math.round(extraFooterH),
    pixelReady ? `px1:${dollKey}` : 'px0',
  ].join('|');
}

function renderCardToOffscreen(
  card: PersonCard,
  w: number,
  h: number,
  lang: Lang,
  compact: boolean,
  extraFooterH: number,
  customHeadshot?: (c: PersonCard) => HTMLCanvasElement
): OffscreenCanvasHandle {
  const dpr = 2;
  const surf = createOffscreenCanvas(Math.max(2, Math.round(w * dpr)), Math.max(2, Math.round(h * dpr)));
  const ctx = surf.ctx;
  const theme = RARITY_THEMES[card.rarity];
  const radius = compact ? 5 : 6;

  ctx.save();
  ctx.scale(dpr, dpr);

  // 1. Strict rounded-corner clip so portrait bay NEVER has sharp 90° corners
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, radius);
  ctx.clip();

  // 2. Full card body gradient
  const bodyGrad = ctx.createLinearGradient(0, 0, w * 0.25, h);
  bodyGrad.addColorStop(0, theme.bodyTop);
  bodyGrad.addColorStop(1, theme.bodyBot);
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, w, h);

  // Compute portrait vs stats bay split (top ~56% portrait, bottom ~44% stats bay)
  const contentH = Math.max(80, h - extraFooterH);
  const stageH = Math.round(contentH * (compact ? 0.565 : 0.555));

  // 3. Portrait Bay: Crisp 14-layer LEGO headshot (`object-fit: cover; object-position: center top`)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, stageH);
  ctx.clip();

  // Subtle B-rarity ice-blue top sheen behind headshot if needed
  if (card.rarity === 'B') {
    const bGrad = ctx.createLinearGradient(0, 0, 0, stageH);
    bGrad.addColorStop(0, '#cbe4fb');
    bGrad.addColorStop(1, '#eaf4fe');
    ctx.fillStyle = bGrad;
    ctx.fillRect(0, 0, w, stageH);
  }

  const headshotResult = getOrRenderHeadshot(card, customHeadshot);
  const headshot = headshotResult.canvas;
  const hsW = headshot.width || 240;
  const hsH = headshot.height || 240;
  const coverScale = Math.max(w / hsW, stageH / hsH);
  const dw = hsW * coverScale;
  const dh = hsH * coverScale;
  const dx = (w - dw) * 0.5;
  const dy = 0; // center top framing matching CSS object-position: center top
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = !headshotResult.isPixel;
  ctx.drawImage(headshot, dx, dy, dw, dh);
  ctx.imageSmoothingEnabled = prevSmooth;

  // 4. Smooth bottom linear-gradient scrim fade over lower edge of portrait
  const scrimTop = Math.round(stageH * 0.52);
  const scrimGrad = ctx.createLinearGradient(0, scrimTop, 0, stageH);
  scrimGrad.addColorStop(0, 'rgba(12, 16, 26, 0)');
  scrimGrad.addColorStop(0.54, 'rgba(12, 16, 26, 0.52)');
  scrimGrad.addColorStop(1, theme.scrimEnd);
  ctx.fillStyle = scrimGrad;
  ctx.fillRect(0, scrimTop, w, stageH - scrimTop);

  // Hero name + warm gold subtitle centered inside scrim
  const nameFontSize = compact ? (w < 108 ? 9.5 : 10.5) : 12;
  const subFontSize = compact ? (w < 108 ? 7.4 : 8.0) : 9.0;
  const padText = 5;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const heroName = t(card.name, lang);
  const heroSub = card.isDuplicateShard ? tr('card.dup_sub', undefined, lang) : t(card.title, lang);

  ctx.font = fontSpec(900, nameFontSize);
  const nameClip = truncateText(ctx, heroName, w - padText * 2);
  const subY = stageH - (compact ? 4 : 5);
  const nameY = subY - (compact ? 10.5 : 12);

  // Crisp shadow under hero name
  ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.fillText(nameClip, w * 0.5, nameY + 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(nameClip, w * 0.5, nameY);

  ctx.font = fontSpec(600, subFontSize);
  const subClip = truncateText(ctx, heroSub, w - padText * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fillText(subClip, w * 0.5, subY + 0.8);
  ctx.fillStyle = theme.subtitleColor;
  ctx.fillText(subClip, w * 0.5, subY);

  // 5. Top overlay badges: left rarity tag + right age/peak pill (inset cleanly inside pixel rail)
  const topPad = compact ? 5.5 : 6.5;
  const pillH = compact ? 14 : 16;
  const pillFontSize = compact ? 7.8 : 8.5;

  const tagText = card.isAscendedSpirit
    ? `SS ${tr('card.spirit', undefined, lang)}`
    : card.isDuplicateShard
    ? `${card.rarity} ${tr('card.shard', undefined, lang)}`
    : `${card.rarity}${card.kind !== 'citizen' ? ` Lv.${card.level}` : ''}`;

  ctx.font = fontSpec(900, pillFontSize);
  const tagW = Math.min(w * 0.56, Math.ceil(ctx.measureText(tagText).width) + 9);
  drawLinearPill(ctx, topPad, topPad, tagW, pillH, theme.tagColors, { radius: 4.5 });
  ctx.fillStyle = theme.tagText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, tagText, tagW - 4), topPad + tagW * 0.5, topPad + pillH * 0.52);

  const phase = getLifePhase(card);
  let ageText: string;
  let ageColors: readonly string[] | null = null;
  let ageFg = theme.ageText;

  if (card.isDuplicateShard) {
    ageText = tr('card.shard_plus', undefined, lang);
    ageColors = ['#38bdf8', '#818cf8'];
    ageFg = '#ffffff';
  } else if (card.isAscendedSpirit) {
    ageText = tr('card.eternal', undefined, lang);
    ageColors = ['#f59e0b', '#fde047'];
    ageFg = '#1c1306';
  } else if (phase === 'peak') {
    ageText = tr('card.peak_age', { age: card.currentAge }, lang);
    ageColors = ['#f59e0b', '#fde047'];
    ageFg = '#1c1306';
  } else {
    ageText = `${card.currentAge}/${card.lifespan}y`;
  }

  ctx.font = fontSpec(800, pillFontSize);
  const ageW = Math.min(w * 0.46, Math.ceil(ctx.measureText(ageText).width) + 9);
  const ageX = w - topPad - ageW;
  if (ageColors) {
    drawLinearPill(ctx, ageX, topPad, ageW, pillH, ageColors, { radius: pillH * 0.5 });
  } else {
    ctx.fillStyle = theme.ageBg;
    ctx.beginPath();
    ctx.roundRect(ageX, topPad, ageW, pillH, pillH * 0.5);
    ctx.fill();
    if (theme.isDark) {
      ctx.strokeStyle =
        card.rarity === 'SS'
          ? 'rgba(253, 224, 71, 0.42)'
          : card.rarity === 'S'
          ? 'rgba(216, 180, 254, 0.36)'
          : 'rgba(103, 232, 249, 0.34)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }
  ctx.fillStyle = ageFg;
  ctx.fillText(truncateText(ctx, ageText, ageW - 4), ageX + ageW * 0.5, topPad + pillH * 0.52);

  ctx.restore(); // end portrait clip

  // Crisp HD-2D pixel filigree divider below portrait stage
  ctx.fillStyle = theme.dividerColor;
  ctx.fillRect(0, stageH, w, 1.2);
  drawPixelDivider(ctx, compact ? 6 : 8, stageH, w - (compact ? 12 : 16), card.rarity, compact ? 1.2 : 1.5);

  // 6. Lower Stats Bay (~44% of card body)
  const footPadX = compact ? 5 : 6;
  const footTop = stageH + (compact ? 4 : 5);
  const footBot = contentH - (compact ? 4 : 5);
  const traitH = compact ? 16 : 19;
  const traitY = footBot - traitH;
  const statsZoneH = Math.max(34, traitY - footTop - (compact ? 3 : 4));

  // Left: Mini 6-stat hexagonal radar (transparent background, crisp axis labels)
  const radarSize = Math.min(
    compact ? 48 : 60,
    Math.round(statsZoneH + 2),
    Math.round(w * 0.44)
  );
  const radarCanvas = renderMiniRadarCanvas(card, Math.max(96, Math.round(radarSize * 2)), lang);
  const radarX = footPadX - 1;
  const radarY = footTop + (statsZoneH - radarSize) * 0.5;
  ctx.drawImage(radarCanvas, radarX, radarY, radarSize, radarSize);

  // Right: 3 stacked stat pills with dual-tone peak + dimmed current text
  const statColX = radarX + radarSize + (compact ? 3 : 4);
  const statColW = Math.max(36, w - footPadX - statColX);
  const rowGap = compact ? 2.5 : 3;
  const rowH = Math.max(10, (statsZoneH - rowGap * 2) / 3);

  const top3 = [...STAT_KEYS]
    .sort((a, b) => card.peakStats[b] - card.peakStats[a])
    .slice(0, 3);

  const primaryFontPx = compact ? (w < 108 ? 7.6 : 8.3) : 9.5;
  const dimFontPx = compact ? (w < 108 ? 6.6 : 7.2) : 8.2;

  for (let i = 0; i < 3; i++) {
    const k = top3[i];
    const pk = card.peakStats[k];
    const cur = card.stats[k];
    const ry = footTop + i * (rowH + rowGap);
    const isTop = i === 0;

    ctx.fillStyle = isTop ? theme.statHiBg : theme.statBg;
    ctx.beginPath();
    ctx.roundRect(statColX, ry, statColW, rowH, 4.5);
    ctx.fill();

    const shortLabel = t(STAT_META[k].short, lang);
    const mainTxt = `${shortLabel} ${pk}`;
    const dimTxt = cur < pk ? `/${cur}` : '';

    drawDualToneText(ctx, statColX + statColW * 0.5, ry + rowH * 0.53, mainTxt, dimTxt, {
      primaryColor: isTop ? theme.statHiPrimary : theme.statPrimary,
      secondaryColor: isTop ? theme.statHiDim : theme.statDim,
      primaryFont: fontSpec(isTop ? 900 : 800, primaryFontPx),
      secondaryFont: fontSpec(700, dimFontPx),
      align: 'center',
      baseline: 'middle',
      gap: 1.5,
    });
  }

  // Bottom full-width rounded trait capsule
  ctx.fillStyle = theme.traitBg;
  ctx.beginPath();
  ctx.roundRect(footPadX, traitY, w - footPadX * 2, traitH, 5.5);
  ctx.fill();

  const traitFontPx = compact ? 7.8 : 9.0;
  ctx.font = fontSpec(700, traitFontPx);
  ctx.fillStyle = theme.traitText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    truncateText(ctx, t(card.trait.name, lang), w - footPadX * 2 - 8),
    w * 0.5,
    traitY + traitH * 0.53
  );

  // Subtle top foil highlight on S / SS cards
  if (card.rarity === 'SS' || card.rarity === 'S') {
    const topRim = ctx.createLinearGradient(0, 0, 0, 20);
    topRim.addColorStop(
      0,
      card.rarity === 'SS' ? 'rgba(254, 240, 138, 0.22)' : 'rgba(233, 213, 255, 0.18)'
    );
    topRim.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = topRim;
    ctx.fillRect(0, 0, w, 20);
  }

  ctx.restore(); // end rounded card clip

  // 7. Octopath HD-2D crisp pixel-beveled 9-slice ornamental frame
  drawPixelOrnamentFrame(ctx, 0, 0, w, h, card.rarity, {
    compact,
    pixelSize: compact ? 1.5 : 2,
    cornerStep: 2,
    innerInset: compact ? 3 : 4,
    showRivets: false,
    showFiligree: true,
    showInnerLine: true,
  });

  ctx.restore();
  return surf;
}

/**
 * Draws an upright collectible TCG Card using 2× Retina LRU offscreen caching
 * with outer rarity aura glow composited directly onto `ctx`.
 */
export function drawTcgCard(
  ctx: CanvasRenderingContext2D,
  card: PersonCard,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: TcgCardDrawOpts = {}
): void {
  if (w <= 4 || h <= 4) return;
  const lang = opts.lang ?? 'en';
  const compact = Boolean(opts.compact);
  const showGlow = opts.showGlow !== false;
  const alpha = opts.alpha ?? 1;
  const scale = opts.scale ?? 1;
  const scaleX = opts.scaleX ?? 1;
  const extraFooterH = opts.extraFooterHeight ?? 0;

  const pixelReady = hasPixelArchetypeImage(card, getAllAssets());
  const key = buildCardCacheKey(card, w, h, lang, compact, extraFooterH, pixelReady);
  let cached = lruGet(cardSurfaceCache, key);
  if (!cached) {
    cached = renderCardToOffscreen(card, w, h, lang, compact, extraFooterH, opts.getHeadshot);
    lruSet(cardSurfaceCache, key, cached, CARD_CACHE_MAX);
  }

  const theme = RARITY_THEMES[card.rarity];
  const radius = compact ? 5 : 6;

  ctx.save();
  if (alpha < 1) ctx.globalAlpha *= Math.max(0, alpha);

  if (scale !== 1 || scaleX !== 1) {
    ctx.translate(x + w * 0.5, y + h * 0.5);
    ctx.scale(scale * scaleX, scale);
    ctx.translate(-(x + w * 0.5), -(y + h * 0.5));
  }

  // Outer rarity aura glow drawn onto main ctx via shadowColor + shadowBlur
  if (showGlow) {
    ctx.save();
    ctx.shadowColor = theme.glowColor;
    ctx.shadowBlur = theme.glowBlur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = theme.glowOffsetY;
    ctx.fillStyle = theme.bodyBot;
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 1, w - 2, h - 2, radius);
    ctx.fill();
    ctx.restore();
  }

  ctx.drawImage(cached.canvas, x, y, w, h);
  ctx.restore();
}

/**
 * Draws the animated face-down Mystery Card Back for brand-new S / SS heroes
 * with pulsing glow aura, ornamental concentric emblem, 4-point sparkles,
 * `✦ NEW SS ✦` / `✦ NEW S ✦` badge, and `TAP TO REVEAL` prompt.
 */
export function drawMysteryCardBack(
  ctx: CanvasRenderingContext2D,
  rarity: Rarity,
  x: number,
  y: number,
  w: number,
  h: number,
  timeSec: number,
  lang: Lang = 'en'
): void {
  if (w <= 4 || h <= 4) return;
  const isSS = rarity === 'SS';
  const radius = 5;
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5.2);
  const scalePulse = 1 + (pulse - 0.5) * 0.03;

  const cx = x + w * 0.5;
  const cy = y + h * 0.5;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scalePulse, scalePulse);
  ctx.translate(-cx, -cy);

  // Pulsing outer rarity aura glow
  ctx.save();
  ctx.shadowColor = isSS
    ? `rgba(251, 191, 36, ${(0.68 + pulse * 0.25).toFixed(2)})`
    : `rgba(168, 85, 247, ${(0.64 + pulse * 0.25).toFixed(2)})`;
  ctx.shadowBlur = (isSS ? 26 : 22) + pulse * 8;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = isSS ? '#281404' : '#1e0f38';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.restore();

  // Clip interior
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();

  // Deep metallic radial + vertical gradient
  const baseGrad = ctx.createLinearGradient(x, y, x, y + h);
  if (isSS) {
    baseGrad.addColorStop(0, '#92400e');
    baseGrad.addColorStop(0.45, '#522806');
    baseGrad.addColorStop(1, '#1c0f03');
  } else {
    baseGrad.addColorStop(0, '#5b21b6');
    baseGrad.addColorStop(0.45, '#31135e');
    baseGrad.addColorStop(1, '#140826');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(x, y, w, h);

  const glowGrad = ctx.createRadialGradient(
    cx,
    y + h * 0.36,
    6,
    cx,
    y + h * 0.42,
    Math.max(w, h) * 0.65
  );
  if (isSS) {
    glowGrad.addColorStop(0, 'rgba(253, 224, 71, 0.52)');
    glowGrad.addColorStop(0.5, 'rgba(217, 119, 6, 0.26)');
    glowGrad.addColorStop(1, 'rgba(40, 20, 4, 0)');
  } else {
    glowGrad.addColorStop(0, 'rgba(216, 180, 254, 0.48)');
    glowGrad.addColorStop(0.5, 'rgba(124, 58, 237, 0.24)');
    glowGrad.addColorStop(1, 'rgba(30, 15, 56, 0)');
  }
  ctx.fillStyle = glowGrad;
  ctx.fillRect(x, y, w, h);

  // Ornamental inner frame + concentric rings + subtle rays
  const motifCol = isSS ? 'rgba(254, 240, 138, 0.24)' : 'rgba(233, 213, 255, 0.22)';
  ctx.strokeStyle = motifCol;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 6, w - 12, h - 12, radius - 4);
  ctx.stroke();

  const emblemY = y + h * 0.44;
  ctx.save();
  ctx.translate(cx, emblemY);
  ctx.rotate(timeSec * 0.35);
  ctx.strokeStyle = isSS ? 'rgba(254, 240, 138, 0.22)' : 'rgba(216, 180, 254, 0.20)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, Math.min(w, h) * 0.31, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(0, 0, Math.min(w, h) * 0.21, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Moving diagonal metallic foil sheen
  const sheenCycle = ((timeSec * 0.65) % 2.4) - 0.6;
  const sx = x + sheenCycle * w * 1.4;
  const sheenGrad = ctx.createLinearGradient(sx - 24, y, sx + 24, y + h);
  sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  sheenGrad.addColorStop(0.5, isSS ? 'rgba(254, 249, 195, 0.22)' : 'rgba(243, 232, 255, 0.18)');
  sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(x, y, w, h);

  // 4-point sparkles
  const sparkCol = isSS ? '#fef08a' : '#e9d5ff';
  const s1 = 9 + pulse * 3;
  const s2 = 7 + (1 - pulse) * 3;
  drawVectorIcon(ctx, 'sparkle', x + w * 0.2, y + h * 0.24, s1, sparkCol);
  drawVectorIcon(ctx, 'sparkle', x + w * 0.82, y + h * 0.30, s2, sparkCol);
  drawVectorIcon(ctx, 'sparkle', x + w * 0.22, y + h * 0.66, s2 * 0.85, sparkCol);

  // Top rarity badge: `✦ NEW SS ✦` / `✦ NEW S ✦`
  const badgeText = isSS ? '✦ NEW SS ✦' : '✦ NEW S ✦';
  ctx.font = fontSpec(900, 8.8);
  const badgeW = Math.min(w - 16, ctx.measureText(badgeText).width + 14);
  const badgeH = 18;
  const badgeX = cx - badgeW * 0.5;
  const badgeY = y + Math.max(12, h * 0.11);
  drawLinearPill(
    ctx,
    badgeX,
    badgeY,
    badgeW,
    badgeH,
    isSS ? ['#f59e0b', '#fde047'] : ['#7c3aed', '#c084fc'],
    { radius: 9 }
  );
  ctx.fillStyle = isSS ? '#1c1306' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, cx, badgeY + badgeH * 0.52);

  // Center luminous star emblem
  drawVectorIcon(ctx, 'star', cx, emblemY, 28, isSS ? '#fef08a' : '#e9d5ff', 1.8);

  // Tap-to-reveal headline + Age 0 subtitle
  const tapText = isSS ? tr('pack.new_ss_tap', undefined, lang) : tr('pack.new_s_tap', undefined, lang);
  ctx.font = fontSpec(900, 10.2);
  ctx.fillStyle = isSS ? '#fef9c3' : '#f3e8ff';
  ctx.fillText(truncateText(ctx, tapText, w - 14), cx, y + h * 0.72);

  const subText = tr('pack.born_age0', undefined, lang);
  ctx.font = fontSpec(700, 8.2);
  ctx.fillStyle = isSS ? 'rgba(254, 243, 199, 0.82)' : 'rgba(233, 213, 255, 0.82)';
  ctx.fillText(truncateText(ctx, subText, w - 14), cx, y + h * 0.84);

  ctx.restore(); // end interior clip

  // Outer Octopath HD-2D metallic pixel-beveled ornamental frame
  drawPixelOrnamentFrame(ctx, x, y, w, h, isSS ? 'SS' : 'S', {
    compact: true,
    pixelSize: 1.8,
    cornerStep: 2,
    innerInset: 4,
    showRivets: true,
    showFiligree: true,
    showInnerLine: true,
  });

  ctx.restore();
}
