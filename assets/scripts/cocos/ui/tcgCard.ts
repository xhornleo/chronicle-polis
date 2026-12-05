import { Label, Mask, Node, Sprite, tween, Vec3 } from 'cc';
import { STAT_META } from '../../core/gameData';
import { getLifePhase } from '../../core/gameEngine';
import { t, tr } from '../../core/i18n';
import { Lang, PersonCard, StatKey } from '../../core/types';
import { getHeadshotSpriteFrame, getMiniRadarSpriteFrame } from '../CocosArtBridge';
import {
  attachSpriteFrame,
  hex,
  listenTap,
  makeBtn,
  makeLabel,
  makeNode,
  makePanel,
  RARITY_BORDER,
  RARITY_CARD_BG,
  RARITY_COLOR,
  RARITY_IS_DARK,
} from './uiKit';

export interface TcgCardActionBtn {
  text: string;
  fillHex: string;
  inkHex: string;
  disabled?: boolean;
  onClick: () => void;
}

export interface TcgCardOptions {
  card: PersonCard;
  lang: Lang;
  w: number;
  h: number;
  x: number;
  y: number;
  compact?: boolean;
  onInspect: (card: PersonCard) => void;
  actions?: TcgCardActionBtn[];
}

/**
 * Renders an exact 1:1 Upright Collectible TCG Card matching Web Preview (`preview/main.ts` + `styles.css`):
 * - Rarity-themed foil card frame (C parchment, B ice-blue, A deep cyan-indigo, S royal violet, SS imperial gold)
 * - Crisp 14-layer LEGO Headshot (`getHeadshotSpriteFrame`)
 * - Top-left Rarity/Lv tag + Top-right Age / Peak / Shard badge
 * - Bottom dark nameplate scrim with Name + Subtitle
 * - Mini 6-Stat Hexagonal Radar (`getMiniRadarSpriteFrame`) + Top 3 Peak/Current Stats (`INT 99 /38`)
 * - Trait strip + optional action buttons (`STAR` / `Train` / `SEAT`)
 */
export function buildTcgCardNode(parent: Node, opts: TcgCardOptions): Node {
  const { card, lang, w, h, x, y, compact = false, onInspect, actions } = opts;
  const isDark = RARITY_IS_DARK[card.rarity];
  const cardNode = makePanel(
    parent,
    `Tcg_${card.uid}`,
    x,
    y,
    w,
    h,
    RARITY_CARD_BG[card.rarity],
    compact ? 14 : 16,
    RARITY_BORDER[card.rarity],
    card.rarity === 'SS' ? 3 : 2.2
  );

  const hasActions = Boolean(actions && actions.length > 0);
  const footActionH = hasActions ? (compact ? 42 : 46) : 0;
  const traitH = compact ? 26 : 30;
  const radarRowH = compact ? 86 : 98;
  const pad = compact ? 6 : 8;
  const stageH = Math.max(96, h - radarRowH - traitH - footActionH - pad * 3 - 4);
  const stageW = w - 6;
  const stageY = h / 2 - stageH / 2 - 3;

  // 1. Hero Portrait Stage (clipped cleanly)
  const stage = makeNode(cardNode, 'HeroStage', stageW, stageH, 0, stageY);
  stage.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;

  const headSf = getHeadshotSpriteFrame(card);
  const imgSize = Math.max(stageW, stageH);
  attachSpriteFrame(stage, 'LegoHead', headSf, 0, (stageH - imgSize) * 0.12, imgSize, imgSize);

  // Top-left Rarity / Level Tag
  const phase = getLifePhase(card);
  const tagText = card.isAscendedSpirit
    ? `SS ${tr('card.spirit', undefined, lang)}`
    : card.isDuplicateShard
    ? `${card.rarity} ${tr('card.shard', undefined, lang)}`
    : `${card.rarity}${card.kind === 'hero' ? ` Lv.${card.level}` : ''}`;

  const tagFill =
    card.rarity === 'SS'
      ? '#F59E0B'
      : card.rarity === 'S'
      ? '#9333EA'
      : card.rarity === 'A'
      ? '#06B6D4'
      : card.rarity === 'B'
      ? '#BAE6FD'
      : '#E2DDD2';
  const tagInk = card.rarity === 'S' ? '#FFFFFF' : card.rarity === 'SS' ? '#1C1306' : card.rarity === 'A' ? '#082F49' : '#1E293B';
  const tagW = compact ? 82 : 98;
  const tagH = compact ? 24 : 26;
  const tagPill = makePanel(stage, 'RarTag', -stageW / 2 + tagW / 2 + 6, stageH / 2 - tagH / 2 - 6, tagW, tagH, tagFill, 7);
  makeLabel(tagPill, 'RT', 0, 0, tagW - 6, tagH - 2, compact ? 13 : 14, tagInk, Label.HorizontalAlign.CENTER, true).string = tagText;

  // Top-right Age / Peak / Shard Pill
  const ageText = card.isDuplicateShard
    ? tr('card.shard_plus', undefined, lang)
    : card.isAscendedSpirit
    ? tr('card.eternal', undefined, lang)
    : phase === 'peak'
    ? tr('card.peak_age', { age: Math.floor(card.currentAge) }, lang)
    : `${Math.floor(card.currentAge)}/${card.lifespan}y`;
  const ageFill = card.isDuplicateShard
    ? '#38BDF8'
    : card.isAscendedSpirit || phase === 'peak'
    ? '#F59E0B'
    : '#0F172AC8';
  const ageInk = card.isAscendedSpirit || phase === 'peak' ? '#1C1306' : '#FEF9C3';
  const ageW = compact ? 74 : 88;
  const agePill = makePanel(stage, 'AgeTag', stageW / 2 - ageW / 2 - 6, stageH / 2 - tagH / 2 - 6, ageW, tagH, ageFill, 12);
  makeLabel(agePill, 'AT', 0, 0, ageW - 6, tagH - 2, compact ? 12 : 13, ageInk, Label.HorizontalAlign.CENTER, true).string = ageText;

  // Bottom dark nameplate scrim over lower portrait
  const nameBarH = compact ? 44 : 50;
  const nameBar = makePanel(stage, 'NameBar', 0, -stageH / 2 + nameBarH / 2, stageW, nameBarH, '#0B101CD8', 0);
  makeLabel(nameBar, 'CName', 0, compact ? 8 : 10, stageW - 10, compact ? 22 : 24, compact ? 16 : 19, '#FFFFFF', Label.HorizontalAlign.CENTER, true).string =
    t(card.name, lang);
  makeLabel(nameBar, 'CSub', 0, compact ? -11 : -12, stageW - 10, compact ? 18 : 20, compact ? 12 : 14, '#FDE68A', Label.HorizontalAlign.CENTER, false).string =
    card.isDuplicateShard ? tr('card.dup_sub', undefined, lang) : t(card.title, lang);

  // 2. Mini 6-Stat Radar + Top 3 Peak/Current Stats Row
  const radarRowY = stageY - stageH / 2 - radarRowH / 2 - 4;
  const radarSize = compact ? 80 : 94;
  const radarX = -w / 2 + pad + radarSize / 2;
  const radarSf = getMiniRadarSpriteFrame(card, lang);
  attachSpriteFrame(cardNode, 'MiniRadar', radarSf, radarX, radarRowY, radarSize, radarSize * 0.9);

  const statKeys: StatKey[] = ['leadership', 'might', 'intellect', 'craft', 'commerce', 'vitality'];
  const top3 = [...statKeys].sort((a, b) => card.peakStats[b] - card.peakStats[a]).slice(0, 3);
  const statsAreaW = w - radarSize - pad * 3;
  const statsX = -w / 2 + pad * 2 + radarSize + statsAreaW / 2;
  const statRowH = compact ? 23 : 27;

  top3.forEach((k, idx) => {
    const sy = radarRowY + (1 - idx) * (statRowH + 4);
    const pk = card.peakStats[k];
    const cur = card.stats[k];
    const isHi = idx === 0;
    const pillBg = isHi
      ? isDark
        ? '#FBBF2448'
        : '#F59E0B38'
      : isDark
      ? '#FFFFFF1A'
      : '#94A3B82A';
    const textCol = isHi ? (isDark ? '#FDE047' : '#B45309') : isDark ? '#F1F5F9' : '#1E293B';
    const statPill = makePanel(cardNode, `St_${k}`, statsX, sy, statsAreaW, statRowH, pillBg, 6);
    const curSuffix = cur < pk ? ` /${cur}` : '';
    makeLabel(
      statPill,
      'SL',
      0,
      0,
      statsAreaW - 6,
      statRowH - 2,
      compact ? 13 : 15,
      textCol,
      Label.HorizontalAlign.CENTER,
      isHi
    ).string = `${t(STAT_META[k].short, lang)} ${pk}${curSuffix}`;
  });

  // 3. Trait Strip
  const traitY = radarRowY - radarRowH / 2 - traitH / 2 - 3;
  const traitBg = isDark ? '#FFFFFF1C' : '#00000014';
  const traitInk = isDark ? '#FEF3C7' : '#334155';
  const traitStrip = makePanel(cardNode, 'Trait', 0, traitY, w - pad * 2, traitH, traitBg, 7);
  makeLabel(traitStrip, 'TT', 0, 0, w - pad * 2 - 8, traitH - 2, compact ? 12 : 14, traitInk, Label.HorizontalAlign.CENTER, true).string =
    t(card.trait.name, lang);

  // 4. Optional Action Footer Buttons (STAR / Train / SEAT)
  if (hasActions && actions) {
    const actY = -h / 2 + footActionH / 2 + 6;
    const gap = 6;
    const totalW = w - pad * 2;
    const btnW = (totalW - gap * (actions.length - 1)) / actions.length;
    actions.forEach((act, idx) => {
      const bx = -totalW / 2 + btnW / 2 + idx * (btnW + gap);
      const b = makeBtn(
        cardNode,
        `Act_${idx}`,
        bx,
        actY,
        btnW,
        footActionH - 4,
        act.text,
        act.disabled ? '#CBD5E1' : act.fillHex,
        act.disabled ? '#64748B' : act.inkHex,
        () => {
          if (!act.disabled) act.onClick();
        },
        undefined,
        compact ? 14 : 15,
        9
      );
      if (act.disabled) b.label.color = hex('#64748B');
    });
  }

  listenTap(cardNode, () => onInspect(card));
  return cardNode;
}

/**
 * Face-down Mystery Card Back for brand-new S / SS Legends in the Pack Opening Modal!
 * Gently pulses with `cc.tween`; tapping performs a crisp 3D-feel `scaleX: 1 -> 0 -> 1` flip tween!
 */
export function buildMysteryCardNode(
  parent: Node,
  card: PersonCard,
  lang: Lang,
  w: number,
  h: number,
  x: number,
  y: number,
  onFlip: () => void
): Node {
  const isSS = card.rarity === 'SS';
  const bg = isSS ? '#78350F' : '#3B0764';
  const border = isSS ? '#FEF08A' : '#D8B4FE';
  const innerBg = isSS ? '#B45309AA' : '#6D28D9AA';

  const node = makePanel(parent, `Myst_${card.uid}`, x, y, w, h, bg, 14, border, 3);
  makePanel(node, 'InnerGlow', 0, 12, w - 22, h - 46, innerBg, 12);

  // Top NEW SS / NEW S badge
  const badge = makePanel(node, 'NewBadge', 0, h / 2 - 36, 124, 30, RARITY_COLOR[card.rarity], 9, border, 1.5);
  makeLabel(badge, 'NBT', 0, 0, 114, 26, 15, '#FFFFFF', Label.HorizontalAlign.CENTER, true).string = `NEW ${card.rarity}`;

  // Glowing Star Emblem
  makeLabel(node, 'Star', 0, 22, 120, 74, 56, isSS ? '#FEF08A' : '#F3E8FF', Label.HorizontalAlign.CENTER, true).string = '✦';

  makeLabel(node, 'TapHint', 0, -46, w - 18, 42, 17, '#FFFFFF', Label.HorizontalAlign.CENTER, true).string = isSS
    ? tr('pack.new_ss_tap', undefined, lang)
    : tr('pack.new_s_tap', undefined, lang);

  makeLabel(node, 'BornHint', 0, -84, w - 18, 28, 14, isSS ? '#FDE68A' : '#E9D5FF', Label.HorizontalAlign.CENTER, false).string =
    tr('pack.born_age0', undefined, lang);

  // Gentle breathing pulse
  tween(node)
    .repeatForever(
      tween()
        .to(0.62, { scale: new Vec3(1.035, 1.035, 1) }, { easing: 'sineInOut' })
        .to(0.62, { scale: new Vec3(1.0, 1.0, 1) }, { easing: 'sineInOut' })
    )
    .start();

  let flipping = false;
  listenTap(node, () => {
    if (flipping) return;
    flipping = true;
    tween(node).stop();
    tween(node)
      .to(0.14, { scale: new Vec3(0.05, 1.06, 1) }, { easing: 'quadIn' })
      .call(() => onFlip())
      .start();
  });

  return node;
}
