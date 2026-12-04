import { buildCombinatorialCitizen, getHistoricalHeroTags } from './citizenGenerator';
import {
  AGES,
  COUNCIL_SEATS,
  CRISIS_EVENTS,
  FORMATIONS,
  HEROIC_SPIRITS,
  HISTORICAL_BONDS,
  MILESTONE_QUESTS,
  POLICY_CARDS,
  RIVAL_TEMPLATES,
  SETTLEMENT_META,
  TECH_NODES,
  WONDERS,
} from './gameData';
import {
  BiText,
  CouncilSeatId,
  FormationId,
  GameState,
  HistoricalBondDef,
  Lang,
  LiveBattleState,
  MilestoneQuestDef,
  PersonCard,
  PolicySlotType,
  RivalPolisDef,
  SettlementId,
  StatKey,
  TechNodeDef,
  VisualFxEvent,
} from './types';

let uidSeq = 1;
let fxSeq = 1;
const nextUid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${uidSeq++}`;

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function shardsNeededForLevel(level: number): number {
  return Math.min(8, Math.max(1, level));
}

/**
 * Computes age-based performance multiplier (0.38 at age 0 -> 1.00 during peakStart..peakEnd -> 0.70 in late twilight).
 * Ascended SS Heroic Spirits permanently lock at 1.00 peak!
 */
export function getAgeMultiplier(card: Pick<PersonCard, 'currentAge' | 'lifespan' | 'peakStart' | 'peakEnd' | 'isAscendedSpirit'>): number {
  if (card.isAscendedSpirit) return 1.0;
  const age = card.currentAge;
  if (age >= card.peakStart && age <= card.peakEnd) return 1.0;
  if (age < card.peakStart) {
    const t = Math.max(0, age) / Math.max(1, card.peakStart);
    return 0.38 + 0.62 * Math.pow(t, 0.85);
  }
  const remSpan = Math.max(1, card.lifespan - card.peakEnd);
  const past = Math.min(remSpan, age - card.peakEnd);
  return Math.max(0.7, 1.0 - 0.28 * (past / remSpan));
}

export function getLifePhase(card: PersonCard): 'child' | 'rising' | 'peak' | 'twilight' | 'spirit' {
  if (card.isAscendedSpirit) return 'spirit';
  if (card.currentAge >= card.peakStart && card.currentAge <= card.peakEnd) return 'peak';
  if (card.currentAge < Math.max(10, Math.round(card.peakStart * 0.45))) return 'child';
  if (card.currentAge < card.peakStart) return 'rising';
  return 'twilight';
}

export function syncCardStatsForAge(card: PersonCard): boolean {
  const wasPeak = getLifePhase(card) === 'peak';
  const mul = getAgeMultiplier(card);
  (Object.keys(card.peakStats) as StatKey[]).forEach((k) => {
    card.stats[k] = Math.max(6, Math.round(card.peakStats[k] * mul));
  });
  // Keep avatar fields 100% immutable so a character's portrait never shifts or flickers after being drawn!
  return !wasPeak && getLifePhase(card) === 'peak';
}

export function buildHeroicCard(tpl: (typeof HEROIC_SPIRITS)[number], ascended = false, startAge = 0): PersonCard {
  const card: PersonCard = {
    uid: nextUid(ascended ? 'spirit' : 'hero'),
    templateId: tpl.id,
    name: tpl.name,
    title: tpl.title,
    eraLabel: tpl.eraLabel,
    region: tpl.region,
    rarity: tpl.rarity,
    kind: 'hero',
    currentAge: ascended ? tpl.peakStart : startAge,
    lifespan: tpl.lifespan,
    peakStart: tpl.peakStart,
    peakEnd: tpl.peakEnd,
    peakNote: tpl.peakNote,
    level: 1,
    shards: 0,
    peakStats: { ...tpl.stats },
    stats: { ...tpl.stats },
    trait: tpl.trait,
    activeSkill: tpl.activeSkill,
    bio: tpl.bio,
    milestone: tpl.milestone,
    tags: getHistoricalHeroTags(tpl.id, tpl.stats, tpl.occupation),
    isAscendedSpirit: ascended,
    avatar: {
      seed: tpl.id.split('').reduce((s, c) => s + c.charCodeAt(0), 0),
      region: tpl.region,
      gender: tpl.gender,
      ageBracket: 'adult',
      hairStyle: tpl.id.length % 4,
      beardStyle: tpl.gender === 'm' && tpl.lifespan > 45 ? 2 : 0,
      occupation: tpl.occupation,
      expression: tpl.rarity === 'SS' ? 'sharp' : 'calm',
      heroIconId: tpl.id,
    },
  };
  syncCardStatsForAge(card);
  return card;
}

/**
 * Generates exponentially varied C / B / A mortal humans via 4-part story grammar × 24 vocations × expanded regional pools!
 */
export function generateOrdinaryCard(forceTierA = false, startAge = 0): PersonCard {
  return buildCombinatorialCitizen(nextUid, syncCardStatsForAge, forceTierA, startAge);
}

export function generateRivalBoard(ageIndex: number, playerPower: number): RivalPolisDef[] {
  const ageBase = [240, 720, 2100, 5800, 15500][ageIndex] ?? 240;
  const anchor = Math.round(ageBase * 0.55 + Math.max(ageBase * 0.6, playerPower) * 0.45);
  const shuffled = [...RIVAL_TEMPLATES].sort(() => Math.random() - 0.5).slice(0, 3);
  const tiers: { tier: RivalPolisDef['tier']; mul: number; packs: number; goldMul: number; trib: number }[] = [
    { tier: 'easy', mul: 0.84, packs: 1, goldMul: 0.75, trib: 2 },
    { tier: 'balanced', mul: 1.05, packs: 1, goldMul: 1.15, trib: 4 },
    { tier: 'boss', mul: 1.28, packs: 2, goldMul: 1.75, trib: 8 },
  ];

  return tiers.map((cfg, idx) => {
    const tpl = shuffled[idx];
    const ageScale = AGES[ageIndex].popMultiplier;
    return {
      id: nextUid('rival'),
      name: tpl.name,
      archetype: tpl.archetype,
      ageIndex,
      tier: cfg.tier,
      formation: tpl.formation,
      power: Math.max(120, Math.round(anchor * cfg.mul)),
      rewardGold: Math.round(140 * cfg.goldMul * ageScale),
      rewardTributePerSec: Math.round(cfg.trib * ageScale),
      rewardPacks: cfg.packs,
      conquered: false,
    };
  });
}

export function createInitialState(): GameState {
  // Starter mortal officials begin mid-youth; newly pulled cards always begin at Age 0!
  const starterGeneral = buildHeroicCard(HEROIC_SPIRITS.find((h) => h.id === 'hannibal')!, false, 24);
  const starterScholar = buildHeroicCard(HEROIC_SPIRITS.find((h) => h.id === 'newton')!, false, 21);
  // 1 SS already in the Pantheon so user can experience SS active war skill & spirit shard empowerment immediately!
  const starterSsSpirit = buildHeroicCard(HEROIC_SPIRITS.find((h) => h.id === 'leonidas')!, true);

  return {
    lang: 'zh',
    realmName: { en: 'Dawn Realm', zh: '晨曦文明' },
    year: 1,
    timeScale: 1,
    isTimePaused: false,
    ageIndex: 0,
    territoryRadius: AGES[0].territoryRadius,
    population: 480,
    popCap: 2200,
    food: 160,
    gold: 180,
    science: 40,
    soldiers: 110,
    packsAvailable: 10,
    pityCounter: 0,
    totalPacksOpened: 0,
    dailyClaimed: true,
    dailyDoubled: false,
    adViewsToday: 0,
    adPackUsesLeft: 6,
    adWarOrdersLeft: 4,
    adScoutRefreshLeft: 4,
    adExtendReignLeft: 5,
    warOrders: 5,
    maxWarOrders: 5,
    warOrderRegenSec: 45,
    scoutRefreshesFree: 3,
    livingRoster: [starterGeneral, starterScholar],
    heroicSpirits: [starterSsSpirit],
    everOwnedTemplateIds: ['hannibal', 'newton', 'leonidas'],
    archivedShards: {},
    council: {
      archon: null,
      general: starterGeneral.uid,
      scholar: starterScholar.uid,
      engineer: null,
      treasurer: null,
      healer: null,
    },
    unlockedTechIds: [],
    eurekaTechIds: [],
    activePolicies: {
      military: 'pol_conscription',
      economic: 'pol_urban_tax',
      science: 'pol_academy',
    },
    eraScore: 0,
    eraScoreTarget: 22,
    goldenAgeSec: 0,
    builtWonderIds: [],
    settlementUpgrades: {
      capital: 1,
      granary_town: 1,
      academy_hill: 1,
      fortress_north: 1,
      port_east: 1,
      silk_market: 1,
      artisan_foundry: 1,
      sanctuary_grove: 1,
    },
    sanctumLevel: 1,
    sanctumXp: 0,
    totalTrainCount: 0,
    claimedQuestIds: [],
    lastPackJackpot: false,
    lastMultiPullSummary: null,
    recentTechUnlock: null,
    rivalBoard: [],
    conqueredCount: 0,
    tributePerSec: 0,
    activeCrisis: null,
    bubbles: [
      { id: nextUid('bub'), settlement: 'capital', kind: 'gold', amount: 45 },
      { id: nextUid('bub'), settlement: 'capital', kind: 'pop', amount: 85 },
    ],
    lastPull: null,
    lastPullFlipped: [],
    liveBattle: null,
    ticker: [
      {
        en: 'Year 1 · Your first settlement rises in the valley. Open packs to summon 0-year prodigies & legends!',
        zh: '第 1 年 · 河心王都在大陆兴起，点开底部抽卡招募 0 岁历史名臣与各阶人才！',
      },
    ],
    settlementLevels: {
      capital: 1,
      granary_town: 0,
      academy_hill: 0,
      fortress_north: 0,
      port_east: 0,
      silk_market: 0,
      artisan_foundry: 0,
      sanctuary_grove: 0,
    },
    fxBanner: null,
    mapPulseTimer: 0,
    mapPulseSettlement: 'capital',
    mapPulseLabel: null,
  };
}

export class GameEngine {
  public state: GameState;
  private listeners = new Set<(kind: 'full' | 'tick') => void>();
  private secAccum = 0;
  private yearAccum = 0; // 1 in-game year = 6 real seconds at 1x
  private crisisCooldown = 48;
  private bubbleCooldown = 9;

  constructor(initial?: GameState) {
    this.state = initial ?? createInitialState();
    this.recomputeDerived();
    if (this.state.rivalBoard.length === 0) {
      this.state.rivalBoard = generateRivalBoard(this.state.ageIndex, this.getArmyPower());
    }
  }

  public subscribe(fn: (kind: 'full' | 'tick') => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public emit(kind: 'full' | 'tick' = 'full'): void {
    this.recomputeDerived();
    this.listeners.forEach((fn) => fn(kind));
  }

  public setLang(lang: Lang): void {
    this.state.lang = lang;
    this.emit('full');
  }

  public toggleTimeScale(): void {
    this.state.timeScale = this.state.timeScale === 1 ? 2 : 1;
    this.emit('full');
  }

  public triggerFx(
    type: VisualFxEvent['type'],
    title: BiText,
    subtitle: BiText,
    settlement: SettlementId = 'capital'
  ): void {
    this.state.fxBanner = { id: fxSeq++, type, title, subtitle, settlement };
    this.state.mapPulseTimer = 3.2;
    this.state.mapPulseSettlement = settlement;
    this.state.mapPulseLabel = subtitle;
  }

  public focusConstructionFx(settlement: SettlementId, label: BiText): void {
    this.state.mapPulseSettlement = settlement;
    this.state.mapPulseTimer = 4.0;
    this.state.mapPulseLabel = label;
    this.emit('full');
  }

  public getSanctumXpNeeded(lv: number = this.state.sanctumLevel): number {
    return 10 + (lv - 1) * 12;
  }

  public getSanctumHeroRates(): { heroChance: number; ssShare: number; jackpotChance: number } {
    const lv = Math.max(1, Math.min(15, this.state.sanctumLevel));
    return {
      heroChance: Math.min(0.42, 0.14 + (lv - 1) * 0.02),
      ssShare: Math.min(0.56, 0.34 + (lv - 1) * 0.015),
      jackpotChance: Math.min(0.32, 0.16 + (lv - 1) * 0.012),
    };
  }

  private addSanctumXp(xp: number): void {
    const s = this.state;
    if (s.sanctumLevel >= 15) return;
    s.sanctumXp += xp;
    while (s.sanctumLevel < 15 && s.sanctumXp >= this.getSanctumXpNeeded(s.sanctumLevel)) {
      s.sanctumXp -= this.getSanctumXpNeeded(s.sanctumLevel);
      s.sanctumLevel += 1;
      s.packsAvailable += 2;
      this.addEraScore(3);
      this.pushTicker({
        en: `GACHA SANCTUM Lv.${s.sanctumLevel}! S/SS drop rate permanently boosted (+2 Bonus Packs)!`,
        zh: `抽卡圣坛升至 Lv.${s.sanctumLevel}！S/SS 爆率永久提升，获赠 +2 奖励卡包！`,
      });
    }
  }

  public getActiveBonds(): HistoricalBondDef[] {
    const owned = new Set(this.state.everOwnedTemplateIds);
    return HISTORICAL_BONDS.filter((b) => b.memberIds.every((id) => owned.has(id)));
  }

  public getBondBonus(effectType: HistoricalBondDef['effectType']): number {
    return this.getActiveBonds()
      .filter((b) => b.effectType === effectType)
      .reduce((sum, b) => sum + b.value, 0);
  }

  public getSettlementUpgradeLevel(id: SettlementId): number {
    return this.state.settlementUpgrades[id] ?? 1;
  }

  public getSettlementUpgradeCost(id: SettlementId): number {
    const base: Record<SettlementId, number> = {
      capital: 160,
      granary_town: 340,
      silk_market: 420,
      sanctuary_grove: 460,
      academy_hill: 720,
      fortress_north: 780,
      artisan_foundry: 860,
      port_east: 1650,
    };
    const lv = this.getSettlementUpgradeLevel(id);
    return Math.round(base[id] * Math.pow(1.75, lv - 1));
  }

  public upgradeSettlement(id: SettlementId): boolean {
    const s = this.state;
    if (s.settlementLevels[id] <= 0) return false;
    const lv = this.getSettlementUpgradeLevel(id);
    if (lv >= 10) return false;
    const cost = this.getSettlementUpgradeCost(id);
    if (s.gold < cost) return false;
    s.gold -= cost;
    s.settlementUpgrades[id] = lv + 1;
    this.addEraScore(2);
    const meta = SETTLEMENT_META[id];
    const label: BiText = {
      en: `${meta.name.en} Expanded to Lv.${lv + 1}!`,
      zh: `${meta.name.zh} 扩建至 Lv.${lv + 1}！`,
    };
    this.triggerFx('wonder', label, { en: 'City output & architecture upgraded!', zh: '城建规模扩大，该重镇产出大幅跃升！' }, id);
    this.state.mapPulseTimer = 3.8;
    this.state.mapPulseLabel = label;
    this.pushTicker({
      en: `City Expanded: ${meta.name.en} reached Lv.${lv + 1}!`,
      zh: `重镇扩建：【${meta.name.zh}】升至 Lv.${lv + 1}，建筑规模与产出同步跃升！`,
    });
    this.emit('full');
    return true;
  }

  public getTrainCost(card: PersonCard): number {
    const base: Record<PersonCard['rarity'], number> = { SS: 180, S: 130, A: 90, B: 60, C: 40 };
    return Math.round(base[card.rarity] * Math.pow(1.48, Math.max(0, card.level - 1)));
  }

  public trainCard(uid: string): boolean {
    const s = this.state;
    const card = s.livingRoster.find((c) => c.uid === uid) ?? s.heroicSpirits.find((c) => c.uid === uid);
    if (!card || card.level >= 30) return false;
    const cost = this.getTrainCost(card);
    if (s.gold < cost) return false;
    s.gold -= cost;
    card.level += 1;
    s.totalTrainCount += 1;
    (Object.keys(card.peakStats) as StatKey[]).forEach((k) => {
      card.peakStats[k] = Math.min(140, card.peakStats[k] + 2);
    });
    syncCardStatsForAge(card);
    this.pushTicker({
      en: `Trained ${card.name.en} → Lv.${card.level} (+2 All Stats)!`,
      zh: `名臣历练：【${card.name.zh}】升至 Lv.${card.level}，六维上限全 +2！`,
    });
    this.emit('full');
    return true;
  }

  public getCurrentQuest(): MilestoneQuestDef | null {
    return MILESTONE_QUESTS.find((q) => !this.state.claimedQuestIds.includes(q.id)) ?? null;
  }

  public getQuestProgress(q: MilestoneQuestDef): { current: number; target: number; done: boolean } {
    const s = this.state;
    let current = 0;
    switch (q.checkType) {
      case 'packs': current = s.totalPacksOpened; break;
      case 'train': current = s.totalTrainCount; break;
      case 'city_up': current = s.settlementUpgrades.capital; break;
      case 'battle': current = s.conqueredCount; break;
      case 'tech': current = s.unlockedTechIds.length; break;
      case 'wonder': current = s.builtWonderIds.length; break;
      case 'era': current = s.ageIndex; break;
      case 'codex': current = s.everOwnedTemplateIds.length; break;
    }
    return { current, target: q.target, done: current >= q.target };
  }

  public claimCurrentQuest(): { rewardPacks: number; rewardGold: number } | null {
    const q = this.getCurrentQuest();
    if (!q) return null;
    const prog = this.getQuestProgress(q);
    if (!prog.done) return null;
    this.state.claimedQuestIds.push(q.id);
    this.state.packsAvailable += q.rewardPacks;
    this.state.gold += q.rewardGold;
    this.addEraScore(2);
    this.pushTicker({
      en: `Milestone Claimed: +${q.rewardPacks} Packs, +${q.rewardGold}G!`,
      zh: `目标达成领奖：获得 +${q.rewardPacks} 卡包，+${q.rewardGold} 金币！`,
    });
    this.emit('full');
    return { rewardPacks: q.rewardPacks, rewardGold: q.rewardGold };
  }

  public clearFxBanner(): void {
    this.state.fxBanner = null;
    this.emit('full');
  }

  public pushTicker(msg: BiText): void {
    this.state.ticker.unshift(msg);
    if (this.state.ticker.length > 6) this.state.ticker.length = 6;
  }

  public getCouncilCard(seatId: CouncilSeatId): PersonCard | null {
    const uid = this.state.council[seatId];
    if (!uid) return null;
    return this.state.livingRoster.find((c) => c.uid === uid) ?? null;
  }

  public getSeatScore(seatId: CouncilSeatId): number {
    const seatMeta = COUNCIL_SEATS.find((s) => s.id === seatId)!;
    const card = this.getCouncilCard(seatId);
    return card ? card.stats[seatMeta.stat] : 14;
  }

  public getCrisisThreshold(baseThreshold: number): number {
    const eraBump = [0, 7, 14, 20, 26][this.state.ageIndex] ?? 0;
    const shield = this.getSpiritBlessing('crisis_shield');
    return Math.min(98, Math.round((baseThreshold + eraBump) * (1 - shield * 0.25)));
  }

  public getCrisisWinChance(seatId: CouncilSeatId, baseThreshold: number): number {
    const score = this.getSeatScore(seatId);
    const req = this.getCrisisThreshold(baseThreshold);
    if (score >= req) return 100;
    const diff = req - score;
    return Math.max(12, Math.round(90 - diff * 2.6));
  }

  public getTechMultiplier(type: 'food' | 'gold' | 'science' | 'army' | 'pop_cap' | 'crisis'): number {
    let mul = 1;
    for (const id of this.state.unlockedTechIds) {
      const node = TECH_NODES.find((t) => t.id === id);
      if (node && node.bonusType === type) mul += node.bonusValue;
    }
    return mul;
  }

  public getPolicyBonus(effect: (typeof POLICY_CARDS)[number]['effect']): number {
    const activeIds = Object.values(this.state.activePolicies);
    let sum = 0;
    for (const pid of activeIds) {
      const p = POLICY_CARDS.find((c) => c.id === pid);
      if (p && p.effect === effect) sum += p.value;
    }
    return sum;
  }

  public setPolicy(slot: PolicySlotType, policyId: string): boolean {
    const p = POLICY_CARDS.find((c) => c.id === policyId && c.slot === slot);
    if (!p || p.unlockAge > this.state.ageIndex) return false;
    this.state.activePolicies[slot] = policyId;
    this.pushTicker({
      en: `Enacted Policy: ${p.name.en} (${p.desc.en})`,
      zh: `政体换卡：【${p.name.zh}】已生效，${p.desc.zh}`,
    });
    this.emit('full');
    return true;
  }

  public getWonderBonus(effectType: (typeof WONDERS)[number]['effectType']): number {
    let sum = 0;
    for (const wid of this.state.builtWonderIds) {
      const w = WONDERS.find((x) => x.id === wid);
      if (w && w.effectType === effectType) sum += w.value;
    }
    return sum;
  }

  public buildWonder(wonderId: string): boolean {
    const s = this.state;
    if (s.builtWonderIds.includes(wonderId)) return false;
    const w = WONDERS.find((x) => x.id === wonderId);
    if (!w) return false;
    if (s.settlementLevels[w.settlement] <= 0 || s.ageIndex < w.unlockAge) return false;
    if (s.gold < w.goldCost || s.science < w.sciCost) return false;
    s.gold -= w.goldCost;
    s.science -= w.sciCost;
    s.builtWonderIds.push(wonderId);
    this.addEraScore(8);
    this.triggerFx(
      'wonder',
      { en: `WONDER BUILT: ${w.name.en}!`, zh: `世界奇观落成：${w.name.zh}！` },
      w.desc,
      w.settlement
    );
    this.pushTicker({
      en: `WORLD WONDER COMPLETED: ${w.name.en} (+8 Era Score)!`,
      zh: `奇观落成：【${w.name.zh}】矗立大陆，${w.desc.zh}！`,
    });
    this.checkEurekas();
    this.emit('full');
    return true;
  }

  /** Civ VI Era Score -> Triggers 45s Golden Age (1.5x output + 2 Free Packs!) */
  public addEraScore(pts: number): void {
    const s = this.state;
    s.eraScore += pts;
    if (s.eraScore >= s.eraScoreTarget) {
      s.eraScore -= s.eraScoreTarget;
      s.eraScoreTarget = Math.round(s.eraScoreTarget * 1.35);
      s.goldenAgeSec = Math.max(s.goldenAgeSec, 45);
      s.packsAvailable += 2;
      this.triggerFx(
        'golden_age',
        { en: 'GOLDEN AGE BEGINS!', zh: '盛世黄金时代开启！' },
        { en: 'All output ×1.5 for 45s & +2 Humanity Packs!', zh: '全疆域产出 ×1.5 持续 45 秒，并获赠 2 卡包！' },
        'capital'
      );
      this.pushTicker({
        en: 'GOLDEN AGE! All Realm output boosted ×1.5 for 45 seconds (+2 Packs)!',
        zh: '黄金时代降临！全境金币、科技与人口产出 ×1.5，获赠 2 包卡！',
      });
    }
  }

  public getTechEffectiveCost(node: TechNodeDef): { sciCost: number; goldCost: number; hasEureka: boolean } {
    const hasEureka = this.state.eurekaTechIds.includes(node.id);
    const disc = hasEureka ? 0.4 + this.getPolicyBonus('eureka_boost') : 0;
    const factor = Math.max(0.45, 1 - disc);
    return {
      sciCost: Math.max(10, Math.round(node.sciCost * factor)),
      goldCost: Math.max(15, Math.round(node.goldCost * factor)),
      hasEureka,
    };
  }

  /** Automatically checks Civ VI Eureka triggers across the tech tree */
  public checkEurekas(): void {
    const s = this.state;
    const seatedCount = Object.values(s.council).filter((v) => !!v).length;
    const conditions: Record<string, boolean> = {
      hearth_farming: s.totalPacksOpened >= 1,
      stone_circle: seatedCount >= 3,
      flint_spears: s.conqueredCount >= 1,
      irrigation: s.population >= 1200,
      clay_script: s.totalPacksOpened >= 3,
      bronze_wall: s.conqueredCount >= 2,
      aqueduct: s.builtWonderIds.length >= 1,
      lighthouse: seatedCount >= 5,
      marble_ramparts: s.conqueredCount >= 4,
      guild_harbor: s.population >= 15000,
      observatory: s.heroicSpirits.length >= 2,
      bastion_keep: s.conqueredCount >= 6,
      steam_foundry: s.builtWonderIds.length >= 3,
      printing_press: s.goldenAgeSec > 0,
      cannon_armada: s.conqueredCount >= 9,
    };
    for (const node of TECH_NODES) {
      if (s.unlockedTechIds.includes(node.id) || s.eurekaTechIds.includes(node.id)) continue;
      if (conditions[node.id]) {
        s.eurekaTechIds.push(node.id);
        this.addEraScore(3);
        this.triggerFx(
          'eureka',
          { en: `EUREKA: ${node.name.en}!`, zh: `尤里卡时刻：${node.name.zh}！` },
          { en: `Research cost slashed -40% (+3 Era Score)!`, zh: `科技研发费用立减 40%，时代分 +3！` },
          'academy_hill'
        );
      }
    }
  }

  /** Permanent global blessings from ascended SS Heroic Spirits + archived S-hero legacy shards */
  public getSpiritBlessing(effectType: PersonCard['trait']['effectType']): number {
    let bonus = 0;
    const spiritPolicyMul = 1 + this.getPolicyBonus('spirit_pct');
    for (const sp of this.state.heroicSpirits) {
      if (sp.trait.effectType === effectType) bonus += sp.trait.value * sp.level * spiritPolicyMul;
    }
    for (const [tplId, count] of Object.entries(this.state.archivedShards)) {
      if (count <= 0) continue;
      const tpl = HEROIC_SPIRITS.find((h) => h.id === tplId);
      if (tpl && tpl.trait.effectType === effectType) {
        bonus += count * 0.02;
      }
    }
    return bonus;
  }

  public getTotalSpiritCityPct(): number {
    let sum = 0;
    for (const sp of this.state.heroicSpirits) {
      if (sp.trait.scope === 'city') sum += sp.trait.value * sp.level;
    }
    return Math.round(sum * 100);
  }

  public getTotalSpiritWarPct(): number {
    let sum = 0;
    for (const sp of this.state.heroicSpirits) {
      if (sp.trait.scope === 'war') sum += sp.trait.value * sp.level;
    }
    return Math.round(sum * 100);
  }

  public getAvailableActiveSpirit(): PersonCard | null {
    const candidates = this.state.heroicSpirits.filter((sp) => !!sp.activeSkill);
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.level - a.level);
    return candidates[0];
  }

  public getRates() {
    const s = this.state;
    const ageMul = AGES[s.ageIndex].popMultiplier;
    const popFactor = Math.max(1, Math.pow(s.population / 400, 0.72));
    const goldenMul = s.goldenAgeSec > 0 ? 1.5 : 1.0;

    // Terrain adjacency + direct City Upgrade levels across all 8 Continental Cities!
    const capUp = Math.max(0, (s.settlementUpgrades.capital ?? 1) - 1);
    const granUp = Math.max(0, (s.settlementUpgrades.granary_town ?? 1) - 1);
    const acadUp = Math.max(0, (s.settlementUpgrades.academy_hill ?? 1) - 1);
    const portUp = Math.max(0, (s.settlementUpgrades.port_east ?? 1) - 1);
    const mktUp = Math.max(0, (s.settlementUpgrades.silk_market ?? 1) - 1);
    const fndUp = Math.max(0, (s.settlementUpgrades.artisan_foundry ?? 1) - 1);
    const sncUp = Math.max(0, (s.settlementUpgrades.sanctuary_grove ?? 1) - 1);

    const adjGold =
      1 +
      (s.settlementLevels.capital > 0 ? 0.2 + capUp * 0.22 : 0) +
      (s.settlementLevels.silk_market > 0 ? 0.28 + mktUp * 0.28 : 0) +
      (s.settlementLevels.port_east > 0 ? 0.35 + portUp * 0.35 : 0);
    const adjSci =
      1 +
      (s.settlementLevels.academy_hill > 0 ? 0.3 + acadUp * 0.32 : 0) +
      (s.settlementLevels.artisan_foundry > 0 ? 0.24 + fndUp * 0.24 : 0) +
      capUp * 0.14;
    const adjPop =
      1 +
      (s.settlementLevels.capital > 0 ? 0.2 + capUp * 0.22 : 0) +
      (s.settlementLevels.granary_town > 0 ? 0.25 + granUp * 0.28 : 0) +
      (s.settlementLevels.sanctuary_grove > 0 ? 0.26 + sncUp * 0.26 : 0);

    const goldPerSec =
      (3.0 + popFactor * 2.1) *
      ageMul *
      goldenMul *
      adjGold *
      (1 + this.getSeatScore('treasurer') / 110) *
      (this.getTechMultiplier('gold') + this.getSpiritBlessing('gold_bonus') + this.getPolicyBonus('gold_pct') + this.getWonderBonus('gold_pct') + this.getBondBonus('gold_pct')) +
      s.tributePerSec;

    const sciPerSec =
      (2.0 + popFactor * 1.2) *
      ageMul *
      goldenMul *
      adjSci *
      (1 + this.getSeatScore('scholar') / 95) *
      (this.getTechMultiplier('science') + this.getSpiritBlessing('sci_bonus') + this.getPolicyBonus('sci_pct') + this.getWonderBonus('sci_pct') + this.getBondBonus('sci_pct'));

    const popPerSec =
      (1.6 + popFactor * 0.6) *
      ageMul *
      goldenMul *
      adjPop *
      (1 + (this.getSeatScore('archon') + this.getSeatScore('healer')) / 220) *
      (1 + this.getPolicyBonus('pop_pct') + this.getWonderBonus('pop_pct') + this.getBondBonus('pop_pct'));

    return {
      goldPerSec: Math.round(goldPerSec * 10) / 10,
      sciPerSec: Math.round(sciPerSec * 10) / 10,
      popPerSec: Math.round(popPerSec * 10) / 10,
    };
  }

  public getArmyPower(): number {
    const s = this.state;
    const genCard = this.getCouncilCard('general');
    const genFactor = genCard ? 1 + genCard.stats.might / 120 : 0.75;
    const techMul = this.getTechMultiplier('army');
    const spiritWarMul = 1 + this.getSpiritBlessing('army_bonus') + this.getPolicyBonus('army_pct') + this.getWonderBonus('army_pct') + this.getBondBonus('army_pct');
    const fortUp = Math.max(0, (s.settlementUpgrades.fortress_north ?? 1) - 1);
    const fndUp = Math.max(0, (s.settlementUpgrades.artisan_foundry ?? 1) - 1);
    const capUp = Math.max(0, (s.settlementUpgrades.capital ?? 1) - 1);
    const adjArmy =
      1 +
      (s.settlementLevels.fortress_north > 0 ? 0.25 + fortUp * 0.28 : 0) +
      (s.settlementLevels.artisan_foundry > 0 ? 0.2 + fndUp * 0.2 : 0) +
      capUp * 0.1;
    const troopBase = Math.pow(Math.max(50, s.soldiers), 0.86) * 2.4 + Math.pow(Math.max(100, s.population), 0.58) * 1.5;
    return Math.round(troopBase * genFactor * techMul * spiritWarMul * adjArmy);
  }

  public recomputeDerived(): void {
    const s = this.state;
    const age = AGES[s.ageIndex];
    const baseCap = 2200 * Math.pow(3.4, s.ageIndex);
    const archonMul = 1 + this.getSeatScore('archon') / 100;
    s.popCap = Math.round(
      baseCap *
        archonMul *
        (this.getTechMultiplier('pop_cap') + this.getSpiritBlessing('pop_bonus') + this.getPolicyBonus('pop_pct') + this.getWonderBonus('pop_pct') + this.getBondBonus('pop_pct'))
    );

    const nextAge = AGES[s.ageIndex + 1];
    let radius = age.territoryRadius;
    if (nextAge) {
      const popFrac = Math.min(1, Math.max(0, (s.population - age.reqPop) / Math.max(1, nextAge.reqPop - age.reqPop)));
      radius = age.territoryRadius + popFrac * (nextAge.territoryRadius - age.territoryRadius) * 0.45;
    }
    s.territoryRadius = Math.round(radius * 100) / 100;

    const techs = new Set(s.unlockedTechIds);
    const lv = s.ageIndex + 1;
    s.settlementLevels = {
      capital: lv,
      granary_town: s.ageIndex >= 1 || techs.has('irrigation') ? Math.max(1, lv - (techs.has('steam_foundry') ? 0 : 1)) : 0,
      silk_market: s.ageIndex >= 1 || techs.has('clay_script') ? Math.max(1, lv - 1) : 0,
      sanctuary_grove: s.ageIndex >= 1 || techs.has('stone_circle') ? Math.max(1, lv - 1) : 0,
      academy_hill: s.ageIndex >= 2 || techs.has('lighthouse') ? Math.max(1, lv - 1) : 0,
      fortress_north: s.ageIndex >= 2 || techs.has('marble_ramparts') ? Math.max(1, lv - 1) : 0,
      artisan_foundry: s.ageIndex >= 2 || techs.has('aqueduct') ? Math.max(1, lv - 1) : 0,
      port_east: s.ageIndex >= 3 || techs.has('guild_harbor') ? Math.max(1, lv - 2) : 0,
    };

    if (nextAge && s.population >= nextAge.reqPop && s.unlockedTechIds.length >= nextAge.reqTechCount) {
      s.ageIndex = nextAge.index;
      s.territoryRadius = nextAge.territoryRadius;
      s.packsAvailable += 3;
      s.rivalBoard = generateRivalBoard(s.ageIndex, this.getArmyPower());
      this.triggerFx(
        'era_up',
        { en: `ERA ASCENSION: ${nextAge.name.en}`, zh: `时代跃迁：${nextAge.name.zh}` },
        { en: `Territory expanded to ${nextAge.gridLabel} (+3 Packs)!`, zh: `大陆疆域扩张至 ${nextAge.gridLabel}，获赠 3 卡包！` },
        'capital'
      );
      this.pushTicker({
        en: `ERA ASCENSION! Your realm entered ${nextAge.name.en} (${nextAge.gridLabel})!`,
        zh: `时代跃迁！文明步入【${nextAge.name.zh}】，大陆版图大幅扩张！`,
      });
    }
  }

  /**
   * Time ONLY flows when isTimeFlowing is true (on main Realm territory view with no drawer/modal open,
   * or during future offline background catch-up). Opening packs, Council, Tech, War pause world time!
   */
  public tick(dt: number, isTimeFlowing = true): void {
    const s = this.state;
    const prevPaused = s.isTimePaused;
    s.isTimePaused = !isTimeFlowing;

    if (isTimeFlowing && s.mapPulseTimer > 0) {
      s.mapPulseTimer = Math.max(0, s.mapPulseTimer - dt);
      if (s.mapPulseTimer === 0) s.mapPulseLabel = null;
    }
    if (s.liveBattle && !s.liveBattle.finished) {
      this.tickBattle(dt);
    }

    if (!isTimeFlowing) {
      if (prevPaused !== s.isTimePaused) this.emit('tick');
      return;
    }

    this.secAccum += dt;
    if (this.secAccum < 1) return;
    const secs = Math.floor(this.secAccum);
    this.secAccum -= secs;

    const rates = this.getRates();
    s.gold += Math.round(rates.goldPerSec * secs);
    s.science += Math.round(rates.sciPerSec * secs);
    s.population = Math.min(s.popCap, Math.round(s.population + rates.popPerSec * secs));
    if (s.goldenAgeSec > 0) {
      s.goldenAgeSec = Math.max(0, s.goldenAgeSec - secs);
    }
    this.checkEurekas();

    // Slower meaningful time flow: 1 Year every 6 seconds at 1x (3 seconds at 2x)
    this.yearAccum += secs * s.timeScale;
    while (this.yearAccum >= 6) {
      this.yearAccum -= 6;
      s.year += 1;
      this.advanceAllLivingAges(1);
    }

    if (s.warOrders < s.maxWarOrders) {
      s.warOrderRegenSec -= secs;
      if (s.warOrderRegenSec <= 0) {
        s.warOrders += 1;
        s.warOrderRegenSec = 45;
      }
    }

    this.bubbleCooldown -= secs;
    if (this.bubbleCooldown <= 0 && s.bubbles.length < 4) {
      this.bubbleCooldown = randInt(9, 14);
      const unlockedSettlements = (Object.keys(s.settlementLevels) as SettlementId[]).filter((k) => s.settlementLevels[k] > 0);
      const st = pick(unlockedSettlements);
      const kind: 'gold' | 'science' | 'pop' =
        st === 'academy_hill' || st === 'artisan_foundry'
          ? 'science'
          : st === 'granary_town' || st === 'sanctuary_grove'
          ? 'pop'
          : 'gold';
      if (!s.bubbles.some((b) => b.settlement === st && b.kind === kind)) {
        s.bubbles.push({
          id: nextUid('bub'),
          settlement: st,
          kind,
          amount: Math.round((kind === 'pop' ? 70 : kind === 'science' ? 24 : 45) * AGES[s.ageIndex].popMultiplier),
        });
      }
    }

    this.crisisCooldown -= secs;
    if (this.crisisCooldown <= 0 && !s.activeCrisis && s.totalPacksOpened >= 1) {
      this.crisisCooldown = randInt(52, 72);
      const ev = pick(CRISIS_EVENTS);
      s.activeCrisis = ev;
      this.pushTicker({
        en: `CRISIS: ${ev.title.en}! Tap the red alert bubble on the map.`,
        zh: `疆域危机：【${ev.title.zh}】，请点击地图红色气泡处置！`,
      });
    }

    this.emit('tick');
  }

  /** Ages ALL living characters from 0y birth through Peak to lifespan end. ONLY SS ascend to Pantheon! */
  public advanceAllLivingAges(years: number): void {
    const s = this.state;
    const retiredIds: string[] = [];

    for (const card of s.livingRoster) {
      card.currentAge += years;
      const enteredPeak = syncCardStatsForAge(card);
      if (enteredPeak && (card.rarity === 'SS' || card.rarity === 'S')) {
        this.triggerFx(
          'peak_reached',
          { en: `PEAK PRIME: ${card.name.en}!`, zh: `步入巅峰：${card.name.zh}！` },
          { en: `Reached age ${card.currentAge} — all 6 stats now at 100%!`, zh: `年满 ${card.currentAge} 岁进入成名期，六维达到 100% 巅峰！` },
          'capital'
        );
      }
      if (card.currentAge >= card.lifespan) {
        retiredIds.push(card.uid);
        (Object.keys(s.council) as CouncilSeatId[]).forEach((seatId) => {
          if (s.council[seatId] === card.uid) s.council[seatId] = null;
        });

        // STRICT RULE: ONLY SS ascends into the eternal Heroic Spirit Pantheon! S / A / B / C retire naturally.
        if (card.rarity === 'SS') {
          this.ascendSsToHeroicSpirit(card);
        } else {
          this.pushTicker({
            en: `${card.name.en} (${card.rarity}) completed a ${card.lifespan}-year life and passed into history.`,
            zh: `${card.name.zh}，${card.rarity} 阶，享年 ${card.lifespan} 载安详谢幕，请委任新贤才。`,
          });
        }
      }
    }

    if (retiredIds.length > 0) {
      s.livingRoster = s.livingRoster.filter((c) => !retiredIds.includes(c.uid));
    }
  }

  private ascendSsToHeroicSpirit(card: PersonCard): void {
    const s = this.state;
    const existing = card.templateId ? s.heroicSpirits.find((sp) => sp.templateId === card.templateId) : undefined;
    if (existing) {
      existing.shards += 1;
      this.applyShardEmpowerment(existing);
      this.triggerFx(
        'ascend',
        { en: `SS SPIRIT EMPOWERED`, zh: `SS 英灵共鸣强化` },
        { en: `${card.name.en} infused +1 Spirit Shard!`, zh: `${card.name.zh} 化灵归殿，注入 +1 强化碎片！` },
        'capital'
      );
    } else {
      card.isAscendedSpirit = true;
      card.currentAge = card.peakStart;
      // Inherit any archived shards if any existed
      if (card.templateId && s.archivedShards[card.templateId]) {
        card.shards += s.archivedShards[card.templateId];
        delete s.archivedShards[card.templateId];
      }
      syncCardStatsForAge(card);
      s.heroicSpirits.push(card);
      this.triggerFx(
        'ascend',
        { en: `SS ASCENDED TO PANTHEON!`, zh: `SS 寿终化灵 · 永驻英灵殿！` },
        { en: `${card.name.en} now permanently blesses your entire Realm!`, zh: `【${card.name.zh}】永久开启全局护佑，后续重复碎片仍可强化！` },
        'capital'
      );
    }
  }

  /** Immediately boosts capability when a duplicate shard is absorbed (living mortal body OR ascended SS Spirit) */
  private applyShardEmpowerment(target: PersonCard): void {
    (Object.keys(target.peakStats) as StatKey[]).forEach((k) => {
      target.peakStats[k] = Math.min(140, target.peakStats[k] + 2);
    });
    syncCardStatsForAge(target);
  }

  public collectBubble(bubbleId: string): { kind: 'gold' | 'science' | 'pop'; amount: number } | null {
    const idx = this.state.bubbles.findIndex((b) => b.id === bubbleId);
    if (idx === -1) return null;
    const [b] = this.state.bubbles.splice(idx, 1);
    const mul = 1 + this.getPolicyBonus('bubble_pct');
    const amount = Math.round(b.amount * mul);
    if (b.kind === 'gold') this.state.gold += amount;
    else if (b.kind === 'science') this.state.science += amount;
    else this.state.population = Math.min(this.state.popCap, this.state.population + amount);
    this.emit('full');
    return { kind: b.kind, amount };
  }

  private rollSinglePackCards(seenInPack: Set<string>): { cards: PersonCard[]; isJackpot: boolean } {
    const s = this.state;
    s.totalPacksOpened += 1;
    s.pityCounter += 1;

    const rates = this.getSanctumHeroRates();
    const isJackpot = s.totalPacksOpened === 1 || Math.random() < rates.jackpotChance;
    const guaranteeHigh = isJackpot || s.pityCounter >= 6 || s.totalPacksOpened === 2;
    if (s.pityCounter >= 6) s.pityCounter = 0;

    const cards: PersonCard[] = [];
    for (let i = 0; i < 5; i++) {
      const isLast = i === 4;
      const rollHero = (isLast && guaranteeHigh) || Math.random() < (isJackpot ? rates.heroChance * 1.35 : rates.heroChance);
      if (rollHero) {
        const wantSs = (isLast && (s.totalPacksOpened === 2 || isJackpot || Math.random() < rates.ssShare + 0.12)) || Math.random() < rates.ssShare;
        const pool = HEROIC_SPIRITS.filter((h) => h.rarity === (wantSs ? 'SS' : 'S'));
        const unownedPool = pool.filter((h) => !seenInPack.has(h.id));
        const tpl = (s.totalPacksOpened <= 3 || isJackpot) && unownedPool.length > 0 ? pick(unownedPool) : pick(pool);
        const card = buildHeroicCard(tpl, false, 0);
        if (seenInPack.has(tpl.id)) {
          card.isDuplicateShard = true;
        } else {
          card.isDuplicateShard = false;
          seenInPack.add(tpl.id);
        }
        cards.push(card);
      } else {
        const forceDemoA = s.totalPacksOpened === 1 && i === 3;
        cards.push(generateOrdinaryCard(forceDemoA, 0));
      }
    }
    return { cards, isJackpot };
  }

  /**
   * Opens a 5-card pack:
   * - Uses Gacha Sanctum boosted drop rates & Golden Jackpot Pack Crit!
   * - Awards +5 Sanctum XP so EVERY pack permanently raises future S/SS drop rates!
   */
  public openPack(): PersonCard[] | null {
    const s = this.state;
    if (s.packsAvailable <= 0) return null;
    s.packsAvailable -= 1;

    const seenInPack = new Set<string>(s.everOwnedTemplateIds);
    const { cards, isJackpot } = this.rollSinglePackCards(seenInPack);

    s.lastPackJackpot = isJackpot;
    s.lastMultiPullSummary = null;
    s.lastPull = cards;
    s.lastPullFlipped = cards.map((c) => !((c.rarity === 'S' || c.rarity === 'SS') && !c.isDuplicateShard));
    this.addSanctumXp(5);
    this.emit('full');
    return cards;
  }

  /**
   * High-dopamine 5× Rapid Multi-Pack rip (up to 5 packs = 25 cards in one explosive burst!):
   * Auto-settles bulk citizens/shards and showcases the top 5 highlight cards in the Pack Modal!
   */
  public openMultiPack(maxPacks = 5): PersonCard[] | null {
    const s = this.state;
    if (s.packsAvailable <= 0) return null;
    const count = Math.min(maxPacks, s.packsAvailable);
    if (count === 1) return this.openPack();

    s.packsAvailable -= count;
    const seenInPack = new Set<string>(s.everOwnedTemplateIds);
    const allCards: PersonCard[] = [];
    let anyJackpot = false;

    for (let p = 0; p < count; p++) {
      const res = this.rollSinglePackCards(seenInPack);
      allCards.push(...res.cards);
      if (res.isJackpot) anyJackpot = true;
    }

    // Score cards so the 5 showcase slots highlight the rarest/newest pulls!
    const scoreCard = (c: PersonCard): number => {
      if (c.rarity === 'SS' && !c.isDuplicateShard) return 1000;
      if (c.rarity === 'S' && !c.isDuplicateShard) return 800;
      if (c.rarity === 'SS') return 600;
      if (c.rarity === 'S') return 500;
      if (c.rarity === 'A') return 300;
      if (c.rarity === 'B') return 150;
      return 50;
    };
    const sorted = [...allCards].sort((a, b) => scoreCard(b) - scoreCard(a));
    const showcase = sorted.slice(0, 5);
    const bulkRest = sorted.slice(5);

    const ageMul = AGES[s.ageIndex].popMultiplier;
    let popGain = 0;
    let soldierGain = 0;
    let goldGain = 0;
    let shardsAdded = 0;
    let newHeroesCount = showcase.filter((c) => (c.rarity === 'S' || c.rarity === 'SS') && !c.isDuplicateShard).length;

    // Immediately settle the remaining 20 cards so ZERO rewards or heroes are ever lost!
    for (const card of bulkRest) {
      card.settled = true;
      if (card.kind === 'hero' && card.templateId) {
        if (!s.everOwnedTemplateIds.includes(card.templateId) && !card.isDuplicateShard) {
          s.everOwnedTemplateIds.push(card.templateId);
          s.livingRoster.push(card);
          newHeroesCount += 1;
          popGain += Math.round(90 * ageMul);
          this.addEraScore(card.rarity === 'SS' ? 5 : 3);
        } else {
          shardsAdded += 1;
          const dupLiving = s.livingRoster.find((c) => c.templateId === card.templateId);
          const dupSpirit = s.heroicSpirits.find((c) => c.templateId === card.templateId);
          if (dupLiving) {
            dupLiving.shards += 1;
            this.applyShardEmpowerment(dupLiving);
          } else if (dupSpirit) {
            dupSpirit.shards += 1;
            this.applyShardEmpowerment(dupSpirit);
          } else {
            s.archivedShards[card.templateId] = (s.archivedShards[card.templateId] ?? 0) + 1;
          }
          goldGain += Math.round(35 * ageMul);
        }
      } else if (card.rarity === 'A') {
        s.livingRoster.push(card);
        popGain += Math.round(75 * ageMul);
      } else {
        const tierMul = card.rarity === 'B' ? 1.35 : 1.0;
        const longevityWeight = 0.72 + card.lifespan / 62;
        popGain += Math.round((46 + card.peakStats.vitality * 0.95) * longevityWeight * ageMul * tierMul);
        soldierGain += Math.round((9 + card.peakStats.might * 0.42) * ageMul * tierMul);
        goldGain += Math.round((15 + card.peakStats.commerce * 0.55) * ageMul * tierMul);
      }
    }

    s.population = Math.min(s.popCap, s.population + popGain);
    s.soldiers += soldierGain;
    s.gold += goldGain;

    s.lastPackJackpot = anyJackpot;
    s.lastMultiPullSummary = {
      packs: count,
      totalCards: allCards.length,
      newHeroes: newHeroesCount,
      shards: shardsAdded + showcase.filter((c) => c.isDuplicateShard).length,
      popGain,
      goldGain,
      soldierGain,
    };
    s.lastPull = showcase;
    s.lastPullFlipped = showcase.map((c) => !((c.rarity === 'S' || c.rarity === 'SS') && !c.isDuplicateShard));
    this.addSanctumXp(count * 5);
    this.checkEurekas();
    this.emit('full');
    return showcase;
  }

  public flipPullCard(index: number): PersonCard | null {
    if (!this.state.lastPull || !this.state.lastPull[index]) return null;
    this.state.lastPullFlipped[index] = true;
    const card = this.state.lastPull[index];
    this.emit('full');
    return card;
  }

  public flipAllPullCards(): void {
    if (!this.state.lastPull) return;
    this.state.lastPullFlipped = this.state.lastPull.map(() => true);
    this.emit('full');
  }

  /**
   * Settles the 5 drawn cards:
   * - Brand-new S / SS -> Mortal Body enters livingRoster at Age 0 & registers templateId in everOwnedTemplateIds.
   * - Duplicate S / SS (already ever obtained) -> NEVER spawns a second mortal body!
   *   Always converts to +1 Empowerment Shard applied to living body OR ascended SS Spirit in Pantheon OR archived legacy!
   * - A-tier random prodigies/specialists -> Enter livingRoster to serve while mortal!
   * - B / C random citizens -> Convert into Realm population, standing soldiers, and tax gold!
   */
  public settleLastPull(): { popGain: number; soldierGain: number; goldGain: number; shardsAdded: number } {
    const s = this.state;
    const pull = s.lastPull;
    if (!pull) return { popGain: 0, soldierGain: 0, goldGain: 0, shardsAdded: 0 };

    const ageMul = AGES[s.ageIndex].popMultiplier;
    let popGain = 0;
    let soldierGain = 0;
    let goldGain = 0;
    let shardsAdded = 0;

    for (const card of pull) {
      if (card.settled) continue;
      card.settled = true;

      if (card.kind === 'hero' && card.templateId) {
        const alreadyEverOwned = s.everOwnedTemplateIds.includes(card.templateId);
        if (!alreadyEverOwned && !card.isDuplicateShard) {
          // First acquisition: Mortal body enters the world at Age 0!
          s.everOwnedTemplateIds.push(card.templateId);
          s.livingRoster.push(card);
          popGain += Math.round(90 * ageMul);
          this.addEraScore(card.rarity === 'SS' ? 5 : 3);
        } else {
          // Subsequent acquisition: ALWAYS converts into Empowerment Shard (even if deceased & ascended as SS Spirit!)
          shardsAdded += 1;
          const dupLiving = s.livingRoster.find((c) => c.templateId === card.templateId);
          const dupSpirit = s.heroicSpirits.find((c) => c.templateId === card.templateId);
          if (dupLiving) {
            dupLiving.shards += 1;
            this.applyShardEmpowerment(dupLiving);
          } else if (dupSpirit) {
            dupSpirit.shards += 1;
            this.applyShardEmpowerment(dupSpirit);
          } else {
            s.archivedShards[card.templateId] = (s.archivedShards[card.templateId] ?? 0) + 1;
          }
          goldGain += Math.round(35 * ageMul);
        }
      } else if (card.rarity === 'A') {
        s.livingRoster.push(card);
        popGain += Math.round(75 * ageMul);
      } else {
        const tierMul = card.rarity === 'B' ? 1.35 : 1.0;
        const longevityWeight = 0.72 + card.lifespan / 62;
        popGain += Math.round((46 + card.peakStats.vitality * 0.95) * longevityWeight * ageMul * tierMul);
        soldierGain += Math.round((9 + card.peakStats.might * 0.42) * ageMul * tierMul);
        goldGain += Math.round((15 + card.peakStats.commerce * 0.55) * ageMul * tierMul);
      }
    }

    s.population = Math.min(s.popCap, s.population + popGain);
    s.soldiers += soldierGain;
    s.gold += goldGain;
    s.lastPull = null;
    s.lastPullFlipped = [];
    s.lastPackJackpot = false;
    s.lastMultiPullSummary = null;

    this.pushTicker({
      en: `Settled pack: +${popGain} Citizens, +${soldierGain} Troops, +${goldGain}G${shardsAdded ? `, +${shardsAdded} Empowerment Shards` : ''}!`,
      zh: `新卡入籍：人口 +${popGain}，兵力 +${soldierGain}，金币 +${goldGain}${shardsAdded ? `，能力强化碎片 +${shardsAdded}` : ''}！`,
    });
    this.checkEurekas();
    this.emit('full');
    return { popGain, soldierGain, goldGain, shardsAdded };
  }

  public upgradeCard(uid: string): boolean {
    const s = this.state;
    const card = s.livingRoster.find((c) => c.uid === uid) ?? s.heroicSpirits.find((c) => c.uid === uid);
    if (!card) return false;
    const need = shardsNeededForLevel(card.level);
    if (card.shards < need) return false;
    card.shards -= need;
    card.level += 1;
    (Object.keys(card.peakStats) as StatKey[]).forEach((k) => {
      card.peakStats[k] = Math.min(140, card.peakStats[k] + 4);
    });
    syncCardStatsForAge(card);
    this.triggerFx(
      'star_up',
      { en: `STAR UP! ${card.name.en} → Lv.${card.level}`, zh: `升星突破！${card.name.zh} → Lv.${card.level}` },
      { en: '+4 Peak Stats across all 6 dimensions!', zh: '六维巅峰上限全 +4，护佑倍率强化！' },
      'capital'
    );
    this.emit('full');
    return true;
  }

  public assignCouncil(seatId: CouncilSeatId, cardUid: string | null): void {
    const s = this.state;
    if (cardUid) {
      (Object.keys(s.council) as CouncilSeatId[]).forEach((k) => {
        if (s.council[k] === cardUid) s.council[k] = null;
      });
    }
    s.council[seatId] = cardUid;
    this.checkEurekas();
    this.emit('full');
  }

  public autoAssignBestCouncil(): void {
    const s = this.state;
    const used = new Set<string>();
    for (const seat of COUNCIL_SEATS) {
      let best: PersonCard | null = null;
      let bestVal = -1;
      for (const c of s.livingRoster) {
        if (used.has(c.uid)) continue;
        const v = c.stats[seat.stat];
        if (v > bestVal) {
          bestVal = v;
          best = c;
        }
      }
      if (best) {
        s.council[seat.id] = best.uid;
        used.add(best.uid);
      }
    }
    this.pushTicker({
      en: 'Council auto-seated by current effective stats.',
      zh: '已按当前实际年龄战力一键委任最强在世官员。',
    });
    this.checkEurekas();
    this.emit('full');
  }

  public unlockTech(techId: string): boolean {
    const s = this.state;
    if (s.unlockedTechIds.includes(techId)) return false;
    const node = TECH_NODES.find((t) => t.id === techId);
    if (!node) return false;
    if (node.prereqId && !s.unlockedTechIds.includes(node.prereqId)) return false;
    const { sciCost, goldCost } = this.getTechEffectiveCost(node);
    if (s.science < sciCost || s.gold < goldCost) return false;

    s.science -= sciCost;
    s.gold -= goldCost;
    s.unlockedTechIds.push(techId);
    s.recentTechUnlock = node;
    this.addEraScore(4);

    const targetSettlement: SettlementId =
      node.id === 'irrigation' || node.id === 'steam_foundry'
        ? 'granary_town'
        : node.id === 'lighthouse' || node.id === 'observatory'
        ? 'academy_hill'
        : node.id === 'marble_ramparts' || node.id === 'flint_spears'
        ? 'fortress_north'
        : node.id === 'guild_harbor' || node.id === 'cannon_armada'
        ? 'port_east'
        : 'capital';

    this.triggerFx(
      'tech_unlock',
      { en: `TECH DISCOVERY: ${node.name.en}`, zh: `科技突破：${node.name.zh}` },
      node.mapUnlockLabel,
      targetSettlement
    );
    this.pushTicker({
      en: `DISCOVERY: ${node.name.en} — ${node.mapUnlockLabel.en}!`,
      zh: `科技突破：【${node.name.zh}】已点亮，${node.mapUnlockLabel.zh}！`,
    });
    this.emit('full');
    return true;
  }

  public clearRecentTechUnlock(): void {
    this.state.recentTechUnlock = null;
    this.emit('full');
  }

  public resolveCrisis(choiceIdx: 0 | 1): boolean {
    const s = this.state;
    if (!s.activeCrisis) return false;
    const ev = s.activeCrisis;
    const choice = ev.choices[choiceIdx];
    const chance = this.getCrisisWinChance(choice.seat, choice.baseThreshold);
    const won = Math.random() * 100 <= chance;
    if (won) {
      s.gold += Math.round(choice.rewardGold * AGES[s.ageIndex].popMultiplier);
      s.packsAvailable += choice.rewardPacks;
      this.triggerFx('crisis_win', { en: 'CRISIS AVERTED!', zh: '危机平息！' }, choice.successText, ev.settlement);
      this.pushTicker(choice.successText);
    } else {
      const popLoss = Math.round(s.population * choice.failPopLossPct);
      const goldLoss = Math.round(s.gold * choice.failGoldLossPct);
      s.population = Math.max(200, s.population - popLoss);
      s.gold = Math.max(0, s.gold - goldLoss);
      this.triggerFx('crisis_fail', { en: 'CRISIS DAMAGE!', zh: '危机处置失利' }, choice.failText, ev.settlement);
      this.pushTicker(choice.failText);
    }
    s.activeCrisis = null;
    this.emit('full');
    return won;
  }

  public scoutRefreshRivals(viaAd = false): boolean {
    const s = this.state;
    if (viaAd) {
      if (s.adScoutRefreshLeft <= 0) return false;
      s.adScoutRefreshLeft -= 1;
      s.adViewsToday += 1;
    } else {
      if (s.scoutRefreshesFree <= 0) return false;
      s.scoutRefreshesFree -= 1;
    }
    s.rivalBoard = generateRivalBoard(s.ageIndex, this.getArmyPower());
    this.pushTicker({
      en: 'Scouts mapped 3 new neighboring powers across the continent!',
      zh: '斥候侦察完毕，已刷新 3 处大陆邻邦强敌！',
    });
    this.emit('full');
    return true;
  }

  public startLiveBattle(rivalId: string, formation: FormationId): LiveBattleState | null {
    const s = this.state;
    if (s.warOrders <= 0) return null;
    const rival = s.rivalBoard.find((r) => r.id === rivalId);
    if (!rival || rival.conquered) return null;

    s.warOrders -= 1;
    const formDef = FORMATIONS.find((f) => f.id === formation)!;
    const enemyFormDef = FORMATIONS.find((f) => f.id === rival.formation)!;
    let counterState: LiveBattleState['counterState'] = 'neutral';
    let formMul = 1.0;
    if (formDef.beats === rival.formation) {
      counterState = 'advantage';
      formMul = this.getPolicyBonus('counter_double') > 0 ? 1.36 : 1.18;
    } else if (enemyFormDef.beats === formation) {
      counterState = 'disadvantage';
      formMul = 0.86;
    }

    const yourPower = Math.round(this.getArmyPower() * formMul);
    const enemyPower = rival.power;
    const activeSpiritCard = this.getAvailableActiveSpirit();
    const strategosCard = this.getCouncilCard('general');

    const battle: LiveBattleState = {
      rival,
      formation,
      counterState,
      yourPower,
      enemyPower,
      yourHp: yourPower,
      yourMaxHp: yourPower,
      enemyHp: enemyPower,
      enemyMaxHp: enemyPower,
      elapsed: 0,
      duration: 9.5,
      skillCharge: activeSpiritCard ? 36 : 0,
      skillUsed: false,
      skillCutinTimer: 0,
      skillDamageDealt: 0,
      skillHealDone: 0,
      activeSpiritCard,
      strategosCard,
      finished: false,
      won: false,
      lines: [],
    };
    s.liveBattle = battle;
    this.emit('full');
    return battle;
  }

  public tickBattle(dt: number): void {
    const b = this.state.liveBattle;
    if (!b || b.finished) return;
    b.elapsed += dt;
    if (b.skillCutinTimer > 0) b.skillCutinTimer = Math.max(0, b.skillCutinTimer - dt);
    // AUTOMATIC SS Heroic Spirit Ultimate release when energy reaches 100%!
    if (b.activeSpiritCard?.activeSkill && !b.skillUsed) {
      b.skillCharge = Math.min(100, b.skillCharge + dt * 28);
      if (b.skillCharge >= 100) {
        this.triggerBattleActiveSkill();
      }
    }
    const yourDps = b.yourPower * 0.135 * (0.92 + Math.random() * 0.16);
    const enemyDps = b.enemyPower * 0.135 * (0.92 + Math.random() * 0.16);
    b.enemyHp = Math.max(0, b.enemyHp - yourDps * dt);
    b.yourHp = Math.max(0, b.yourHp - enemyDps * dt);
    if (b.enemyHp <= 0 || b.yourHp <= 0 || b.elapsed >= b.duration) {
      b.finished = true;
      b.won = b.enemyHp <= 0 || b.yourHp / b.yourMaxHp >= b.enemyHp / b.enemyMaxHp;
      this.finalizeBattle(b);
    }
  }

  public triggerBattleActiveSkill(): boolean {
    const b = this.state.liveBattle;
    if (!b || b.finished || b.skillUsed || !b.activeSpiritCard?.activeSkill) return false;
    const sk = b.activeSpiritCard.activeSkill;
    b.skillUsed = true;
    b.skillCharge = 100;
    b.skillCutinTimer = 1.95;
    const dmg = Math.round(b.enemyMaxHp * sk.damagePct);
    const heal = Math.round(b.yourMaxHp * sk.healPct);
    b.skillDamageDealt = dmg;
    b.skillHealDone = heal;
    b.enemyHp = Math.max(0, b.enemyHp - dmg);
    b.yourHp = Math.min(b.yourMaxHp, b.yourHp + heal);
    this.emit('full');
    return true;
  }

  private finalizeBattle(b: LiveBattleState): void {
    const s = this.state;
    const genNameEn = b.strategosCard ? b.strategosCard.name.en : 'Border Militia Captain';
    const genNameZh = b.strategosCard ? b.strategosCard.name.zh : '边防民兵队长';
    if (b.won) {
      b.rival.conquered = true;
      s.conqueredCount += 1;
      const lootGold = Math.round(b.rival.rewardGold * (1 + this.getPolicyBonus('war_loot_pct')));
      s.gold += lootGold;
      s.packsAvailable += b.rival.rewardPacks;
      s.tributePerSec += b.rival.rewardTributePerSec;
      this.addEraScore(4);
      this.checkEurekas();
      b.lines = [
        { en: `${genNameEn} defeated ${b.rival.name.en}!`, zh: `${genNameZh} 率军大破【${b.rival.name.zh}】！` },
        { en: `Looted +${lootGold}G, +${b.rival.rewardPacks} Pack(s), +${b.rival.rewardTributePerSec}G/s Tribute (+4 Era Score).`, zh: `缴获 ${lootGold} 金币、${b.rival.rewardPacks} 卡包，新增贡赋 +${b.rival.rewardTributePerSec}G/s，时代分 +4。` },
      ];
    } else {
      b.lines = [
        { en: `${b.rival.name.en} held the line. Wait for generals to reach Peak Age or switch formation!`, zh: `【${b.rival.name.zh}】阵脚稳固，我军惜败。可待将领步入巅峰期或切换克制阵型再战！` },
      ];
    }
    this.pushTicker(b.lines[0]);
    this.emit('full');
  }

  public closeLiveBattle(): void {
    this.state.liveBattle = null;
    this.emit('full');
  }

  public rewardAdPacks(): boolean {
    if (this.state.adPackUsesLeft <= 0) return false;
    this.state.adPackUsesLeft -= 1;
    this.state.adViewsToday += 1;
    this.state.packsAvailable += 4;
    this.pushTicker({ en: 'Ad Supply: +4 Humanity Packs received!', zh: '广告补给到账：获得 4 包卡包！' });
    this.emit('full');
    return true;
  }

  public rewardAdDoubleDaily(): boolean {
    if (this.state.dailyDoubled) return false;
    this.state.dailyDoubled = true;
    this.state.adViewsToday += 1;
    this.state.packsAvailable += 5;
    this.pushTicker({ en: 'Daily Check-in Doubled: +5 Bonus Packs!', zh: '每日签到翻倍成功：+5 卡包！' });
    this.emit('full');
    return true;
  }

  public rewardAdWarOrders(): boolean {
    if (this.state.adWarOrdersLeft <= 0) return false;
    this.state.adWarOrdersLeft -= 1;
    this.state.adViewsToday += 1;
    this.state.warOrders = Math.min(this.state.maxWarOrders + 3, this.state.warOrders + 3);
    this.pushTicker({ en: 'War Decree: +3 Expedition Orders granted!', zh: '军令补给：获得 +3 次出征军令！' });
    this.emit('full');
    return true;
  }

  public rewardAdExtendReign(uid: string): boolean {
    if (this.state.adExtendReignLeft <= 0) return false;
    const card = this.state.livingRoster.find((c) => c.uid === uid);
    if (!card) return false;
    this.state.adExtendReignLeft -= 1;
    this.state.adViewsToday += 1;
    card.lifespan += 15;
    card.peakEnd = Math.min(card.lifespan - 2, card.peakEnd + 10);
    syncCardStatsForAge(card);
    this.pushTicker({
      en: `Elixir of Vitality: ${card.name.en}'s lifespan & peak extended!`,
      zh: `延年续命：【${card.name.zh}】寿命延长 15 载，巅峰期延长 10 载！`,
    });
    this.emit('full');
    return true;
  }

  public rewardAdCrisisAid(): boolean {
    if (!this.state.activeCrisis) return false;
    this.state.adViewsToday += 1;
    const g = Math.round(200 * AGES[this.state.ageIndex].popMultiplier);
    this.state.gold += g;
    this.state.packsAvailable += 1;
    const title = this.state.activeCrisis.title;
    const st = this.state.activeCrisis.settlement;
    this.state.activeCrisis = null;
    this.triggerFx('crisis_win', { en: 'EMERGENCY AID!', zh: '紧急援助生效！' }, { en: `Resolved "${title.en}" (+${g}G, +1 Pack)`, zh: `已平息【${title.zh}】，获赠 ${g} 金币与 1 卡包` }, st);
    this.emit('full');
    return true;
  }

  public getSettlementLabel(id: SettlementId): BiText {
    return SETTLEMENT_META[id].name;
  }
}
