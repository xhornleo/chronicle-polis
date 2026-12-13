import {
  COUNCIL_SEATS,
  formatNum,
  HEROIC_SPIRITS,
  HISTORICAL_BONDS,
  IDEOLOGY_BY_ID,
  POLICY_CARDS,
  STAT_META,
} from '../../core/gameData';
import { getLifePhase, shardsNeededForLevel } from '../../core/gameEngine';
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

const COUNCIL_SCROLL_PREFIX = 'drawer:council:';
const CULL_PAD = 40;
const RARITY_ORDER: Record<PersonCard['rarity'], number> = { SS: 5, S: 4, A: 3, B: 2, C: 1 };
const HERO_BY_ID = new Map(HEROIC_SPIRITS.map((h) => [h.id, h]));
const POLICY_BY_ID = new Map(POLICY_CARDS.map((p) => [p.id, p]));
const REL_BADGE = {
  rivalry: { zh: '宿敌', es: 'RIVAL', en: 'RIVAL', bg: '#fee2e2', fg: '#b91c1c', line: '#ef4444' },
  mentorship: { zh: '师承', es: 'MENTOR', en: 'MENTOR', bg: '#e0f2fe', fg: '#0369a1', line: '#0ea5e9' },
  alliance: { zh: '同盟', es: 'ALIANZA', en: 'ALLY', bg: '#fef3c7', fg: '#b45309', line: '#f59e0b' },
} as const;

interface BondLayoutPlan {
  bondIdx: number;
  rows: { id: string; label: string; owned: boolean; w: number }[][];
  cardH: number;
}

const rosterSortCache = { living: { key: '', list: [] as PersonCard[] }, spirits: { key: '', list: [] as PersonCard[] } };
let cachedBondsKey = '';
let cachedBondPlans: BondLayoutPlan[] = [];
let cachedBondsTotalH = 0;

export function sortRosterByRarity(cards: PersonCard[]): PersonCard[] {
  return [...cards].sort((a, b) => {
    const rd = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
    if (rd !== 0) return rd;
    if (b.level !== a.level) return b.level - a.level;
    const sum = (c: PersonCard) => Object.values(c.peakStats).reduce((acc, v) => acc + v, 0);
    return sum(b) - sum(a);
  });
}

function getSortedCached(slot: 'living' | 'spirits', cards: PersonCard[], trainCount: number): PersonCard[] {
  let sum = 0;
  for (const c of cards) sum += c.level + c.shards * 7;
  const key = cards.length ? `${cards.length}|${trainCount}|${sum}|${cards[0].uid}|${cards[cards.length - 1].uid}` : '0';
  const entry = rosterSortCache[slot];
  if (entry.key !== key || entry.list.length !== cards.length) {
    entry.key = key;
    entry.list = sortRosterByRarity(cards);
  }
  return entry.list;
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
  baseline: CanvasTextBaseline = 'middle',
  maxW?: number
): void {
  ctx.font = fontSpec(weight, size);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(maxW !== undefined ? truncateText(ctx, text, maxW) : text, x, y);
}

function addHitClip(
  app: NativeAppContext,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  minY: number,
  maxY: number,
  onTap: () => void,
  minSpan = 4
): void {
  const top = Math.max(minY, y);
  const bot = Math.min(maxY, y + h);
  if (bot > top + minSpan) app.hits.addHit(id, x, top, w, bot - top, onTap);
}

function drawCardGridItem(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  card: PersonCard,
  x: number,
  y: number,
  w: number,
  h: number,
  minY: number,
  maxY: number,
  prefix: string
): void {
  drawTcgCard(ctx, card, x, y, w, h, {
    lang: app.lang,
    compact: false,
    showGlow: true,
    extraFooterHeight: 34,
    getHeadshot: (c) => app.getPortraitCanvas(c, 'headshot'),
  });

  if (prefix === 'spirit' && card.uid === app.engine.getActiveBattleSpirit()?.uid) {
    const badgeTxt = app.tr('war.spirit_badge');
    ctx.font = fontSpec(900, 8.2);
    const bw = Math.max(44, Math.ceil(ctx.measureText(badgeTxt).width) + 10);
    const bx = Math.round(x + w - bw - 6.5);
    const by = Math.round(y + 25);
    drawLinearPill(ctx, bx, by, bw, 15, ['#f59e0b', '#b45309'], { radius: 7.5, borderColor: '#fef08a', borderWidth: 1 });
    txt(ctx, badgeTxt, bx + bw * 0.5, by + 7.8, 900, 8.0, '#ffffff', 'center', 'middle');
  }

  addHitClip(app, `${prefix}-card-${card.uid}`, x, y, w, h, minY, maxY, () => {
    app.audio.playClick();
    app.openDossier(card.uid);
  });

  const canStar = card.shards >= shardsNeededForLevel(card.level);
  const trainCost = app.engine.getTrainCost(card);
  const canTrain = app.state.gold >= trainCost && card.level < 30;
  const btnY = y + h - 32;
  const availW = w - 12;

  const drawTrainBtn = (tx: number, tw: number, fontSize: number) => {
    drawGlossyButton(ctx, tx, btnY, tw, 26, {
      label: app.tr('card.train_btn', { cost: formatNum(trainCost) }),
      colors: canTrain ? ['#1ea34e', '#15803d'] : ['#e2e8f0', '#cbd5e1'],
      textColor: canTrain ? '#ffffff' : '#64748b',
      borderColor: canTrain ? 'rgba(187, 247, 208, 0.65)' : 'rgba(148, 163, 184, 0.4)',
      radius: 7,
      fontSize,
      fontWeight: 900,
      disabled: !canTrain,
      vertical: true,
    });
    addHitClip(app, `${prefix}-train-${card.uid}`, tx, btnY, tw, 26, minY, maxY, () => {
      if (!canTrain) return;
      const before = app.engine.getArmyPower();
      if (!app.engine.trainCard(card.uid)) return;
      app.audio.playTrainUp();
      app.spawnFloatText(tx + tw * 0.5, btnY - 6, app.tr('fx.train_pop'), '#fde047', 0.92);
      app.spawnParticles(tx + tw * 0.5, btnY, 14, ['#fbbf24', '#4ade80', '#ffffff'], 100);
      const diff = app.engine.getArmyPower() - before;
      if (diff > 0) app.showPowerSurge(diff);
      app.saveNow(false);
    }, 2);
  };

  if (canStar) {
    const starW = Math.round(availW * 0.36);
    drawGlossyButton(ctx, x + 6, btnY, starW, 26, {
      label: app.tr('card.star_short'),
      colors: ['#df9323', '#b86c0e'],
      textColor: '#ffffff',
      borderColor: 'rgba(254, 240, 138, 0.7)',
      radius: 7,
      fontSize: 9.8,
      fontWeight: 900,
      vertical: true,
    });
    addHitClip(app, `${prefix}-star-${card.uid}`, x + 6, btnY, starW, 26, minY, maxY, () => {
      const before = app.engine.getArmyPower();
      if (!app.engine.upgradeCard(card.uid)) return;
      app.audio.playTrainUp();
      const diff = app.engine.getArmyPower() - before;
      app.showPowerSurge(diff > 0 ? diff : 1, diff > 0 ? undefined : app.tr('fx.star_breakthrough'));
      app.spawnParticles(x + w * 0.5, btnY, 14, ['#fde047', '#f59e0b', '#ffffff'], 110);
      app.saveNow(false);
    }, 2);
    drawTrainBtn(x + 10 + starW, availW - starW - 4, 9.8);
  } else {
    drawTrainBtn(x + 6, availW, 10.5);
  }
}

function drawCardGrid(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  cards: PersonCard[],
  startY: number,
  padX: number,
  cardW: number,
  cardH: number,
  cullTop: number,
  cullBot: number,
  minY: number,
  maxY: number,
  prefix: string
): void {
  const stride = cardH + 8;
  const totalRows = Math.ceil(cards.length / 2);
  const first = Math.max(0, Math.floor((cullTop - startY) / stride));
  const last = Math.min(totalRows - 1, Math.ceil((cullBot - startY) / stride));
  for (let row = first; row <= last; row++) {
    const cy = startY + row * stride;
    if (cy + cardH < cullTop || cy > cullBot) continue;
    for (let col = 0; col < 2; col++) {
      const idx = row * 2 + col;
      if (idx >= cards.length) break;
      drawCardGridItem(ctx, app, cards[idx], padX + col * (cardW + 8), cy, cardW, cardH, minY, maxY, prefix);
    }
  }
}

export function renderCouncilDrawer(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const { width: vw } = app.viewport;
  const { sheetTop, sheetBottom, sheetH } = getDrawerMetrics(app);
  const s = app.state;
  const subTab = app.councilSubTab;
  const scrollKey = `${COUNCIL_SCROLL_PREFIX}${subTab}`;

  drawShadowCard(ctx, 0, sheetTop, vw, sheetH, {
    bg: UI_COLORS.sheetBg,
    borderColor: '#B8893A',
    borderWidth: 1.4,
    radius: [6, 6, 0, 0],
    shadowColor: 'rgba(10, 6, 3, 0.45)',
    shadowBlur: 14,
    shadowOffsetY: -4,
  });
  app.hits.addHit('council-sheet-bg', 0, sheetTop, vw, sheetH, () => {});

  const padX = 12;
  const innerW = vw - 24;
  const scrollRect = { x: 0, y: sheetTop + 2, w: vw, h: sheetH - 2 };
  const activeBonds = app.engine.getActiveBonds();
  const segTabs: { id: NativeCouncilSubTab; label: string }[] = [
    { id: 'seats', label: app.tr('council.tab_living', { count: s.livingRoster.length }) },
    { id: 'pantheon', label: app.tr('council.tab_spirits', { count: s.heroicSpirits.length }) },
    { id: 'bonds', label: app.tr('council.tab_bonds', { active: activeBonds.length, total: HISTORICAL_BONDS.length }) },
  ];

  const cardW = (innerW - 8) * 0.5;
  const cardH = Math.round(cardW * 1.54);
  const ownedSet = new Set(s.everOwnedTemplateIds);

  let totalContentH = 58;
  let livingSorted: PersonCard[] = [];
  let spiritsSorted: PersonCard[] = [];
  let bondPlans: BondLayoutPlan[] = [];

  if (subTab === 'seats') {
    livingSorted = getSortedCached('living', s.livingRoster, s.totalTrainCount);
    const rows = Math.ceil(livingSorted.length / 2);
    totalContentH += 342 + (rows > 0 ? rows * cardH + (rows - 1) * 8 : 0);
  } else if (subTab === 'pantheon') {
    spiritsSorted = getSortedCached('spirits', s.heroicSpirits, s.totalTrainCount);
    const rows = Math.ceil(spiritsSorted.length / 2);
    totalContentH += 96 + (rows > 0 ? rows * cardH + (rows - 1) * 8 : 118);
  } else {
    const bondsKey = `${Math.round(innerW)}|${app.lang}|${s.everOwnedTemplateIds.join(',')}`;
    if (bondsKey === cachedBondsKey && cachedBondPlans.length === HISTORICAL_BONDS.length) {
      bondPlans = cachedBondPlans;
    } else {
      ctx.font = fontSpec(800, 9.2);
      const maxRowW = innerW - 20;
      bondPlans = HISTORICAL_BONDS.map((b, idx) => {
        const rows: { id: string; label: string; owned: boolean; w: number }[][] = [[]];
        let rowW = 0;
        for (const mId of b.memberIds) {
          const hero = HERO_BY_ID.get(mId);
          const owned = ownedSet.has(mId);
          const label = `${owned ? '✓ ' : ''}${hero ? app.t(hero.name) : mId}`;
          const chipW = Math.min(maxRowW, ctx.measureText(label).width + 16);
          if (rows[rows.length - 1].length > 0 && rowW + 5 + chipW > maxRowW) {
            rows.push([{ id: mId, label, owned, w: chipW }]);
            rowW = chipW;
          } else {
            rows[rows.length - 1].push({ id: mId, label, owned, w: chipW });
            rowW += (rows[rows.length - 1].length > 1 ? 5 : 0) + chipW;
          }
        }
        return { bondIdx: idx, rows, cardH: (b.lore ? 64 : 48) + rows.length * 22 + (rows.length - 1) * 4 + 8 };
      });
      cachedBondsKey = bondsKey;
      cachedBondPlans = bondPlans;
      cachedBondsTotalH = bondPlans.reduce((sum, bp) => sum + bp.cardH + 8, 0);
    }
    totalContentH += 80 + cachedBondsTotalH;
  }

  const scrollState = app.scrolls.configure(scrollKey, scrollRect, totalContentH);
  const cullTop = scrollRect.y - CULL_PAD;
  const cullBot = sheetBottom + CULL_PAD;
  const inView = (y: number, h: number) => y + h >= cullTop && y <= cullBot;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, sheetTop, vw, sheetH, [6, 6, 0, 0]);
  ctx.clip();

  let curY = sheetTop + 12 - scrollState.offset;

  // 3-Tab Segmented Pill Bar
  if (inView(curY, 36)) {
    fillRoundRect(ctx, padX, curY, innerW, 36, 11, '#e6dfd1');
    strokeRoundRect(ctx, padX + 0.5, curY + 0.5, innerW - 1, 35, 10.5, '#d9d0be', 1);
    const pillW = (innerW - 12) / 3;
    segTabs.forEach((tb, idx) => {
      const px = padX + 3 + idx * (pillW + 3);
      const isAct = subTab === tb.id;
      if (isAct) {
        drawShadowCard(ctx, px, curY + 3, pillW, 30, {
          bg: '#ffffff',
          borderColor: 'rgba(228, 221, 208, 0.5)',
          borderWidth: 0.8,
          radius: 8,
          shadowColor: 'rgba(32, 24, 12, 0.12)',
          shadowBlur: 5,
          shadowOffsetY: 2,
        });
      }
      txt(ctx, tb.label, px + pillW * 0.5, curY + 18.5, 800, 10.2, isAct ? '#9a5d0a' : '#64748b', 'center', 'middle', pillW - 6);
      addHitClip(app, `council-seg-${tb.id}`, px, curY + 3, pillW, 30, scrollRect.y, sheetBottom, () => {
        app.audio.playClick();
        app.councilSubTab = tb.id;
        app.markDirty();
      });
    });
  }
  curY += 46;

  if (subTab === 'seats') {
    // Policies Banner
    if (inView(curY, 46)) {
      drawLinearPill(ctx, padX, curY, innerW, 46, ['#fffbeb', '#f6efe0'], { radius: 13, borderColor: '#e5c37a', borderWidth: 1.2 });
      const swapTxt = app.tr('council.policy_swap');
      ctx.font = fontSpec(800, 10.8);
      const swapW = Math.max(54, ctx.measureText(swapTxt).width + 20);
      const swapX = padX + innerW - 10 - swapW;
      drawGlossyButton(ctx, swapX, curY + 9, swapW, 28, {
        label: swapTxt,
        colors: ['#df9323', '#b86c0e'],
        textColor: '#ffffff',
        borderColor: 'rgba(254, 240, 138, 0.6)',
        radius: 8,
        fontSize: 10.8,
        fontWeight: 800,
        vertical: true,
      });
      const polNames = (['military', 'economic', 'science'] as PolicySlotType[])
        .map((sl) => POLICY_BY_ID.get(s.activePolicies[sl]))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .map((p) => app.t(p.name))
        .join(' · ');
      const ideoPrefix = s.ideologyId ? `【${app.t(IDEOLOGY_BY_ID[s.ideologyId].name)}】· ` : '';
      const textW = swapX - padX - 19;
      txt(ctx, app.tr('council.policy_label'), padX + 11, curY + 8, 900, 9.5, '#b45309', 'left', 'top', textW);
      txt(ctx, `${ideoPrefix}${polNames}`, padX + 11, curY + 23, 800, 11, UI_COLORS.ink, 'left', 'top', textW);
      addHitClip(app, 'council-open-policies', padX, curY, innerW, 46, scrollRect.y, sheetBottom, () => {
        app.audio.playClick();
        app.openModal({ kind: 'policy' });
      });
    }
    curY += 58;

    // Six Council Seats Header + Auto-Seat
    if (inView(curY, 26)) {
      const autoLabel = app.tr('council.auto_seat');
      ctx.font = fontSpec(800, 10.8);
      const autoW = Math.max(72, ctx.measureText(autoLabel).width + 20);
      const autoX = padX + innerW - autoW;
      txt(ctx, app.tr('council.six_seats').toUpperCase(), padX, curY + 13, 800, 10.5, '#6b5a3e', 'left', 'middle', autoX - padX - 8);
      drawGlossyButton(ctx, autoX, curY, autoW, 26, {
        label: autoLabel,
        colors: ['#df9323', '#b86c0e'],
        textColor: '#ffffff',
        borderColor: 'rgba(254, 240, 138, 0.6)',
        radius: 8,
        fontSize: 10.5,
        fontWeight: 800,
        vertical: true,
      });
      addHitClip(app, 'council-auto-seat', autoX, curY, autoW, 26, scrollRect.y, sheetBottom, () => {
        const before = app.engine.getArmyPower();
        app.engine.autoAssignBestCouncil();
        app.audio.playTrainUp();
        const diff = app.engine.getArmyPower() - before;
        if (diff > 0) app.showPowerSurge(diff);
        app.saveNow(false);
      });
    }
    curY += 34;

    // 6 Council Seat Grid + Resonance Filaments
    const seatW = (innerW - 6) * 0.5;
    const seatH = 58;
    const resPairs = app.engine.getCouncilResonancePairs();
    const resSet = new Set<string>();
    for (const rp of resPairs) { resSet.add(rp.seatA); resSet.add(rp.seatB); }
    const centers = new Map<string, { x: number; y: number }>();

    COUNCIL_SEATS.forEach((seat, idx) => {
      const sx = padX + (idx % 2) * (seatW + 6);
      const sy = curY + Math.floor(idx / 2) * 64;
      centers.set(seat.id, { x: sx + seatW * 0.5, y: sy + 29 });
      if (!inView(sy, seatH)) return;

      const card = app.engine.getCouncilCard(seat.id);
      const score = app.engine.getSeatScore(seat.id);
      const isRes = Boolean(card && resSet.has(seat.id));
      const isPrime = Boolean(card && getLifePhase(card) === 'peak');
      drawShadowCard(ctx, sx, sy, seatW, seatH, {
        bg: isRes || isPrime ? '#fffdf5' : '#ffffff',
        borderColor: isRes ? '#f59e0b' : isPrime ? '#d97706' : UI_COLORS.cardBorder,
        borderWidth: isRes || isPrime ? 1.5 : 1,
        radius: 11,
        shadowColor: isRes ? 'rgba(245, 158, 11, 0.16)' : 'rgba(32, 26, 16, 0.04)',
        shadowBlur: isRes ? 8 : 5,
        shadowOffsetY: 2,
      });

      const avX = sx + 8;
      const avY = sy + 9;
      if (card) {
        const hs = app.getPortraitCanvas(card, 'headshot');
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(avX, avY, 40, 40, 8);
        ctx.clip();
        ctx.drawImage(hs, 0, 0, hs.width, hs.height, avX, avY, 40, 40);
        ctx.restore();
        strokeRoundRect(ctx, avX + 0.5, avY + 0.5, 39, 39, 7.5, isRes ? '#f59e0b' : 'rgba(0,0,0,0.14)', isRes ? 1.5 : 1);
      } else {
        ctx.save();
        ctx.strokeStyle = '#cfc5b4';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.roundRect(avX + 0.75, avY + 0.75, 38.5, 38.5, 7);
        ctx.stroke();
        ctx.restore();
        txt(ctx, '+', avX + 20, avY + 20.5, 700, 17, '#94a3b8', 'center');
      }

      const tx = avX + 47;
      const tw = sx + seatW - 8 - tx;
      txt(ctx, isRes ? `✦ ${app.t(seat.name)}` : app.t(seat.name), tx, sy + 8, 800, 9.5, isRes ? '#d97706' : '#b4690e', 'left', 'top', tw);
      txt(ctx, card ? app.t(card.name) : app.tr('council.tap_seat'), tx, sy + 22, 800, 11, UI_COLORS.ink, 'left', 'top', tw);
      drawDualToneText(ctx, tx, sy + 43, `${app.t(STAT_META[seat.stat].short)} `, `${isPrime ? '★' : ''}${score}${card ? ` · ${card.currentAge}/${card.lifespan}y` : ''}`, {
        primaryColor: '#64748b',
        secondaryColor: isRes || isPrime ? '#b45309' : '#334155',
        primaryFont: fontSpec(600, 9.3),
        secondaryFont: fontSpec(800, 9.3),
        align: 'left',
        baseline: 'middle',
      });
      addHitClip(app, `council-seat-${seat.id}`, sx, sy, seatW, seatH, scrollRect.y, sheetBottom, () => {
        app.audio.playClick();
        app.openModal({ kind: 'seatPicker', seatId: seat.id });
      });
    });

    if (resPairs.length > 0 && inView(curY, 174)) {
      ctx.save();
      for (const rp of resPairs) {
        const pA = centers.get(rp.seatA);
        const pB = centers.get(rp.seatB);
        if (!pA || !pB) continue;
        const relCol = (REL_BADGE[rp.bond.relationType ?? 'alliance'] ?? REL_BADGE.alliance).line;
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

        const mx = (pA.x + pB.x) * 0.5;
        const my = (pA.y + pB.y) * 0.5;
        const resPct = s.civOrigin === 'river_cradle' ? 19 : 15;
        const label = `✦ ${app.t(rp.bond.name)} +${resPct}%`;
        ctx.globalAlpha = 0.96;
        ctx.font = fontSpec(900, 8.2);
        const lw = Math.min(innerW - 24, ctx.measureText(label).width + 14);
        fillRoundRect(ctx, mx - lw * 0.5, my - 9, lw, 18, 9, '#1c1208');
        strokeRoundRect(ctx, mx - lw * 0.5, my - 9, lw, 18, 9, relCol, 1.3);
        txt(ctx, label, mx, my + 0.5, 900, 8.2, '#fef08a', 'center', 'middle', lw - 8);
      }
      ctx.restore();
    }
    curY += 200;

    if (inView(curY, 20)) txt(ctx, app.tr('council.living_roster').toUpperCase(), padX, curY + 10, 800, 10.5, '#6b5a3e');
    curY += 28;
    drawCardGrid(ctx, app, livingSorted, curY, padX, cardW, cardH, cullTop, cullBot, scrollRect.y, sheetBottom, 'living');
  } else if (subTab === 'pantheon') {
    // Pantheon Banner
    if (inView(curY, 64)) {
      drawLinearPill(ctx, padX, curY, innerW, 64, ['#2b1e10', '#181526'], { radius: 13, borderColor: '#e5ab3c', borderWidth: 1.5 });
      txt(ctx, app.tr('council.spirit_city', { pct: app.engine.getTotalSpiritCityPct() }), padX + 12, curY + 19, 900, 11.2, '#fde047', 'left', 'middle', innerW * 0.48);
      txt(ctx, app.tr('council.spirit_war', { pct: app.engine.getTotalSpiritWarPct() }), padX + innerW - 12, curY + 19, 900, 11.2, '#fca5a5', 'right', 'middle', innerW * 0.48);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.24)';
      ctx.fillRect(padX + 12, curY + 34, innerW - 24, 1);
      txt(ctx, app.tr('council.spirit_only_war_rule'), padX + innerW * 0.5, curY + 49, 700, 9.6, '#fef3c7', 'center', 'middle', innerW - 20);
    }
    curY += 74;

    if (spiritsSorted.length === 0) {
      if (inView(curY, 114)) {
        drawShadowCard(ctx, padX, curY, innerW, 114, { bg: '#fffdf7', borderColor: '#e5c37a', borderWidth: 1.3, radius: 14, shadowColor: 'rgba(180, 120, 16, 0.08)', shadowBlur: 8, shadowOffsetY: 3 });
        txt(ctx, `✦ ${app.tr('council.pantheon_empty_title')}`, padX + innerW * 0.5, curY + 18, 900, 12.5, '#92400e', 'center', 'top', innerW - 24);
        drawWrappedText(ctx, app.tr('council.pantheon_empty_body'), padX + innerW * 0.5, curY + 42, innerW - 28, 16, {
          align: 'center',
          font: fontSpec(600, 10.6),
          color: '#475569',
          maxLines: 3,
        });
      }
    } else {
      drawCardGrid(ctx, app, spiritsSorted, curY, padX, cardW, cardH, cullTop, cullBot, scrollRect.y, sheetBottom, 'spirit');
    }
  } else {
    // 500 Historical Codex + Bonds
    const codexCount = ownedSet.size;
    const codexTotal = HEROIC_SPIRITS.length;
    if (inView(curY, 52)) {
      drawLinearPill(ctx, padX, curY, innerW, 52, ['#1e293b', '#0f172a'], { radius: 13, borderColor: '#38bdf8', borderWidth: 1.5 });
      txt(ctx, app.tr('council.codex_title'), padX + 12, curY + 18, 900, 11, '#7dd3fc');
      txt(ctx, `${codexCount} / ${codexTotal} (${Math.round((codexCount / Math.max(1, codexTotal)) * 100)}%)`, padX + innerW - 12, curY + 18, 900, 12, '#fde047', 'right');
      fillRoundRect(ctx, padX + 12, curY + 34, innerW - 24, 6, 3, 'rgba(148, 163, 184, 0.28)');
      if (codexCount > 0) drawLinearPill(ctx, padX + 12, curY + 34, Math.max(6, (innerW - 24) * (codexCount / Math.max(1, codexTotal))), 6, ['#f59e0b', '#fde047'], { radius: 3 });
    }
    curY += 62;

    const cardByTpl = new Map<string, PersonCard>();
    for (const c of s.heroicSpirits) if (c.templateId) cardByTpl.set(c.templateId, c);
    for (const c of s.livingRoster) if (c.templateId) cardByTpl.set(c.templateId, c);

    for (const bp of bondPlans) {
      const b = HISTORICAL_BONDS[bp.bondIdx];
      const by = curY;
      if (inView(by, bp.cardH)) {
        const ownedMembers = b.memberIds.filter((id) => ownedSet.has(id)).length;
        const isDone = ownedMembers === b.memberIds.length;
        if (isDone) {
          drawLinearPill(ctx, padX, by, innerW, bp.cardH, ['#fffbeb', '#fef3c7'], { radius: 12, borderColor: '#f59e0b', borderWidth: 1.5 });
        } else {
          drawShadowCard(ctx, padX, by, innerW, bp.cardH, { bg: '#ffffff', borderColor: '#e2d8c5', borderWidth: 1.5, radius: 12, shadowColor: 'rgba(32, 26, 16, 0.05)', shadowBlur: 5, shadowOffsetY: 2 });
        }

        const rb = REL_BADGE[b.relationType ?? 'alliance'] ?? REL_BADGE.alliance;
        const relTag = app.lang === 'zh' ? rb.zh : app.lang === 'es' ? rb.es : rb.en;
        ctx.font = fontSpec(900, 12);
        const titleStr = truncateText(ctx, app.t(b.name), innerW - 134);
        txt(ctx, titleStr, padX + 11, by + 16, 900, 12, UI_COLORS.ink);
        const badgeX = padX + 16 + ctx.measureText(titleStr).width;
        ctx.font = fontSpec(800, 8.2);
        const badgeW = Math.max(32, ctx.measureText(relTag).width + 10);
        fillRoundRect(ctx, badgeX, by + 8.5, badgeW, 15, 7.5, rb.bg);
        txt(ctx, relTag, badgeX + badgeW * 0.5, by + 16.5, 800, 8.2, rb.fg, 'center');
        txt(ctx, isDone ? app.tr('council.bond_active') : `${ownedMembers}/${b.memberIds.length}`, padX + innerW - 11, by + 16, 900, 10.2, isDone ? '#15803d' : '#b45309', 'right');

        const comboPct = b.comboBonusPct ? Math.round(b.comboBonusPct * 100) : 0;
        const comboStr = comboPct
          ? app.lang === 'zh' ? ` · 合击大招 +${comboPct}%` : app.lang === 'es' ? ` · Definitiva +${comboPct}%` : ` · Combo Ult +${comboPct}%`
          : '';
        txt(ctx, `✦ ${app.t(b.desc)}${comboStr}`, padX + 11, by + 33, 800, 9.8, '#b45309', 'left', 'middle', innerW - 22);

        let chipY = by + 46;
        if (b.lore) {
          txt(ctx, app.t(b.lore), padX + 11, by + 48, 500, 9.1, '#64748b', 'left', 'middle', innerW - 22);
          chipY = by + 61;
        }

        for (const row of bp.rows) {
          let chipX = padX + 11;
          for (const ch of row) {
            fillRoundRect(ctx, chipX, chipY, ch.w, 20, 10, ch.owned ? '#dcfce7' : '#f1f5f9');
            strokeRoundRect(ctx, chipX + 0.5, chipY + 0.5, ch.w - 1, 19, 9.5, ch.owned ? '#86efac' : '#cbd5e1', 1);
            txt(ctx, ch.label, chipX + ch.w * 0.5, chipY + 10.5, 800, 9.2, ch.owned ? '#15803d' : '#64748b', 'center', 'middle', ch.w - 10);
            if (ch.owned) {
              const foundCard = cardByTpl.get(ch.id);
              if (foundCard) {
                addHitClip(app, `bond-member-${b.id}-${ch.id}`, chipX, chipY, ch.w, 20, scrollRect.y, sheetBottom, () => {
                  app.audio.playClick();
                  app.openDossier(foundCard.uid);
                }, 3);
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
