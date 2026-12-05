import { EventTouch, Label, Mask, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import {
  AGES,
  COUNCIL_SEATS,
  FORMATIONS,
  HEROIC_SPIRITS,
  HISTORICAL_BONDS,
  POLICY_CARDS,
  STAT_META,
  TECH_NODES,
} from '../../core/gameData';
import { GameEngine, shardsNeededForLevel } from '../../core/gameEngine';
import { t, tr } from '../../core/i18n';
import { CouncilSeatId, FormationId, PersonCard, PolicySlotType, TechLane } from '../../core/types';
import { WAR_MAP_H, WAR_MAP_W, WAR_RIVAL_NODES } from '../../core/warMapRenderer';
import { getHeadshotSpriteFrame } from '../CocosArtBridge';
import { buildTcgCardNode } from './tcgCard';
import {
  attachSpriteFrame,
  fmtCompact,
  formationAdvantage,
  listenTap,
  makeBtn,
  makeLabel,
  makeNode,
  makePanel,
  makeProgressBar,
  makeScrollContainer,
  sortRosterByRarity,
} from './uiKit';

export type CouncilSubTab = 'seats' | 'pantheon' | 'bonds';

export interface LiveWarHudHandles {
  allyHpLbl: Label | null;
  foeHpLbl: Label | null;
  setAllyPct: ((pct: number) => void) | null;
  setFoePct: ((pct: number) => void) | null;
  ultStatusLbl: Label | null;
  ultPctLbl: Label | null;
  setUltPct: ((pct: number, fillHex?: string) => void) | null;
}

export interface CouncilDrawerCallbacks {
  onSelectSubTab: (tab: CouncilSubTab) => void;
  onOpenPolicies: () => void;
  onAutoSeat: () => void;
  onTapSeat: (seatId: CouncilSeatId) => void;
  onInspectCard: (card: PersonCard) => void;
  onTrainCard: (card: PersonCard) => void;
  onStarUpCard: (card: PersonCard) => void;
}

export function renderCouncilDrawerView(
  sheet: Node,
  sheetH: number,
  engine: GameEngine,
  subTab: CouncilSubTab,
  scrollOffsets: Record<string, number>,
  cb: CouncilDrawerCallbacks
): void {
  const s = engine.state;
  const lang = s.lang;
  const activeBonds = engine.getActiveBonds();
  const topY = sheetH / 2 - 36;

  // Single-row 3-Tab Segmented Control (Living | SS Spirits | Bonds)
  const segBar = makePanel(sheet, 'CouncilSegBar', 0, topY, 656, 54, '#E6DFD1', 14, '#D9D0BE', 1.5);
  const segs: { id: CouncilSubTab; label: string; x: number }[] = [
    { id: 'seats', label: tr('council.tab_living', { count: s.livingRoster.length }, lang), x: -214 },
    { id: 'pantheon', label: tr('council.tab_spirits', { count: s.heroicSpirits.length }, lang), x: 0 },
    { id: 'bonds', label: tr('council.tab_bonds', { active: activeBonds.length, total: HISTORICAL_BONDS.length }, lang), x: 214 },
  ];
  segs.forEach((sg) => {
    const active = subTab === sg.id;
    makeBtn(
      segBar,
      `Seg_${sg.id}`,
      sg.x,
      0,
      208,
      44,
      sg.label,
      active ? '#FFFFFF' : '#E6DFD1',
      active ? '#9A5D0A' : '#64748B',
      () => cb.onSelectSubTab(sg.id),
      active ? '#E5C37A' : undefined,
      16,
      10
    );
  });

  const bodyTop = topY - 36;
  const bodyBot = -sheetH / 2 + 12;
  const viewH = Math.max(320, bodyTop - bodyBot);
  const viewCy = (bodyTop + bodyBot) / 2;

  const makeCardActions = (c: PersonCard) => {
    const need = shardsNeededForLevel(c.level);
    const trainCost = engine.getTrainCost(c);
    const canTrain = s.gold >= trainCost && c.level < 30;
    const acts = [];
    if (c.shards >= need) {
      acts.push({
        text: tr('card.star_short', undefined, lang),
        fillHex: '#D97706',
        inkHex: '#FFFFFF',
        onClick: () => cb.onStarUpCard(c),
      });
    }
    acts.push({
      text: tr('card.train_btn', { cost: fmtCompact(trainCost) }, lang),
      fillHex: '#15803D',
      inkHex: '#FFFFFF',
      disabled: !canTrain,
      onClick: () => cb.onTrainCard(c),
    });
    return acts;
  };

  if (subTab === 'seats') {
    const sorted = sortRosterByRarity(s.livingRoster);
    const cardW = 312;
    const cardH = 384;
    const cardGap = 14;
    const rows = Math.max(1, Math.ceil(sorted.length / 2));
    const contentH = 444 + rows * (cardH + cardGap) + 24;

    const { content } = makeScrollContainer(
      sheet,
      'CouncilLivingScroll',
      0,
      viewCy,
      660,
      viewH,
      contentH,
      scrollOffsets.councilSeats ?? 0,
      (off) => {
        scrollOffsets.councilSeats = off;
      }
    );

    let y = -12;

    // Active Government Policies Summary Bar
    const activePolNames = (['military', 'economic', 'science'] as PolicySlotType[])
      .map((sl) => POLICY_CARDS.find((p) => p.id === s.activePolicies[sl]))
      .filter(Boolean)
      .map((p) => t(p!.name, lang))
      .join(' · ');
    const polBar = makePanel(content, 'PolicySummary', 0, y - 40, 646, 78, '#FFFBEB', 14, '#E5C37A', 2);
    makeLabel(polBar, 'PL', -74, 15, 470, 26, 16, '#B45309', Label.HorizontalAlign.LEFT, true).string = tr(
      'council.policy_label',
      undefined,
      lang
    );
    makeLabel(polBar, 'PV', -74, -15, 470, 28, 17, '#18202F', Label.HorizontalAlign.LEFT, true).string = activePolNames;
    makeBtn(polBar, 'SwapPol', 240, 0, 128, 48, tr('council.policy_swap', undefined, lang), '#D97706', '#FFFFFF', cb.onOpenPolicies, undefined, 17, 10);
    y -= 92;

    // Six Council Seats Header + Auto-Seat button
    makeLabel(content, 'SixHdr', -100, y - 18, 440, 32, 18, '#6B5A3E', Label.HorizontalAlign.LEFT, true).string = tr(
      'council.six_seats',
      undefined,
      lang
    );
    makeBtn(content, 'AutoSeatBtn', 238, y - 18, 166, 44, tr('council.auto_seat', undefined, lang), '#D97706', '#FFFFFF', cb.onAutoSeat, '#FDE68A', 16, 10);
    y -= 48;

    // 2x3 Grid of Council Seats with crisp LEGO Headshots!
    const seatW = 316;
    const seatH = 84;
    const seatGap = 12;
    COUNCIL_SEATS.forEach((seat, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const sx = col === 0 ? -(seatW / 2 + seatGap / 2) : seatW / 2 + seatGap / 2;
      const sy = y - seatH / 2 - row * (seatH + seatGap);
      const card = engine.getCouncilCard(seat.id);
      const score = engine.getSeatScore(seat.id);

      const box = makePanel(content, `Seat_${seat.id}`, sx, sy, seatW, seatH, '#FFFFFF', 14, '#DFD7C7', 1.5);
      if (card) {
        const avMask = makeNode(box, 'AvM', 64, 64, -seatW / 2 + 42, 0);
        avMask.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        attachSpriteFrame(avMask, 'Head', getHeadshotSpriteFrame(card), 0, 0, 64, 64);
      } else {
        const emp = makePanel(box, 'Empty', -seatW / 2 + 42, 0, 64, 64, '#F1ECE0', 10, '#CFC5B4', 1.5);
        makeLabel(emp, 'Plus', 0, 0, 50, 50, 30, '#94A3B8', Label.HorizontalAlign.CENTER, true).string = '+';
      }

      makeLabel(box, 'SN', 34, 22, 224, 22, 14, '#B4690E', Label.HorizontalAlign.LEFT, true).string = t(seat.name, lang);
      makeLabel(box, 'HN', 34, 0, 224, 24, 17, '#0F172A', Label.HorizontalAlign.LEFT, true).string = card
        ? t(card.name, lang)
        : tr('council.tap_seat', undefined, lang);
      makeLabel(box, 'HS', 34, -22, 224, 22, 14, '#64748B', Label.HorizontalAlign.LEFT, false).string =
        `${t(STAT_META[seat.stat].short, lang)} ${score}${card ? ` · ${Math.floor(card.currentAge)}/${card.lifespan}y` : ''}`;

      listenTap(box, () => cb.onTapSeat(seat.id));
    });

    y -= 3 * (seatH + seatGap) + 8;

    // Living Roster Header
    makeLabel(content, 'LivHdr', 0, y - 16, 636, 30, 18, '#6B5A3E', Label.HorizontalAlign.LEFT, true).string = tr(
      'council.living_roster',
      undefined,
      lang
    );
    y -= 38;

    // 2-Column Upright Collectible TCG Grid sorted SS -> S -> A -> B -> C
    sorted.forEach((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = col === 0 ? -(cardW / 2 + cardGap / 2) : cardW / 2 + cardGap / 2;
      const cy = y - cardH / 2 - row * (cardH + cardGap);
      buildTcgCardNode(content, {
        card: c,
        lang,
        w: cardW,
        h: cardH,
        x: cx,
        y: cy,
        onInspect: cb.onInspectCard,
        actions: makeCardActions(c),
      });
    });
    return;
  }

  if (subTab === 'pantheon') {
    const spirits = sortRosterByRarity(s.heroicSpirits);
    const cardW = 312;
    const cardH = 384;
    const cardGap = 14;
    const rows = Math.max(1, Math.ceil(spirits.length / 2));
    const contentH = 104 + rows * (cardH + cardGap) + 24;

    const { content } = makeScrollContainer(
      sheet,
      'CouncilSpiritsScroll',
      0,
      viewCy,
      660,
      viewH,
      contentH,
      scrollOffsets.councilSpirits ?? 0,
      (off) => {
        scrollOffsets.councilSpirits = off;
      }
    );

    const spCity = engine.getTotalSpiritCityPct();
    const spWar = engine.getTotalSpiritWarPct();
    const sum = makePanel(content, 'SpiritSum', 0, -44, 646, 66, '#231A14', 14, '#E5AB3C', 2);
    makeLabel(sum, 'SC', -154, 0, 296, 36, 18, '#FDE047', Label.HorizontalAlign.LEFT, true).string = tr(
      'council.spirit_city',
      { pct: spCity },
      lang
    );
    makeLabel(sum, 'SW', 154, 0, 296, 36, 18, '#FCA5A5', Label.HorizontalAlign.RIGHT, true).string = tr(
      'council.spirit_war',
      { pct: spWar },
      lang
    );

    const startY = -94;
    if (spirits.length === 0) {
      const emp = makePanel(content, 'NoSpirits', 0, startY - 90, 620, 140, '#FFFFFF', 16, '#E2D8C5', 1.5);
      makeLabel(emp, 'EST', 0, 0, 580, 96, 19, '#64748B', Label.HorizontalAlign.CENTER, false, true).string =
        lang === 'zh'
          ? '尚无已飞升的 SS 英灵。历史传奇寿终后将永久化灵护佑帝国并自动释放战场大招！'
          : 'No ascended SS Spirits yet. When SS Legends finish their mortal lifespan, they ascend permanently here!';
      return;
    }

    spirits.forEach((sp, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = col === 0 ? -(cardW / 2 + cardGap / 2) : cardW / 2 + cardGap / 2;
      const cy = startY - cardH / 2 - row * (cardH + cardGap);
      buildTcgCardNode(content, {
        card: sp,
        lang,
        w: cardW,
        h: cardH,
        x: cx,
        y: cy,
        onInspect: cb.onInspectCard,
        actions: makeCardActions(sp),
      });
    });
    return;
  }

  // Bonds & 500 Historical Figures Codex Tab
  const ownedSet = new Set(s.everOwnedTemplateIds);
  const codexCount = ownedSet.size;
  const codexTotal = HEROIC_SPIRITS.length;
  const codexPct = Math.round((codexCount / Math.max(1, codexTotal)) * 100);
  const bondH = 144;
  const bondGap = 12;
  const contentH = 114 + HISTORICAL_BONDS.length * (bondH + bondGap) + 24;

  const { content } = makeScrollContainer(
    sheet,
    'CouncilBondsScroll',
    0,
    viewCy,
    660,
    viewH,
    contentH,
    scrollOffsets.councilBonds ?? 0,
    (off) => {
      scrollOffsets.councilBonds = off;
    }
  );

  // 500 Codex Progress Box
  const codexBox = makePanel(content, 'CodexBox', 0, -52, 646, 86, '#0F172A', 16, '#38BDF8', 2);
  makeLabel(codexBox, 'CT', -126, 16, 360, 28, 19, '#7DD3FC', Label.HorizontalAlign.LEFT, true).string = tr(
    'council.codex_title',
    undefined,
    lang
  );
  makeLabel(codexBox, 'CV', 206, 16, 200, 28, 19, '#FDE047', Label.HorizontalAlign.RIGHT, true).string =
    `${codexCount} / ${codexTotal} (${codexPct}%)`;
  makeProgressBar(codexBox, 'CBar', 0, -18, 608, 14, codexPct, '#FFFFFF26', '#FBBF24');

  // All Historical Bonds
  let y = -110;
  HISTORICAL_BONDS.forEach((b) => {
    const ownedMembers = b.memberIds.filter((id) => ownedSet.has(id)).length;
    const isDone = ownedMembers === b.memberIds.length;
    const card = makePanel(
      content,
      `Bond_${b.id}`,
      0,
      y - bondH / 2,
      646,
      bondH,
      isDone ? '#FEF3C7' : '#FFFFFF',
      14,
      isDone ? '#F59E0B' : '#E2D8C5',
      isDone ? 2 : 1.5
    );
    makeLabel(card, 'BN', -84, 44, 440, 28, 20, '#18202F', Label.HorizontalAlign.LEFT, true).string = t(b.name, lang);
    makeLabel(card, 'BS', 226, 44, 160, 28, 17, isDone ? '#15803D' : '#B45309', Label.HorizontalAlign.RIGHT, true).string = isDone
      ? tr('council.bond_active', undefined, lang)
      : `${ownedMembers}/${b.memberIds.length}`;
    makeLabel(card, 'BD', 0, 12, 614, 26, 16, '#B45309', Label.HorizontalAlign.LEFT, true).string = `✦ ${t(b.desc, lang)}`;

    // Member chips
    const count = b.memberIds.length;
    const chipGap = 8;
    const chipW = Math.min(196, Math.floor((614 - chipGap * (count - 1)) / Math.max(1, count)));
    const totalChipsW = count * chipW + (count - 1) * chipGap;
    b.memberIds.forEach((mid, i) => {
      const hero = HEROIC_SPIRITS.find((h) => h.id === mid);
      const lbl = hero ? t(hero.name, lang) : mid;
      const owned = ownedSet.has(mid);
      const cx = -totalChipsW / 2 + chipW / 2 + i * (chipW + chipGap);
      const ch = makePanel(card, `M_${i}`, cx, -34, chipW, 38, owned ? '#DCFCE7' : '#F1F5F9', 19, owned ? '#86EFAC' : '#CBD5E1', 1.5);
      makeLabel(ch, 'MT', 0, 0, chipW - 12, 32, 15, owned ? '#15803D' : '#64748B', Label.HorizontalAlign.CENTER, true).string =
        `${owned ? '✓ ' : ''}${lbl}`;
    });

    y -= bondH + bondGap;
  });
}

// =========================================================================
// 3-COLUMN CONNECTED TECH TREE DRAWER (ALL 5 AGES + EUREKA -40%!)
// =========================================================================
export function renderTechDrawerView(
  sheet: Node,
  sheetH: number,
  engine: GameEngine,
  scrollOffsets: Record<string, number>,
  onUnlockTech: (techId: string) => void
): void {
  const s = engine.state;
  const lang = s.lang;
  const lanes: TechLane[] = ['civic', 'science', 'military'];
  const laneKeys: Record<TechLane, string> = {
    civic: 'tech.lane_civic',
    science: 'tech.lane_science',
    military: 'tech.lane_military',
  };
  const topY = sheetH / 2 - 28;

  // Fixed 3-column lane header bar
  const colW = 206;
  const colGap = 12;
  lanes.forEach((ln, idx) => {
    const cx = (idx - 1) * (colW + colGap);
    const pill = makePanel(sheet, `LaneH_${ln}`, cx, topY, colW, 40, '#EFE9DC', 10, '#D9D0BE', 1.5);
    makeLabel(pill, 'LT', 0, 0, colW - 10, 32, 17, '#6B5A3E', Label.HorizontalAlign.CENTER, true).string = tr(
      laneKeys[ln],
      undefined,
      lang
    );
  });

  const bodyTop = topY - 28;
  const bodyBot = -sheetH / 2 + 12;
  const viewH = Math.max(320, bodyTop - bodyBot);
  const viewCy = (bodyTop + bodyBot) / 2;

  const bandH = 278;
  const connH = 26;
  const contentH = AGES.length * bandH + (AGES.length - 1) * connH + 28;

  const { content } = makeScrollContainer(
    sheet,
    'TechTreeScroll',
    0,
    viewCy,
    662,
    viewH,
    contentH,
    scrollOffsets.tech ?? 0,
    (off) => {
      scrollOffsets.tech = off;
    }
  );

  let y = -10;
  AGES.forEach((age, ageIdx) => {
    const nodes = lanes.map((lane) => TECH_NODES.find((n) => n.ageIndex === ageIdx && n.lane === lane)!);

    // Vertical connecting pipes between Ages
    if (ageIdx > 0) {
      nodes.forEach((n, idx) => {
        const lit = Boolean(n.prereqId && s.unlockedTechIds.includes(n.prereqId));
        const cx = (idx - 1) * (colW + colGap);
        makePanel(content, `Conn_${ageIdx}_${idx}`, cx, y - connH / 2, 6, connH + 2, lit ? '#22C55E' : '#D5CBB8', 3);
      });
      y -= connH;
    }

    // Age Band Container
    const band = makePanel(content, `AgeBand_${ageIdx}`, 0, y - bandH / 2, 650, bandH, '#FFFFFFC8', 16, '#E5DED0', 1.5);
    makeLabel(band, 'AgeL', -156, bandH / 2 - 22, 310, 28, 17, '#9A5D0A', Label.HorizontalAlign.LEFT, true).string =
      `${t(age.name, lang)} · ${age.gridLabel}`;
    makeLabel(band, 'AgeR', 156, bandH / 2 - 22, 310, 28, 15, '#64748B', Label.HorizontalAlign.RIGHT, true).string = tr(
      'tech.age_req',
      { pop: fmtCompact(age.reqPop), tech: age.reqTechCount },
      lang
    );

    const nodeW = 202;
    const nodeH = 216;
    nodes.forEach((n, idx) => {
      const cx = (idx - 1) * (nodeW + 11);
      const done = s.unlockedTechIds.includes(n.id);
      const prereqMet = !n.prereqId || s.unlockedTechIds.includes(n.prereqId);
      const { sciCost, goldCost, hasEureka } = engine.getTechEffectiveCost(n);
      const canBuy = !done && prereqMet && s.science >= sciCost && s.gold >= goldCost;

      const bg = done ? '#F0FDF4' : canBuy ? '#FFFDF7' : '#F8FAFC';
      const border = done ? '#22C55E' : canBuy ? '#F59E0B' : hasEureka ? '#FBBF24' : '#DCD4C4';
      const nodeCard = makePanel(band, `TN_${n.id}`, cx, -18, nodeW, nodeH, bg, 14, border, done || canBuy ? 2.5 : 1.5);

      if (hasEureka && !done) {
        const ep = makePanel(nodeCard, 'Eur', 0, nodeH / 2 - 18, 160, 26, '#F59E0B', 13);
        makeLabel(ep, 'ET', 0, 0, 150, 22, 13, '#1C1306', Label.HorizontalAlign.CENTER, true).string = tr(
          'tech.eureka_badge',
          undefined,
          lang
        );
      }

      const iconChar: Record<string, string> = {
        wheat: '🌾',
        wall: '🏰',
        book: '📜',
        ship: '⛵',
        sword: '⚔',
        dome: '🏛',
        gear: '⚙',
        cannon: '💣',
        aqueduct: '🌉',
        lighthouse: '🗼',
      };
      const icBox = makePanel(nodeCard, 'Ico', 0, 48, 44, 44, done ? '#DCFCE7' : '#F5ECDA', 12);
      makeLabel(icBox, 'IT', 0, 0, 38, 38, 24, done ? '#15803D' : '#9A5D0A', Label.HorizontalAlign.CENTER, true).string =
        iconChar[n.icon] ?? '✦';

      makeLabel(nodeCard, 'Nm', 0, 6, nodeW - 14, 34, 17, '#0F172A', Label.HorizontalAlign.CENTER, true, true).string = t(n.name, lang);
      makeLabel(nodeCard, 'MapU', 0, -28, nodeW - 14, 30, 14, '#2563EB', Label.HorizontalAlign.CENTER, true, true).string = t(
        n.mapUnlockLabel,
        lang
      );

      if (!done && !hasEureka) {
        makeLabel(nodeCard, 'EH', 0, -56, nodeW - 14, 24, 12, '#B45309', Label.HorizontalAlign.CENTER, false).string = t(
          n.eurekaHint,
          lang
        );
      }

      const footTxt = done ? tr('tech.built', undefined, lang) : `${fmtCompact(sciCost)}S · ${fmtCompact(goldCost)}G`;
      const footCol = done ? '#15803D' : canBuy ? '#FFFFFF' : hasEureka ? '#B45309' : '#64748B';
      if (canBuy) {
        makeBtn(nodeCard, `Buy_${n.id}`, 0, -82, nodeW - 20, 36, footTxt, '#15803D', '#FFFFFF', () => onUnlockTech(n.id), '#86EFAC', 15, 10);
      } else {
        makeLabel(nodeCard, 'Cost', 0, -82, nodeW - 16, 30, 15, footCol, Label.HorizontalAlign.CENTER, true).string = footTxt;
      }

      if (!done) {
        listenTap(nodeCard, () => onUnlockTech(n.id));
      }
    });

    y -= bandH;
  });
}

// =========================================================================
// WAR TAB: LIVE 3D TACTICAL MAP + FORMATION COUNTERS + 10s 3D DIORAMA BATTLEFIELD!
// =========================================================================
export interface WarDrawerCallbacks {
  onSelectFormation: (f: FormationId) => void;
  onAttackRival: (rivalId: string) => void;
  onCloseBattle: () => void;
  onScoutFree: () => void;
  onAdOrders: () => void;
  onAdScout: () => void;
}

export function renderWarDrawerView(
  sheet: Node,
  sheetH: number,
  engine: GameEngine,
  selectedFormation: FormationId,
  warMapSf: SpriteFrame,
  battleSf: SpriteFrame,
  scrollOffsets: Record<string, number>,
  cb: WarDrawerCallbacks
): LiveWarHudHandles {
  const handles: LiveWarHudHandles = {
    allyHpLbl: null,
    foeHpLbl: null,
    setAllyPct: null,
    setFoePct: null,
    ultStatusLbl: null,
    ultPctLbl: null,
    setUltPct: null,
  };

  const s = engine.state;
  const lang = s.lang;
  const topY = sheetH / 2 - 32;

  // A. ACTIVE 10-SECOND 3D DIORAMA BATTLEFIELD VIEW
  if (s.liveBattle) {
    const b = s.liveBattle;
    makeLabel(sheet, 'BHdrL', -150, topY, 320, 34, 19, '#991B1B', Label.HorizontalAlign.LEFT, true).string = tr(
      'war.battlefield_title',
      undefined,
      lang
    );
    makeLabel(sheet, 'BHdrR', 160, topY, 300, 34, 19, '#1E293B', Label.HorizontalAlign.RIGHT, true).string = t(b.rival.name, lang);

    // Live 3D Diorama Battlefield Canvas Sprite (560x260 -> 648x302)
    const arenaW = 648;
    const arenaH = 302;
    const arenaY = topY - 180;
    const arenaFrame = makePanel(sheet, 'DioramaArenaFrame', 0, arenaY, arenaW + 6, arenaH + 6, '#1E293B', 16, '#9A6D38', 3);
    const arenaMask = makeNode(arenaFrame, 'ArenaMask', arenaW, arenaH, 0, 0);
    arenaMask.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
    attachSpriteFrame(arenaMask, 'LiveDioramaBattle', battleSf, 0, 0, arenaW, arenaH);

    // Dual HP Bars
    const hpY = arenaY - arenaH / 2 - 48;
    const allyPct = Math.max(0, Math.round((b.yourHp / Math.max(1, b.yourMaxHp)) * 100));
    const foePct = Math.max(0, Math.round((b.enemyHp / Math.max(1, b.enemyMaxHp)) * 100));

    handles.allyHpLbl = makeLabel(sheet, 'HpAllyTxt', -180, hpY + 18, 280, 26, 18, '#2563EB', Label.HorizontalAlign.LEFT, true);
    handles.allyHpLbl.string = `${tr('war.ally', undefined, lang)} ${Math.round(b.yourHp)}`;
    const allyBar = makeProgressBar(sheet, 'HpAllyBar', -180, hpY - 10, 280, 16, allyPct, '#E2E8F0', '#2563EB');
    handles.setAllyPct = (p) => allyBar.setPct(p, '#2563EB');

    makeLabel(sheet, 'VsLbl', 0, hpY + 2, 60, 34, 22, '#9A5D0A', Label.HorizontalAlign.CENTER, true).string = 'VS';

    handles.foeHpLbl = makeLabel(sheet, 'HpFoeTxt', 180, hpY + 18, 280, 26, 18, '#DC2626', Label.HorizontalAlign.RIGHT, true);
    handles.foeHpLbl.string = `${Math.round(b.enemyHp)} ${tr('war.foe', undefined, lang)}`;
    const foeBar = makeProgressBar(sheet, 'HpFoeBar', 180, hpY - 10, 280, 16, foePct, '#E2E8F0', '#DC2626');
    handles.setFoePct = (p) => foeBar.setPct(p, '#DC2626');

    // Auto-Charging SS Spirit Ultimate Energy Bar
    const ultY = hpY - 72;
    if (b.activeSpiritCard?.activeSkill) {
      const ultBox = makePanel(sheet, 'UltBox', 0, ultY, 648, 76, '#1E1B2E', 14, '#F59E0B', 2);
      handles.ultStatusLbl = makeLabel(ultBox, 'UltSt', -70, 16, 480, 28, 17, '#FEF3C7', Label.HorizontalAlign.LEFT, true);
      handles.ultStatusLbl.string = b.skillUsed
        ? `✦ ${t(b.activeSpiritCard.activeSkill.name, lang)} · ${tr('war.ult_fired', undefined, lang)}`
        : `✦ ${t(b.activeSpiritCard.activeSkill.name, lang)} · ${tr('war.ult_charging', undefined, lang)}`;
      handles.ultPctLbl = makeLabel(ultBox, 'UltPct', 240, 16, 130, 28, 18, '#FDE047', Label.HorizontalAlign.RIGHT, true);
      handles.ultPctLbl.string = `${Math.round(b.skillCharge)}%`;
      const uBar = makeProgressBar(
        ultBox,
        'UltBar',
        0,
        -16,
        612,
        14,
        Math.round(b.skillCharge),
        '#FFFFFF24',
        b.skillUsed ? '#22C55E' : '#FBBF24'
      );
      handles.setUltPct = (p, col) => uBar.setPct(p, col ?? '#FBBF24');
    } else {
      const liv = makePanel(sheet, 'LivLeads', 0, ultY, 648, 54, '#FFFFFF', 12, '#E2D8C5', 1.5);
      makeLabel(liv, 'LLT', 0, 0, 616, 36, 17, '#64748B', Label.HorizontalAlign.CENTER, true).string = tr(
        'war.living_leads',
        undefined,
        lang
      );
    }

    // Battle Result Card + Return Button
    if (b.finished) {
      const resY = ultY - 126;
      const resBox = makePanel(
        sheet,
        'BattleResBox',
        0,
        resY,
        648,
        136,
        b.won ? '#F0FDF4' : '#FFF5F5',
        14,
        b.won ? '#86EFAC' : '#FCA5A5',
        2
      );
      makeLabel(resBox, 'ResT', 0, 42, 612, 34, 24, b.won ? '#15803D' : '#B91C1C', Label.HorizontalAlign.LEFT, true).string = b.won
        ? tr('war.victory', undefined, lang)
        : tr('war.defeat', undefined, lang);
      const summary = b.lines
        .slice(0, 3)
        .map((l) => `• ${t(l, lang)}`)
        .join('\n');
      makeLabel(resBox, 'ResL', 0, -16, 612, 82, 16, '#334155', Label.HorizontalAlign.LEFT, false, true).string = summary;

      makeBtn(
        sheet,
        'BattleReturnBtn',
        0,
        -sheetH / 2 + 56,
        648,
        74,
        tr('war.return', undefined, lang),
        b.won ? '#15803D' : '#D97706',
        '#FFFFFF',
        cb.onCloseBattle,
        '#FDE68A',
        21,
        16
      );
    }
    return handles;
  }

  // B. IDLE WAR CAMPAIGN VIEW (3D TACTICAL MAP + FORMATIONS + 3 RIVALS + ADS)
  const myPower = engine.getArmyPower();
  const strategos = engine.getCouncilCard('general');
  const activeSpirit = engine.getAvailableActiveSpirit();
  const counterBonusPct = engine.getPolicyBonus('counter_double') > 0 ? 36 : 18;

  const viewH = sheetH - 20;
  const contentH = 980;
  const { content } = makeScrollContainer(
    sheet,
    'WarCampaignScroll',
    0,
    0,
    662,
    viewH,
    contentH,
    scrollOffsets.war ?? 0,
    (off) => {
      scrollOffsets.war = off;
    }
  );

  let y = -12;

  // 1. Live 3D Tactical Campaign Map (tappable directly on the 3 frontier strongholds!)
  const mapW = 646;
  const mapH = Math.round((mapW * WAR_MAP_H) / WAR_MAP_W); // ~254
  const mapFrame = makePanel(content, 'WarMapFrame', 0, y - mapH / 2, mapW + 4, mapH + 4, '#292118', 16, '#9A6D38', 2.5);
  const mapMask = makeNode(mapFrame, 'WarMapMask', mapW, mapH, 0, 0);
  mapMask.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
  const mapSprite = attachSpriteFrame(mapMask, 'WarMapSprite', warMapSf, 0, 0, mapW, mapH);
  const mapTransform = mapSprite.node.getComponent(UITransform)!;
  listenTap(mapSprite.node, (e: EventTouch) => {
    const uiPos = e.getUILocation();
    const local = mapTransform.convertToNodeSpaceAR(uiPos.toVec3());
    const mx = ((local.x + mapW / 2) / mapW) * WAR_MAP_W;
    const my = ((mapH / 2 - local.y) / mapH) * WAR_MAP_H;
    WAR_RIVAL_NODES.forEach((node, idx) => {
      const rival = s.rivalBoard[idx];
      if (!rival || rival.conquered) return;
      if (Math.hypot(mx - node.x, my - node.y) <= 52) {
        cb.onAttackRival(rival.id);
      }
    });
  });
  y -= mapH + 14;

  // 2. Army Power + Strategos + SS Active Skill + Orders Card
  const pwrBox = makePanel(content, 'PowerCard', 0, y - 54, 646, 108, '#FFFFFF', 14, '#E4DDD0', 1.5);
  makeLabel(pwrBox, 'PH', -96, 34, 424, 22, 14, '#64748B', Label.HorizontalAlign.LEFT, true).string = tr(
    'war.power_head',
    undefined,
    lang
  );
  makeLabel(pwrBox, 'PV', -96, 4, 424, 34, 24, '#C93333', Label.HorizontalAlign.LEFT, true).string =
    `${fmtCompact(myPower)} · ${strategos ? `${t(strategos.name, lang)} ${Math.floor(strategos.currentAge)}y` : tr('war.militia', undefined, lang)}`;
  makeLabel(pwrBox, 'PS', -96, -30, 424, 24, 15, '#7C3AED', Label.HorizontalAlign.LEFT, true).string = activeSpirit?.activeSkill
    ? `✦ ${t(activeSpirit.activeSkill.name, lang)} · ${tr('war.auto_cast_tag', undefined, lang)}`
    : tr('war.passive_blessing', undefined, lang);

  makeLabel(pwrBox, 'Or1', 214, 16, 186, 28, 18, '#9A5D0A', Label.HorizontalAlign.RIGHT, true).string = tr(
    'war.orders',
    { cur: s.warOrders, max: s.maxWarOrders },
    lang
  );
  makeLabel(pwrBox, 'Or2', 214, -16, 186, 24, 15, '#64748B', Label.HorizontalAlign.RIGHT, false).string =
    s.warOrders < s.maxWarOrders
      ? tr('war.orders_regen', { sec: s.warOrderRegenSec }, lang)
      : tr('war.orders_full', undefined, lang);
  y -= 120;

  // 3. Formation Counter Picker (3 cards)
  FORMATIONS.forEach((f, idx) => {
    const sel = selectedFormation === f.id;
    const fx = (idx - 1) * 218;
    const btn = makePanel(
      content,
      `Form_${f.id}`,
      fx,
      y - 42,
      208,
      82,
      sel ? '#FFF7E6' : '#FFFFFF',
      14,
      sel ? '#D97706' : '#DFD7C7',
      sel ? 2.5 : 1.5
    );
    makeLabel(btn, 'FN', 0, 14, 192, 28, 18, sel ? '#9A5D0A' : '#18202F', Label.HorizontalAlign.CENTER, true).string = t(f.name, lang);
    makeLabel(btn, 'FD', 0, -16, 192, 26, 13, '#64748B', Label.HorizontalAlign.CENTER, false).string = t(f.desc, lang);
    listenTap(btn, () => cb.onSelectFormation(f.id));
  });
  y -= 96;

  // 4. Section Title + Free Scout Button
  makeLabel(content, 'MapHint', -82, y - 18, 464, 30, 15, '#6B5A3E', Label.HorizontalAlign.LEFT, true).string = tr(
    'war.map_hint',
    undefined,
    lang
  );
  makeBtn(
    content,
    'ScoutFreeBtn',
    244,
    y - 18,
    156,
    42,
    tr('war.scout', { left: s.scoutRefreshesFree }, lang),
    s.scoutRefreshesFree > 0 ? '#18202F' : '#CBD5E1',
    s.scoutRefreshesFree > 0 ? '#FFFFFF' : '#64748B',
    () => {
      if (s.scoutRefreshesFree > 0) cb.onScoutFree();
    },
    undefined,
    16,
    10
  );
  y -= 48;

  // 5. 3 Rich Rival Stronghold Cards
  const formIcon: Record<FormationId, string> = { phalanx: '🛡', cavalry: '🐎', volley: '🏹' };
  s.rivalBoard.forEach((r) => {
    const adv = formationAdvantage(selectedFormation, r.formation);
    const effectiveMy = Math.round(myPower * (adv === 'win' ? 1 + counterBonusPct / 100 : adv === 'lose' ? 0.86 : 1));
    const barPct = Math.max(12, Math.min(92, Math.round((effectiveMy / Math.max(1, effectiveMy + r.power)) * 100)));
    const advTxt =
      adv === 'win'
        ? tr('war.counter_win', { pct: counterBonusPct }, lang)
        : adv === 'lose'
        ? tr('war.counter_lose', undefined, lang)
        : tr('war.counter_even', undefined, lang);
    const advCol = adv === 'win' ? '#15803D' : adv === 'lose' ? '#DC2626' : '#64748B';

    const cardH = 120;
    const card = makePanel(
      content,
      `Rival_${r.id}`,
      0,
      y - cardH / 2,
      646,
      cardH,
      adv === 'win' && !r.conquered ? '#F0FDF4' : '#FFFFFF',
      16,
      r.conquered ? '#86EFAC' : adv === 'win' ? '#22C55E' : '#E2D8C5',
      2
    );

    const crestCol = r.tier === 'boss' ? '#7C3AED' : r.tier === 'balanced' ? '#DC2626' : '#D97706';
    const crest = makePanel(card, 'Crest', -276, 0, 68, 68, crestCol, 14, '#FFFFFF55', 2);
    makeLabel(crest, 'CI', 0, 0, 56, 56, 32, '#FFFFFF', Label.HorizontalAlign.CENTER, true).string = formIcon[r.formation] ?? '⚔';

    makeLabel(card, 'RN', -72, 36, 304, 28, 20, '#0F172A', Label.HorizontalAlign.LEFT, true).string =
      `${t(r.name, lang)}${r.conquered ? ' ✓' : ''}`;
    makeLabel(card, 'RA', 124, 36, 152, 26, 15, advCol, Label.HorizontalAlign.RIGHT, true).string = advTxt;
    makeLabel(card, 'RP', -22, 8, 404, 24, 16, '#475569', Label.HorizontalAlign.LEFT, false).string =
      `${t(r.archetype, lang)} · ${tr('war.foe_power', undefined, lang)} ${fmtCompact(r.power)}`;
    makeProgressBar(card, 'VsBar', -22, -16, 396, 10, barPct, '#FECACA', '#2563EB');
    makeLabel(card, 'RR', -22, -40, 404, 24, 15, '#B4690E', Label.HorizontalAlign.LEFT, true).string = tr(
      'war.reward_line',
      { gold: r.rewardGold, packs: r.rewardPacks, tribute: r.rewardTributePerSec },
      lang
    );

    makeBtn(
      card,
      `Fight_${r.id}`,
      246,
      0,
      126,
      62,
      r.conquered ? tr('war.conquered', undefined, lang) : tr('war.fight', undefined, lang),
      r.conquered ? '#15803D' : s.warOrders > 0 ? '#DC2626' : '#CBD5E1',
      r.conquered || s.warOrders > 0 ? '#FFFFFF' : '#64748B',
      () => {
        if (!r.conquered && s.warOrders > 0) cb.onAttackRival(r.id);
      },
      undefined,
      18,
      12
    );
    y -= cardH + 12;
  });

  // 6. Bottom 2-Column Rewarded Ad Buttons
  makeBtn(
    content,
    'AdOrdersBtn',
    -164,
    y - 34,
    316,
    62,
    `▶ [AD] ${tr('war.ad_orders', undefined, lang)} (${s.adWarOrdersLeft})`,
    s.adWarOrdersLeft > 0 ? '#2563EB' : '#CBD5E1',
    s.adWarOrdersLeft > 0 ? '#FFFFFF' : '#64748B',
    () => {
      if (s.adWarOrdersLeft > 0) cb.onAdOrders();
    },
    '#93C5FD',
    17,
    14
  );
  makeBtn(
    content,
    'AdScoutBtn',
    164,
    y - 34,
    316,
    62,
    `▶ [AD] ${tr('war.ad_refresh', undefined, lang)} (${s.adScoutRefreshLeft})`,
    s.adScoutRefreshLeft > 0 ? '#2563EB' : '#CBD5E1',
    s.adScoutRefreshLeft > 0 ? '#FFFFFF' : '#64748B',
    () => {
      if (s.adScoutRefreshLeft > 0) cb.onAdScout();
    },
    '#93C5FD',
    17,
    14
  );

  return handles;
}
