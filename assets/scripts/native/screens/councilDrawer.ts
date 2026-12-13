import {
  COUNCIL_SEATS,
  formatNum,
  HEROIC_SPIRITS,
  HISTORICAL_BONDS,
  POLICY_CARDS,
  STAT_META,
} from '../../core/gameData';
import { shardsNeededForLevel } from '../../core/gameEngine';
import { PersonCard, PolicySlotType } from '../../core/types';
import { drawTcgCard } from '../components/tcgCardCanvas';
import { NativeAppContext, NativeCouncilSubTab } from '../nativeTypes';
import {
  drawDualToneText,
  drawGlossyButton,
  drawLinearPill,
  drawShadowCard,
  drawWrappedText,
  fillRoundRect,
  fontSpec,
  strokeRoundRect,
  truncateText,
  UI_COLORS,
} from '../uiPrimitives';
import { getDrawerMetrics } from './techDrawer';

/**
 * Chronicle Polis — Council, Eternal SS Spirits & Historical Bonds Drawer
 * (`web_06_council_living.png`, `web_07_council_spirits.png`, `web_08_council_bonds.png` 1:1).
 * - Edge-to-edge top-rounded warm parchment bottom sheet (`x = 0, w = viewport.width`)
 * - 3-tab segmented pill bar (`Living (N)` | `Spirits (N)` | `Bonds (X/N)`)
 * - Tab 1: Policies banner + 6 Council Seats + 2-col upright TCG roster grid (`drawTcgCard`)
 * - Tab 2: Dark golden Pantheon aura banner + 2-col upright SS Spirit TCG cards
 * - Tab 3: 500 Historical Codex dark progress banner + Historical Bond cards
 */

const COUNCIL_SCROLL_PREFIX = 'drawer:council:';
const CULL_PAD = 40;

const RARITY_ORDER: Record<PersonCard['rarity'], number> = {
  SS: 5,
  S: 4,
  A: 3,
  B: 2,
  C: 1,
};

// Lightweight scroll-frame memoization caches (prevent per-scroll-frame sorting & measureText!)
let cachedLivingKey = '';
let cachedLivingSorted: PersonCard[] = [];
let cachedSpiritsKey = '';
let cachedSpiritsSorted: PersonCard[] = [];
let cachedBondsKey = '';
let cachedBondPlans: BondLayoutPlan[] = [];
let cachedBondsTotalH = 0;

function computeRosterMemoKey(cards: readonly PersonCard[], trainCount: number): string {
  const n = cards.length;
  if (n === 0) return '0';
  let levelSum = 0;
  for (let i = 0; i < n; i++) {
    levelSum += cards[i].level + cards[i].shards * 7;
  }
  return `${n}|${trainCount}|${levelSum}|${cards[0].uid}|${cards[n - 1].uid}`;
}

function getSortedLivingCached(cards: PersonCard[], trainCount: number): PersonCard[] {
  const key = computeRosterMemoKey(cards, trainCount);
  if (key === cachedLivingKey && cachedLivingSorted.length === cards.length) {
    return cachedLivingSorted;
  }
  cachedLivingKey = key;
  cachedLivingSorted = sortRosterByRarity(cards);
  return cachedLivingSorted;
}

function getSortedSpiritsCached(cards: PersonCard[], trainCount: number): PersonCard[] {
  const key = computeRosterMemoKey(cards, trainCount);
  if (key === cachedSpiritsKey && cachedSpiritsSorted.length === cards.length) {
    return cachedSpiritsSorted;
  }
  cachedSpiritsKey = key;
  cachedSpiritsSorted = sortRosterByRarity(cards);
  return cachedSpiritsSorted;
}

function fmtCompact(n: number): string {
  return formatNum(n);
}

export function sortRosterByRarity(cards: PersonCard[]): PersonCard[] {
  return [...cards].sort((a, b) => {
    const rDiff = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
    if (rDiff !== 0) return rDiff;
    if (b.level !== a.level) return b.level - a.level;
    const sumA = Object.values(a.peakStats).reduce((s, v) => s + v, 0);
    const sumB = Object.values(b.peakStats).reduce((s, v) => s + v, 0);
    return sumB - sumA;
  });
}

function drawCardGridItem(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  card: PersonCard,
  x: number,
  y: number,
  w: number,
  h: number,
  scrollMinY: number,
  scrollMaxY: number,
  hitPrefix: string
): void {
  const s = app.state;
  const extraFooterH = 34;

  drawTcgCard(ctx, card, x, y, w, h, {
    lang: app.lang,
    compact: false,
    showGlow: true,
    extraFooterHeight: extraFooterH,
    getHeadshot: (c) => app.getPortraitCanvas(c, 'headshot'),
  });

  // Register whole-card tap hit FIRST (opens Hero Dossier)
  const cardHitTop = Math.max(scrollMinY, y);
  const cardHitBot = Math.min(scrollMaxY, y + h);
  if (cardHitBot > cardHitTop + 4) {
    app.hits.addHit(`${hitPrefix}-card-${card.uid}`, x, cardHitTop, w, cardHitBot - cardHitTop, () => {
      app.audio.playClick();
      app.openDossier(card.uid);
    });
  }

  // Draw in-frame Train / Star buttons in the reserved bottom 34px footer
  const need = shardsNeededForLevel(card.level);
  const canStar = card.shards >= need;
  const trainCost = app.engine.getTrainCost(card);
  const canTrain = s.gold >= trainCost && card.level < 30;

  const btnPadX = 6;
  const btnH = 26;
  const btnY = y + h - btnH - 6;
  const btnGap = 4;
  const availW = w - btnPadX * 2;
  const btnHitTop = Math.max(scrollMinY, btnY);
  const btnHitBot = Math.min(scrollMaxY, btnY + btnH);

  if (canStar) {
    const starW = Math.round(availW * 0.36);
    const trainW = availW - starW - btnGap;

    drawGlossyButton(ctx, x + btnPadX, btnY, starW, btnH, {
      label: app.tr('card.star_short'),
      colors: ['#df9323', '#b86c0e'],
      textColor: '#ffffff',
      borderColor: 'rgba(254, 240, 138, 0.7)',
      radius: 7,
      fontSize: 9.8,
      fontWeight: 900,
      vertical: true,
    });

    if (btnHitBot > btnHitTop + 2) {
      app.hits.addHit(
        `${hitPrefix}-star-${card.uid}`,
        x + btnPadX,
        btnHitTop,
        starW,
        btnHitBot - btnHitTop,
        () => {
          const before = app.engine.getArmyPower();
          if (app.engine.upgradeCard(card.uid)) {
            app.audio.playTrainUp();
            const diff = app.engine.getArmyPower() - before;
            app.showPowerSurge(diff > 0 ? diff : 1, diff > 0 ? undefined : app.tr('fx.star_breakthrough'));
            app.spawnParticles(x + w * 0.5, btnY, 14, ['#fde047', '#f59e0b', '#ffffff'], 110);
            app.saveNow(false);
          }
        }
      );
    }

    const trainX = x + btnPadX + starW + btnGap;
    drawGlossyButton(ctx, trainX, btnY, trainW, btnH, {
      label: app.tr('card.train_btn', { cost: fmtCompact(trainCost) }),
      colors: canTrain ? ['#1ea34e', '#15803d'] : ['#e2e8f0', '#cbd5e1'],
      textColor: canTrain ? '#ffffff' : '#64748b',
      borderColor: canTrain ? 'rgba(187, 247, 208, 0.65)' : 'rgba(148, 163, 184, 0.4)',
      radius: 7,
      fontSize: 9.8,
      fontWeight: 900,
      disabled: !canTrain,
      vertical: true,
    });

    if (btnHitBot > btnHitTop + 2) {
      app.hits.addHit(
        `${hitPrefix}-train-${card.uid}`,
        trainX,
        btnHitTop,
        trainW,
        btnHitBot - btnHitTop,
        () => {
          if (!canTrain) return;
          const before = app.engine.getArmyPower();
          if (app.engine.trainCard(card.uid)) {
            app.audio.playTrainUp();
            app.spawnFloatText(trainX + trainW * 0.5, btnY - 6, app.tr('fx.train_pop'), '#fde047', 0.92);
            app.spawnParticles(trainX + trainW * 0.5, btnY, 14, ['#fbbf24', '#4ade80', '#ffffff'], 100);
            const diff = app.engine.getArmyPower() - before;
            if (diff > 0) app.showPowerSurge(diff);
            app.saveNow(false);
          }
        }
      );
    }
  } else {
    drawGlossyButton(ctx, x + btnPadX, btnY, availW, btnH, {
      label: app.tr('card.train_btn', { cost: fmtCompact(trainCost) }),
      colors: canTrain ? ['#1ea34e', '#15803d'] : ['#e2e8f0', '#cbd5e1'],
      textColor: canTrain ? '#ffffff' : '#64748b',
      borderColor: canTrain ? 'rgba(187, 247, 208, 0.65)' : 'rgba(148, 163, 184, 0.4)',
      radius: 7,
      fontSize: 10.5,
      fontWeight: 900,
      disabled: !canTrain,
      vertical: true,
    });

    if (btnHitBot > btnHitTop + 2) {
      app.hits.addHit(
        `${hitPrefix}-train-${card.uid}`,
        x + btnPadX,
        btnHitTop,
        availW,
        btnHitBot - btnHitTop,
        () => {
          if (!canTrain) return;
          const before = app.engine.getArmyPower();
          if (app.engine.trainCard(card.uid)) {
            app.audio.playTrainUp();
            app.spawnFloatText(x + w * 0.5, btnY - 6, app.tr('fx.train_pop'), '#fde047', 0.92);
            app.spawnParticles(x + w * 0.5, btnY, 14, ['#fbbf24', '#4ade80', '#ffffff'], 100);
            const diff = app.engine.getArmyPower() - before;
            if (diff > 0) app.showPowerSurge(diff);
            app.saveNow(false);
          }
        }
      );
    }
  }
}

interface BondLayoutPlan {
  bondIdx: number;
  rows: { id: string; label: string; owned: boolean; w: number }[][];
  cardH: number;
}

export function renderCouncilDrawer(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const { width: vw } = app.viewport;
  const { sheetTop, sheetBottom, sheetH } = getDrawerMetrics(app);
  const s = app.state;
  const subTab = app.councilSubTab;
  const scrollKey = `${COUNCIL_SCROLL_PREFIX}${subTab}`;

  // Edge-to-edge top-rounded warm parchment bottom sheet
  drawShadowCard(ctx, 0, sheetTop, vw, sheetH, {
    bg: UI_COLORS.sheetBg,
    borderColor: '#B8893A',
    borderWidth: 1.4,
    radius: [6, 6, 0, 0],
    shadowColor: 'rgba(10, 6, 3, 0.45)',
    shadowBlur: 18,
    shadowOffsetY: -4,
  });

  app.hits.addHit('council-sheet-bg', 0, sheetTop, vw, sheetH, () => {
    // absorber
  });

  const padX = 12;
  const innerW = vw - padX * 2;
  const scrollRect = { x: 0, y: sheetTop + 2, w: vw, h: sheetH - 2 };

  const activeBonds = app.engine.getActiveBonds();
  const segTabs: { id: NativeCouncilSubTab; label: string }[] = [
    { id: 'seats', label: app.tr('council.tab_living', { count: s.livingRoster.length }) },
    { id: 'pantheon', label: app.tr('council.tab_spirits', { count: s.heroicSpirits.length }) },
    {
      id: 'bonds',
      label: app.tr('council.tab_bonds', {
        active: activeBonds.length,
        total: HISTORICAL_BONDS.length,
      }),
    },
  ];

  // Shared card grid sizing
  const cardGap = 8;
  const cardW = (innerW - cardGap) * 0.5;
  const cardH = Math.round(cardW * 1.54); // ~276px tall matching `web_06_council_living.png` 1:1

  const segH = 36;
  let totalContentH = 12 + segH + 10;

  let livingSorted: PersonCard[] = [];
  let spiritsSorted: PersonCard[] = [];
  let bondPlans: BondLayoutPlan[] = [];
  const ownedSet = new Set(s.everOwnedTemplateIds);

  if (subTab === 'seats') {
    livingSorted = getSortedLivingCached(s.livingRoster, s.totalTrainCount);
    const policyH = 46;
    const seatHeaderH = 26;
    const seatCardH = 58;
    const seatGridH = 3 * seatCardH + 2 * 6;
    const rosterHeaderH = 20;
    const rows = Math.ceil(livingSorted.length / 2);
    const gridH = rows > 0 ? rows * cardH + (rows - 1) * cardGap : 0;
    totalContentH += policyH + 12 + seatHeaderH + 8 + seatGridH + 14 + rosterHeaderH + 8 + gridH + 22;
  } else if (subTab === 'pantheon') {
    spiritsSorted = getSortedSpiritsCached(s.heroicSpirits, s.totalTrainCount);
    const auraH = 64;
    const rows = Math.ceil(spiritsSorted.length / 2);
    const gridH = rows > 0 ? rows * cardH + (rows - 1) * cardGap : 118;
    totalContentH += auraH + 10 + gridH + 22;
  } else {
    const codexH = 52;
    const bondsKey = `${Math.round(innerW)}|${app.lang}|${ownedSet.size}`;
    if (bondsKey === cachedBondsKey && cachedBondPlans.length === HISTORICAL_BONDS.length) {
      bondPlans = cachedBondPlans;
    } else {
      ctx.font = fontSpec(800, 9.2);
      const chipMaxRowW = innerW - 20;
      bondPlans = HISTORICAL_BONDS.map((b, idx) => {
        const rows: { id: string; label: string; owned: boolean; w: number }[][] = [[]];
        let rowW = 0;
        for (const mId of b.memberIds) {
          const hero = HEROIC_SPIRITS.find((h) => h.id === mId);
          const owned = ownedSet.has(mId);
          const label = `${owned ? '✓ ' : ''}${hero ? app.t(hero.name) : mId}`;
          const chipW = Math.min(chipMaxRowW, ctx.measureText(label).width + 16);
          if (rows[rows.length - 1].length > 0 && rowW + 5 + chipW > chipMaxRowW) {
            rows.push([{ id: mId, label, owned, w: chipW }]);
            rowW = chipW;
          } else {
            rows[rows.length - 1].push({ id: mId, label, owned, w: chipW });
            rowW += (rows[rows.length - 1].length > 1 ? 5 : 0) + chipW;
          }
        }
        const hasLore = Boolean(b.lore);
        const cardH = (hasLore ? 64 : 48) + rows.length * 22 + (rows.length - 1) * 4 + 8;
        return { bondIdx: idx, rows, cardH };
      });
      cachedBondsKey = bondsKey;
      cachedBondPlans = bondPlans;
      cachedBondsTotalH = bondPlans.reduce((sum, bp) => sum + bp.cardH + 8, 0);
    }
    totalContentH += codexH + 10 + cachedBondsTotalH + 18;
  }

  const scrollState = app.scrolls.configure(scrollKey, scrollRect, totalContentH);
  const cullTop = scrollRect.y - CULL_PAD;
  const cullBot = sheetBottom + CULL_PAD;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, sheetTop, vw, sheetH, [6, 6, 0, 0]);
  ctx.clip();

  let curY = sheetTop + 12 - scrollState.offset;

  // ── 3-Tab Segmented Pill Bar ─────────────────────────────────────────────
  if (curY + segH >= cullTop && curY <= cullBot) {
    fillRoundRect(ctx, padX, curY, innerW, segH, 11, '#e6dfd1');
    strokeRoundRect(ctx, padX + 0.5, curY + 0.5, innerW - 1, segH - 1, 10.5, '#d9d0be', 1);

    const pillPad = 3;
    const pillGap = 3;
    const pillW = (innerW - pillPad * 2 - pillGap * 2) / 3;
    const pillH = segH - pillPad * 2;

    segTabs.forEach((tb, idx) => {
      const px = padX + pillPad + idx * (pillW + pillGap);
      const py = curY + pillPad;
      const isAct = subTab === tb.id;

      if (isAct) {
        drawShadowCard(ctx, px, py, pillW, pillH, {
          bg: '#ffffff',
          borderColor: 'rgba(228, 221, 208, 0.5)',
          borderWidth: 0.8,
          radius: 8,
          shadowColor: 'rgba(32, 24, 12, 0.12)',
          shadowBlur: 6,
          shadowOffsetY: 2,
        });
      }

      ctx.font = fontSpec(800, 10.2);
      ctx.fillStyle = isAct ? '#9a5d0a' : '#64748b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, tb.label, pillW - 6), px + pillW * 0.5, py + pillH * 0.5 + 0.5);

      const hitTop = Math.max(scrollRect.y, py);
      const hitBot = Math.min(sheetBottom, py + pillH);
      if (hitBot > hitTop + 4) {
        app.hits.addHit(`council-seg-${tb.id}`, px, hitTop, pillW, hitBot - hitTop, () => {
          app.audio.playClick();
          app.councilSubTab = tb.id;
          app.markDirty();
        });
      }
    });
  }
  curY += segH + 10;

  // ── TAB 1: LIVING COUNCIL & ROSTER (`web_06_council_living.png`) ─────────
  if (subTab === 'seats') {
    // Compact Policies Banner
    const policyH = 46;
    if (curY + policyH >= cullTop && curY <= cullBot) {
      drawLinearPill(ctx, padX, curY, innerW, policyH, ['#fffbeb', '#f6efe0'], {
        radius: 13,
        borderColor: '#e5c37a',
        borderWidth: 1.2,
        shadowColor: 'rgba(32, 26, 16, 0.05)',
        shadowBlur: 6,
        shadowOffsetY: 2,
      });

      const swapTxt = app.tr('council.policy_swap');
      ctx.font = fontSpec(800, 10.8);
      const swapW = Math.max(54, ctx.measureText(swapTxt).width + 20);
      const swapX = padX + innerW - 10 - swapW;
      const swapY = curY + (policyH - 28) * 0.5;

      drawGlossyButton(ctx, swapX, swapY, swapW, 28, {
        label: swapTxt,
        colors: ['#df9323', '#b86c0e'],
        textColor: '#ffffff',
        borderColor: 'rgba(254, 240, 138, 0.6)',
        radius: 8,
        fontSize: 10.8,
        fontWeight: 800,
        vertical: true,
      });

      const activePolNames = (['military', 'economic', 'science'] as PolicySlotType[])
        .map((sl) => POLICY_CARDS.find((p) => p.id === s.activePolicies[sl]))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .map((p) => app.t(p.name))
        .join(' · ');

      const textMaxW = swapX - (padX + 11) - 8;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = fontSpec(900, 9.5);
      ctx.fillStyle = '#b45309';
      ctx.fillText(truncateText(ctx, app.tr('council.policy_label'), textMaxW), padX + 11, curY + 8);

      ctx.font = fontSpec(800, 11);
      ctx.fillStyle = UI_COLORS.ink;
      ctx.fillText(truncateText(ctx, activePolNames, textMaxW), padX + 11, curY + 23);

      const hitTop = Math.max(scrollRect.y, curY);
      const hitBot = Math.min(sheetBottom, curY + policyH);
      if (hitBot > hitTop + 4) {
        app.hits.addHit('council-open-policies', padX, hitTop, innerW, hitBot - hitTop, () => {
          app.audio.playClick();
          app.openModal({ kind: 'policy' });
        });
      }
    }
    curY += policyH + 12;

    // Section Header: SIX COUNCIL SEATS + Auto-Seat button
    const seatHeaderH = 26;
    if (curY + seatHeaderH >= cullTop && curY <= cullBot) {
      const autoLabel = app.tr('council.auto_seat');
      ctx.font = fontSpec(800, 10.8);
      const autoW = Math.max(72, ctx.measureText(autoLabel).width + 20);
      const autoX = padX + innerW - autoW;

      ctx.font = fontSpec(800, 10.5);
      ctx.fillStyle = '#6b5a3e';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        truncateText(ctx, app.tr('council.six_seats').toUpperCase(), autoX - padX - 8),
        padX,
        curY + seatHeaderH * 0.5
      );

      drawGlossyButton(ctx, autoX, curY, autoW, seatHeaderH, {
        label: autoLabel,
        colors: ['#df9323', '#b86c0e'],
        textColor: '#ffffff',
        borderColor: 'rgba(254, 240, 138, 0.6)',
        radius: 8,
        fontSize: 10.5,
        fontWeight: 800,
        vertical: true,
      });

      const hitTop = Math.max(scrollRect.y, curY);
      const hitBot = Math.min(sheetBottom, curY + seatHeaderH);
      if (hitBot > hitTop + 4) {
        app.hits.addHit('council-auto-seat', autoX, hitTop, autoW, hitBot - hitTop, () => {
          const before = app.engine.getArmyPower();
          app.engine.autoAssignBestCouncil();
          app.audio.playTrainUp();
          const diff = app.engine.getArmyPower() - before;
          if (diff > 0) app.showPowerSurge(diff);
          app.saveNow(false);
        });
      }
    }
    curY += seatHeaderH + 8;

    // 6 Council Seat Slots (2×3 Grid) + Glowing Bond Resonance Links!
    const seatGap = 6;
    const seatW = (innerW - seatGap) * 0.5;
    const seatH = 58;
    const resonancePairs = app.engine.getCouncilResonancePairs();
    const resonantSeatIds = new Set<string>();
    for (const rp of resonancePairs) {
      resonantSeatIds.add(rp.seatA);
      resonantSeatIds.add(rp.seatB);
    }
    const seatCenters = new Map<string, { x: number; y: number }>();

    COUNCIL_SEATS.forEach((seat, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const sx = padX + col * (seatW + seatGap);
      const sy = curY + row * (seatH + seatGap);
      seatCenters.set(seat.id, { x: sx + seatW * 0.5, y: sy + seatH * 0.5 });

      if (sy + seatH >= cullTop && sy <= cullBot) {
        const card = app.engine.getCouncilCard(seat.id);
        const score = app.engine.getSeatScore(seat.id);
        const isResonant = Boolean(card && resonantSeatIds.has(seat.id));

        drawShadowCard(ctx, sx, sy, seatW, seatH, {
          bg: isResonant ? '#fffdf5' : '#ffffff',
          borderColor: isResonant ? '#f59e0b' : UI_COLORS.cardBorder,
          borderWidth: isResonant ? 1.5 : 1,
          radius: 11,
          shadowColor: isResonant ? 'rgba(245, 158, 11, 0.16)' : 'rgba(32, 26, 16, 0.04)',
          shadowBlur: isResonant ? 10 : 6,
          shadowOffsetY: 2,
        });

        const avX = sx + 8;
        const avY = sy + (seatH - 40) * 0.5;
        if (card) {
          const headshot = app.getPortraitCanvas(card, 'headshot');
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(avX, avY, 40, 40, 8);
          ctx.clip();
          ctx.drawImage(headshot, 0, 0, headshot.width, headshot.height, avX, avY, 40, 40);
          ctx.restore();
          strokeRoundRect(
            ctx,
            avX + 0.5,
            avY + 0.5,
            39,
            39,
            7.5,
            isResonant ? '#f59e0b' : 'rgba(0,0,0,0.14)',
            isResonant ? 1.5 : 1
          );
        } else {
          ctx.save();
          ctx.strokeStyle = '#cfc5b4';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.roundRect(avX + 0.75, avY + 0.75, 38.5, 38.5, 7);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = fontSpec(700, 17);
          ctx.fillStyle = '#94a3b8';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+', avX + 20, avY + 20.5);
          ctx.restore();
        }

        const tx = avX + 40 + 7;
        const tw = sx + seatW - 8 - tx;

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = fontSpec(800, 9.5);
        ctx.fillStyle = isResonant ? '#d97706' : '#b4690e';
        ctx.fillText(
          truncateText(ctx, isResonant ? `✦ ${app.t(seat.name)}` : app.t(seat.name), tw),
          tx,
          sy + 8
        );

        ctx.font = fontSpec(800, 11);
        ctx.fillStyle = UI_COLORS.ink;
        ctx.fillText(
          truncateText(ctx, card ? app.t(card.name) : app.tr('council.tap_seat'), tw),
          tx,
          sy + 22
        );

        const statShort = app.t(STAT_META[seat.stat].short);
        const ageSuffix = card ? ` · ${card.currentAge}/${card.lifespan}y` : '';
        drawDualToneText(
          ctx,
          tx,
          sy + 43,
          `${statShort} `,
          `${score}${ageSuffix}`,
          {
            primaryColor: '#64748b',
            secondaryColor: isResonant ? '#b45309' : '#334155',
            primaryFont: fontSpec(600, 9.3),
            secondaryFont: fontSpec(800, 9.3),
            align: 'left',
            baseline: 'middle',
          }
        );

        const hitTop = Math.max(scrollRect.y, sy);
        const hitBot = Math.min(sheetBottom, sy + seatH);
        if (hitBot > hitTop + 4) {
          const seatId = seat.id;
          app.hits.addHit(`council-seat-${seatId}`, sx, hitTop, seatW, hitBot - hitTop, () => {
            app.audio.playClick();
            app.openModal({ kind: 'seatPicker', seatId });
          });
        }
      }
    });

    // Draw glowing resonance energy filaments connecting bonded seated officials!
    if (resonancePairs.length > 0 && curY + 3 * seatH >= cullTop && curY <= cullBot) {
      ctx.save();
      for (const rp of resonancePairs) {
        const pA = seatCenters.get(rp.seatA);
        const pB = seatCenters.get(rp.seatB);
        if (!pA || !pB) continue;
        const relCol =
          rp.bond.relationType === 'rivalry'
            ? '#ef4444'
            : rp.bond.relationType === 'mentorship'
            ? '#0ea5e9'
            : '#f59e0b';
        ctx.strokeStyle = relCol;
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -app.fx.timeSec * 20;
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Midpoint glowing resonance badge
        const mx = (pA.x + pB.x) * 0.5;
        const my = (pA.y + pB.y) * 0.5;
        const label = `✦ ${app.t(rp.bond.name)} +15%`;
        ctx.globalAlpha = 0.96;
        ctx.font = fontSpec(900, 8.2);
        const lw = Math.min(innerW - 24, ctx.measureText(label).width + 14);
        fillRoundRect(ctx, mx - lw * 0.5, my - 9, lw, 18, 9, '#1c1208');
        strokeRoundRect(ctx, mx - lw * 0.5, my - 9, lw, 18, 9, relCol, 1.3);
        ctx.fillStyle = '#fef08a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, label, lw - 8), mx, my + 0.5);
      }
      ctx.restore();
    }
    curY += 3 * seatH + 2 * seatGap + 14;

    // Living Roster Header
    const rosterHeaderH = 20;
    if (curY + rosterHeaderH >= cullTop && curY <= cullBot) {
      ctx.font = fontSpec(800, 10.5);
      ctx.fillStyle = '#6b5a3e';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        app.tr('council.living_roster').toUpperCase(),
        padX,
        curY + rosterHeaderH * 0.5
      );
    }
    curY += rosterHeaderH + 8;

    // 2-Column Upright TCG Card Grid (O(1) visible row range culling!)
    const rowStride = cardH + cardGap;
    const totalRows = Math.ceil(livingSorted.length / 2);
    const firstVisRow = Math.max(0, Math.floor((cullTop - curY) / rowStride));
    const lastVisRow = Math.min(totalRows - 1, Math.ceil((cullBot - curY) / rowStride));
    for (let row = firstVisRow; row <= lastVisRow; row++) {
      const cy = curY + row * rowStride;
      if (cy + cardH < cullTop || cy > cullBot) continue;
      for (let col = 0; col < 2; col++) {
        const idx = row * 2 + col;
        if (idx >= livingSorted.length) break;
        const cx = padX + col * (cardW + cardGap);
        drawCardGridItem(ctx, app, livingSorted[idx], cx, cy, cardW, cardH, scrollRect.y, sheetBottom, 'living');
      }
    }
  } else if (subTab === 'pantheon') {
    // ── TAB 2: HALL OF ETERNAL SS SPIRITS (`web_07_council_spirits.png`) ──
    const spCity = app.engine.getTotalSpiritCityPct();
    const spWar = app.engine.getTotalSpiritWarPct();
    const auraH = 64;

    if (curY + auraH >= cullTop && curY <= cullBot) {
      drawLinearPill(ctx, padX, curY, innerW, auraH, ['#2b1e10', '#181526'], {
        radius: 13,
        borderColor: '#e5ab3c',
        borderWidth: 1.5,
        shadowColor: 'rgba(24, 16, 8, 0.22)',
        shadowBlur: 10,
        shadowOffsetY: 3,
      });

      ctx.font = fontSpec(900, 11.2);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fde047';
      ctx.fillText(
        truncateText(ctx, app.tr('council.spirit_city', { pct: spCity }), innerW * 0.48),
        padX + 12,
        curY + 19
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = '#fca5a5';
      ctx.fillText(
        truncateText(ctx, app.tr('council.spirit_war', { pct: spWar }), innerW * 0.48),
        padX + innerW - 12,
        curY + 19
      );

      // Subtle gold divider + explicit SS-Spirit-Only War Skill rule banner
      ctx.fillStyle = 'rgba(251, 191, 36, 0.24)';
      ctx.fillRect(padX + 12, curY + 34, innerW - 24, 1);

      ctx.font = fontSpec(700, 9.6);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(
        truncateText(ctx, app.tr('council.spirit_only_war_rule'), innerW - 20),
        padX + innerW * 0.5,
        curY + 49
      );
    }
    curY += auraH + 10;

    if (spiritsSorted.length === 0) {
      const emptyH = 114;
      if (curY + emptyH >= cullTop && curY <= cullBot) {
        drawShadowCard(ctx, padX, curY, innerW, emptyH, {
          bg: '#fffdf7',
          borderColor: '#e5c37a',
          borderWidth: 1.3,
          radius: 14,
          shadowColor: 'rgba(180, 120, 16, 0.08)',
          shadowBlur: 10,
          shadowOffsetY: 3,
        });
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.font = fontSpec(900, 12.5);
        ctx.fillStyle = '#92400e';
        ctx.fillText(
          truncateText(ctx, `✦ ${app.tr('council.pantheon_empty_title')}`, innerW - 24),
          padX + innerW * 0.5,
          curY + 18
        );
        drawWrappedText(
          ctx,
          app.tr('council.pantheon_empty_body'),
          padX + innerW * 0.5,
          curY + 42,
          innerW - 28,
          16,
          {
            align: 'center',
            font: fontSpec(600, 10.6),
            color: '#475569',
            maxLines: 3,
          }
        );
      }
    } else {
      const rowStride = cardH + cardGap;
      const totalRows = Math.ceil(spiritsSorted.length / 2);
      const firstVisRow = Math.max(0, Math.floor((cullTop - curY) / rowStride));
      const lastVisRow = Math.min(totalRows - 1, Math.ceil((cullBot - curY) / rowStride));
      for (let row = firstVisRow; row <= lastVisRow; row++) {
        const cy = curY + row * rowStride;
        if (cy + cardH < cullTop || cy > cullBot) continue;
        for (let col = 0; col < 2; col++) {
          const idx = row * 2 + col;
          if (idx >= spiritsSorted.length) break;
          const cx = padX + col * (cardW + cardGap);
          drawCardGridItem(ctx, app, spiritsSorted[idx], cx, cy, cardW, cardH, scrollRect.y, sheetBottom, 'spirit');
        }
      }
    }
  } else {
    // ── TAB 3: 500 HISTORICAL CODEX & BONDS (`web_08_council_bonds.png`) ──
    const codexCount = ownedSet.size;
    const codexTotal = HEROIC_SPIRITS.length;
    const codexPct = Math.round((codexCount / Math.max(1, codexTotal)) * 100);
    const codexH = 52;

    if (curY + codexH >= cullTop && curY <= cullBot) {
      drawLinearPill(ctx, padX, curY, innerW, codexH, ['#1e293b', '#0f172a'], {
        radius: 13,
        borderColor: '#38bdf8',
        borderWidth: 1.5,
        shadowColor: 'rgba(15, 23, 42, 0.25)',
        shadowBlur: 10,
        shadowOffsetY: 3,
      });

      ctx.textBaseline = 'middle';
      ctx.font = fontSpec(900, 11);
      ctx.fillStyle = '#7dd3fc';
      ctx.textAlign = 'left';
      ctx.fillText(app.tr('council.codex_title'), padX + 12, curY + 18);

      ctx.font = fontSpec(900, 12);
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'right';
      ctx.fillText(`${codexCount} / ${codexTotal} (${codexPct}%)`, padX + innerW - 12, curY + 18);

      const barX = padX + 12;
      const barY = curY + 34;
      const barW = innerW - 24;
      fillRoundRect(ctx, barX, barY, barW, 6, 3, 'rgba(148, 163, 184, 0.28)');
      if (codexCount > 0) {
        const fillW = Math.max(6, barW * (codexCount / Math.max(1, codexTotal)));
        drawLinearPill(ctx, barX, barY, fillW, 6, ['#f59e0b', '#fde047'], { radius: 3 });
      }
    }
    curY += codexH + 10;

    // Historical Bond Cards
    for (const bp of bondPlans) {
      const b = HISTORICAL_BONDS[bp.bondIdx];
      const ownedMembers = b.memberIds.filter((id) => ownedSet.has(id)).length;
      const isDone = ownedMembers === b.memberIds.length;
      const by = curY;

      if (by + bp.cardH >= cullTop && by <= cullBot) {
        if (isDone) {
          drawLinearPill(ctx, padX, by, innerW, bp.cardH, ['#fffbeb', '#fef3c7'], {
            radius: 12,
            borderColor: '#f59e0b',
            borderWidth: 1.5,
            shadowColor: 'rgba(245, 158, 11, 0.18)',
            shadowBlur: 12,
            shadowOffsetY: 4,
          });
        } else {
          drawShadowCard(ctx, padX, by, innerW, bp.cardH, {
            bg: '#ffffff',
            borderColor: '#e2d8c5',
            borderWidth: 1.5,
            radius: 12,
            shadowColor: 'rgba(32, 26, 16, 0.05)',
            shadowBlur: 6,
            shadowOffsetY: 2,
          });
        }

        // Title + Relationship Archetype Tag + Progress Status
        const relTag =
          b.relationType === 'rivalry'
            ? app.lang === 'zh'
              ? '宿敌'
              : app.lang === 'es'
              ? 'RIVAL'
              : 'RIVAL'
            : b.relationType === 'mentorship'
            ? app.lang === 'zh'
              ? '师承'
              : app.lang === 'es'
              ? 'MENTOR'
              : 'MENTOR'
            : app.lang === 'zh'
            ? '同盟'
            : app.lang === 'es'
            ? 'ALIANZA'
            : 'ALLY';
        const relBg =
          b.relationType === 'rivalry'
            ? '#fee2e2'
            : b.relationType === 'mentorship'
            ? '#e0f2fe'
            : '#fef3c7';
        const relInk =
          b.relationType === 'rivalry'
            ? '#b91c1c'
            : b.relationType === 'mentorship'
            ? '#0369a1'
            : '#b45309';

        ctx.textBaseline = 'middle';
        ctx.font = fontSpec(900, 12);
        ctx.fillStyle = UI_COLORS.ink;
        ctx.textAlign = 'left';
        const titleStr = truncateText(ctx, app.t(b.name), innerW - 134);
        ctx.fillText(titleStr, padX + 11, by + 16);

        const titleW = ctx.measureText(titleStr).width;
        const badgeX = padX + 16 + titleW;
        ctx.font = fontSpec(800, 8.2);
        const badgeW = Math.max(32, ctx.measureText(relTag).width + 10);
        fillRoundRect(ctx, badgeX, by + 8.5, badgeW, 15, 7.5, relBg);
        ctx.fillStyle = relInk;
        ctx.textAlign = 'center';
        ctx.fillText(relTag, badgeX + badgeW * 0.5, by + 16.5);

        ctx.font = fontSpec(900, 10.2);
        ctx.fillStyle = isDone ? '#15803d' : '#b45309';
        ctx.textAlign = 'right';
        ctx.fillText(
          isDone ? app.tr('council.bond_active') : `${ownedMembers}/${b.memberIds.length}`,
          padX + innerW - 11,
          by + 16
        );

        // Effect + Battle Combo Synergy line
        const comboPct = b.comboBonusPct ? Math.round(b.comboBonusPct * 100) : 0;
        const comboStr = comboPct
          ? app.lang === 'zh'
            ? ` · 合击大招 +${comboPct}%`
            : app.lang === 'es'
            ? ` · Definitiva +${comboPct}%`
            : ` · Combo Ult +${comboPct}%`
          : '';
        ctx.font = fontSpec(800, 9.8);
        ctx.fillStyle = '#b45309';
        ctx.textAlign = 'left';
        ctx.fillText(truncateText(ctx, `✦ ${app.t(b.desc)}${comboStr}`, innerW - 22), padX + 11, by + 33);

        // Evocative historical lore subtitle
        let chipY = by + 46;
        if (b.lore) {
          ctx.font = fontSpec(500, 9.1);
          ctx.fillStyle = '#64748b';
          ctx.fillText(truncateText(ctx, app.t(b.lore), innerW - 22), padX + 11, by + 48);
          chipY = by + 61;
        }

        // Member hero status pills (tapping owned hero jumps right into their Dossier!)
        for (const row of bp.rows) {
          let chipX = padX + 11;
          for (const ch of row) {
            fillRoundRect(
              ctx,
              chipX,
              chipY,
              ch.w,
              20,
              10,
              ch.owned ? '#dcfce7' : '#f1f5f9'
            );
            strokeRoundRect(
              ctx,
              chipX + 0.5,
              chipY + 0.5,
              ch.w - 1,
              19,
              9.5,
              ch.owned ? '#86efac' : '#cbd5e1',
              1
            );
            ctx.font = fontSpec(800, 9.2);
            ctx.fillStyle = ch.owned ? '#15803d' : '#64748b';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(truncateText(ctx, ch.label, ch.w - 10), chipX + ch.w * 0.5, chipY + 10.5);
            if (ch.owned) {
              const foundCard =
                s.livingRoster.find((c) => c.templateId === ch.id) ??
                s.heroicSpirits.find((c) => c.templateId === ch.id);
              const hitTop = Math.max(scrollRect.y, chipY);
              const hitBot = Math.min(sheetBottom, chipY + 20);
              if (foundCard && hitBot > hitTop + 3) {
                app.hits.addHit(`bond-member-${b.id}-${ch.id}`, chipX, hitTop, ch.w, hitBot - hitTop, () => {
                  app.audio.playClick();
                  app.openDossier(foundCard.uid);
                });
              }
            }
            chipX += ch.w + 5;
          }
          chipY += 24;
        }
      }
      curY += bp.cardH + 8;
    }
  }

  app.scrolls.drawScrollbar(ctx, scrollKey);
  ctx.restore();
  strokeRoundRect(ctx, 0.5, sheetTop + 0.5, vw - 1, sheetH, [6, 6, 0, 0], 'rgba(212, 162, 76, 0.55)', 1);
}
