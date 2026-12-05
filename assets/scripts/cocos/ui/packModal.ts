import { EventTouch, Graphics, Label, Node, tween, UIOpacity, Vec3 } from 'cc';
import { HEROIC_SPIRITS } from '../../core/gameData';
import { GameEngine } from '../../core/gameEngine';
import { t, tr } from '../../core/i18n';
import { PersonCard, Rarity } from '../../core/types';
import { nativeAudio } from '../NativeAudioManager';
import { buildMysteryCardNode, buildTcgCardNode } from './tcgCard';
import { SpotlightRect } from './tutorialOverlay';
import {
  fmtCompact,
  hex,
  listenTap,
  makeBtn,
  makeLabel,
  makeNode,
  makePanel,
  makeProgressBar,
  showNewPullFlash,
  spawnBurstParticles,
  STAGE_W,
} from './uiKit';

export type PackAnimStage = 'idle' | 'tearing' | 'burst';

export interface PackModalCallbacks {
  onClose: () => void;
  onStartOpen: (multiCount: number) => void;
  onFlipCard: (idx: number, originX: number, originY: number) => void;
  onFlipAll: () => void;
  onSettleAndClose: () => void;
  onSettleAndAgain: (multiCount: number) => void;
  onInspectCard: (card: PersonCard) => void;
  onAdSupply: () => void;
  onAdDaily: () => void;
}

export interface PackModalResult {
  cardRects: Map<string, SpotlightRect>;
}

/**
 * Full-screen Dark Radial Velvet Pack Sanctum & 3+2 Upright Collectible TCG Reveal Modal!
 * - Zero scrolling, zero overlap with bottom nav bar
 * - Multi-stage `cc.tween` opening: Shaking foil pack + strip rip + light slit -> Expanding rarity orb -> Staggered 3+2 deal-in
 * - Face-down `NEW S / SS` mystery cards pulse & flip on tap with radiant banner flash + 30 sparks
 */
export function renderPackModalView(
  host: Node,
  vfxLayer: Node,
  engine: GameEngine,
  stageH: number,
  safeTop: number,
  safeBottom: number,
  animStage: PackAnimStage,
  burstRarity: Rarity,
  animateDeal: boolean,
  justRevealedIdx: number,
  cb: PackModalCallbacks
): PackModalResult {
  host.removeAllChildren();
  const cardRects = new Map<string, SpotlightRect>();

  const s = engine.state;
  const lang = s.lang;
  const topY = stageH / 2;
  const botY = -stageH / 2;

  // Full-screen dark radial velvet overlay (#14121e with warm top-center glow!)
  const backdrop = makeNode(host, 'PackVelvetBg', STAGE_W, stageH, 0, 0);
  const bgG = backdrop.addComponent(Graphics);
  bgG.fillColor = hex('#12101CF7');
  bgG.rect(-STAGE_W / 2, -stageH / 2, STAGE_W, stageH);
  bgG.fill();
  bgG.fillColor = hex('#3B261466');
  bgG.circle(0, stageH * 0.14, 340);
  bgG.fill();
  bgG.fillColor = hex('#F59E0B1A');
  bgG.circle(0, stageH * 0.14, 210);
  bgG.fill();

  // Swallow touches so map behind cannot be tapped
  backdrop.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
    e.propagationStopped = true;
  });

  const headY = topY - safeTop - 26;
  const footerBaseY = botY + safeBottom + 44;

  // Header row (cleanly below TikTok top-right capsule)
  if (animStage === 'tearing' || animStage === 'burst') {
    const titlePill = makePanel(host, 'OpeningPill', -80, headY, 440, 46, '#261C14E8', 23, '#F59E0B88');
    makeLabel(titlePill, 'OpT', 0, 0, 420, 36, 20, '#FEF3C7', Label.HorizontalAlign.CENTER, true).string = `✦ ${tr(
      'pack.opening',
      undefined,
      lang
    )}`;

    const stageCy = (headY + footerBaseY) / 2;

    if (animStage === 'tearing') {
      // Stage 1: Shaking golden foil pack + top strip ripping off + glowing white-gold light slit
      const wrap = makeNode(host, 'PackTearWrap', 240, 320, 0, stageCy);
      const body = makePanel(wrap, 'FoilBody', 0, -28, 224, 252, '#B45309', 22, '#FFFBEB', 3);
      makePanel(body, 'FoilInner', 0, 0, 196, 224, '#D97706', 16, '#FDE04788', 2);
      makeLabel(body, 'Crown', 0, 34, 160, 64, 54, '#FFFBEB', Label.HorizontalAlign.CENTER, true).string = '♛';
      makeLabel(body, 'FoilLbl', 0, -44, 190, 42, 18, '#FEF3C7', Label.HorizontalAlign.CENTER, true).string = tr(
        'pack.foil_label',
        undefined,
        lang
      );

      const topStrip = makePanel(wrap, 'FoilTop', 0, 118, 224, 58, '#F59E0B', 14, '#FFFBEB', 3);
      const topOp = topStrip.addComponent(UIOpacity);
      topOp.opacity = 255;

      // Glowing horizontal light slit
      const slit = makePanel(wrap, 'LightSlit', 0, 92, 320, 18, '#FFFFFF', 9, '#FEF08A', 3);
      const slitOp = slit.addComponent(UIOpacity);
      slitOp.opacity = 0;
      slit.setScale(0.1, 0.5, 1);

      tween(wrap)
        .to(0.08, { scale: new Vec3(1.06, 1.06, 1), angle: -5 })
        .to(0.09, { scale: new Vec3(1.12, 1.12, 1), angle: 5 })
        .to(0.1, { scale: new Vec3(1.18, 1.18, 1), angle: -3 })
        .to(0.14, { scale: new Vec3(1.26, 1.26, 1), angle: 0 })
        .start();

      tween(topStrip)
        .delay(0.12)
        .to(0.28, { position: new Vec3(74, 206, 0), angle: -28 }, { easing: 'quadOut' })
        .start();
      tween(topOp).delay(0.16).to(0.24, { opacity: 0 }).start();

      tween(slit)
        .delay(0.12)
        .to(0.16, { scale: new Vec3(1.3, 1.4, 1) }, { easing: 'quadOut' })
        .to(0.14, { scale: new Vec3(1.85, 3.6, 1) })
        .start();
      tween(slitOp).delay(0.12).to(0.1, { opacity: 255 }).start();
    } else {
      // Stage 2: Expanding rarity burst orb (`SS` gold / `S` violet / `A` cyan / `B/C` sky)
      const orbCol =
        burstRarity === 'SS'
          ? '#FDE047'
          : burstRarity === 'S'
          ? '#D8B4FE'
          : burstRarity === 'A'
          ? '#67E8F9'
          : '#BAE6FD';
      const glowCol =
        burstRarity === 'SS'
          ? '#F59E0B88'
          : burstRarity === 'S'
          ? '#9333EA88'
          : burstRarity === 'A'
          ? '#0891B288'
          : '#38BDF888';

      const orb = makeNode(host, 'BurstOrb', 320, 320, 0, stageCy);
      const og = orb.addComponent(Graphics);
      og.fillColor = hex(glowCol);
      og.circle(0, 0, 150);
      og.fill();
      og.fillColor = hex(orbCol);
      og.circle(0, 0, 96);
      og.fill();
      og.fillColor = hex('#FFFFFF');
      og.circle(0, 0, 48);
      og.fill();

      const orbOp = orb.addComponent(UIOpacity);
      orbOp.opacity = 245;
      orb.setScale(0.22, 0.22, 1);

      tween(orb)
        .to(0.2, { scale: new Vec3(1.75, 1.75, 1) }, { easing: 'quadOut' })
        .to(0.12, { scale: new Vec3(2.4, 2.4, 1) })
        .start();
      tween(orbOp).delay(0.16).to(0.14, { opacity: 0 }).start();
    }

    return { cardRects };
  }

  // =========================================================================
  // STAGE 3: 3+2 UPRIGHT COLLECTIBLE TCG CARD REVEAL
  // =========================================================================
  if (s.lastPull && s.lastPull.length > 0) {
    const hasUnflipped = s.lastPullFlipped.some((v) => !v);
    const multiSum = s.lastMultiPullSummary;
    const multiBtnCount = Math.min(5, s.packsAvailable);

    // Header: Sanctum Lv pill + Multi badge + Close button
    const sLvPill = makePanel(host, 'SanctumPill', -222, headY, 210, 44, '#F59E0B33', 22, '#FDE04799', 1.5);
    makeLabel(sLvPill, 'SLT', 0, 0, 196, 36, 18, '#FDE047', Label.HorizontalAlign.CENTER, true).string = tr(
      'pack.sanctum_lv',
      { level: s.sanctumLevel },
      lang
    );

    if (multiSum) {
      const mPill = makePanel(host, 'MultiPill', 20, headY, 240, 40, '#1E293BE8', 20, '#F59E0B88', 1.5);
      makeLabel(mPill, 'MT', 0, 0, 224, 32, 16, '#FDE68A', Label.HorizontalAlign.CENTER, true).string = tr(
        'pack.multi_badge',
        { packs: multiSum.packs, cards: multiSum.totalCards },
        lang
      );
    }

    makeBtn(host, 'PackCloseX', 302, headY, 54, 54, '✕', '#FFFFFF24', '#FFFFFF', cb.onSettleAndClose, '#FFFFFF55', 22, 27);

    // Optional Golden Jackpot Ribbon / Multi-pull Settled Summary Bar
    let gridTopLimit = headY - 40;
    if (s.lastPackJackpot || multiSum) {
      const ribY = headY - 56;
      gridTopLimit = ribY - 30;
      const isJp = s.lastPackJackpot;
      const ribText = `${isJp ? tr('pack.jackpot_short', undefined, lang) : ''}${isJp && multiSum ? ' · ' : ''}${
        multiSum
          ? tr(
              'pack.multi_settled',
              {
                count: Math.max(0, multiSum.totalCards - 5),
                pop: fmtCompact(multiSum.popGain),
                soldiers: fmtCompact(multiSum.soldierGain),
                gold: fmtCompact(multiSum.goldGain),
              },
              lang
            )
          : tr('pack.jackpot_sub', undefined, lang)
      }`;
      const rib = makePanel(
        host,
        'JackpotRibbon',
        0,
        ribY,
        668,
        42,
        isJp ? '#F59E0B' : '#16A34A33',
        21,
        isJp ? '#FEF08A' : '#4ADE80AA',
        2
      );
      makeLabel(rib, 'RT', 0, 0, 640, 34, 17, isJp ? '#1C1306' : '#BBF7D0', Label.HorizontalAlign.CENTER, true).string =
        ribText;
    }

    // 3+2 Upright Card Grid (Top row: 3 cards, Bottom row: 2 centered cards — ZERO scroll, ZERO overlap!)
    const gridBotLimit = footerBaseY + 56;
    const availH = Math.max(540, gridTopLimit - gridBotLimit);
    const gapX = 14;
    const gapY = 16;
    const cardW = 216;
    const cardH = Math.min(340, Math.max(256, Math.floor((availH - gapY) / 2)));
    const gridCenterY = (gridTopLimit + gridBotLimit) / 2;
    const row1Y = gridCenterY + cardH / 2 + gapY / 2;
    const row2Y = gridCenterY - cardH / 2 - gapY / 2;

    const slots: { x: number; y: number }[] = [
      { x: -(cardW + gapX), y: row1Y },
      { x: 0, y: row1Y },
      { x: cardW + gapX, y: row1Y },
      { x: -(cardW / 2 + gapX / 2), y: row2Y },
      { x: cardW / 2 + gapX / 2, y: row2Y },
    ];

    s.lastPull.slice(0, 5).forEach((card, idx) => {
      const pos = slots[idx];
      cardRects.set(card.uid, { cx: pos.x, cy: pos.y, w: cardW, h: cardH });
      const flipped = s.lastPullFlipped[idx] !== false;

      let cardNode: Node;
      if (!flipped) {
        cardNode = buildMysteryCardNode(host, card, lang, cardW, cardH, pos.x, pos.y, () => {
          cb.onFlipCard(idx, pos.x, pos.y);
        });
      } else {
        cardNode = buildTcgCardNode(host, {
          card,
          lang,
          w: cardW,
          h: cardH,
          x: pos.x,
          y: pos.y,
          compact: true,
          onInspect: cb.onInspectCard,
        });
        if (idx === justRevealedIdx) {
          cardNode.setScale(0.05, 1.06, 1);
          tween(cardNode)
            .to(0.18, { scale: new Vec3(1.06, 1.06, 1) }, { easing: 'backOut' })
            .to(0.12, { scale: new Vec3(1, 1, 1) })
            .start();
        }
      }

      if (animateDeal) {
        const op = cardNode.addComponent(UIOpacity);
        op.opacity = 0;
        cardNode.setPosition(pos.x, pos.y - 68, 0);
        cardNode.setScale(0.55, 0.55, 1);
        cardNode.angle = -5;
        const delay = idx * 0.11;
        tween(cardNode)
          .delay(delay)
          .call(() => nativeAudio.playCardDeal(idx))
          .to(0.28, { position: new Vec3(pos.x, pos.y + 8, 0), scale: new Vec3(1.04, 1.04, 1), angle: 0.6 }, { easing: 'backOut' })
          .to(0.1, { position: new Vec3(pos.x, pos.y, 0), scale: new Vec3(1, 1, 1), angle: 0 })
          .start();
        tween(op).delay(delay).to(0.16, { opacity: 255 }).start();
      }
    });

    // Footer Buttons
    if (hasUnflipped) {
      makeBtn(
        host,
        'RevealAllBtn',
        0,
        footerBaseY,
        668,
        74,
        `✦ ${tr('pack.reveal_all', undefined, lang)}`,
        '#7C3AED',
        '#FFFFFF',
        cb.onFlipAll,
        '#DDD6FE',
        22,
        18
      );
    } else {
      makeBtn(
        host,
        'ClosePullBtn',
        -230,
        footerBaseY,
        204,
        72,
        tr('pack.close', undefined, lang),
        '#FFFFFF1C',
        '#E2E8F0',
        cb.onSettleAndClose,
        '#FFFFFF44',
        19,
        16
      );
      makeBtn(
        host,
        'Again1Btn',
        -12,
        footerBaseY,
        208,
        72,
        s.packsAvailable > 0 ? `${tr('pack.again_1', undefined, lang)} (${s.packsAvailable})` : tr('pack.empty', undefined, lang),
        s.packsAvailable > 0 ? '#15803D' : '#475569',
        '#FFFFFF',
        () => {
          if (s.packsAvailable > 0) cb.onSettleAndAgain(1);
        },
        s.packsAvailable > 0 ? '#86EFAC' : undefined,
        19,
        16
      );
      makeBtn(
        host,
        'Again5Btn',
        218,
        footerBaseY,
        226,
        72,
        multiBtnCount >= 2 ? tr('pack.multi_rip', { count: multiBtnCount }, lang) : tr('pack.need_2', undefined, lang),
        multiBtnCount >= 2 ? '#EA580C' : '#475569',
        '#FFFFFF',
        () => {
          if (s.packsAvailable >= 2) cb.onSettleAndAgain(5);
        },
        multiBtnCount >= 2 ? '#FEF08A' : undefined,
        19,
        16
      );
    }

    return { cardRects };
  }

  // =========================================================================
  // IDLE SANCTUM SCREEN (FOIL PACK + SANCTUM LV + PITY BAR + 1x / 5x + AD SUPPLY)
  // =========================================================================
  const sLvPill = makePanel(host, 'SanctumPill', -222, headY, 210, 44, '#F59E0B33', 22, '#FDE04799', 1.5);
  makeLabel(sLvPill, 'SLT', 0, 0, 196, 36, 18, '#FDE047', Label.HorizontalAlign.CENTER, true).string = tr(
    'pack.sanctum_lv',
    { level: s.sanctumLevel },
    lang
  );
  makeBtn(host, 'PackCloseX', 302, headY, 54, 54, '✕', '#FFFFFF24', '#FFFFFF', cb.onClose, '#FFFFFF55', 22, 27);

  // Sanctum XP & Hero Rate box
  const xpNeed = engine.getSanctumXpNeeded();
  const xpPct = s.sanctumLevel >= 15 ? 100 : Math.min(100, Math.round((s.sanctumXp / Math.max(1, xpNeed)) * 100));
  const rates = engine.getSanctumHeroRates();
  const sancBoxY = headY - 76;
  const sancBox = makePanel(host, 'SanctumBox', 0, sancBoxY, 668, 78, '#FFFFFF16', 16, '#FBBF2466', 1.5);
  makeLabel(sancBox, 'SRate', -90, 16, 460, 28, 18, '#FEF3C7', Label.HorizontalAlign.LEFT, true).string = tr(
    'pack.sanctum_rate',
    { level: s.sanctumLevel, rate: Math.round(rates.heroChance * 100) },
    lang
  );
  makeLabel(sancBox, 'SXp', 224, 16, 188, 28, 17, '#FDE047', Label.HorizontalAlign.RIGHT, true).string =
    s.sanctumLevel >= 15 ? 'MAX' : `${s.sanctumXp}/${xpNeed} XP`;
  makeProgressBar(sancBox, 'SXpBar', 0, -18, 626, 12, xpPct, '#FFFFFF24', '#FBBF24');

  // Glowing Interactive Golden Foil Pack in Center
  const centerY = (sancBoxY - 40 + (footerBaseY + 210)) / 2 + 24;
  const foil = makePanel(host, 'PackFoilBig', 0, centerY + 34, 248, 326, '#B45309', 26, '#FFFBEB', 4);
  makePanel(foil, 'FoilCore', 0, 0, 218, 294, '#D97706', 20, '#FDE047AA', 2);
  makePanel(foil, 'FoilSeal', 0, 128, 248, 10, '#FEF08A', 0);
  makeLabel(foil, 'Crown', 0, 62, 180, 74, 58, '#FFFBEB', Label.HorizontalAlign.CENTER, true).string = '♛';
  makeLabel(foil, 'FoilCnt', 0, -16, 200, 72, 54, '#FFFFFF', Label.HorizontalAlign.CENTER, true).string = `×${s.packsAvailable}`;
  makeLabel(foil, 'FoilTag', 0, -88, 200, 36, 18, '#FEF3C7', Label.HorizontalAlign.CENTER, true).string = tr(
    'pack.foil_label',
    undefined,
    lang
  );

  // Subtle floating breath on golden foil pack
  tween(foil)
    .repeatForever(
      tween()
        .to(1.25, { position: new Vec3(0, centerY + 44, 0), scale: new Vec3(1.025, 1.025, 1) }, { easing: 'sineInOut' })
        .to(1.25, { position: new Vec3(0, centerY + 30, 0), scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' })
    )
    .start();

  listenTap(foil, () => {
    if (s.packsAvailable > 0) cb.onStartOpen(1);
  });

  // Pity Progress Bar below Foil Pack
  const pityY = centerY - 172;
  const pityPct = Math.min(100, (s.pityCounter / 6) * 100);
  makeLabel(host, 'PityLbl', 0, pityY + 18, 620, 30, 19, '#FEF3C7', Label.HorizontalAlign.CENTER, true).string = tr(
    'pack.roster_pity',
    { count: HEROIC_SPIRITS.length, pity: s.pityCounter },
    lang
  );
  makeProgressBar(host, 'PityBar', 0, pityY - 12, 560, 14, pityPct, '#FFFFFF26', '#C084FC');

  // Open 1 Pack & 5x Rapid Rip Row
  const openRowY = pityY - 76;
  const multiRipCount = Math.min(5, s.packsAvailable);
  makeBtn(
    host,
    'Open1PackBtn',
    -156,
    openRowY,
    296,
    78,
    s.packsAvailable > 0 ? tr('pack.open_1', undefined, lang) : tr('pack.no_packs', undefined, lang),
    s.packsAvailable > 0 ? '#D97706' : '#475569',
    '#FFFFFF',
    () => {
      if (s.packsAvailable > 0) cb.onStartOpen(1);
    },
    s.packsAvailable > 0 ? '#FDE68A' : undefined,
    21,
    18
  );
  makeBtn(
    host,
    'Open5PackBtn',
    164,
    openRowY,
    332,
    78,
    multiRipCount >= 2
      ? tr('pack.open_multi', { count: multiRipCount, cards: multiRipCount * 5 }, lang)
      : tr('pack.need_2_multi', undefined, lang),
    multiRipCount >= 2 ? '#EA580C' : '#475569',
    '#FFFFFF',
    () => {
      if (s.packsAvailable >= 2) cb.onStartOpen(5);
    },
    multiRipCount >= 2 ? '#FEF08A' : undefined,
    20,
    18
  );

  // Dark Rewarded Ad Buttons at Bottom
  makeBtn(
    host,
    'AdSupplyDark',
    0,
    footerBaseY + 76,
    668,
    64,
    `▶ [AD] ${tr('pack.ad_supply', { left: s.adPackUsesLeft }, lang)}`,
    s.adPackUsesLeft > 0 ? '#1E3A8AC8' : '#33415599',
    '#F8FAFC',
    () => {
      if (s.adPackUsesLeft > 0) cb.onAdSupply();
    },
    '#93C5FD66',
    19,
    16
  );

  makeBtn(
    host,
    'AdDailyDark',
    0,
    footerBaseY,
    668,
    64,
    s.dailyDoubled
      ? `✓ ${tr('pack.ad_daily_done', undefined, lang)}`
      : `▶ [2× AD] ${tr('pack.ad_daily', undefined, lang)}`,
    s.dailyDoubled ? '#33415599' : '#0F766ED8',
    '#F8FAFC',
    () => {
      if (!s.dailyDoubled) cb.onAdDaily();
    },
    '#5EEAD466',
    19,
    16
  );

  return { cardRects };
}

/**
 * Helper to trigger the full-screen burst & audio for a newly flipped S / SS legend.
 */
export function fireRareFlipVfx(vfxLayer: Node, stageH: number, card: PersonCard, ox: number, oy: number): void {
  if (card.rarity !== 'S' && card.rarity !== 'SS') return;
  nativeAudio.playRareReveal(card.rarity);
  showNewPullFlash(vfxLayer, stageH, card.rarity, t(card.name), ox, oy);
}

export function firePackBurstParticles(vfxLayer: Node, rarity: Rarity, isJackpot: boolean, jackpotLabel?: string): void {
  const col = rarity === 'SS' ? '#FDE047' : rarity === 'S' ? '#C084FC' : rarity === 'A' ? '#22D3EE' : '#BAE6FD';
  spawnBurstParticles(vfxLayer, 0, 40, col, isJackpot ? jackpotLabel : undefined, isJackpot ? 34 : 24);
}
