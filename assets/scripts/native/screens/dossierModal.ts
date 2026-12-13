import { formatNum, HEROIC_SPIRITS, REGION_NAMES, STAT_META } from '../../core/gameData';
import {
  buildEnemyGeneralCard,
  getAgeMultiplier,
  getSpiritCombatProfile,
  getSpiritIndividualBlessingPct,
  shardsNeededForLevel,
} from '../../core/gameEngine';
import { renderAgeCurveCanvas, renderFullRadarCanvas } from '../../core/portraitRenderer';
import { Lang, PersonCard, Rarity } from '../../core/types';
import { isRewardedAdUiEnabled } from '../../core/webAdProvider';
import { hasPixelArchetypeImage, renderPixelFullBodyCanvas } from '../../hd2d/pixelPortraitEngine';
import { drawPixelDivider, drawPixelOrnamentFrame, PixelFrameTheme } from '../../hd2d/pixelUiSkin';
import { getAllAssets } from '../nativeAssets';
import { NativeAppContext } from '../nativeTypes';
import {
  drawGlossyButton,
  drawLinearPill,
  drawPixelFrame,
  drawShadowCard,
  fillRoundRect,
  fontSpec,
  strokeRoundRect,
  traceChamferedRect,
  truncateText,
  wrapTextLines,
} from '../uiPrimitives';
import { drawVectorIcon } from '../vectorIcons';

const CHART_CACHE_MAX = 12;
const radarCache = new Map<string, HTMLCanvasElement>();
const curveCache = new Map<string, HTMLCanvasElement>();
const HERO_BY_ID = new Map(HEROIC_SPIRITS.map((h) => [h.id, h]));
const ENEMY_PORTRAIT_CACHE = new Map<string, PersonCard | null>();

const RARITY_PILL: Record<Rarity, { colors: readonly string[]; text: string; theme: PixelFrameTheme }> = {
  SS: { colors: ['#f59e0b', '#fde047'], text: '#1c1306', theme: 'gold' },
  S: { colors: ['#9333ea', '#c084fc'], text: '#ffffff', theme: 'amethyst' },
  A: { colors: ['#06b6d4', '#67e8f9'], text: '#082f49', theme: 'teal' },
  B: { colors: ['#bae6fd', '#93c5fd'], text: '#0369a1', theme: 'bronze' },
  C: { colors: ['#e2ddd2', '#dcd6c8'], text: '#475569', theme: 'bronze' },
};
const REL_STYLE = {
  rivalry: { color: '#dc2626', zh: '宿敌交锋', es: 'RIVALIDAD', en: 'RIVALRY' },
  mentorship: { color: '#0284c7', zh: '跨世师承', es: 'LEGADO', en: 'MENTOR' },
  alliance: { color: '#d97706', zh: '历史同盟', es: 'ALIANZA', en: 'ALLIANCE' },
} as const;

function lruGet<V>(map: Map<string, V>, key: string, build: () => V): V {
  const hit = map.get(key);
  if (hit !== undefined) {
    map.delete(key);
    map.set(key, hit);
    return hit;
  }
  const val = build();
  map.set(key, val);
  if (map.size > CHART_CACHE_MAX) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  return val;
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

function getCachedRadarCanvas(card: PersonCard, lang: Lang): HTMLCanvasElement {
  const key = `${card.uid}|${card.rarity}|${Object.values(card.peakStats).join(',')}|${Object.values(card.stats).join(',')}|${lang}`;
  return lruGet(radarCache, key, () => renderFullRadarCanvas(card, lang, 512, 372));
}

function getCachedCurveCanvas(card: PersonCard, lang: Lang): HTMLCanvasElement {
  const key = `${card.uid}|${card.currentAge}|${card.lifespan}|${card.peakStart}|${card.peakEnd}|${card.isAscendedSpirit ? 1 : 0}|${lang}`;
  return lruGet(curveCache, key, () => renderAgeCurveCanvas(card, 580, 152, lang));
}

function getPortraitFallback(id: string): PersonCard | null {
  if (!ENEMY_PORTRAIT_CACHE.has(id)) ENEMY_PORTRAIT_CACHE.set(id, buildEnemyGeneralCard(id));
  return ENEMY_PORTRAIT_CACHE.get(id) ?? null;
}

function txt(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  weight: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'left',
  baseline: CanvasTextBaseline = 'top',
  maxW?: number
): void {
  ctx.font = fontSpec(weight, size);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(maxW !== undefined ? truncateText(ctx, text, maxW) : text, x, y);
}

function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  y: number,
  lineH: number,
  weight: number,
  size: number,
  color: string
): number {
  ctx.font = fontSpec(weight, size);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const ln of lines) {
    ctx.fillText(ln, x, y);
    y += lineH;
  }
  return y;
}

const WHITE_CARD = { bg: '#ffffff', borderColor: '#e4ddd0', borderWidth: 1, radius: 13, shadowColor: 'rgba(32, 26, 16, 0.06)', shadowBlur: 8, shadowOffsetY: 3 } as const;

interface PendingScrollHit { id: string; x: number; localY: number; w: number; h: number; onTap: () => void; }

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
  const closeDossier = () => { app.audio.playClick(); app.openDossier(null); };

  app.hits.addModalBarrier('dossier-backdrop', w, h, closeDossier);
  ctx.fillStyle = 'rgba(8, 10, 18, 0.74)';
  ctx.fillRect(0, 0, w, h);

  const maxTopY = Math.max(safe.capsuleTop + safe.capsuleHeight + 16, safe.topInset + 56);
  const cardH = Math.max(260, h - maxTopY);
  const cardTop = h - cardH;
  drawShadowCard(ctx, 0, cardTop, w, cardH, {
    bg: '#f3ebd8',
    borderColor: '#B8893A',
    borderWidth: 1.5,
    radius: [6, 6, 0, 0],
    shadowColor: 'rgba(0, 0, 0, 0.55)',
    shadowBlur: 18,
    shadowOffsetY: -6,
  });
  app.hits.addHit('dossier-card-surface', 0, cardTop, w, cardH, () => {});

  // Header
  const headerH = 50;
  const pctOfPeak = Math.round(getAgeMultiplier(card) * 100);
  const badgeText = card.isAscendedSpirit
    ? `SS · ${app.tr('card.eternal_spirit')} Lv.${card.level}`
    : `${card.rarity} · Lv.${card.level} · ${card.currentAge}/${card.lifespan}y (${pctOfPeak}%)`;
  const rMeta = RARITY_PILL[card.rarity];

  ctx.save();
  traceChamferedRect(ctx, 1, cardTop + 1, w - 2, headerH - 1, [5, 5, 0, 0]);
  ctx.clip();
  const hGrad = ctx.createLinearGradient(0, cardTop, 0, cardTop + headerH);
  hGrad.addColorStop(0, '#2c1f14');
  hGrad.addColorStop(1, '#1a120b');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, cardTop, w, headerH);
  ctx.fillStyle = '#D4A24C';
  ctx.fillRect(0, cardTop + 1, w, 2);

  const midY = cardTop + headerH * 0.5 + 1;
  ctx.font = fontSpec(900, 9.2);
  const badgeW = Math.min(w - 76, Math.ceil(ctx.measureText(badgeText).width) + 14);
  drawLinearPill(ctx, 14, midY - 11, badgeW, 22, rMeta.colors, { radius: 3, borderColor: '#FDE68A', borderWidth: 1 });
  txt(ctx, badgeText, 14 + badgeW * 0.5, midY + 0.4, 900, 9.2, rMeta.text, 'center', 'middle', badgeW - 8);

  const closeX = w - 38;
  const closeY = midY - 12;
  drawPixelFrame(ctx, closeX, closeY, 24, 24, { cut: 2, bgTop: '#382819', bgBottom: '#1c130b', borderColor: '#C9983E', borderWidth: 1.1, offsetShadow: false });
  drawVectorIcon(ctx, 'close', closeX + 12, closeY + 12, 10.5, '#F5DFA4', 2.1);

  ctx.fillStyle = '#C9983E';
  ctx.fillRect(0, cardTop + headerH - 2, w, 1.8);
  drawPixelDivider(ctx, 18, cardTop + headerH - 1, w - 36, rMeta.theme, 1.5);
  ctx.restore();
  app.hits.addHit('dossier-close', closeX - 6, closeY - 6, 36, 36, closeDossier);

  // Scrollable Body
  const bodyY = cardTop + headerH;
  const bodyH = Math.max(120, cardH - headerH);
  const scrollKey = 'dossier';
  const scrollOffset = app.scrolls.getScroll(scrollKey).offset;
  const innerX = 14;
  const innerW = w - 28;
  const pendingHits: PendingScrollHit[] = [];

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, bodyY, w, bodyH);
  ctx.clip();
  ctx.translate(0, bodyY - scrollOffset);

  let cursorY = 12;

  // Section A: Full-Body Portrait + Info + 2×2 Meta Cards
  const portW = Math.min(112, Math.round(innerW * 0.34));
  const portH = Math.round(portW * (152 / 112));
  const assetImages = app.assets?.images ?? getAllAssets();
  const usePixel = hasPixelArchetypeImage(card, assetImages);
  const fullBody = usePixel ? renderPixelFullBodyCanvas(card, assetImages, 224, 280) : app.getPortraitCanvas(card, 'fullbody');

  ctx.fillStyle = 'rgba(24, 20, 12, 0.18)';
  ctx.beginPath();
  ctx.roundRect(innerX, cursorY + 4, portW, portH, 5);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(innerX, cursorY, portW, portH, 5);
  ctx.clip();
  const fbW = fullBody.width || 224;
  const fbH = fullBody.height || 280;
  const fbScale = Math.max(portW / fbW, portH / fbH);
  ctx.imageSmoothingEnabled = !usePixel;
  ctx.drawImage(fullBody, innerX + (portW - fbW * fbScale) * 0.5, cursorY + (portH - fbH * fbScale) * 0.5, fbW * fbScale, fbH * fbScale);
  ctx.restore();
  drawPixelOrnamentFrame(ctx, innerX, cursorY, portW, portH, card.rarity, {
    compact: true,
    pixelSize: 1.5,
    cornerStep: 2,
    innerInset: 3,
    showRivets: true,
    showFiligree: true,
    showInnerLine: true,
  });

  const rx = innerX + portW + 12;
  const rw = Math.max(100, innerX + innerW - rx);
  let ry = cursorY;

  ctx.font = fontSpec(900, 16);
  ry = drawLines(ctx, wrapTextLines(ctx, app.t(card.name), rw, 2), rx, ry, 19, 900, 16, '#18202f') + 2;
  ctx.font = fontSpec(700, 10.8);
  ry = drawLines(ctx, wrapTextLines(ctx, app.t(card.title), rw, 2), rx, ry, 14.5, 700, 10.8, '#64748b') + 5;

  if (card.tags?.length) {
    ctx.font = fontSpec(800, 9);
    let tx = rx;
    let ty = ry;
    for (const tg of card.tags) {
      const label = `#${app.t(tg)}`;
      const tw = Math.min(rw, Math.ceil(ctx.measureText(label).width) + 12);
      if (tx > rx && tx + tw > rx + rw + 0.5) { tx = rx; ty += 23; }
      ctx.fillStyle = '#f1ece0';
      ctx.strokeStyle = '#dfd3bc';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, 18, 9);
      ctx.fill();
      ctx.stroke();
      txt(ctx, label, tx + tw * 0.5, ty + 9.5, 800, 9, '#78350f', 'center', 'middle', tw - 8);
      tx += tw + 5;
    }
    ry = ty + 26;
  }

  const traitKicker = app.tr(
    card.rarity !== 'SS' ? 'card.council_trait_kicker' : card.isAscendedSpirit ? 'card.spirit_trait_kicker' : 'card.ss_trait_kicker'
  );
  txt(ctx, traitKicker, rx, ry, 800, 8.6, card.rarity === 'SS' ? '#b45309' : '#64748b', 'left', 'top', rw);
  ry += 12.5;
  ctx.font = fontSpec(800, 11);
  ry = drawLines(ctx, wrapTextLines(ctx, app.t(card.trait.name), rw, 2), rx, ry, 14, 800, 11, '#9a5d0a') + 2;
  ctx.font = fontSpec(500, 10);
  ry = drawLines(ctx, wrapTextLines(ctx, app.t(card.trait.desc), rw, 3), rx, ry, 13.5, 500, 10, '#475569') + 2;
  if (card.isAscendedSpirit && card.rarity === 'SS') {
    const liveBlessing = app.tr('card.spirit_blessing_active', {
      lv: card.level,
      eff: app.tr(`trait.eff_${card.trait.effectType}`),
      pct: getSpiritIndividualBlessingPct(card),
    });
    ctx.font = fontSpec(800, 9.4);
    ry = drawLines(ctx, wrapTextLines(ctx, liveBlessing, rw, 2), rx, ry, 13, 800, 9.4, '#15803d') + 6;
  } else {
    ry += 6;
  }

  // 2×2 Meta Cards
  const regionMeta = REGION_NAMES[card.region];
  const metaItems = [
    { label: app.tr('card.era'), value: app.t(card.eraLabel) },
    { label: app.tr('card.lifespan'), value: app.tr('card.lifespan_val', { years: card.lifespan }) },
    { label: app.tr('card.origin'), value: regionMeta ? app.t(regionMeta.label) : card.region },
    { label: app.tr('card.peak'), value: app.tr('card.peak_range', { start: card.peakStart, end: card.peakEnd }) },
  ];
  const metaColW = (rw - 6) * 0.5;
  for (let row = 0; row < 2; row++) {
    ctx.font = fontSpec(800, 10.5);
    const lLines = wrapTextLines(ctx, metaItems[row * 2].value, metaColW - 14, 2);
    const rLines = wrapTextLines(ctx, metaItems[row * 2 + 1].value, metaColW - 14, 2);
    const cellH = Math.max(38, 24 + Math.max(1, lLines.length, rLines.length) * 13);
    [
      { x: rx, item: metaItems[row * 2], lines: lLines },
      { x: rx + metaColW + 6, item: metaItems[row * 2 + 1], lines: rLines },
    ].forEach((c) => {
      drawShadowCard(ctx, c.x, ry, metaColW, cellH, {
        bg: '#ffffff',
        borderColor: '#e5ded0',
        borderWidth: 1,
        radius: 9,
        shadowColor: 'rgba(24, 32, 47, 0.05)',
        shadowBlur: 5,
        shadowOffsetY: 2,
      });
      txt(ctx, c.item.label, c.x + 7, ry + 6, 700, 8.5, '#64748b', 'left', 'top', metaColW - 14);
      drawLines(ctx, c.lines, c.x + 7, ry + 18.5, 13, 800, 10.5, '#18202f');
    });
    ry += cellH + 6;
  }
  cursorY = Math.max(cursorY + portH, ry - 6) + 14;

  // Section B: SS-Only Spirit Combat Doctrine & Skill Banner (Promoted above fold with 6-Stat scaling & quick Deploy)
  const spiritProfile = card.rarity === 'SS' ? getSpiritCombatProfile(card) : null;
  if (spiritProfile) {
    const isAsc = Boolean(card.isAscendedSpirit);
    const canDeployHere = isAsc && card.kind !== 'citizen' && !card.isDuplicateShard;
    const isDeployed = canDeployHere && app.engine.getActiveBattleSpirit()?.uid === card.uid;
    const dBtnW = 86;
    const headMaxW = innerW - 22 - (canDeployHere ? dBtnW + 10 : 0);
    const skHeadline = app.tr(isAsc ? 'card.spirit_skill_active' : 'card.spirit_skill_locked', { skill: app.t(spiritProfile.def.skillName) });
    ctx.font = fontSpec(900, 10.6);
    const hLines = wrapTextLines(ctx, skHeadline, headMaxW, 2);
    ctx.font = fontSpec(600, 10.0);
    const descMaxW = canDeployHere && hLines.length === 1 ? headMaxW : innerW - 22;
    const dLines = wrapTextLines(ctx, app.t(spiritProfile.def.mechanicDesc), descMaxW, 3);
    const combo = isAsc ? app.engine.getBattleComboSynergy(card) : null;

    const pills: { label: string; bg: string; border: string; fg: string }[] = [
      {
        label: app.t(spiritProfile.def.badge),
        bg: isAsc ? `${spiritProfile.def.accent}44` : `${spiritProfile.def.accent}1f`,
        border: `${spiritProfile.def.accent}cc`,
        fg: isAsc ? '#ffffff' : spiritProfile.def.accent,
      },
      {
        label: app.tr('war.spirit_stat_scale', {
          stat: app.t(STAT_META[spiritProfile.statKey].short),
          val: spiritProfile.statValue,
          dmg: spiritProfile.dmgPct,
        }),
        bg: isAsc ? 'rgba(239, 68, 68, 0.24)' : 'rgba(220, 38, 38, 0.12)',
        border: isAsc ? 'rgba(252, 165, 165, 0.5)' : 'rgba(220, 38, 38, 0.3)',
        fg: isAsc ? '#fecaca' : '#991b1b',
      },
      {
        label: app.tr('war.spirit_heal_pill', { pct: spiritProfile.healPct }),
        bg: isAsc ? 'rgba(34, 197, 94, 0.22)' : 'rgba(22, 163, 74, 0.12)',
        border: isAsc ? 'rgba(134, 239, 172, 0.5)' : 'rgba(22, 163, 74, 0.3)',
        fg: isAsc ? '#bbf7d0' : '#166534',
      },
      {
        label: app.tr('war.spirit_counter_pill'),
        bg: isAsc ? 'rgba(245, 158, 11, 0.24)' : 'rgba(217, 119, 6, 0.14)',
        border: isAsc ? 'rgba(253, 224, 71, 0.5)' : 'rgba(217, 119, 6, 0.34)',
        fg: isAsc ? '#fde68a' : '#92400e',
      },
    ];
    if (combo) {
      pills.push({
        label: app.tr('war.spirit_combo_tag', { pct: Math.round(combo.bonusPct * 100), partner: app.t(combo.partner.name) }),
        bg: 'rgba(168, 85, 247, 0.28)',
        border: 'rgba(216, 180, 254, 0.6)',
        fg: '#f3e8ff',
      });
    }

    ctx.font = fontSpec(800, 8.6);
    let pillRows = 1;
    let pCurX = 0;
    const pMaxW = innerW - 22;
    const pillLayouts = pills.map((p) => {
      const pw = Math.min(pMaxW, Math.ceil(ctx.measureText(p.label).width) + 12);
      if (pCurX > 0 && pCurX + pw > pMaxW + 0.5) {
        pCurX = 0;
        pillRows += 1;
      }
      const out = { ...p, x: pCurX, row: pillRows - 1, w: pw };
      pCurX += pw + 5;
      return out;
    });

    const descStartRelY = 9 + hLines.length * 14.5 + 4;
    const pillsStartRelY = Math.max(canDeployHere ? 40 : 0, descStartRelY + dLines.length * 14) + 6;
    const boxH = pillsStartRelY + pillRows * 22 + 6;

    drawLinearPill(ctx, innerX, cursorY, innerW, boxH, isAsc ? ['#241709', '#151226'] : ['#fffbeb', '#fef3c7'], {
      radius: 12,
      borderColor: isAsc ? '#f59e0b' : '#d97706',
      borderWidth: isAsc ? 1.5 : 1.2,
    });
    drawLines(ctx, hLines, innerX + 11, cursorY + 9, 14.5, 900, 10.6, isAsc ? '#fde047' : '#92400e');

    if (canDeployHere) {
      const dBtnX = innerX + innerW - dBtnW - 9;
      const dBtnY = cursorY + 8;
      if (isDeployed) {
        fillRoundRect(ctx, dBtnX, dBtnY, dBtnW, 28, 8, '#dcfce7');
        strokeRoundRect(ctx, dBtnX, dBtnY, dBtnW, 28, 8, '#22c55e', 1.2);
        txt(ctx, app.tr('war.spirit_deployed'), dBtnX + dBtnW * 0.5, dBtnY + 14.5, 900, 9.2, '#15803d', 'center', 'middle', dBtnW - 6);
      } else {
        drawGlossyButton(ctx, dBtnX, dBtnY, dBtnW, 28, {
          label: app.tr('war.spirit_deploy_btn'),
          colors: ['#f59e0b', '#d97706', '#b45309'],
          textColor: '#ffffff',
          borderColor: '#fef08a',
          glowColor: 'rgba(217, 119, 6, 0.35)',
          glowBlur: 8,
          radius: 8,
          fontSize: 9.4,
          fontWeight: 900,
          vertical: true,
        });
        pendingHits.push({
          id: 'dossier-deploy-spirit',
          x: dBtnX - 2,
          localY: dBtnY - 2,
          w: dBtnW + 4,
          h: 32,
          onTap: () => {
            if (!app.engine.setActiveBattleSpirit(card.uid)) return;
            app.audio.playWarHorn();
            app.spawnParticles(w * 0.5, h * 0.45, 22, ['#fde047', '#f59e0b', '#ffffff'], 160);
            app.saveNow(false);
            app.markDirty();
          },
        });
      }
    }

    drawLines(ctx, dLines, innerX + 11, cursorY + descStartRelY, 14, 600, 10.0, isAsc ? '#fef3c7' : '#78350f');
    for (const pl of pillLayouts) {
      const px = innerX + 11 + pl.x;
      const py = cursorY + pillsStartRelY + pl.row * 22;
      fillRoundRect(ctx, px, py, pl.w, 18, 9, pl.bg);
      strokeRoundRect(ctx, px, py, pl.w, 18, 9, pl.border, 0.9);
      txt(ctx, pl.label, px + pl.w * 0.5, py + 9.4, 800, 8.6, pl.fg, 'center', 'middle', pl.w - 8);
    }
    cursorY += boxH + 10;
  }

  // Section C: 6-Stat Radar & Age Peak Curve (Promoted right below Combat Skill)
  const chartCards = [
    { title: app.tr('card.radar_legend'), titleSize: 9.5, titleCol: '#64748b', drawW: Math.min(266, innerW - 14), ratio: 372 / 512, canvas: getCachedRadarCanvas(card, app.lang) },
    { title: app.t(card.peakNote), titleSize: 10, titleCol: '#9a5d0a', drawW: innerW - 16, ratio: 152 / 580, canvas: getCachedCurveCanvas(card, app.lang) },
  ];
  for (const cc of chartCards) {
    const drawH = Math.round(cc.drawW * cc.ratio);
    const boxH = 40 + drawH;
    drawShadowCard(ctx, innerX, cursorY, innerW, boxH, WHITE_CARD);
    txt(ctx, cc.title, innerX + innerW * 0.5, cursorY + 10, 800, cc.titleSize, cc.titleCol, 'center', 'top', innerW - 16);
    ctx.drawImage(cc.canvas, innerX + (innerW - cc.drawW) * 0.5, cursorY + 30, cc.drawW, drawH);
    cursorY += boxH + 10;
  }

  // Section D: Historical Relations & Synergy Network
  const heroBonds = card.templateId ? app.engine.getBondsForHero(card.templateId) : [];
  if (heroBonds.length > 0) {
    const relTitle = app.lang === 'zh' ? '人物历史关联 · 羁绊共鸣网络' : app.lang === 'es' ? 'VÍNCULOS HISTÓRICOS Y SINERGIA' : 'HISTORICAL RELATIONS & SYNERGY';
    const itemH = 82;
    const relBoxH = 40 + heroBonds.length * itemH + (heroBonds.length - 1) * 8;
    drawShadowCard(ctx, innerX, cursorY, innerW, relBoxH, WHITE_CARD);
    txt(ctx, relTitle, innerX + 11, cursorY + 10, 900, 9.5, '#b45309');

    const ownedSet = new Set(s.everOwnedTemplateIds);
    const liveByTpl = new Map<string, PersonCard>();
    for (const c of s.heroicSpirits) if (c.templateId) liveByTpl.set(c.templateId, c);
    for (const c of s.livingRoster) if (c.templateId) liveByTpl.set(c.templateId, c);

    let rY = cursorY + 28;
    for (const hb of heroBonds) {
      const b = hb.bond;
      const rs = REL_STYLE[b.relationType ?? 'alliance'] ?? REL_STYLE.alliance;
      const relLabel = app.lang === 'zh' ? rs.zh : app.lang === 'es' ? rs.es : rs.en;

      drawLinearPill(ctx, innerX + 9, rY, innerW - 18, itemH, hb.active ? ['#fffbeb', '#fef3c7'] : ['#f8fafc', '#f1f5f9'], {
        radius: 10,
        borderColor: hb.active ? '#f59e0b' : '#cbd5e1',
        borderWidth: hb.active ? 1.4 : 1,
      });
      txt(ctx, app.t(b.name), innerX + 17, rY + 14, 900, 10.6, '#18202f', 'left', 'middle', innerW - 140);
      txt(ctx, `${relLabel} · ${hb.active ? '✓' : `${hb.ownedMembers.length}/${b.memberIds.length}`}`, innerX + innerW - 17, rY + 14, 800, 8.6, rs.color, 'right', 'middle');

      const n = b.memberIds.length;
      const spacing = n > 1 ? Math.min(108, (innerW - 72) / (n - 1)) : 0;
      const startX = innerX + 20 + (innerW - 40 - spacing * (n - 1)) * 0.5;
      const nodeCy = rY + 46;

      if (n > 1) {
        ctx.save();
        ctx.strokeStyle = hb.active ? rs.color : '#94a3b8';
        ctx.lineWidth = hb.active ? 2.2 : 1.5;
        ctx.setLineDash(hb.active ? [] : [4, 3]);
        ctx.beginPath();
        ctx.moveTo(startX, nodeCy - 4);
        ctx.lineTo(startX + spacing * (n - 1), nodeCy - 4);
        ctx.stroke();
        ctx.restore();
      }

      b.memberIds.forEach((mId, mIdx) => {
        const nx = startX + mIdx * spacing;
        const isSelf = mId === card.templateId;
        const isOwned = ownedSet.has(mId);
        const liveCard = liveByTpl.get(mId) ?? null;
        const tpl = HERO_BY_ID.get(mId);
        const portSrc = liveCard ?? getPortraitFallback(mId);

        ctx.save();
        if (!isOwned) ctx.globalAlpha = 0.42;
        ctx.beginPath();
        ctx.arc(nx, nodeCy - 4, 14, 0, Math.PI * 2);
        ctx.fillStyle = isOwned ? '#fef3c7' : '#cbd5e1';
        ctx.fill();
        if (portSrc) {
          const hs = app.getPortraitCanvas(portSrc, 'headshot');
          ctx.save();
          ctx.beginPath();
          ctx.arc(nx, nodeCy - 4, 13, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(hs, 0, 0, hs.width, hs.height, nx - 14, nodeCy - 18, 28, 28);
          ctx.restore();
        }
        ctx.lineWidth = isSelf ? 2.4 : 1.6;
        ctx.strokeStyle = isSelf ? '#f59e0b' : isOwned ? rs.color : '#94a3b8';
        ctx.beginPath();
        ctx.arc(nx, nodeCy - 4, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        txt(ctx, tpl ? app.t(tpl.name) : mId, nx, nodeCy + 11, isSelf ? 900 : 700, 8.2, isOwned ? '#1e293b' : '#94a3b8', 'center', 'top', Math.max(52, spacing - 4));
        if (!isSelf && liveCard) {
          pendingHits.push({
            id: `dossier-rel-${b.id}-${mId}`,
            x: nx - 20,
            localY: nodeCy - 22,
            w: 40,
            h: 48,
            onTap: () => { app.audio.playClick(); app.openDossier(liveCard.uid); },
          });
        }
      });

      const comboPct = b.comboBonusPct ? Math.round(b.comboBonusPct * 100) : 0;
      const comboTag = comboPct
        ? app.lang === 'zh' ? ` · 合击大招 +${comboPct}%` : app.lang === 'es' ? ` · Definitiva +${comboPct}%` : ` · Combo Ult +${comboPct}%`
        : '';
      txt(ctx, `✦ ${app.t(b.desc)}${comboTag}`, innerX + innerW * 0.5, rY + itemH - 4, 800, 8.6, '#92400e', 'center', 'bottom', innerW - 30);
      rY += itemH + 8;
    }
    cursorY += relBoxH + 10;
  }

  // Section E: Historical Milestone & Biography
  if (card.milestone) {
    ctx.font = fontSpec(500, 11);
    const lines = wrapTextLines(ctx, app.t(card.milestone), innerW - 22);
    const boxH = 36 + lines.length * 16;
    const g = ctx.createLinearGradient(innerX, cursorY, innerX + innerW, cursorY + boxH);
    g.addColorStop(0, '#fffbeb');
    g.addColorStop(0.55, '#fef3c7');
    g.addColorStop(1, '#fde68a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(innerX, cursorY, innerW, boxH, 11);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    txt(ctx, `✦ ${app.tr('card.milestone')}`, innerX + 11, cursorY + 9, 900, 9.6, '#b45309');
    drawLines(ctx, lines, innerX + 11, cursorY + 27, 16, 500, 11, '#78350f');
    cursorY += boxH + 10;
  }

  {
    ctx.font = fontSpec(500, 11);
    const lines = wrapTextLines(ctx, app.t(card.bio), innerW - 22);
    const boxH = 39 + lines.length * 16.5;
    drawShadowCard(ctx, innerX, cursorY, innerW, boxH, WHITE_CARD);
    txt(ctx, app.tr('card.biography'), innerX + 11, cursorY + 10, 900, 9.6, '#64748b');
    drawLines(ctx, lines, innerX + 11, cursorY + 29, 16.5, 500, 11, '#334155');
    cursorY += boxH + 10;
  }

  // Section F: Action Controls (Train, Star Up, Extend Reign AD)
  if (card.kind !== 'citizen' && !card.isDuplicateShard) {

    const trainCost = app.engine.getTrainCost(card);
    const canTrain = s.gold >= trainCost && card.level < 30;
    const need = shardsNeededForLevel(card.level);
    const canStar = card.shards >= need;

    // Train +Lv
    drawShadowCard(ctx, innerX, cursorY, innerW, 54, {
      bg: '#f0fdf4',
      borderColor: '#86efac',
      borderWidth: 1.2,
      radius: 12,
      shadowColor: 'rgba(21, 128, 61, 0.06)',
      shadowBlur: 6,
      shadowOffsetY: 2,
    });
    const tBtnX = innerX + innerW - 104;
    const tBtnY = cursorY + 10;
    const tTextW = tBtnX - innerX - 18;
    txt(ctx, app.tr('card.train_title', { cur: card.level, next: card.level + 1 }), innerX + 11, cursorY + 11, 900, 11, '#15803d', 'left', 'top', tTextW);
    txt(ctx, app.tr('card.train_sub'), innerX + 11, cursorY + 29, 500, 9.5, '#475569', 'left', 'top', tTextW);
    drawGlossyButton(ctx, tBtnX, tBtnY, 94, 34, {
      label: app.tr('card.train_btn', { cost: formatNum(trainCost) }),
      colors: ['#f59e0b', '#d97706', '#b45309'],
      textColor: '#ffffff',
      borderColor: '#fef08a',
      glowColor: 'rgba(217, 119, 6, 0.35)',
      glowBlur: 8,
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
      w: 94,
      h: 34,
      onTap: () => {
        if (card.level >= 30) {
          app.audio.playClick();
          app.showToast(app.tr('card.train_max'), 'rgba(245, 158, 11, 0.88)', 1.8);
          return;
        }
        if (app.state.gold < trainCost) {
          app.audio.playClick();
          app.showToast(app.tr('card.train_need_gold', { cost: formatNum(trainCost) }), 'rgba(239, 68, 68, 0.90)', 1.8);
          return;
        }
        const before = app.engine.getArmyPower();
        if (!app.engine.trainCard(card.uid)) return;
        app.audio.playTrainUp();
        app.spawnParticles(w * 0.5, h * 0.45, 20, ['#4ade80', '#fef08a', '#fbbf24'], 180);
        app.spawnFloatText(w * 0.5, h * 0.42, app.tr('fx.train_lv_pop', { level: card.level }), '#4ade80', 1.1);
        const diff = app.engine.getArmyPower() - before;
        if (diff > 0) app.showPowerSurge(diff, app.tr('fx.power_surge', { delta: formatNum(diff) }));
        app.saveNow(false);
        app.markDirty();
      },
    });
    cursorY += 62;

    // Star Up
    drawShadowCard(ctx, innerX, cursorY, innerW, 54, {
      bg: '#ffffff',
      borderColor: canStar ? '#c084fc' : '#e4ddd0',
      borderWidth: canStar ? 1.4 : 1,
      radius: 12,
      shadowColor: canStar ? 'rgba(147, 51, 234, 0.14)' : 'rgba(32, 26, 16, 0.05)',
      shadowBlur: 6,
      shadowOffsetY: 2,
    });
    const sBtnX = innerX + innerW - 98;
    const sBtnY = cursorY + 10;
    const sBarW = Math.max(60, sBtnX - innerX - 20);
    txt(ctx, app.tr('card.star_title', { cur: card.shards, need }), innerX + 11, cursorY + 11, 800, 10.5, '#18202f', 'left', 'top', sBarW);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.beginPath();
    ctx.roundRect(innerX + 11, cursorY + 32, sBarW, 6, 3);
    ctx.fill();
    const fillW = sBarW * Math.min(1, card.shards / Math.max(1, need));
    if (fillW > 1) drawLinearPill(ctx, innerX + 11, cursorY + 32, fillW, 6, ['#9333ea', '#f59e0b', '#fde047'], { radius: 3 });
    drawGlossyButton(ctx, sBtnX, sBtnY, 88, 34, {
      label: app.tr('card.star_btn'),
      colors: ['#9333ea', '#7c3aed', '#6d28d9'],
      textColor: '#ffffff',
      borderColor: '#e9d5ff',
      glowColor: 'rgba(147, 51, 234, 0.45)',
      glowBlur: 10,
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
      w: 88,
      h: 34,
      onTap: () => {
        const curNeed = shardsNeededForLevel(card.level);
        if (card.shards < curNeed) {
          app.audio.playClick();
          app.showToast(app.tr('card.star_need_shards', { cur: card.shards, need: curNeed }), 'rgba(147, 51, 234, 0.88)', 1.8);
          return;
        }
        const before = app.engine.getArmyPower();
        if (!app.engine.upgradeCard(card.uid)) return;
        app.audio.playTrainUp();
        app.spawnParticles(w * 0.5, h * 0.45, 24, ['#c084fc', '#fde047', '#ffffff'], 200);
        const diff = app.engine.getArmyPower() - before;
        app.showPowerSurge(diff > 0 ? diff : 1, diff > 0 ? app.tr('fx.power_surge', { delta: formatNum(diff) }) : app.tr('fx.star_breakthrough'));
        app.saveNow(false);
        app.markDirty();
      },
    });
    cursorY += 62;

    // Extend Reign ▶ AD
    if (!card.isAscendedSpirit && isRewardedAdUiEnabled()) {
      ctx.save();
      if (s.adExtendReignLeft <= 0) ctx.globalAlpha = 0.46;
      drawLinearPill(ctx, innerX, cursorY, innerW, 42, ['#113026', '#14532d'], {
        radius: 11,
        borderColor: 'rgba(74, 222, 128, 0.45)',
        borderWidth: 1.2,
      });
      const adX = innerX + innerW - 58;
      drawLinearPill(ctx, adX, cursorY + 10, 48, 22, ['#3b82f6', '#2563eb'], { radius: 11 });
      drawVectorIcon(ctx, 'play', adX + 13, cursorY + 21, 8, '#ffffff');
      txt(ctx, 'AD', adX + 20, cursorY + 21.4, 800, 9.5, '#ffffff', 'left', 'middle');
      txt(ctx, app.tr('card.extend_life'), innerX + 12, cursorY + 21.8, 800, 11, '#ecfdf5', 'left', 'middle', adX - innerX - 18);
      ctx.restore();
      pendingHits.push({
        id: 'dossier-extend-reign',
        x: innerX,
        localY: cursorY,
        w: innerW,
        h: 42,
        onTap: () => {
          app.audio.playClick();
          if (app.state.adExtendReignLeft <= 0) {
            app.showToast(app.tr('card.extend_limit'), 'rgba(100, 116, 139, 0.90)', 1.8);
            return;
          }
          app.triggerRewardedAd('extend_reign', () => app.engine.rewardAdExtendReign(card.uid), {
            rewardBadges: [app.tr('ad_reward.extend_reign')],
          });
        },
      });
      cursorY += 50;
    }
  }

  cursorY += Math.max(14, safe.bottomInset + 14);
  ctx.restore();

  app.scrolls.configure(scrollKey, { x: 0, y: bodyY, w, h: bodyH }, cursorY);
  app.scrolls.drawScrollbar(ctx, scrollKey, 'rgba(24, 32, 47, 0.25)');

  const curOff = app.scrolls.getScroll(scrollKey).offset;
  if (Math.abs(curOff - scrollOffset) > 0.5) app.markDirty();
  for (const ph of pendingHits) {
    const top = Math.max(bodyY, bodyY + ph.localY - curOff);
    const bot = Math.min(bodyY + bodyH, bodyY + ph.localY - curOff + ph.h);
    if (bot > top + 4) app.hits.addHit(ph.id, ph.x, top, ph.w, bot - top, ph.onTap);
  }
}
