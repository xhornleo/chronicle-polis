import { buildCombinatorialCitizen, getHistoricalHeroTags } from './citizenGenerator';
import { WEB_EDITION_CONFIG } from './webAdProvider';
import { DEFAULT_LANG, normalizeLang, setGlobalLang, t } from './i18n';
import {
  assignPackVisualVariety,
  assignUniqueCardAppearance,
  collectOccupiedAppearanceKeys,
} from '../hd2d/pixelPortraitEngine';
import {
  AGES,
  CITY_FOCUS_META,
  CITY_PROJECTS,
  CIV_POLICY_NODES,
  COUNCIL_SEATS,
  CRISIS_EVENTS,
  FORMATIONS,
  formatAgeGridLabel,
  formatNum,
  GREAT_EMPIRES,
  HEROIC_SPIRITS,
  HISTORICAL_BONDS,
  MILESTONE_QUESTS,
  POLICY_CARDS,
  RIVAL_TEMPLATES,
  SETTLEMENT_META,
  TECH_NODES,
  VICTORY_DEFS,
  WONDERS,
} from './gameData';
import {
  ActiveSkillDef,
  BiText,
  CityFocusId,
  CityProjectId,
  CivPolicyEffect,
  CouncilSeatId,
  FormationId,
  GameState,
  HappinessBreakdown,
  HistoricalBondDef,
  Lang,
  LiveBattleState,
  MilestoneQuestDef,
  PersonCard,
  PolicySlotType,
  RivalPolisDef,
  SettlementId,
  SkillVfxType,
  StatKey,
  TechNodeDef,
  VictoryId,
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
  assignUniqueCardAppearance(card);
  return card;
}

/**
 * Generates exponentially varied C / B / A mortal humans via 4-part story grammar × 24 vocations × expanded regional pools!
 */
export function generateOrdinaryCard(forceTierA = false, startAge = 0): PersonCard {
  return buildCombinatorialCitizen(nextUid, syncCardStatsForAge, forceTierA, startAge);
}

export function evaluateFormationCounter(
  myFormation: FormationId,
  enemyFormation: FormationId,
  hasGrandTactics = false
): { state: LiveBattleState['counterState']; mul: number; pct: number } {
  const myDef = FORMATIONS.find((f) => f.id === myFormation) ?? FORMATIONS[0];
  const foeDef = FORMATIONS.find((f) => f.id === enemyFormation) ?? FORMATIONS[0];
  if (myDef.beats === enemyFormation) {
    const pct = hasGrandTactics ? 50 : 35;
    return { state: 'advantage', mul: 1 + pct / 100, pct };
  }
  if (foeDef.beats === myFormation) {
    return { state: 'disadvantage', mul: 0.75, pct: -25 };
  }
  return { state: 'neutral', mul: 1.0, pct: 0 };
}

export function getFormationCounterFor(enemyFormation: FormationId): FormationId {
  return FORMATIONS.find((f) => f.beats === enemyFormation)?.id ?? 'phalanx';
}

const RIVAL_AGE_BASE = [260, 720, 2000, 5600, 15500, 42000, 115000, 320000, 880000, 2400000];

const SKILL_VFX_CYCLE: readonly SkillVfxType[] = [
  'dragon_slash',
  'meteor_barrage',
  'arrow_tempest',
  'aegis_sanctuary',
  'arcane_nova',
];

function hashKeySimple(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministically maps any SS Eternal Spirit's active skill / historical identity onto one of the
 * 5 bespoke multi-element HD-2D battlefield VFX types.
 */
export function resolveSkillVfxType(
  card: PersonCard | null,
  fallback: SkillVfxType = 'dragon_slash'
): SkillVfxType {
  if (!card) return fallback;
  const rawVfx = card.activeSkill?.vfxType;
  if (
    rawVfx === 'meteor_barrage' ||
    rawVfx === 'arrow_tempest' ||
    rawVfx === 'dragon_slash' ||
    rawVfx === 'aegis_sanctuary' ||
    rawVfx === 'arcane_nova'
  ) {
    return rawVfx;
  }

  const id = (card.templateId || card.avatar?.heroIconId || card.uid).toLowerCase();
  const h = hashKeySimple(id);

  if (rawVfx === 'shield_wall') return 'aegis_sanctuary';
  if (rawVfx === 'radium_wave') return 'arcane_nova';
  if (rawVfx === 'solar_beam') {
    if (
      /mehmed|napoleon|archimedes|newton|galileo|tesla|edison|nobel|wright|armstrong/.test(id) ||
      h % 2 === 0
    ) {
      return 'meteor_barrage';
    }
    return 'arcane_nova';
  }
  if (rawVfx === 'cavalry_charge') {
    if (
      /genghis|kublai|cyrus|nobunaga|zhenghe|magellan|mulan|huamulan|robin|yisunsin|nelson/.test(id) ||
      h % 3 === 0
    ) {
      return 'arrow_tempest';
    }
    return 'dragon_slash';
  }

  return SKILL_VFX_CYCLE[h % SKILL_VFX_CYCLE.length];
}

/**
 * Guarantees every ascended SS Eternal Spirit owns a signature Eternal Spirit Battle Skill.
 * NEVER called for living mortals (C/B/A/S or unascended SS) — mortals have ZERO battle skills.
 */
export function ensureSpiritActiveSkill(card: PersonCard): ActiveSkillDef {
  if (card.activeSkill) return card.activeSkill;
  const vfxType = resolveSkillVfxType(card);
  const presets: Record<SkillVfxType, ActiveSkillDef> = {
    dragon_slash: {
      id: `spirit_slash_${card.templateId || card.uid}`,
      name: { en: 'Eternal Dragon Cleave', zh: '英灵绝技 · 苍龙破阵斩', es: 'Tajo del Dragón Eterno' },
      desc: { en: 'Triple radiant blade waves shatter enemy lines', zh: '三道金色龙影剑气贯穿敌阵', es: 'Tres ondas radiantes rompen la línea rival' },
      vfxType: 'dragon_slash',
      damagePct: 0.26,
      healPct: 0.08,
    },
    meteor_barrage: {
      id: `spirit_meteor_${card.templateId || card.uid}`,
      name: { en: 'Celestial Meteor Barrage', zh: '英灵绝技 · 星陨天火阵', es: 'Lluvia de Meteoros Celestiales' },
      desc: { en: 'Six blazing star-meteors rain across enemy ranks', zh: '六道炽焰天火陨石轰击敌军全阵', es: 'Seis meteoros ardientes caen sobre el enemigo' },
      vfxType: 'meteor_barrage',
      damagePct: 0.27,
      healPct: 0.06,
    },
    arrow_tempest: {
      id: `spirit_arrows_${card.templateId || card.uid}`,
      name: { en: 'Radiant Spear Tempest', zh: '英灵绝技 · 圣光万箭风暴', es: 'Tempestad de Lanzas de Luz' },
      desc: { en: 'Fan of radiant light-spears pierces the enemy host', zh: '万道圣光神箭如风暴般贯穿敌阵', es: 'Un abanico de lanzas de luz atraviesa al enemigo' },
      vfxType: 'arrow_tempest',
      damagePct: 0.25,
      healPct: 0.08,
    },
    aegis_sanctuary: {
      id: `spirit_aegis_${card.templateId || card.uid}`,
      name: { en: 'Aegis Heaven Sanctuary', zh: '英灵绝技 · 黄金神盾天罚', es: 'Santuario de la Égida' },
      desc: { en: 'Golden shield dome restores allies & blasts foes', zh: '黄金结界护佑我军并降下双道天罚光柱', es: 'Domo dorado sana aliados y castiga rivales' },
      vfxType: 'aegis_sanctuary',
      damagePct: 0.2,
      healPct: 0.2,
    },
    arcane_nova: {
      id: `spirit_nova_${card.templateId || card.uid}`,
      name: { en: 'Starlight Arcane Nova', zh: '英灵绝技 · 真理星穹爆裂', es: 'Nova Arcana Estelar' },
      desc: { en: 'Luminous rune circles erupt into five starlight pillars', zh: '星穹符阵旋转升腾五道真理光柱轰碎敌阵', es: 'Círculos rúnicos estallan en cinco pilares estelares' },
      vfxType: 'arcane_nova',
      damagePct: 0.24,
      healPct: 0.12,
    },
  };
  return presets[vfxType];
}

/**
 * STRICT UNIFIED RULE: ONLY ascended SS Eternal Spirits (`state.heroicSpirits`) can deploy as
 * Allied Battle Generals with active Combat Skills! Living mortal characters (C/B/A/S & mortal SS)
 * have NO active battle skill (`null` when `heroicSpirits.length === 0`).
 */
export function getActiveBattleSpirit(state: GameState): PersonCard | null {
  const candidates = state.heroicSpirits.filter((sp) => sp.rarity === 'SS');
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => {
    const scoreA = a.level * 25 + a.stats.might + a.stats.leadership;
    const scoreB = b.level * 25 + b.stats.might + b.stats.leadership;
    return scoreB - scoreA;
  });
  const chosen = sorted[0];
  if (!chosen.activeSkill) {
    chosen.activeSkill = ensureSpiritActiveSkill(chosen);
  }
  return chosen;
}

const enemyGeneralCardCache = new Map<string, PersonCard>();

/** Builds (and caches) an authentic PersonCard from HISTORICAL_FIGURES for a Great Empire's Enemy General */
export function buildEnemyGeneralCard(generalId: string): PersonCard | null {
  const cached = enemyGeneralCardCache.get(generalId);
  if (cached) return cached;
  const tpl = HEROIC_SPIRITS.find((h) => h.id === generalId);
  if (!tpl) return null;
  const card = buildHeroicCard(tpl, true);
  card.uid = `enemy_gen_${generalId}`;
  enemyGeneralCardCache.set(generalId, card);
  return card;
}

let lastGreatEmpireIdx = -1;

function getAgeDef(ageIndex: number) {
  return AGES[Math.min(AGES.length - 1, Math.max(0, ageIndex))] ?? AGES[0];
}

function buildGreatEmpireRival(
  safeAge: number,
  anchor: number,
  ageBase: number
): RivalPolisDef {
  const ageScale = getAgeDef(safeAge).popMultiplier;
  const powerScaleBonus = Math.max(1, anchor / Math.max(1, ageBase));
  let idx = Math.floor(Math.random() * GREAT_EMPIRES.length);
  if (GREAT_EMPIRES.length > 1 && idx === lastGreatEmpireIdx) {
    idx = (idx + 1 + Math.floor(Math.random() * (GREAT_EMPIRES.length - 1))) % GREAT_EMPIRES.length;
  }
  lastGreatEmpireIdx = idx;
  const emp = GREAT_EMPIRES[idx];
  return {
    id: nextUid('empire'),
    name: emp.name,
    archetype: emp.archetype,
    ageIndex: safeAge,
    tier: 'boss',
    formation: emp.formation,
    power: Math.max(180, Math.round(anchor * emp.powerRatio)),
    rewardGold: Math.round(150 * 2.65 * ageScale * Math.pow(powerScaleBonus, 0.35)),
    rewardTributePerSec: Math.round(14 * ageScale),
    rewardPacks: emp.bonusPacks,
    conquered: false,
    isGreatEmpire: true,
    empireId: emp.id,
    strongholdTheme: emp.strongholdTheme,
    enemyGeneralId: emp.generalId,
    enemyGeneralName: emp.generalName,
    enemyGeneralTitle: emp.generalTitle,
    enemySkillName: emp.skillName,
    enemySkillDesc: emp.skillDesc,
    enemySkillVfx: emp.vfxType,
    diplomacy: {
      attitude: 'guarded',
      tradeActive: false,
      researchPact: false,
      tributeCooldownSec: 0,
    },
  };
}

export function generateRivalBoard(ageIndex: number, playerPower: number): RivalPolisDef[] {
  const safeAge = Math.min(AGES.length - 1, Math.max(0, ageIndex));
  const ageBase = RIVAL_AGE_BASE[safeAge] ?? RIVAL_AGE_BASE[RIVAL_AGE_BASE.length - 1];
  // Scale rival anchor closely around player's real military power & era so fights stay tense and rewarding
  const rawAnchor = Math.max(ageBase * 0.85, playerPower * 0.98 + ageBase * 0.04);
  const anchor = Math.round(Math.max(220, Math.min(rawAnchor, playerPower * 1.08 + 40)));
  const shuffled = [...RIVAL_TEMPLATES].sort(() => Math.random() - 0.5).slice(0, 2);
  const ageScale = getAgeDef(safeAge).popMultiplier;
  const powerScaleBonus = Math.max(1, anchor / Math.max(1, ageBase));

  // Slot 3 (Boss) is ALWAYS an iconic 👑 Great Empire led by a named Enemy General with an auto-casting Ultimate!
  const greatEmpireBoss = buildGreatEmpireRival(safeAge, anchor, ageBase);

  // Slots 1–2 remain standard Frontier/Vanguard rivals with distinct formations contrasting against the Great Empire!
  const otherForms = (['phalanx', 'cavalry', 'volley'] as FormationId[])
    .filter((f) => f !== greatEmpireBoss.formation)
    .sort(() => Math.random() - 0.5);

  const normalCfgs: { tier: 'easy' | 'balanced'; mul: number; packs: number; goldMul: number; trib: number }[] = [
    { tier: 'easy', mul: 0.78, packs: 1, goldMul: 0.85, trib: 2 },
    { tier: 'balanced', mul: 1.02, packs: 2, goldMul: 1.35, trib: 5 },
  ];

  const normals: RivalPolisDef[] = normalCfgs.map((cfg, idx) => {
    const tpl = shuffled[idx] ?? RIVAL_TEMPLATES[idx];
    return {
      id: nextUid('rival'),
      name: tpl.name,
      archetype: tpl.archetype,
      ageIndex: safeAge,
      tier: cfg.tier,
      formation: otherForms[idx] ?? tpl.formation,
      power: Math.max(150, Math.round(anchor * cfg.mul)),
      rewardGold: Math.round(150 * cfg.goldMul * ageScale * Math.pow(powerScaleBonus, 0.35)),
      rewardTributePerSec: Math.round(cfg.trib * ageScale),
      rewardPacks: cfg.packs,
      conquered: false,
      isGreatEmpire: false,
      diplomacy: {
        attitude: cfg.tier === 'easy' ? 'friendly' : 'guarded',
        tradeActive: false,
        researchPact: false,
        tributeCooldownSec: 0,
      },
    };
  });

  return [...normals, greatEmpireBoss];
}

export function createInitialState(): GameState {
  // Starter mortal officials: Hannibal (S, mid-youth) + Isaac Newton (SS, mature age 66 of 84y lifespan)
  // so players genuinely witness their FIRST living SS legend completing mortal life & ascending into an Eternal Spirit!
  const starterGeneral = buildHeroicCard(HEROIC_SPIRITS.find((h) => h.id === 'hannibal')!, false, 24);
  const starterScholar = buildHeroicCard(HEROIC_SPIRITS.find((h) => h.id === 'newton')!, false, 66);

  return {
    lang: DEFAULT_LANG,
    realmName: { en: 'Dawn Realm', zh: '晨曦文明', es: 'Reino del Alba' },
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
    culture: 65,
    soldiers: 110,
    packsAvailable: 10,
    onlinePackChargeSec: 0,
    onlinePacksReady: 0,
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
    heroicSpirits: [],
    everOwnedTemplateIds: ['hannibal', 'newton'],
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
    unlockedCivPolicyIds: [],
    eraScore: 0,
    eraScoreTarget: 22,
    goldenAgeProgress: 0,
    goldenAgeTarget: 180,
    goldenAgeSec: 0,
    cityFocus: {
      capital: 'balanced',
      granary_town: 'balanced',
      academy_hill: 'balanced',
      fortress_north: 'balanced',
      port_east: 'balanced',
      silk_market: 'balanced',
      artisan_foundry: 'balanced',
      sanctuary_grove: 'balanced',
    },
    cityProjectCdSec: {
      festival: 0,
      symposium: 0,
      muster: 0,
    },
    happinessFestivalSec: 0,
    victoryClaimedIds: [],
    victoryBannerId: null,
    greatEmpiresDefeated: 0,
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
    newlyAscendedSpiritUid: null,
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
        es: 'Año 1 · Tu primer asentamiento se alza en el valle. ¡Abre sobres para reclutar prodigios y leyendas!',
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
    this.state.lang = normalizeLang(this.state.lang);
    setGlobalLang(this.state.lang);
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
    const normalized = normalizeLang(lang);
    this.state.lang = normalized;
    setGlobalLang(normalized);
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
    this.state.mapPulseTimer = 2.0;
    this.state.mapPulseSettlement = settlement;
    this.state.mapPulseLabel = subtitle;
  }

  public focusConstructionFx(settlement: SettlementId, label: BiText): void {
    this.state.mapPulseSettlement = settlement;
    this.state.mapPulseTimer = 2.0;
    this.state.mapPulseLabel = label;
    this.emit('full');
  }

  public getSanctumXpNeeded(lv: number = this.state.sanctumLevel): number {
    return 10 + (lv - 1) * 12;
  }

  public getTechSanctumBonus(): number {
    let bonus = 0;
    for (const id of this.state.unlockedTechIds) {
      const node = TECH_NODES.find((t) => t.id === id);
      if (node && node.secondaryBonusType === 'sanctum_rate' && node.secondaryBonusValue) {
        bonus += node.secondaryBonusValue;
      }
    }
    return bonus;
  }

  public getSanctumHeroRates(): { heroChance: number; ssShare: number; jackpotChance: number } {
    const lv = Math.max(1, Math.min(15, this.state.sanctumLevel));
    const techRate = this.getTechSanctumBonus();
    return {
      heroChance: Math.min(0.55, 0.14 + (lv - 1) * 0.02 + techRate),
      ssShare: Math.min(0.66, 0.34 + (lv - 1) * 0.015 + techRate * 0.6),
      jackpotChance: Math.min(0.38, 0.16 + (lv - 1) * 0.012 + techRate * 0.4),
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
        es: `¡SANTUARIO Nv.${s.sanctumLevel}! Tasa S/SS mejorada permanentemente (+2 Sobres extra).`,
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

  /** Returns all Historical Bonds involving a specific historical templateId (for Hero Dossier Relationship Graph) */
  public getBondsForHero(templateId?: string): {
    bond: HistoricalBondDef;
    ownedMembers: string[];
    active: boolean;
  }[] {
    if (!templateId) return [];
    const owned = new Set(this.state.everOwnedTemplateIds);
    return HISTORICAL_BONDS.filter((b) => b.memberIds.includes(templateId)).map((bond) => {
      const ownedMembers = bond.memberIds.filter((id) => owned.has(id));
      return {
        bond,
        ownedMembers,
        active: ownedMembers.length === bond.memberIds.length,
      };
    });
  }

  /** Finds live resonance pairs among currently seated 6-seat Council officials sharing any Historical Bond! */
  public getCouncilResonancePairs(): {
    seatA: CouncilSeatId;
    seatB: CouncilSeatId;
    cardA: PersonCard;
    cardB: PersonCard;
    bond: HistoricalBondDef;
  }[] {
    const seated: { seat: CouncilSeatId; card: PersonCard }[] = [];
    for (const seat of COUNCIL_SEATS) {
      const c = this.getCouncilCard(seat.id);
      if (c && c.templateId) seated.push({ seat: seat.id, card: c });
    }
    const pairs: {
      seatA: CouncilSeatId;
      seatB: CouncilSeatId;
      cardA: PersonCard;
      cardB: PersonCard;
      bond: HistoricalBondDef;
    }[] = [];
    for (let i = 0; i < seated.length; i++) {
      for (let j = i + 1; j < seated.length; j++) {
        const idA = seated[i].card.templateId!;
        const idB = seated[j].card.templateId!;
        const bond = HISTORICAL_BONDS.find((b) => b.memberIds.includes(idA) && b.memberIds.includes(idB));
        if (bond) {
          pairs.push({
            seatA: seated[i].seat,
            seatB: seated[j].seat,
            cardA: seated[i].card,
            cardB: seated[j].card,
            bond,
          });
        }
      }
    }
    return pairs;
  }

  /** Finds a bonded partner currently active in Council or Pantheon for Battle Combo Synergy Ultimates! */
  public getBattleComboSynergy(spiritCard: PersonCard | null): {
    partner: PersonCard;
    bond: HistoricalBondDef;
    bonusPct: number;
  } | null {
    if (!spiritCard?.templateId) return null;
    const myId = spiritCard.templateId;
    const activePool: PersonCard[] = [
      ...this.state.heroicSpirits.filter((c) => c.uid !== spiritCard.uid),
      ...COUNCIL_SEATS.map((s) => this.getCouncilCard(s.id)).filter((c): c is PersonCard => Boolean(c && c.uid !== spiritCard.uid)),
    ];
    for (const bond of HISTORICAL_BONDS) {
      if (!bond.memberIds.includes(myId)) continue;
      const partner = activePool.find((p) => p.templateId && p.templateId !== myId && bond.memberIds.includes(p.templateId));
      if (partner) {
        const honorExtra = this.state.unlockedCivPolicyIds.includes('hon_finish') ? 0.2 : 0;
        return {
          partner,
          bond,
          bonusPct: (bond.comboBonusPct ?? 0.3) + honorExtra,
        };
      }
    }
    return null;
  }

  // =========================================================================
  // Civilization V Core Systems: Social Policy Trees, Happiness, City Focus,
  // City Projects, Diplomacy / Trade Caravans, and 4 Victory Paths!
  // =========================================================================

  public getCivPolicyBonus(effect: CivPolicyEffect): number {
    let sum = 0;
    for (const pid of this.state.unlockedCivPolicyIds) {
      const node = CIV_POLICY_NODES.find((n) => n.id === pid);
      if (node && node.effect === effect) sum += node.value;
    }
    return sum;
  }

  public getNextCivPolicyCost(): number {
    const manualCount = this.state.unlockedCivPolicyIds.filter((id) => {
      const n = CIV_POLICY_NODES.find((x) => x.id === id);
      return n && !n.isFinisher;
    }).length;
    return Math.round(55 * Math.pow(1.42, manualCount));
  }

  public canAdoptCivPolicy(nodeId: string): { ok: boolean; cost: number; adopted: boolean; prereqMet: boolean } {
    const node = CIV_POLICY_NODES.find((n) => n.id === nodeId);
    const cost = this.getNextCivPolicyCost();
    if (!node || node.isFinisher) return { ok: false, cost, adopted: false, prereqMet: false };
    const adopted = this.state.unlockedCivPolicyIds.includes(nodeId);
    const prereqMet = !node.prereqId || this.state.unlockedCivPolicyIds.includes(node.prereqId);
    const ok = !adopted && prereqMet && this.state.culture >= cost;
    return { ok, cost, adopted, prereqMet };
  }

  public adoptCivPolicy(nodeId: string): boolean {
    const node = CIV_POLICY_NODES.find((n) => n.id === nodeId);
    if (!node || node.isFinisher) return false;
    const check = this.canAdoptCivPolicy(nodeId);
    if (!check.ok) return false;

    const s = this.state;
    s.culture -= check.cost;
    s.unlockedCivPolicyIds.push(nodeId);
    this.addEraScore(3);

    // Honor Military Tradition expands Max War Orders by +2 immediately
    if (nodeId === 'hon_tradition') {
      s.maxWarOrders = Math.max(s.maxWarOrders, 7);
      s.warOrders = Math.min(s.maxWarOrders, s.warOrders + 2);
    }

    // Check if branch is now complete -> Auto-unlock Branch Finisher!
    const branchTenets = CIV_POLICY_NODES.filter((n) => n.branch === node.branch && !n.isFinisher);
    const finisher = CIV_POLICY_NODES.find((n) => n.branch === node.branch && n.isFinisher);
    let finisherUnlocked = false;
    if (
      finisher &&
      !s.unlockedCivPolicyIds.includes(finisher.id) &&
      branchTenets.every((n) => s.unlockedCivPolicyIds.includes(n.id))
    ) {
      s.unlockedCivPolicyIds.push(finisher.id);
      finisherUnlocked = true;
      this.addEraScore(6);
      if (finisher.id === 'lib_finish') {
        s.packsAvailable += 3;
      }
      this.triggerFx(
        'policy',
        { en: `TREE MASTERED: ${finisher.name.en}!`, zh: `政策分支圆满：${finisher.name.zh}！`, es: `¡RAMA DOMINADA: ${t(finisher.name, 'es')}!` },
        finisher.desc,
        'capital'
      );
    } else {
      this.triggerFx(
        'policy',
        { en: `SOCIAL POLICY: ${node.name.en}`, zh: `社会政策采纳：${node.name.zh}`, es: `POLÍTICA SOCIAL: ${t(node.name, 'es')}` },
        node.desc,
        'capital'
      );
    }

    this.pushTicker({
      en: finisherUnlocked
        ? `Policy Branch Mastered: ${finisher!.name.en} — ${finisher!.desc.en}`
        : `Adopted Social Policy: ${node.name.en} (${node.desc.en})`,
      zh: finisherUnlocked
        ? `社会政策分支圆满：【${finisher!.name.zh}】已自动激活，${finisher!.desc.zh}`
        : `采纳文明社会政策：【${node.name.zh}】，${node.desc.zh}`,
      es: finisherUnlocked
        ? `Rama dominada: ${t(finisher!.name, 'es')}`
        : `Política adoptada: ${t(node.name, 'es')}`,
    });
    this.checkVictories();
    this.emit('full');
    return true;
  }

  public getHappinessBreakdown(): HappinessBreakdown {
    const s = this.state;
    const base = 6;
    const wonders = s.builtWonderIds.length * 3;
    const unlockedIds = (Object.keys(s.settlementLevels) as SettlementId[]).filter((id) => s.settlementLevels[id] > 0);
    const cultureFocusCount = unlockedIds.filter((id) => s.cityFocus?.[id] === 'culture').length;
    const cities =
      (s.settlementLevels.sanctuary_grove > 0 ? 3 : 0) +
      (s.settlementLevels.granary_town > 0 ? 1 : 0) +
      cultureFocusCount;
    const policies =
      this.getCivPolicyBonus('happiness_flat') +
      (s.unlockedCivPolicyIds.includes('trad_aristocracy') ? 2 : 0) +
      (s.unlockedCivPolicyIds.includes('lib_meritocracy') ? 4 : 0) +
      (s.unlockedCivPolicyIds.includes('rat_humanism') ? 2 : 0);
    const council = Math.floor((this.getSeatScore('healer') + this.getSeatScore('archon')) / 42);
    const festival = s.happinessFestivalSec > 0 ? 6 : 0;
    const popPressure = Math.max(
      0,
      Math.floor(s.ageIndex * 1.55 + Math.max(0, unlockedIds.length - 1) * 0.9 + Math.log10(Math.max(100, s.population)) * 1.05 - 2.3)
    );
    const total = base + wonders + cities + policies + council + festival - popPressure;
    const mood: HappinessBreakdown['mood'] = total >= 5 ? 'jubilant' : total >= 0 ? 'content' : 'unhappy';
    const growthMul = mood === 'jubilant' ? 1.18 : mood === 'content' ? 1.0 : 0.8;
    const combatMul = mood === 'jubilant' ? 1.1 : mood === 'content' ? 1.0 : 0.9;
    const goldenPtsPerSec = total > 0 && s.goldenAgeSec <= 0 ? Math.round(total * 0.65 * 10) / 10 : 0;
    return {
      total,
      mood,
      sources: { base, wonders, cities, policies, council, festival, popPressure },
      growthMul,
      combatMul,
      goldenPtsPerSec,
    };
  }

  public getCityFocus(id: SettlementId): CityFocusId {
    return this.state.cityFocus?.[id] ?? 'balanced';
  }

  public setCityFocus(id: SettlementId, focus: CityFocusId): boolean {
    const s = this.state;
    if (s.settlementLevels[id] <= 0) return false;
    if (!s.cityFocus) {
      s.cityFocus = {
        capital: 'balanced',
        granary_town: 'balanced',
        academy_hill: 'balanced',
        fortress_north: 'balanced',
        port_east: 'balanced',
        silk_market: 'balanced',
        artisan_foundry: 'balanced',
        sanctuary_grove: 'balanced',
      };
    }
    s.cityFocus[id] = focus;
    const cityName = SETTLEMENT_META[id].name;
    const fMeta = CITY_FOCUS_META[focus];
    this.pushTicker({
      en: `${cityName.en} focus set to ${fMeta.name.en} (${fMeta.desc.en})`,
      zh: `【${cityName.zh}】生产焦点已切换为【${fMeta.name.zh}】，${fMeta.desc.zh}`,
      es: `Enfoque de ${t(cityName, 'es')}: ${t(fMeta.name, 'es')}`,
    });
    this.emit('full');
    return true;
  }

  public getCityProjectCost(projectId: CityProjectId): number {
    const def = CITY_PROJECTS.find((p) => p.id === projectId);
    if (!def) return 999999;
    return Math.round(def.goldBaseCost * Math.pow(2.15, Math.min(8, this.state.ageIndex)));
  }

  public runCityProject(projectId: CityProjectId, settlementId: SettlementId = 'capital'): boolean {
    const s = this.state;
    const def = CITY_PROJECTS.find((p) => p.id === projectId);
    if (!def) return false;
    const cd = s.cityProjectCdSec?.[projectId] ?? 0;
    const cost = this.getCityProjectCost(projectId);
    if (cd > 0 || s.gold < cost) return false;

    s.gold -= cost;
    s.cityProjectCdSec[projectId] = def.cooldownSec;
    const ageMul = getAgeDef(s.ageIndex).popMultiplier;

    if (projectId === 'festival') {
      const culGain = Math.round(35 * Math.pow(1.32, s.ageIndex));
      s.happinessFestivalSec = 60;
      s.culture += culGain;
      this.addEraScore(2);
      this.triggerFx(
        'golden_age',
        { en: 'GRAND FESTIVAL!', zh: '盛世庆典开幕！', es: '¡GRAN FESTIVAL!' },
        { en: `+6 Happiness (60s) & +${culGain} Culture!`, zh: `全境满意度 +6 持续 60 秒，文化 +${culGain}！`, es: `+6 Felicidad (60s) y +${culGain} Cultura.` },
        settlementId
      );
    } else if (projectId === 'symposium') {
      const sciGain = Math.round(90 * ageMul);
      const culGain = Math.round(45 * Math.pow(1.32, s.ageIndex));
      s.science += sciGain;
      s.culture += culGain;
      this.addEraScore(2);
      this.triggerFx(
        'eureka',
        { en: 'ROYAL SYMPOSIUM!', zh: '皇家学术论坛！', es: '¡SIMPOSIO REAL!' },
        { en: `+${formatNum(sciGain)} Science & +${culGain} Culture!`, zh: `科研 +${formatNum(sciGain)}，文化 +${culGain}，时代分 +2！`, es: `+${formatNum(sciGain)} Ciencia y +${culGain} Cultura.` },
        settlementId
      );
    } else if (projectId === 'muster') {
      const troopGain = Math.round(95 * ageMul);
      s.soldiers += troopGain;
      s.warOrders = Math.min(s.maxWarOrders + 2, s.warOrders + 1);
      this.triggerFx(
        'diplomacy',
        { en: 'IMPERIAL LEVY!', zh: '铁血军团整编！', es: '¡LEVA IMPERIAL!' },
        { en: `+${formatNum(troopGain)} Soldiers & +1 War Order!`, zh: `新增精锐兵力 +${formatNum(troopGain)}，军令 +1！`, es: `+${formatNum(troopGain)} Tropas y +1 Orden.` },
        settlementId
      );
    }
    this.pushTicker({
      en: `City Project Completed: ${def.name.en} in ${SETTLEMENT_META[settlementId].name.en}!`,
      zh: `专项工程竣工：【${SETTLEMENT_META[settlementId].name.zh}】完成【${def.name.zh}】！`,
      es: `Proyecto completado: ${t(def.name, 'es')}.`,
    });
    this.emit('full');
    return true;
  }

  private ensureRivalDiplomacy(r: RivalPolisDef): NonNullable<RivalPolisDef['diplomacy']> {
    if (!r.diplomacy) {
      r.diplomacy = {
        attitude: r.conquered ? 'vassal' : r.tier === 'easy' ? 'friendly' : 'guarded',
        tradeActive: false,
        researchPact: false,
        tributeCooldownSec: 0,
      };
    }
    return r.diplomacy;
  }

  public getMaxTradeRoutes(): number {
    const s = this.state;
    return (
      1 +
      this.getCivPolicyBonus('trade_slot') +
      (s.settlementLevels.silk_market > 0 ? 1 : 0) +
      (s.settlementLevels.port_east > 0 ? 1 : 0)
    );
  }

  public getActiveTradeRouteCount(): number {
    return this.state.rivalBoard.filter((r) => r.diplomacy?.tradeActive).length;
  }

  public getActiveResearchPactCount(): number {
    return this.state.rivalBoard.filter((r) => r.diplomacy?.researchPact && !r.conquered).length;
  }

  public getDiplomacyYields(): {
    tradeGoldPerSec: number;
    tradeSciPerSec: number;
    tradeCulturePerSec: number;
    pactSciPct: number;
  } {
    const ageMul = getAgeDef(this.state.ageIndex).popMultiplier;
    let tradeGold = 0;
    let tradeSci = 0;
    let tradeCul = 0;
    let pactSciPct = 0;
    for (const r of this.state.rivalBoard) {
      const dip = r.diplomacy;
      if (!dip) continue;
      if (dip.tradeActive) {
        const tierMul = r.isGreatEmpire ? 1.8 : r.tier === 'balanced' ? 1.3 : 1.0;
        tradeGold += Math.round(9 * ageMul * tierMul * 10) / 10;
        tradeSci += Math.round(3.5 * ageMul * tierMul * 10) / 10;
        tradeCul += Math.round(1.6 * Math.pow(1.22, this.state.ageIndex) * tierMul * 10) / 10;
      }
      if (dip.researchPact && !r.conquered) {
        pactSciPct += 0.16;
      }
    }
    return {
      tradeGoldPerSec: Math.round(tradeGold * 10) / 10,
      tradeSciPerSec: Math.round(tradeSci * 10) / 10,
      tradeCulturePerSec: Math.round(tradeCul * 10) / 10,
      pactSciPct,
    };
  }

  public toggleTradeCaravan(rivalId: string): boolean {
    const r = this.state.rivalBoard.find((x) => x.id === rivalId);
    if (!r) return false;
    const dip = this.ensureRivalDiplomacy(r);
    if (dip.tradeActive) {
      dip.tradeActive = false;
      this.emit('full');
      return true;
    }
    if (dip.attitude === 'hostile') return false;
    if (this.getActiveTradeRouteCount() >= this.getMaxTradeRoutes()) return false;
    dip.tradeActive = true;
    if (dip.attitude === 'guarded') dip.attitude = 'friendly';
    this.pushTicker({
      en: `Trade Caravan dispatched to ${r.name.en} (+Gold, Science & Culture/s)!`,
      zh: `外交商队启程前往【${r.name.zh}】，持续带来金币、科研与文化收益！`,
      es: `Caravana comercial enviada a ${t(r.name, 'es')}.`,
    });
    this.emit('full');
    return true;
  }

  public getResearchPactCost(): number {
    return Math.round(220 * Math.pow(2.05, Math.min(8, this.state.ageIndex)));
  }

  public signResearchPact(rivalId: string): boolean {
    const r = this.state.rivalBoard.find((x) => x.id === rivalId);
    if (!r || r.conquered) return false;
    const dip = this.ensureRivalDiplomacy(r);
    if (dip.researchPact || dip.attitude === 'hostile') return false;
    const cost = this.getResearchPactCost();
    if (this.state.gold < cost) return false;
    this.state.gold -= cost;
    dip.researchPact = true;
    dip.attitude = 'friendly';
    this.addEraScore(2);
    this.triggerFx(
      'diplomacy',
      { en: 'RESEARCH AGREEMENT!', zh: '签订科研协定！', es: '¡ACUERDO CIENTÍFICO!' },
      { en: `Pact with ${r.name.en}: Empire Science +16%!`, zh: `与【${r.name.zh}】互通学术，全境科研 +16%！`, es: `Pacto con ${t(r.name, 'es')}: Ciencia +16%.` },
      'academy_hill'
    );
    this.pushTicker({
      en: `Signed Research Agreement with ${r.name.en} (+16% Science)!`,
      zh: `外交达成：与【${r.name.zh}】签订科研协定，全境科研产出 +16%！`,
      es: `Acuerdo de investigación firmado con ${t(r.name, 'es')} (+16% Ciencia).`,
    });
    this.emit('full');
    return true;
  }

  public canDemandTribute(rivalId: string): { ok: boolean; reason?: 'power' | 'cooldown' | 'conquered' } {
    const r = this.state.rivalBoard.find((x) => x.id === rivalId);
    if (!r) return { ok: false, reason: 'conquered' };
    const dip = this.ensureRivalDiplomacy(r);
    if (dip.tributeCooldownSec > 0) return { ok: false, reason: 'cooldown' };
    if (!r.conquered && this.getArmyPower() < Math.round(r.power * 1.2)) {
      return { ok: false, reason: 'power' };
    }
    return { ok: true };
  }

  public demandTribute(rivalId: string): { ok: boolean; gold: number; packs: number } {
    const check = this.canDemandTribute(rivalId);
    if (!check.ok) return { ok: false, gold: 0, packs: 0 };
    const r = this.state.rivalBoard.find((x) => x.id === rivalId)!;
    const dip = this.ensureRivalDiplomacy(r);
    const gold = Math.max(120, Math.round(r.rewardGold * 0.72));
    const packs = 1;
    this.state.gold += gold;
    this.state.packsAvailable += packs;
    dip.tributeCooldownSec = 95;
    if (!r.conquered) {
      dip.attitude = 'hostile';
      dip.tradeActive = false;
      dip.researchPact = false;
    }
    this.triggerFx(
      'diplomacy',
      { en: 'TRIBUTE EXTRACTED!', zh: '威慑索贡成功！', es: '¡TRIBUTO COBRADO!' },
      { en: `${r.name.en} yielded +${formatNum(gold)}G & +1 Pack!`, zh: `【${r.name.zh}】慑于军威献上 ${formatNum(gold)} 金币与 1 卡包！`, es: `${t(r.name, 'es')} entregó +${formatNum(gold)}G y +1 Sobre.` },
      'fortress_north'
    );
    this.pushTicker({
      en: `Demanded Tribute from ${r.name.en}: +${formatNum(gold)}G & +1 Pack!`,
      zh: `外交威慑：【${r.name.zh}】进贡 ${formatNum(gold)} 金币与 1 包卡！`,
      es: `Tributo exigido a ${t(r.name, 'es')}: +${formatNum(gold)}G y +1 Sobre.`,
    });
    this.emit('full');
    return { ok: true, gold, packs };
  }

  public getLegacyPrestigeBonus(): number {
    return (this.state.victoryClaimedIds?.length ?? 0) * 0.25;
  }

  public getVictoryProgress(): {
    id: VictoryId;
    def: (typeof VICTORY_DEFS)[number];
    pct: number;
    ready: boolean;
    claimed: boolean;
    detail: BiText;
  }[] {
    const s = this.state;
    const claimedSet = new Set(s.victoryClaimedIds ?? []);
    const activeBonds = this.getActiveBonds().length;
    const adoptedPolicies = s.unlockedCivPolicyIds.filter((id) => !CIV_POLICY_NODES.find((n) => n.id === id)?.isFinisher).length;

    const specs: Record<VictoryId, { pct: number; ready: boolean; detail: BiText }> = {
      domination: {
        pct: Math.min(1, (Math.min(12, s.conqueredCount) / 12 + Math.min(3, s.greatEmpiresDefeated) / 3) * 0.5),
        ready: s.conqueredCount >= 12 && s.greatEmpiresDefeated >= 3,
        detail: {
          en: `Conquests ${s.conqueredCount}/12 · Great Empires ${s.greatEmpiresDefeated}/3`,
          zh: `征服城邦 ${s.conqueredCount}/12 · 击破霸主帝国 ${s.greatEmpiresDefeated}/3`,
          es: `Conquistas ${s.conqueredCount}/12 · Grandes Imperios ${s.greatEmpiresDefeated}/3`,
        },
      },
      science: {
        pct: Math.min(1, (Math.min(20, s.unlockedTechIds.length) / 20 + Math.min(7, s.ageIndex) / 7) * 0.5),
        ready: s.unlockedTechIds.length >= 20 && s.ageIndex >= 7,
        detail: {
          en: `Techs ${s.unlockedTechIds.length}/20 · Era ${s.ageIndex + 1}/8`,
          zh: `科技研发 ${s.unlockedTechIds.length}/20 · 纪元 ${s.ageIndex + 1}/8`,
          es: `Tecnologías ${s.unlockedTechIds.length}/20 · Era ${s.ageIndex + 1}/8`,
        },
      },
      culture: {
        pct: Math.min(1, (Math.min(10, adoptedPolicies) / 10 + Math.min(4, s.builtWonderIds.length) / 4) * 0.5),
        ready: adoptedPolicies >= 10 && s.builtWonderIds.length >= 4,
        detail: {
          en: `Policies ${adoptedPolicies}/10 · Wonders ${s.builtWonderIds.length}/4`,
          zh: `社会政策 ${adoptedPolicies}/10 · 世界奇观 ${s.builtWonderIds.length}/4`,
          es: `Políticas ${adoptedPolicies}/10 · Maravillas ${s.builtWonderIds.length}/4`,
        },
      },
      grandeur: {
        pct: Math.min(1, (Math.min(6, activeBonds) / 6 + Math.min(4, s.heroicSpirits.length) / 4) * 0.5),
        ready: activeBonds >= 6 && s.heroicSpirits.length >= 4,
        detail: {
          en: `Active Bonds ${activeBonds}/6 · SS Spirits ${s.heroicSpirits.length}/4`,
          zh: `激活羁绊 ${activeBonds}/6 · SS 英灵 ${s.heroicSpirits.length}/4`,
          es: `Vínculos ${activeBonds}/6 · Espíritus SS ${s.heroicSpirits.length}/4`,
        },
      },
    };

    return VICTORY_DEFS.map((def) => ({
      id: def.id,
      def,
      pct: specs[def.id].pct,
      ready: specs[def.id].ready,
      claimed: claimedSet.has(def.id),
      detail: specs[def.id].detail,
    }));
  }

  public checkVictories(): void {
    const s = this.state;
    if (s.victoryBannerId) return;
    const list = this.getVictoryProgress();
    const readyNew = list.find((v) => v.ready && !v.claimed);
    if (readyNew) {
      this.claimVictory(readyNew.id);
    }
  }

  public claimVictory(id: VictoryId): boolean {
    const s = this.state;
    const item = this.getVictoryProgress().find((v) => v.id === id);
    if (!item || item.claimed || !item.ready) return false;
    s.victoryClaimedIds.push(id);
    s.victoryBannerId = id;
    s.packsAvailable += 10;
    this.addEraScore(15);
    this.triggerFx(
      'victory',
      { en: `${item.def.name.en.toUpperCase()}!`, zh: `史诗达成：${item.def.name.zh}！`, es: `¡${t(item.def.name, 'es').toUpperCase()}!` },
      { en: '+25% Permanent Legacy Aura & +10 Packs!', zh: '永久解锁 +25% 文明遗产光环并获赠 10 卡包！', es: '¡+25% Aura de Legado permanente y +10 Sobres!' },
      'capital'
    );
    this.pushTicker({
      en: `VICTORY ACHIEVED: ${item.def.name.en}! Permanent +25% Legacy Aura & +10 Packs!`,
      zh: `史诗胜利：【${item.def.name.zh}】达成！全境产出永久 +25%，并获赠 10 包卡！`,
      es: `¡VICTORIA: ${t(item.def.name, 'es')}! +25% Legado permanente y +10 Sobres.`,
    });
    this.emit('full');
    return true;
  }

  public dismissVictoryBanner(): void {
    this.state.victoryBannerId = null;
    this.pushTicker({
      en: 'Just One More Turn... Your civilization marches onward!',
      zh: '再来一回合……你的文明继续书写新的纪元史诗！',
      es: 'Solo un turno más... ¡Tu civilización sigue avanzando!',
    });
    this.emit('full');
  }

  public getSettlementUpgradeLevel(id: SettlementId): number {
    return this.state.settlementUpgrades[id] ?? 1;
  }

  public getSettlementUpgradeCost(id: SettlementId): number {
    const base: Record<SettlementId, number> = {
      capital: 220,
      granary_town: 480,
      sanctuary_grove: 600,
      academy_hill: 1400,
      fortress_north: 1600,
      silk_market: 2400,
      artisan_foundry: 5200,
      port_east: 12000,
    };
    const lv = this.getSettlementUpgradeLevel(id);
    const disc = Math.min(0.4, this.getCivPolicyBonus('city_disc'));
    return Math.round(base[id] * Math.pow(3.2, lv - 1) * (1 - disc));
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
      es: `¡${t(meta.name, 'es')} expandida a Nv.${lv + 1}!`,
    };
    this.triggerFx(
      'wonder',
      label,
      {
        en: 'City output & architecture upgraded!',
        zh: '城建规模扩大，该重镇产出大幅跃升！',
        es: '¡Producción y arquitectura urbana mejoradas!',
      },
      id
    );
    this.state.mapPulseTimer = 2.0;
    this.state.mapPulseLabel = label;
    this.pushTicker({
      en: `City Expanded: ${meta.name.en} reached Lv.${lv + 1}!`,
      zh: `重镇扩建：【${meta.name.zh}】升至 Lv.${lv + 1}，建筑规模与产出同步跃升！`,
      es: `Ciudad expandida: ${t(meta.name, 'es')} alcanzó Nv.${lv + 1}.`,
    });
    this.emit('full');
    return true;
  }

  public getTrainCost(card: PersonCard): number {
    const base: Record<PersonCard['rarity'], number> = { SS: 220, S: 160, A: 110, B: 75, C: 50 };
    return Math.round(base[card.rarity] * Math.pow(1.65, Math.max(0, card.level - 1)));
  }

  public trainCard(uid: string): boolean {
    const s = this.state;
    const card =
      s.livingRoster.find((c) => c.uid === uid) ??
      s.heroicSpirits.find((c) => c.uid === uid) ??
      s.lastPull?.find((c) => c.uid === uid && c.kind !== 'citizen' && !c.isDuplicateShard);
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
      es: `Entrenado ${t(card.name, 'es')} → Nv.${card.level} (+2 a todos los atributos).`,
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
      en: `Milestone Claimed: +${q.rewardPacks} Packs, +${formatNum(q.rewardGold)}G!`,
      zh: `目标达成领奖：获得 +${q.rewardPacks} 卡包，+${formatNum(q.rewardGold)} 金币！`,
      es: `Hito reclamado: +${q.rewardPacks} Sobres, +${formatNum(q.rewardGold)}G.`,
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
    const base = card ? card.stats[seatMeta.stat] : 14;
    const secularMul = 1 + this.getCivPolicyBonus('council_score_pct');
    const resonanceCount = card ? this.getCouncilResonancePairs().filter((p) => p.seatA === seatId || p.seatB === seatId).length : 0;
    const resMul = 1 + resonanceCount * 0.15;
    return Math.round(base * secularMul * resMul);
  }

  public getCrisisThreshold(baseThreshold: number): number {
    const eraBump = [0, 4, 8, 12, 16, 20, 24, 28, 32, 36][this.state.ageIndex] ?? 36;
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
      if (!node) continue;
      if (node.bonusType === type) mul *= 1 + node.bonusValue;
      if (node.secondaryBonusType === type && node.secondaryBonusValue) {
        mul *= 1 + node.secondaryBonusValue;
      }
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
      es: `Política promulgada: ${t(p.name, 'es')} (${t(p.desc, 'es')})`,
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

  public getWonderEffectiveCost(w: (typeof WONDERS)[number]): { goldCost: number; sciCost: number } {
    const disc = Math.min(0.4, this.getCivPolicyBonus('wonder_disc'));
    return {
      goldCost: Math.round(w.goldCost * (1 - disc)),
      sciCost: Math.round(w.sciCost * (1 - disc)),
    };
  }

  public buildWonder(wonderId: string): boolean {
    const s = this.state;
    if (s.builtWonderIds.includes(wonderId)) return false;
    const w = WONDERS.find((x) => x.id === wonderId);
    if (!w) return false;
    if (s.settlementLevels[w.settlement] <= 0 || s.ageIndex < w.unlockAge) return false;
    const { goldCost, sciCost } = this.getWonderEffectiveCost(w);
    if (s.gold < goldCost || s.science < sciCost) return false;
    s.gold -= goldCost;
    s.science -= sciCost;
    s.builtWonderIds.push(wonderId);
    this.addEraScore(8);
    this.triggerFx(
      'wonder',
      { en: `WONDER BUILT: ${w.name.en}!`, zh: `世界奇观落成：${w.name.zh}！`, es: `¡MARAVILLA: ${t(w.name, 'es')}!` },
      w.desc,
      w.settlement
    );
    this.pushTicker({
      en: `WORLD WONDER COMPLETED: ${w.name.en} (+8 Era Score, +3 Happiness)!`,
      zh: `奇观落成：【${w.name.zh}】矗立大陆，帝国满意度 +3，${w.desc.zh}！`,
      es: `MARAVILLA COMPLETADA: ${t(w.name, 'es')} (+8 Era, +3 Felicidad).`,
    });
    this.checkEurekas();
    this.checkVictories();
    this.emit('full');
    return true;
  }

  /** Civ VI Era Score -> Triggers 45s Golden Age (1.5x output + 2 Free Packs!) */
  public addEraScore(pts: number): void {
    const s = this.state;
    s.eraScore += pts;
    if (s.eraScore >= s.eraScoreTarget) {
      s.eraScore -= s.eraScoreTarget;
      s.eraScoreTarget = Math.round(s.eraScoreTarget * 1.28);
      s.goldenAgeSec = Math.max(s.goldenAgeSec, 45);
      s.packsAvailable += 2;
      this.triggerFx(
        'golden_age',
        { en: 'GOLDEN AGE BEGINS!', zh: '盛世黄金时代开启！', es: '¡COMIENZA LA EDAD DE ORO!' },
        {
          en: 'All output ×1.5 for 45s & +2 Humanity Packs!',
          zh: '全疆域产出 ×1.5 持续 45 秒，并获赠 2 卡包！',
          es: '¡Toda la producción ×1.5 por 45s y +2 Sobres!',
        },
        'capital'
      );
      this.pushTicker({
        en: 'GOLDEN AGE! All Realm output boosted ×1.5 for 45 seconds (+2 Packs)!',
        zh: '黄金时代降临！全境金币、科技与人口产出 ×1.5，获赠 2 包卡！',
        es: '¡EDAD DE ORO! Producción del reino ×1.5 durante 45s (+2 Sobres).',
      });
    }
  }

  public getTechEffectiveCost(node: TechNodeDef): { sciCost: number; goldCost: number; hasEureka: boolean } {
    const hasEureka = this.state.eurekaTechIds.includes(node.id);
    const disc = hasEureka ? 0.4 + this.getPolicyBonus('eureka_boost') + this.getCivPolicyBonus('eureka_extra') : 0;
    const factor = Math.max(0.35, 1 - disc);
    return {
      sciCost: Math.max(10, Math.round(node.sciCost * factor)),
      goldCost: Math.max(15, Math.round(node.goldCost * factor)),
      hasEureka,
    };
  }

  /** Automatically checks Civ VI Eureka triggers across all 30 technologies */
  public checkEurekas(): void {
    const s = this.state;
    const seatedCount = Object.values(s.council).filter((v) => !!v).length;
    const maxCityUp = Math.max(1, ...Object.values(s.settlementUpgrades ?? { capital: 1 }));
    const conditions: Record<string, boolean> = {
      // Age 1
      hearth_farming: s.totalPacksOpened >= 1,
      stone_circle: seatedCount >= 3,
      flint_spears: s.conqueredCount >= 1,
      // Age 2
      irrigation: s.population >= 1200,
      clay_script: s.totalPacksOpened >= 3,
      bronze_wall: s.conqueredCount >= 2,
      // Age 3
      aqueduct: s.builtWonderIds.length >= 1,
      lighthouse: seatedCount >= 5,
      marble_ramparts: s.conqueredCount >= 4,
      // Age 4
      silk_highways: s.population >= 18000,
      observatory: s.heroicSpirits.length >= 2,
      bastion_keep: s.conqueredCount >= 6,
      // Age 5
      guild_charters: s.builtWonderIds.length >= 2,
      scholastic_abbey: s.totalTrainCount >= 10,
      steel_chivalry: s.conqueredCount >= 8,
      // Age 6
      maritime_banking: s.population >= 280000,
      printing_press: s.goldenAgeSec > 0,
      star_fortress: s.conqueredCount >= 10,
      // Age 7
      guild_harbor: s.builtWonderIds.length >= 4,
      celestial_nav: s.everOwnedTemplateIds.length >= 25,
      cannon_armada: s.conqueredCount >= 12,
      // Age 8
      steam_foundry: maxCityUp >= 5,
      precision_horology: s.sanctumLevel >= 5,
      rifled_artillery: s.conqueredCount >= 15,
      // Age 9
      sovereign_charter: s.builtWonderIds.length >= 6,
      royal_encyclopedia: s.everOwnedTemplateIds.length >= 50,
      grand_corps: s.conqueredCount >= 18,
      // Age 10
      celestial_metropolis: s.population >= 40_000_000,
      aether_astrolabe: s.heroicSpirits.length >= 5,
      aegis_vanguard: s.conqueredCount >= 22,
    };
    for (const node of TECH_NODES) {
      if (s.unlockedTechIds.includes(node.id) || s.eurekaTechIds.includes(node.id)) continue;
      if (conditions[node.id]) {
        s.eurekaTechIds.push(node.id);
        this.addEraScore(3);
        this.triggerFx(
          'eureka',
          { en: `EUREKA: ${node.name.en}!`, zh: `尤里卡时刻：${node.name.zh}！`, es: `¡EUREKA: ${t(node.name, 'es')}!` },
          {
            en: 'Research cost slashed -40% (+3 Era Score)!',
            zh: '科技研发费用立减 40%，时代分 +3！',
            es: '¡Coste de investigación -40% (+3 Puntos de Era)!',
          },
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

  public getActiveBattleSpirit(): PersonCard | null {
    return getActiveBattleSpirit(this.state);
  }

  public getAvailableActiveSpirit(): PersonCard | null {
    return this.getActiveBattleSpirit();
  }

  public getRates() {
    const s = this.state;
    const ageMul = getAgeDef(s.ageIndex).popMultiplier;
    const popFactor = Math.max(1, Math.pow(s.population / 400, 0.5));
    const goldenBase = 1.5 + this.getCivPolicyBonus('golden_all_pct') + (s.unlockedCivPolicyIds.includes('rat_sovereignty') ? 0.25 : 0);
    const goldenMul = s.goldenAgeSec > 0 ? goldenBase : 1.0;
    const happy = this.getHappinessBreakdown();
    const dip = this.getDiplomacyYields();
    const legacyMul = 1 + this.getLegacyPrestigeBonus();

    // City Focus aggregate multipliers across unlocked settlements
    let focusGoldMul = 1;
    let focusSciMul = 1;
    let focusPopMul = 1;
    let focusCulMul = 1;
    for (const id of Object.keys(s.settlementLevels) as SettlementId[]) {
      if (s.settlementLevels[id] <= 0) continue;
      const f = this.getCityFocus(id);
      if (f === 'gold') {
        focusGoldMul += 0.24;
        focusPopMul -= 0.04;
      } else if (f === 'science') {
        focusSciMul += 0.24;
        focusGoldMul -= 0.04;
      } else if (f === 'growth') {
        focusPopMul += 0.24;
        focusGoldMul -= 0.04;
      } else if (f === 'culture') {
        focusCulMul += 0.32;
      } else if (f === 'military') {
        focusPopMul -= 0.04;
      }
    }
    focusGoldMul = Math.max(0.75, focusGoldMul);
    focusSciMul = Math.max(0.75, focusSciMul);
    focusPopMul = Math.max(0.75, focusPopMul);

    // Terrain adjacency + exponential City Upgrade production curve across all 8 Continental Cities!
    const upBoost = (lv: number) => Math.pow(1.26, Math.max(0, lv - 1)) - 1;
    const capTradMul = 1 + this.getCivPolicyBonus('capital_pct');
    const capUp = upBoost(s.settlementUpgrades.capital ?? 1) * capTradMul;
    const granUp = upBoost(s.settlementUpgrades.granary_town ?? 1);
    const acadUp = upBoost(s.settlementUpgrades.academy_hill ?? 1);
    const portUp = upBoost(s.settlementUpgrades.port_east ?? 1);
    const mktUp = upBoost(s.settlementUpgrades.silk_market ?? 1);
    const fndUp = upBoost(s.settlementUpgrades.artisan_foundry ?? 1);
    const sncUp = upBoost(s.settlementUpgrades.sanctuary_grove ?? 1);

    const adjGold =
      1 +
      (s.settlementLevels.capital > 0 ? 0.2 * capTradMul + capUp + (s.unlockedCivPolicyIds.includes('trad_monarchy') ? 0.25 : 0) : 0) +
      (s.settlementLevels.silk_market > 0 ? 0.28 + mktUp * 1.1 : 0) +
      (s.settlementLevels.port_east > 0 ? 0.35 + portUp * 1.25 : 0);
    const adjSci =
      1 +
      (s.settlementLevels.academy_hill > 0 ? 0.3 + acadUp * 1.15 : 0) +
      (s.settlementLevels.artisan_foundry > 0 ? 0.24 + fndUp * 1.05 : 0) +
      capUp * 0.5;
    const adjPop =
      1 +
      (s.settlementLevels.capital > 0 ? 0.2 * capTradMul + capUp * 0.8 : 0) +
      (s.settlementLevels.granary_town > 0 ? 0.25 + granUp * 1.0 : 0) +
      (s.settlementLevels.sanctuary_grove > 0 ? 0.26 + sncUp * 0.95 : 0);

    const happySciBonus = happy.total >= 0 ? this.getCivPolicyBonus('happy_sci_pct') : 0;
    const tradGrowthBonus =
      this.getCivPolicyBonus('growth_pct') + (s.unlockedCivPolicyIds.includes('trad_finish') ? 0.25 : 0);

    const goldPerSec =
      (3.2 + popFactor * 2.2) *
        ageMul *
        goldenMul *
        legacyMul *
        adjGold *
        focusGoldMul *
        (1 + this.getSeatScore('treasurer') / 110) *
        (this.getTechMultiplier('gold') +
          this.getSpiritBlessing('gold_bonus') +
          this.getPolicyBonus('gold_pct') +
          this.getWonderBonus('gold_pct') +
          this.getBondBonus('gold_pct')) +
      s.tributePerSec +
      dip.tradeGoldPerSec;

    const sciPerSec =
      (2.1 + popFactor * 1.25) *
        ageMul *
        goldenMul *
        legacyMul *
        adjSci *
        focusSciMul *
        (1 + this.getSeatScore('scholar') / 95) *
        (this.getTechMultiplier('science') +
          this.getSpiritBlessing('sci_bonus') +
          this.getPolicyBonus('sci_pct') +
          this.getWonderBonus('sci_pct') +
          this.getBondBonus('sci_pct') +
          happySciBonus +
          dip.pactSciPct) +
      dip.tradeSciPerSec;

    const popPerSec =
      (2.6 + popFactor * 1.65) *
      ageMul *
      goldenMul *
      legacyMul *
      happy.growthMul *
      adjPop *
      focusPopMul *
      (1 + (this.getSeatScore('archon') + this.getSeatScore('healer')) / 220) *
      (Math.pow(this.getTechMultiplier('pop_cap'), 0.45) +
        this.getPolicyBonus('pop_pct') +
        this.getWonderBonus('pop_pct') +
        this.getBondBonus('pop_pct') +
        tradGrowthBonus);

    // Civ V Culture/s: driven by Capital + Oracle Sanctuary + Wonders + Council + Bonds + Festivals + Trade!
    const baseCul =
      1.8 +
      (s.unlockedCivPolicyIds.includes('trad_open') ? 2.0 : 0) +
      s.builtWonderIds.length * 1.6 +
      (s.settlementLevels.sanctuary_grove > 0 ? 1.8 + sncUp * 1.2 : 0) +
      this.getActiveBonds().length * 0.9 +
      this.getCouncilResonancePairs().length * 1.1;
    const culPolicyMul =
      1 +
      this.getBondBonus('culture_pct') +
      (s.unlockedCivPolicyIds.includes('hon_caste') ? 0.2 : 0) +
      (s.happinessFestivalSec > 0 ? 0.35 : 0);
    const culturePerSec =
      baseCul *
        Math.pow(1.25, s.ageIndex) *
        goldenMul *
        legacyMul *
        focusCulMul *
        culPolicyMul *
        (1 + this.getSeatScore('archon') / 150) +
      dip.tradeCulturePerSec;

    return {
      goldPerSec: Math.round(goldPerSec * 10) / 10,
      sciPerSec: Math.round(sciPerSec * 10) / 10,
      popPerSec: Math.round(popPerSec * 10) / 10,
      culturePerSec: Math.round(culturePerSec * 10) / 10,
    };
  }

  public getArmyPower(): number {
    const s = this.state;
    const genCard = this.getCouncilCard('general');
    const genFactor = genCard ? 1 + genCard.stats.might / 120 : 0.75;
    const techMul = this.getTechMultiplier('army');
    const honorArmy =
      this.getCivPolicyBonus('army_pct') + (s.unlockedCivPolicyIds.includes('hon_open') ? 0.22 : 0);
    const spiritWarMul =
      1 +
      this.getSpiritBlessing('army_bonus') +
      this.getPolicyBonus('army_pct') +
      this.getWonderBonus('army_pct') +
      this.getBondBonus('army_pct') +
      honorArmy +
      this.getLegacyPrestigeBonus();
    const upBoost = (lv: number) => Math.pow(1.24, Math.max(0, lv - 1)) - 1;
    const fortUp = upBoost(s.settlementUpgrades.fortress_north ?? 1);
    const fndUp = upBoost(s.settlementUpgrades.artisan_foundry ?? 1);
    const capUp = upBoost(s.settlementUpgrades.capital ?? 1);
    let milFocusBonus = 0;
    for (const id of Object.keys(s.settlementLevels) as SettlementId[]) {
      if (s.settlementLevels[id] > 0 && this.getCityFocus(id) === 'military') {
        milFocusBonus += 0.2;
      }
    }
    const adjArmy =
      1 +
      milFocusBonus +
      (s.settlementLevels.fortress_north > 0 ? 0.25 + fortUp * 1.1 : 0) +
      (s.settlementLevels.artisan_foundry > 0 ? 0.2 + fndUp * 0.9 : 0) +
      capUp * 0.45;
    const happy = this.getHappinessBreakdown();
    const troopBase = Math.pow(Math.max(50, s.soldiers), 0.86) * 2.4 + Math.pow(Math.max(100, s.population), 0.52) * 1.5;
    return Math.round(troopBase * genFactor * techMul * spiritWarMul * adjArmy * happy.combatMul);
  }

  public recomputeDerived(): void {
    const s = this.state;
    s.ageIndex = Math.min(AGES.length - 1, Math.max(0, Math.floor(s.ageIndex || 0)));
    const age = getAgeDef(s.ageIndex);
    const baseCap = 2200 * Math.pow(3.8, s.ageIndex);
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
      granary_town:
        s.ageIndex >= 1 || techs.has('irrigation') || techs.has('steam_foundry')
          ? Math.max(1, lv - (techs.has('steam_foundry') ? 0 : 1))
          : 0,
      sanctuary_grove:
        s.ageIndex >= 1 || techs.has('clay_script') || techs.has('aether_astrolabe')
          ? Math.max(1, lv - 1)
          : 0,
      academy_hill:
        s.ageIndex >= 2 ||
        techs.has('lighthouse') ||
        techs.has('observatory') ||
        techs.has('scholastic_abbey') ||
        techs.has('printing_press') ||
        techs.has('precision_horology') ||
        techs.has('royal_encyclopedia')
          ? Math.max(1, lv - 1)
          : 0,
      fortress_north:
        s.ageIndex >= 2 ||
        techs.has('marble_ramparts') ||
        techs.has('steel_chivalry') ||
        techs.has('star_fortress') ||
        techs.has('grand_corps') ||
        techs.has('aegis_vanguard')
          ? Math.max(1, lv - 1)
          : 0,
      silk_market: s.ageIndex >= 3 || techs.has('silk_highways') ? Math.max(1, lv - 2) : 0,
      artisan_foundry:
        s.ageIndex >= 4 || techs.has('guild_charters') || techs.has('steam_foundry') || techs.has('rifled_artillery')
          ? Math.max(1, lv - 3)
          : 0,
      port_east:
        s.ageIndex >= 5 ||
        techs.has('maritime_banking') ||
        techs.has('guild_harbor') ||
        techs.has('celestial_nav') ||
        techs.has('cannon_armada')
          ? Math.max(1, lv - 4)
          : 0,
    };

    if (nextAge && s.population >= nextAge.reqPop && s.unlockedTechIds.length >= nextAge.reqTechCount) {
      s.ageIndex = nextAge.index;
      s.territoryRadius = nextAge.territoryRadius;
      s.packsAvailable += 3;
      s.rivalBoard = generateRivalBoard(s.ageIndex, this.getArmyPower());
      this.triggerFx(
        'era_up',
        { en: `ERA ASCENSION: ${nextAge.name.en}`, zh: `时代跃迁：${nextAge.name.zh}`, es: `NUEVA ERA: ${t(nextAge.name, 'es')}` },
        {
          en: `Territory expanded to ${formatAgeGridLabel(nextAge, 'en')} (+3 Packs)!`,
          zh: `大陆疆域扩张至 ${formatAgeGridLabel(nextAge, 'zh')}，获赠 3 卡包！`,
          es: `¡Territorio expandido a ${formatAgeGridLabel(nextAge, 'es')} (+3 Sobres)!`,
        },
        'capital'
      );
      this.pushTicker({
        en: `ERA ASCENSION! Your realm entered ${nextAge.name.en} (${formatAgeGridLabel(nextAge, 'en')})!`,
        zh: `时代跃迁！文明步入【${nextAge.name.zh}】，疆域扩张至${formatAgeGridLabel(nextAge, 'zh')}！`,
        es: `¡ASCENSO DE ERA! Tu reino entró en ${t(nextAge.name, 'es')} (${formatAgeGridLabel(nextAge, 'es')}).`,
      });
    }
  }

  /**
   * Time ONLY flows when isTimeFlowing is true (on main Realm territory view with no drawer/modal open,
   * or during future offline background catch-up). Opening packs, Council, Tech, War pause world time!
   */
  public tick(dt: number, isTimeFlowing = true, canTickBattle = true): void {
    const s = this.state;
    const prevPaused = s.isTimePaused;
    s.isTimePaused = !isTimeFlowing;

    if (isTimeFlowing && s.mapPulseTimer > 0) {
      s.mapPulseTimer = Math.max(0, s.mapPulseTimer - dt);
      if (s.mapPulseTimer === 0) s.mapPulseLabel = null;
    }
    if (canTickBattle && s.liveBattle && !s.liveBattle.finished) {
      this.tickBattle(dt);
    }

    // Online playtime pack recharge ticks continuously during active gameplay (map + battles + sanctum)
    const maxBanked = WEB_EDITION_CONFIG.onlinePackMaxStored;
    const packSpeedMul = 1 + this.getCivPolicyBonus('pack_speed');
    const chargeInterval = WEB_EDITION_CONFIG.onlinePackIntervalSec;
    if (s.onlinePacksReady < maxBanked) {
      s.onlinePackChargeSec += dt * packSpeedMul;
      let charged = 0;
      while (s.onlinePackChargeSec >= chargeInterval && s.onlinePacksReady < maxBanked) {
        s.onlinePackChargeSec -= chargeInterval;
        s.onlinePacksReady += 1;
        charged += 1;
      }
      if (s.onlinePacksReady >= maxBanked) {
        s.onlinePackChargeSec = 0;
      }
      if (charged > 0) {
        this.pushTicker({
          en: `Online Supply Ready: +${charged} Humanity Pack waiting in Pack Sanctum!`,
          zh: `在线补给就绪：+${charged} 包全人类卡已充能完毕，前往抽卡领取！`,
          es: `Suministro en línea listo: ¡+${charged} Sobre esperando en el Santuario!`,
        });
        this.emit('full');
      }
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
    s.culture += Math.round(rates.culturePerSec * secs * 10) / 10;
    s.population = Math.min(s.popCap, Math.round(s.population + rates.popPerSec * secs));
    if (s.goldenAgeSec > 0) {
      s.goldenAgeSec = Math.max(0, s.goldenAgeSec - secs);
    } else {
      const happy = this.getHappinessBreakdown();
      if (happy.goldenPtsPerSec > 0) {
        s.goldenAgeProgress += happy.goldenPtsPerSec * secs;
        if (s.goldenAgeProgress >= s.goldenAgeTarget) {
          s.goldenAgeProgress -= s.goldenAgeTarget;
          s.goldenAgeTarget = Math.round(s.goldenAgeTarget * 1.32);
          s.goldenAgeSec = 45;
          s.packsAvailable += 2;
          this.triggerFx(
            'golden_age',
            { en: 'GOLDEN AGE BEGINS!', zh: '盛世黄金时代开启！', es: '¡COMIENZA LA EDAD DE ORO!' },
            {
              en: 'Happiness filled the Golden Age gauge! Output ×1.5 (45s) & +2 Packs!',
              zh: '高满意度点亮盛世黄金时代！全境产出飙升 45 秒，并获赠 2 卡包！',
              es: '¡Felicidad al máximo! Producción ×1.5 (45s) y +2 Sobres.',
            },
            'capital'
          );
          this.pushTicker({
            en: 'GOLDEN AGE via Empire Happiness! Output boosted for 45s (+2 Packs)!',
            zh: '民心归附开启黄金时代！全境产出大幅跃升 45 秒，获赠 2 包卡！',
            es: '¡EDAD DE ORO por Felicidad! Producción impulsada 45s (+2 Sobres).',
          });
        }
      }
    }
    if (s.happinessFestivalSec > 0) {
      s.happinessFestivalSec = Math.max(0, s.happinessFestivalSec - secs);
    }
    for (const pk of ['festival', 'symposium', 'muster'] as CityProjectId[]) {
      if ((s.cityProjectCdSec?.[pk] ?? 0) > 0) {
        s.cityProjectCdSec[pk] = Math.max(0, s.cityProjectCdSec[pk] - secs);
      }
    }
    for (const r of s.rivalBoard) {
      if (r.diplomacy && r.diplomacy.tributeCooldownSec > 0) {
        r.diplomacy.tributeCooldownSec = Math.max(0, r.diplomacy.tributeCooldownSec - secs);
      }
    }
    this.checkEurekas();

    // Slower meaningful time flow: 1 Year every 6 seconds at 1x (3 seconds at 2x)
    this.yearAccum += secs * s.timeScale;
    while (this.yearAccum >= 6) {
      this.yearAccum -= 6;
      s.year += 1;
      this.advanceAllLivingAges(1);
      // Periodic living Council Bond Banter every 18 years when bonded officials serve together!
      if (s.year % 18 === 0) {
        const pairs = this.getCouncilResonancePairs();
        if (pairs.length > 0) {
          const p = pairs[s.year % pairs.length];
          const lore = p.bond.lore ?? p.bond.desc;
          this.pushTicker({
            en: `✦ Council Bond [${p.bond.name.en}]: ${p.cardA.name.en} & ${p.cardB.name.en} — ${lore.en}`,
            zh: `✦ 朝堂共鸣【${p.bond.name.zh}】：${p.cardA.name.zh}与${p.cardB.name.zh}并肩议政，${lore.zh}`,
            es: `✦ Vínculo [${t(p.bond.name, 'es')}]: ${t(p.cardA.name, 'es')} y ${t(p.cardB.name, 'es')}.`,
          });
        }
      }
    }

    if (s.warOrders < s.maxWarOrders) {
      const orderSpeed = 1 + this.getCivPolicyBonus('war_order_speed');
      s.warOrderRegenSec -= secs * orderSpeed;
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
          amount: Math.round((kind === 'pop' ? 70 : kind === 'science' ? 24 : 45) * getAgeDef(s.ageIndex).popMultiplier),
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
        es: `CRISIS: ${t(ev.title, 'es')}. Toca la burbuja de alerta en el mapa.`,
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
          { en: `PEAK PRIME: ${card.name.en}!`, zh: `步入巅峰：${card.name.zh}！`, es: `APOGEO: ${t(card.name, 'es')}` },
          {
            en: `Reached age ${card.currentAge} — all 6 stats now at 100%!`,
            zh: `年满 ${card.currentAge} 岁进入成名期，六维达到 100% 巅峰！`,
            es: `Alcanzó ${card.currentAge} años: ¡los 6 atributos al 100%!`,
          },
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
            es: `${t(card.name, 'es')} (${card.rarity}) completó ${card.lifespan} años de vida y pasó a la historia.`,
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
        { en: 'SS SPIRIT EMPOWERED', zh: 'SS 英灵共鸣强化', es: 'ESPÍRITU SS POTENCIADO' },
        {
          en: `${card.name.en} infused +1 Spirit Shard!`,
          zh: `${card.name.zh} 化灵归殿，注入 +1 强化碎片！`,
          es: `¡${t(card.name, 'es')} infundió +1 Fragmento de Espíritu!`,
        },
        'capital'
      );
    } else {
      card.isAscendedSpirit = true;
      card.currentAge = card.peakStart;
      if (!card.activeSkill) {
        card.activeSkill = ensureSpiritActiveSkill(card);
      }
      // Inherit any archived shards if any existed
      if (card.templateId && s.archivedShards[card.templateId]) {
        card.shards += s.archivedShards[card.templateId];
        delete s.archivedShards[card.templateId];
      }
      syncCardStatsForAge(card);
      s.heroicSpirits.push(card);
      s.newlyAscendedSpiritUid = card.uid;
      this.triggerFx(
        'ascend',
        { en: 'SS ASCENDED TO PANTHEON!', zh: 'SS 寿终化灵 · 永驻英灵殿！', es: '¡SS ASCENDIÓ AL PANTEÓN!' },
        {
          en: `${card.name.en} now permanently blesses your entire Realm!`,
          zh: `【${card.name.zh}】永久开启全局护佑，并解锁专属战斗英灵技！`,
          es: `¡${t(card.name, 'es')} bendice tu Reino y desbloquea su Habilidad de Espíritu!`,
        },
        'capital'
      );
      this.checkVictories();
    }
  }

  public clearNewlyAscendedSpirit(): void {
    this.state.newlyAscendedSpiritUid = null;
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
    const drawnHeroesThisPack = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const isLast = i === 4;
      const rollHero = (isLast && guaranteeHigh) || Math.random() < (isJackpot ? rates.heroChance * 1.35 : rates.heroChance);
      if (rollHero) {
        const wantSs = (isLast && (s.totalPacksOpened === 2 || isJackpot || Math.random() < rates.ssShare + 0.12)) || Math.random() < rates.ssShare;
        const pool = HEROIC_SPIRITS.filter((h) => h.rarity === (wantSs ? 'SS' : 'S'));
        const freshPackPool = pool.filter((h) => !drawnHeroesThisPack.has(h.id));
        const activePool = freshPackPool.length > 0 ? freshPackPool : pool;
        const unownedPool = activePool.filter((h) => !seenInPack.has(h.id));
        const tpl = (s.totalPacksOpened <= 3 || isJackpot) && unownedPool.length > 0 ? pick(unownedPool) : pick(activePool);
        drawnHeroesThisPack.add(tpl.id);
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
   * - Enforces strict same-pack 5/5 triple anti-duplication (face, body, headgear) + global roster uniqueness!
   */
  public openPack(): PersonCard[] | null {
    const s = this.state;
    if (s.packsAvailable <= 0) return null;
    s.packsAvailable -= 1;

    const seenInPack = new Set<string>(s.everOwnedTemplateIds);
    const { cards, isJackpot } = this.rollSinglePackCards(seenInPack);
    assignPackVisualVariety(cards, [...s.livingRoster, ...s.heroicSpirits]);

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

    // Guarantee 5/5 triple anti-duplication on showcase + global roster uniqueness for settled bulk A-tier citizens!
    assignPackVisualVariety(showcase, [...s.livingRoster, ...s.heroicSpirits]);
    const occupiedBulk = collectOccupiedAppearanceKeys([...s.livingRoster, ...s.heroicSpirits, ...showcase]);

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
        assignUniqueCardAppearance(card, undefined, occupiedBulk);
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
      es: `Sobre reclutado: +${popGain} Pob., +${soldierGain} Tropas, +${goldGain}G${shardsAdded ? `, +${shardsAdded} Fragmentos` : ''}.`,
    });
    this.checkEurekas();
    this.checkVictories();
    this.emit('full');
    return { popGain, soldierGain, goldGain, shardsAdded };
  }

  public upgradeCard(uid: string): boolean {
    const s = this.state;
    const card =
      s.livingRoster.find((c) => c.uid === uid) ??
      s.heroicSpirits.find((c) => c.uid === uid) ??
      s.lastPull?.find((c) => c.uid === uid && c.kind !== 'citizen' && !c.isDuplicateShard);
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
      { en: `STAR UP! ${card.name.en} → Lv.${card.level}`, zh: `升星突破！${card.name.zh} → Lv.${card.level}`, es: `¡ASCENSO! ${t(card.name, 'es')} → Nv.${card.level}` },
      { en: '+4 Peak Stats across all 6 dimensions!', zh: '六维巅峰上限全 +4，护佑倍率强化！', es: '¡+4 a los 6 atributos máximos!' },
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
    if (cardUid) {
      const resonance = this.getCouncilResonancePairs().find((p) => p.seatA === seatId || p.seatB === seatId);
      if (resonance) {
        this.pushTicker({
          en: `✦ Council Resonance! ${resonance.cardA.name.en} & ${resonance.cardB.name.en} activated [${resonance.bond.name.en}] (+15% seat output)!`,
          zh: `✦ 朝堂羁绊共鸣！${resonance.cardA.name.zh}与${resonance.cardB.name.zh}触发【${resonance.bond.name.zh}】，双席加成 +15%！`,
          es: `✦ ¡Resonancia! ${t(resonance.cardA.name, 'es')} y ${t(resonance.cardB.name, 'es')} (+15%).`,
        });
      }
    }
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
      es: 'Consejo asignado automáticamente según los atributos actuales.',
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
      node.id === 'irrigation'
        ? 'granary_town'
        : node.id === 'clay_script' || node.id === 'aether_astrolabe'
        ? 'sanctuary_grove'
        : node.id === 'stone_circle' ||
          node.id === 'lighthouse' ||
          node.id === 'observatory' ||
          node.id === 'scholastic_abbey' ||
          node.id === 'printing_press' ||
          node.id === 'precision_horology' ||
          node.id === 'royal_encyclopedia'
        ? 'academy_hill'
        : node.id === 'flint_spears' ||
          node.id === 'marble_ramparts' ||
          node.id === 'steel_chivalry' ||
          node.id === 'star_fortress' ||
          node.id === 'grand_corps' ||
          node.id === 'aegis_vanguard'
        ? 'fortress_north'
        : node.id === 'silk_highways'
        ? 'silk_market'
        : node.id === 'guild_charters' || node.id === 'steam_foundry' || node.id === 'rifled_artillery'
        ? 'artisan_foundry'
        : node.id === 'maritime_banking' ||
          node.id === 'guild_harbor' ||
          node.id === 'celestial_nav' ||
          node.id === 'cannon_armada'
        ? 'port_east'
        : 'capital';

    this.triggerFx(
      'tech_unlock',
      { en: `TECH DISCOVERY: ${node.name.en}`, zh: `科技突破：${node.name.zh}`, es: `AVANCE: ${t(node.name, 'es')}` },
      node.mapUnlockLabel,
      targetSettlement
    );
    this.pushTicker({
      en: `DISCOVERY: ${node.name.en} — ${node.mapUnlockLabel.en}!`,
      zh: `科技突破：【${node.name.zh}】已点亮，${node.mapUnlockLabel.zh}！`,
      es: `AVANCE: ${t(node.name, 'es')} — ${t(node.mapUnlockLabel, 'es')}.`,
    });
    this.checkVictories();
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
      s.gold += Math.round(choice.rewardGold * getAgeDef(s.ageIndex).popMultiplier);
      s.packsAvailable += choice.rewardPacks;
      this.triggerFx('crisis_win', { en: 'CRISIS AVERTED!', zh: '危机平息！', es: '¡CRISIS SUPERADA!' }, choice.successText, ev.settlement);
      this.pushTicker(choice.successText);
    } else {
      const popLoss = Math.round(s.population * choice.failPopLossPct);
      const goldLoss = Math.round(s.gold * choice.failGoldLossPct);
      s.population = Math.max(200, s.population - popLoss);
      s.gold = Math.max(0, s.gold - goldLoss);
      this.triggerFx('crisis_fail', { en: 'CRISIS DAMAGE!', zh: '危机处置失利', es: 'DAÑO POR CRISIS' }, choice.failText, ev.settlement);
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
      es: '¡Los exploradores hallaron 3 nuevos reinos rivales en el continente!',
    });
    this.emit('full');
    return true;
  }

  /** Keeps unconquered rival strongholds dynamically scaled & upgrades legacy Slot-3 bosses to Great Empires */
  public syncRivalBoardScale(): void {
    const s = this.state;
    if (s.liveBattle) return;
    const playerPower = this.getArmyPower();
    if (s.rivalBoard.length === 0) {
      s.rivalBoard = generateRivalBoard(s.ageIndex, playerPower);
      return;
    }

    const safeAge = Math.min(AGES.length - 1, Math.max(0, s.ageIndex));
    const ageBase = RIVAL_AGE_BASE[safeAge] ?? RIVAL_AGE_BASE[RIVAL_AGE_BASE.length - 1];
    const rawAnchor = Math.max(ageBase * 0.85, playerPower * 0.98 + ageBase * 0.04);
    const anchor = Math.round(Math.max(220, Math.min(rawAnchor, playerPower * 1.08 + 40)));

    // Upgrade any unconquered legacy Slot-3 boss into a Great Empire automatically
    if (s.rivalBoard.length >= 3 && !s.rivalBoard[2].conquered && !s.rivalBoard[2].isGreatEmpire) {
      s.rivalBoard[2] = buildGreatEmpireRival(safeAge, anchor, ageBase);
    }

    const unconquered = s.rivalBoard.filter((r) => !r.conquered);
    if (unconquered.length === 0) return;
    const maxRivalPower = Math.max(...unconquered.map((r) => r.power));
    if (maxRivalPower < playerPower * 0.55) {
      const ageScale = getAgeDef(safeAge).popMultiplier;
      const powerScaleBonus = Math.max(1, anchor / Math.max(1, ageBase));
      const tierMul: Record<RivalPolisDef['tier'], { mul: number; goldMul: number; packs: number; trib: number }> = {
        easy: { mul: 0.78, goldMul: 0.85, packs: 1, trib: 2 },
        balanced: { mul: 1.02, goldMul: 1.35, packs: 2, trib: 5 },
        boss: { mul: 1.28, goldMul: 2.65, packs: 4, trib: 14 },
      };
      for (const r of unconquered) {
        const cfg = tierMul[r.tier] ?? tierMul.balanced;
        const empDef = r.empireId ? GREAT_EMPIRES.find((e) => e.id === r.empireId) : undefined;
        const mul = empDef ? empDef.powerRatio : cfg.mul;
        r.power = Math.max(150, Math.round(anchor * mul));
        r.rewardGold = Math.round(150 * cfg.goldMul * ageScale * Math.pow(powerScaleBonus, 0.35));
        r.rewardPacks = Math.max(r.rewardPacks, empDef ? empDef.bonusPacks : cfg.packs);
        r.rewardTributePerSec = Math.max(r.rewardTributePerSec, Math.round(cfg.trib * ageScale));
      }
    }
  }

  /** STRICT: Only ascended SS Eternal Spirits have an active battle skill; living mortals return null! */
  private getBattleActiveSkillDef(b: LiveBattleState): ActiveSkillDef | null {
    if (!b.activeSpiritCard) return null;
    return ensureSpiritActiveSkill(b.activeSpiritCard);
  }

  private pushBattlePopup(
    b: LiveBattleState,
    text: string,
    x: number,
    y: number,
    color: string,
    scale = 1.0
  ): void {
    b.popups.push({
      id: fxSeq++,
      text,
      x,
      y,
      color,
      age: 0,
      maxAge: 0.95,
      scale,
    });
    if (b.popups.length > 14) {
      b.popups.splice(0, b.popups.length - 14);
    }
  }

  public startLiveBattle(rivalId: string, formation: FormationId): LiveBattleState | null {
    const s = this.state;
    if (s.liveBattle) return null;
    if (s.warOrders <= 0) return null;
    const rival = s.rivalBoard.find((r) => r.id === rivalId);
    if (!rival || rival.conquered) return null;

    s.warOrders -= 1;
    // Declaring war shifts rival attitude to hostile & cancels trade / research pact with that rival
    const dip = this.ensureRivalDiplomacy(rival);
    dip.attitude = 'hostile';
    dip.tradeActive = false;
    dip.researchPact = false;

    const hasGrandTactics = this.getPolicyBonus('counter_double') > 0;
    const counter = evaluateFormationCounter(formation, rival.formation, hasGrandTactics);

    const baseArmyPower = this.getArmyPower();
    const yourPower = Math.round(baseArmyPower * counter.mul);
    const enemyPower = rival.power;
    const activeSpiritCard = this.getActiveBattleSpirit();
    const combo = this.getBattleComboSynergy(activeSpiritCard);
    const strategosCard = this.getCouncilCard('general');
    const isGreatEmpire = Boolean(rival.isGreatEmpire);
    const enemyGeneralCard = rival.enemyGeneralId
      ? buildEnemyGeneralCard(rival.enemyGeneralId)
      : null;

    const yourMaxHp = Math.max(480, Math.round(baseArmyPower * 3.2));
    const bossHpMul = isGreatEmpire ? 1.18 : rival.tier === 'boss' ? 1.12 : 1.0;
    const enemyMaxHp = Math.max(480, Math.round(enemyPower * 3.2 * bossHpMul));

    const battle: LiveBattleState = {
      rival,
      formation,
      enemyFormation: rival.formation,
      counterState: counter.state,
      yourPower,
      enemyPower,
      yourHp: yourMaxHp,
      yourMaxHp,
      enemyHp: enemyMaxHp,
      enemyMaxHp,
      elapsed: 0,
      duration: 22.0,
      skillCharge: activeSpiritCard ? 28 : 0,
      skillUsed: false,
      skillCastCount: 0,
      autoCastTimer: 0,
      skillCutinTimer: 0,
      skillDamageDealt: 0,
      skillHealDone: 0,
      lastSkillWasPerfect: false,
      wave: 1,
      formationSwitchCd: 0,
      enemyShifted: false,
      enemyWindupTimer: 0,
      enemyWindupMax: 2.2,
      enemyWindupCount: 0,
      enemyStunTimer: 0,
      hitStopTimer: 0,
      shakeTimer: 0,
      enemyStrikeFlashTimer: 0,
      counterFlashTimer: counter.state === 'advantage' ? 0.55 : 0,
      bannerText:
        counter.state === 'advantage'
          ? {
              en: `✦ TACTICAL COUNTER! +${counter.pct}%`,
              zh: `✦ 阵型克制！伤害 +${counter.pct}%`,
              es: `✦ ¡VENTAJA TÁCTICA! +${counter.pct}%`,
            }
          : isGreatEmpire && rival.enemyGeneralName
          ? {
              en: `👑 GREAT EMPIRE: ${rival.enemyGeneralName.en} TAKES THE FIELD!`,
              zh: `👑 霸主帝国亲征：敌将【${rival.enemyGeneralName.zh}】率军压境！`,
              es: `👑 GRAN IMPERIO: ¡${t(rival.enemyGeneralName, 'es')} ENTRA EN COMBATE!`,
            }
          : null,
      bannerTone: counter.state === 'advantage' ? 'gold' : 'crimson',
      bannerTimer: counter.state === 'advantage' || isGreatEmpire ? 1.9 : 0,
      popups: [],
      tacticalCounters: 0,
      perfectCounters: 0,
      perkTimer: 0,
      activeSpiritCard,
      strategosCard,
      isGreatEmpire,
      enemyGeneralCard,
      enemyUltGauge: isGreatEmpire ? 18 : 0,
      enemyUltTriggerCount: 0,
      enemyUltFxTimer: 0,
      enemyUltDamageDealt: 0,
      allySkillVfxType: resolveSkillVfxType(activeSpiritCard),
      enemySkillVfxType: rival.enemySkillVfx ?? 'dragon_slash',
      allyGeneralHitTimer: 0,
      enemyGeneralHitTimer: 0,
      comboPartnerCard: combo?.partner ?? null,
      comboBondName: combo?.bond.name ?? null,
      comboBonusPct: combo?.bonusPct ?? 0,
      finished: false,
      won: false,
      lines: [],
    };
    s.liveBattle = battle;
    this.emit('full');
    return battle;
  }

  /** Mid-battle live formation swap (4.0s cooldown) — rewards reading Enemy Wave-2 Shifts! */
  public switchBattleFormation(nextFormation: FormationId): {
    switched: boolean;
    countered: boolean;
  } {
    const b = this.state.liveBattle;
    if (!b || b.finished || b.formation === nextFormation || b.formationSwitchCd > 0) {
      return { switched: false, countered: false };
    }

    b.formation = nextFormation;
    b.formationSwitchCd = 4.0;
    const hasGrandTactics = this.getPolicyBonus('counter_double') > 0;
    const counter = evaluateFormationCounter(b.formation, b.enemyFormation, hasGrandTactics);
    b.counterState = counter.state;
    b.yourPower = Math.round(this.getArmyPower() * counter.mul);

    let countered = false;
    if (counter.state === 'advantage') {
      countered = true;
      b.tacticalCounters += 1;
      if (b.activeSpiritCard) {
        b.skillCharge = Math.min(100, b.skillCharge + 15);
      }
      b.counterFlashTimer = 0.8;
      b.shakeTimer = Math.max(b.shakeTimer, 0.25);
      b.bannerText = b.activeSpiritCard
        ? {
            en: `✦ TACTICAL COUNTER! +${counter.pct}% · +15% RAGE`,
            zh: `✦ 阵型克制！+${counter.pct}% · 怒气+15%`,
            es: `✦ ¡CONTRAGOLPE! +${counter.pct}% · +15% FURIA`,
          }
        : {
            en: `✦ TACTICAL COUNTER! +${counter.pct}%`,
            zh: `✦ 阵型克制！伤害 +${counter.pct}%`,
            es: `✦ ¡CONTRAGOLPE! +${counter.pct}%`,
          };
      b.bannerTone = 'gold';
      b.bannerTimer = 2.0;
      const counterBurst = Math.round(b.enemyMaxHp * 0.045);
      b.enemyHp = Math.max(0, b.enemyHp - counterBurst);
      b.enemyGeneralHitTimer = Math.max(b.enemyGeneralHitTimer, 0.26);
      this.pushBattlePopup(b, `COUNTER! -${counterBurst}`, 332, 110, '#fde047', 1.2);
    } else {
      const fMeta = FORMATIONS.find((f) => f.id === nextFormation)!;
      b.bannerText = {
        en: `Formation: ${fMeta.name.en}`,
        zh: `变阵：${fMeta.name.zh}`,
        es: `Formación: ${t(fMeta.name, 'es')}`,
      };
      b.bannerTone = 'cyan';
      b.bannerTimer = 1.25;
    }

    this.emit('full');
    return { switched: true, countered };
  }

  public tickBattle(dt: number): void {
    const b = this.state.liveBattle;
    if (!b || b.finished) return;

    // Decay visual effect timers even during hit-stop
    if (b.shakeTimer > 0) b.shakeTimer = Math.max(0, b.shakeTimer - dt);
    if (b.enemyStrikeFlashTimer > 0) b.enemyStrikeFlashTimer = Math.max(0, b.enemyStrikeFlashTimer - dt);
    if (b.counterFlashTimer > 0) b.counterFlashTimer = Math.max(0, b.counterFlashTimer - dt);
    if (b.allyGeneralHitTimer > 0) b.allyGeneralHitTimer = Math.max(0, b.allyGeneralHitTimer - dt);
    if (b.enemyGeneralHitTimer > 0) b.enemyGeneralHitTimer = Math.max(0, b.enemyGeneralHitTimer - dt);
    if (b.bannerTimer > 0) {
      b.bannerTimer = Math.max(0, b.bannerTimer - dt);
      if (b.bannerTimer === 0) b.bannerText = null;
    }
    for (let i = b.popups.length - 1; i >= 0; i--) {
      b.popups[i].age += dt;
      if (b.popups[i].age >= b.popups[i].maxAge) {
        b.popups.splice(i, 1);
      }
    }

    // Impact Hit-Stop freeze frame (makes Perfect Counter feel crunchy & unforgettable!)
    if (b.hitStopTimer > 0) {
      b.hitStopTimer = Math.max(0, b.hitStopTimer - dt);
      return;
    }

    b.elapsed += dt;
    if (b.skillCutinTimer > 0) b.skillCutinTimer = Math.max(0, b.skillCutinTimer - dt);
    if (b.enemyUltFxTimer > 0) b.enemyUltFxTimer = Math.max(0, b.enemyUltFxTimer - dt);
    if (b.formationSwitchCd > 0) b.formationSwitchCd = Math.max(0, b.formationSwitchCd - dt);
    if (b.enemyStunTimer > 0) b.enemyStunTimer = Math.max(0, b.enemyStunTimer - dt);

    const enemyPct = b.enemyHp / Math.max(1, b.enemyMaxHp);
    const hasGrandTactics = this.getPolicyBonus('counter_double') > 0;
    const counter = evaluateFormationCounter(b.formation, b.enemyFormation, hasGrandTactics);
    b.counterState = counter.state;

    // WAVE 2: Enemy Commander Surge & Formation Shift at ~55% HP!
    if (!b.enemyShifted && enemyPct <= 0.56 && b.elapsed >= 3.2) {
      b.enemyShifted = true;
      b.wave = 2;
      // Enemy shifts into the formation that counters the player's current formation!
      const nextEnemyForm = getFormationCounterFor(b.formation);
      b.enemyFormation = nextEnemyForm;
      const newCounter = evaluateFormationCounter(b.formation, b.enemyFormation, hasGrandTactics);
      b.counterState = newCounter.state;
      b.yourPower = Math.round(this.getArmyPower() * newCounter.mul);
      b.shakeTimer = Math.max(b.shakeTimer, 0.35);

      const shiftLabels: Record<FormationId, BiText> = {
        phalanx: {
          en: '⚡ ENEMY SHIFT: SHIELD WALL!',
          zh: '⚡ 敌军变阵：重盾铁壁！',
          es: '⚡ CAMBIO RIVAL: ¡MURO DE ESCUDOS!',
        },
        cavalry: {
          en: '⚡ ENEMY SHIFT: CAVALRY CHARGE!',
          zh: '⚡ 敌军变阵：铁骑突击！',
          es: '⚡ CAMBIO RIVAL: ¡CARGA DE CABALLERÍA!',
        },
        volley: {
          en: '⚡ ENEMY SHIFT: ARCHER VOLLEY!',
          zh: '⚡ 敌军变阵：箭雨齐射！',
          es: '⚡ CAMBIO RIVAL: ¡LLUVIA DE FLECHAS!',
        },
      };
      b.bannerText = shiftLabels[nextEnemyForm];
      b.bannerTone = 'crimson';
      b.bannerTimer = 2.6;
    }

    // Enemy General Auto-Skill Cycle (Great Empires) vs Standard Frontier Boss Windups
    if (b.isGreatEmpire) {
      if (b.enemyStunTimer > 0) {
        b.enemyWindupTimer = 0;
      } else if (b.enemyWindupTimer > 0) {
        // 2.2s red telegraphed windup -> smooth gauge climb 82% -> 100%
        b.enemyWindupTimer = Math.max(0, b.enemyWindupTimer - dt);
        const wProg = 1 - b.enemyWindupTimer / Math.max(0.01, b.enemyWindupMax);
        b.enemyUltGauge = Math.min(100, 82 + wProg * 18);
        if (b.enemyWindupTimer === 0) {
          // Enemy General automatically unleashes their signature Ultimate Skill!
          b.enemyUltGauge = 0;
          b.enemyUltTriggerCount += 1;
          b.enemyUltFxTimer = 1.6;
          const strikeMul = b.formation === 'phalanx' ? 0.8 : 1.0;
          const strikeDmg = Math.round(b.yourMaxHp * 0.185 * strikeMul);
          b.enemyUltDamageDealt = strikeDmg;
          b.yourHp = Math.max(0, b.yourHp - strikeDmg);
          b.enemyStrikeFlashTimer = 0.65;
          b.allyGeneralHitTimer = 0.38;
          b.shakeTimer = Math.max(b.shakeTimer, 0.62);
          this.pushBattlePopup(b, `-${strikeDmg}!`, 204, 106, '#f87171', 1.42);
          if (b.formation === 'phalanx') {
            const refl = Math.round(strikeDmg * 0.25);
            b.enemyHp = Math.max(0, b.enemyHp - refl);
            this.pushBattlePopup(b, `REFLECT -${refl}`, 345, 118, '#93c5fd', 1.05);
          }
        }
      } else {
        // Auto-charge enemyUltGauge (0 -> 82% in ~3.7s, then 2.2s windup -> full ~4.5-5.9s rhythm!)
        b.enemyUltGauge = Math.min(82, b.enemyUltGauge + dt * 22.2);
        if (b.enemyUltGauge >= 82) {
          b.enemyWindupCount += 1;
          b.enemyWindupMax = 2.2;
          b.enemyWindupTimer = 2.2;
          const skEn = b.rival.enemySkillName?.en ?? 'Imperial Strike';
          const skZh = b.rival.enemySkillName?.zh ?? '霸主绝技';
          const skEs = b.rival.enemySkillName ? t(b.rival.enemySkillName, 'es') : 'Golpe Imperial';
          b.bannerText = {
            en: `⚠ ENEMY ULT WINDUP: ${skEn}!`,
            zh: `⚠ 敌将大招蓄力：${skZh}！`,
            es: `⚠ DEFINITIVA RIVAL: ¡${skEs}!`,
          };
          b.bannerTone = 'crimson';
          b.bannerTimer = 2.2;
        }
      }
    } else {
      // Standard Frontier Rival Telegraphed Special Strike (~72% and ~35% Enemy HP)
      const triggerFirstWindup = b.enemyWindupCount === 0 && enemyPct <= 0.72 && b.elapsed >= 3.0;
      const triggerSecondWindup = b.enemyWindupCount === 1 && enemyPct <= 0.35 && b.elapsed >= 7.5;
      if ((triggerFirstWindup || triggerSecondWindup) && b.enemyWindupTimer <= 0 && b.enemyStunTimer <= 0) {
        b.enemyWindupCount += 1;
        b.enemyWindupMax = 2.2;
        b.enemyWindupTimer = 2.2;
        b.bannerText = {
          en: '⚠ ENEMY CHARGE! COUNTER WITH SPIRIT ULT!',
          zh: '⚠ 敌将蓄力强攻！用英灵技完美破招！',
          es: '⚠ ¡ATAQUE RIVAL! ¡USA TU ESPÍRITU!',
        };
        b.bannerTone = 'crimson';
        b.bannerTimer = 2.2;
      }

      if (b.enemyWindupTimer > 0) {
        if (b.enemyStunTimer > 0) {
          b.enemyWindupTimer = 0;
        } else {
          b.enemyWindupTimer = Math.max(0, b.enemyWindupTimer - dt);
          if (b.enemyWindupTimer === 0) {
            const strikeMul = b.formation === 'phalanx' ? 0.8 : 1.0;
            const strikeDmg = Math.round(b.yourMaxHp * 0.175 * strikeMul);
            b.yourHp = Math.max(0, b.yourHp - strikeDmg);
            b.enemyStrikeFlashTimer = 0.55;
            b.allyGeneralHitTimer = 0.3;
            b.shakeTimer = Math.max(b.shakeTimer, 0.48);
            this.pushBattlePopup(b, `-${strikeDmg}`, 215, 114, '#f87171', 1.3);
            if (b.formation === 'phalanx') {
              const refl = Math.round(strikeDmg * 0.25);
              b.enemyHp = Math.max(0, b.enemyHp - refl);
              this.pushBattlePopup(b, `REFLECT -${refl}`, 345, 118, '#93c5fd', 1.05);
            }
          }
        }
      }
    }

    // STRICT RULE: ONLY ascended SS Eternal Spirits charge Rage & unleash active battle skills!
    if (b.activeSpiritCard) {
      const comboSpeed = b.comboPartnerCard ? 1.2 : 1.0;
      const rageRate = (b.formation === 'cavalry' ? 32.5 : 26.0) * comboSpeed;
      if (b.skillCharge < 100) {
        b.skillCharge = Math.min(100, b.skillCharge + dt * rageRate);
        if (b.skillCharge >= 100) {
          b.autoCastTimer = 2.5;
        }
      } else {
        b.autoCastTimer = Math.max(0, b.autoCastTimer - dt);
        if (b.autoCastTimer <= 0) {
          this.triggerBattleActiveSkill(false);
        }
      }
    } else {
      b.skillCharge = 0;
      b.autoCastTimer = 0;
    }

    // Balanced 10-15s DPS Exchange with Rock-Paper-Scissors Counter & Distinct Formation Perks
    const baseArmyPower = this.getArmyPower();
    const powerRatio = Math.max(0.64, Math.min(1.36, baseArmyPower / Math.max(1, b.enemyPower)));
    const enemyCounterMul =
      b.counterState === 'disadvantage' ? 1.3 : b.counterState === 'advantage' ? 0.76 : 1.0;
    const volleySlowMul = b.formation === 'volley' ? 0.82 : 1.0;
    const volleyPierceMul = b.formation === 'volley' ? 1.08 : 1.0;

    const jitterA = 0.94 + Math.random() * 0.12;
    const jitterB = 0.94 + Math.random() * 0.12;
    const yourDps = b.enemyMaxHp * 0.043 * powerRatio * counter.mul * volleyPierceMul * jitterA;
    const enemyDps =
      b.enemyStunTimer > 0
        ? 0
        : b.yourMaxHp * 0.052 * (1 / powerRatio) * enemyCounterMul * volleySlowMul * jitterB;

    b.enemyHp = Math.max(0, b.enemyHp - yourDps * dt);
    b.yourHp = Math.max(0, b.yourHp - enemyDps * dt);

    // Shield Wall passive: reflects 20% of enemy melee damage!
    if (b.formation === 'phalanx' && enemyDps > 0) {
      b.enemyHp = Math.max(0, b.enemyHp - enemyDps * 0.2 * dt);
    }

    // Periodic combat popups + distinct formation perk procs
    b.perkTimer += dt;
    if (b.perkTimer >= 0.85) {
      b.perkTimer -= 0.85;
      const tickDmg = Math.max(18, Math.round(yourDps * 0.75));
      const popX = 324 + (Math.random() - 0.5) * 44;
      const popY = 108 + (Math.random() - 0.5) * 20;
      const isAdv = b.counterState === 'advantage';
      this.pushBattlePopup(
        b,
        isAdv ? `-${tickDmg}!` : `-${tickDmg}`,
        popX,
        popY,
        isAdv ? '#fde047' : '#ffffff',
        isAdv ? 1.08 : 0.95
      );

      // Every ~3rd pulse (~2.5s), fire distinct formation specialty perk!
      if (Math.floor(b.elapsed / 2.5) > Math.floor((b.elapsed - 0.85) / 2.5)) {
        if (b.formation === 'cavalry') {
          const flank = Math.round(yourDps * 0.6);
          b.enemyHp = Math.max(0, b.enemyHp - flank);
          if (b.activeSpiritCard) {
            b.skillCharge = Math.min(100, b.skillCharge + 8);
          }
          this.pushBattlePopup(b, `FLANK -${flank}`, 342, 92, '#fb923c', 1.1);
        } else if (b.formation === 'phalanx' && enemyDps > 0) {
          const bash = Math.round(enemyDps * 0.55);
          b.enemyHp = Math.max(0, b.enemyHp - bash);
          this.pushBattlePopup(b, `BASH -${bash}`, 318, 92, '#60a5fa', 1.05);
        } else if (b.formation === 'volley') {
          const pierce = Math.round(yourDps * 0.48);
          b.enemyHp = Math.max(0, b.enemyHp - pierce);
          this.pushBattlePopup(b, `PIERCE -${pierce}`, 346, 92, '#34d399', 1.05);
        }
      }
    }

    if (b.enemyHp <= 0 || b.yourHp <= 0 || b.elapsed >= b.duration) {
      b.finished = true;
      b.won = b.enemyHp <= 0 || b.yourHp / b.yourMaxHp >= b.enemyHp / b.enemyMaxHp;
      this.finalizeBattle(b);
    }
  }

  public triggerBattleActiveSkill(manual = true): { fired: boolean; perfectCounter: boolean } {
    const b = this.state.liveBattle;
    if (!b || b.finished || !b.activeSpiritCard || b.skillCharge < 100) {
      return { fired: false, perfectCounter: false };
    }
    const sk = this.getBattleActiveSkillDef(b);
    if (!sk) {
      return { fired: false, perfectCounter: false };
    }
    const perfectCounter = manual && b.enemyWindupTimer > 0;

    b.skillUsed = true;
    b.skillCastCount += 1;
    b.skillCharge = 0;
    b.autoCastTimer = 0;
    b.skillCutinTimer = 1.85;
    b.lastSkillWasPerfect = perfectCounter;
    b.allySkillVfxType = resolveSkillVfxType(b.activeSpiritCard, b.allySkillVfxType);

    // Scale skill impact cleanly (~16% base, +Bond Combo bonus, 1.6× on manual Perfect Counter -> massive burst!)
    const baseDmgPct = Math.min(0.2, Math.max(0.14, sk.damagePct * 0.64));
    const comboMul = b.comboPartnerCard ? 1 + (b.comboBonusPct ?? 0.3) : 1.0;
    const finalMul = (perfectCounter ? 1.6 : 1.0) * comboMul;
    const dmg = Math.round(b.enemyMaxHp * baseDmgPct * finalMul);
    const heal = Math.round(b.yourMaxHp * Math.min(0.12, Math.max(0.07, sk.healPct * 0.55)));

    b.skillDamageDealt = dmg;
    b.skillHealDone = heal;
    b.enemyHp = Math.max(0, b.enemyHp - dmg);
    b.yourHp = Math.min(b.yourMaxHp, b.yourHp + heal);
    b.enemyGeneralHitTimer = perfectCounter ? 0.5 : 0.32;

    if (perfectCounter) {
      b.enemyWindupTimer = 0;
      b.enemyUltGauge = 0;
      b.enemyStunTimer = 2.2;
      b.hitStopTimer = 0.16;
      b.shakeTimer = 0.68;
      b.counterFlashTimer = 1.0;
      b.perfectCounters += 1;
      b.bannerText = {
        en: '⚡ PERFECT COUNTER! 1.6× CRIT + INTERRUPT + STUN 2.2s',
        zh: '⚡ 完美破招！1.6× 暴击 + 打断敌将大招 + 眩晕 2.2s',
        es: '⚡ ¡CONTRAGOLPE! 1.6× + INTERRUMPE + ATURDE 2.2s',
      };
      b.bannerTone = 'gold';
      b.bannerTimer = 2.3;
      this.pushBattlePopup(b, `CRIT -${dmg}!`, 340, 96, '#fde047', 1.48);
    } else {
      b.shakeTimer = Math.max(b.shakeTimer, 0.42);
      this.pushBattlePopup(b, `-${dmg}!`, 340, 102, '#fef08a', 1.25);
    }
    if (heal > 0) {
      this.pushBattlePopup(b, `+${heal}`, 210, 104, '#4ade80', 1.1);
    }

    if (b.enemyHp <= 0) {
      b.finished = true;
      b.won = true;
      this.finalizeBattle(b);
      return { fired: true, perfectCounter };
    }

    this.emit('full');
    return { fired: true, perfectCounter };
  }

  private finalizeBattle(b: LiveBattleState): void {
    const s = this.state;
    const leaderCard = b.activeSpiritCard ?? b.strategosCard;
    const genNameEn = leaderCard ? leaderCard.name.en : 'Border Militia Captain';
    const genNameZh = leaderCard ? leaderCard.name.zh : '边防民兵队长';
    const genNameEs = leaderCard ? t(leaderCard.name, 'es') : 'Capitán de la Milicia';
    if (b.won) {
      b.rival.conquered = true;
      const dip = this.ensureRivalDiplomacy(b.rival);
      dip.attitude = 'vassal';
      s.conqueredCount += 1;
      if (b.isGreatEmpire) {
        s.greatEmpiresDefeated += 1;
      }
      const masteryBonusPct = b.perfectCounters * 0.15 + b.tacticalCounters * 0.08 + this.getCivPolicyBonus('loot_crit');
      const lootGold = Math.round(
        b.rival.rewardGold * (1 + this.getPolicyBonus('war_loot_pct') + masteryBonusPct)
      );
      s.gold += lootGold;
      s.packsAvailable += b.rival.rewardPacks;
      s.tributePerSec += b.rival.rewardTributePerSec;
      // Honor Policy Opener: gain Civ V Culture from every battle victory!
      const honorCul = this.getCivPolicyBonus('kill_culture') > 0
        ? Math.round((b.isGreatEmpire ? 65 : 32) * Math.pow(1.24, s.ageIndex))
        : Math.round((b.isGreatEmpire ? 25 : 10) * Math.pow(1.2, s.ageIndex));
      s.culture += honorCul;
      const eraPts = b.isGreatEmpire ? 8 : b.rival.tier === 'boss' ? 6 : b.rival.tier === 'balanced' ? 5 : 4;
      this.addEraScore(eraPts);
      this.checkEurekas();
      this.checkVictories();
      b.lines = [
        b.isGreatEmpire && b.rival.enemyGeneralName
          ? {
              en: `${genNameEn} toppled Great Empire ${b.rival.name.en} (${b.rival.enemyGeneralName.en}) in ${b.elapsed.toFixed(1)}s!`,
              zh: `${genNameZh} 激战 ${b.elapsed.toFixed(1)} 秒大破霸主帝国【${b.rival.name.zh}】（敌将 ${b.rival.enemyGeneralName.zh}）！`,
              es: `¡${genNameEs} venció al Gran Imperio ${t(b.rival.name, 'es')} (${t(b.rival.enemyGeneralName, 'es')}) en ${b.elapsed.toFixed(1)}s!`,
            }
          : {
              en: `${genNameEn} defeated ${b.rival.name.en} in ${b.elapsed.toFixed(1)}s!`,
              zh: `${genNameZh} 激战 ${b.elapsed.toFixed(1)} 秒大破【${b.rival.name.zh}】！`,
              es: `¡${genNameEs} derrotó a ${t(b.rival.name, 'es')} en ${b.elapsed.toFixed(1)}s!`,
            },
        {
          en: `Looted +${lootGold}G, +${b.rival.rewardPacks} Pack(s), +${b.rival.rewardTributePerSec}G/s Tribute (+${eraPts} Era).`,
          zh: `缴获 ${lootGold} 金币、${b.rival.rewardPacks} 卡包，贡赋 +${b.rival.rewardTributePerSec}G/s，时代分 +${eraPts}。`,
          es: `Botín: +${lootGold}G, +${b.rival.rewardPacks} Sobre(s), +${b.rival.rewardTributePerSec}G/s (+${eraPts} Era).`,
        },
      ];
      if (b.perfectCounters > 0 || b.tacticalCounters > 0) {
        const bonusPctInt = Math.round(masteryBonusPct * 100);
        b.lines.push({
          en: `Tactical Mastery: ${b.perfectCounters} Perfect Counter · ${b.tacticalCounters} Formation Shift (+${bonusPctInt}% Gold!)`,
          zh: `战术嘉奖：完美破招 ${b.perfectCounters} 次 · 阵型克制 ${b.tacticalCounters} 次，战利品金币 +${bonusPctInt}%！`,
          es: `Maestría táctica: ${b.perfectCounters} Contragolpes · ${b.tacticalCounters} Cambios (+${bonusPctInt}% Oro).`,
        });
      }
    } else {
      b.lines = [
        b.activeSpiritCard
          ? {
              en: `${b.rival.name.en} held the line. Switch formation on Wave 2 and save your SS Spirit Ult to interrupt their red charge!`,
              zh: `【${b.rival.name.zh}】防线稳固。可于二阶段变阵克制，并在敌将红圈蓄力时释放 SS 英灵技完美破招！`,
              es: `${t(b.rival.name, 'es')} resistió. ¡Cambia de formación en la Oleada 2 y rompe su carga roja con tu Espíritu SS!`,
            }
          : {
              en: `${b.rival.name.en} held the line. Use formation counters (+35%) and awaken your first SS Eternal Spirit to unlock battle skills!`,
              zh: `【${b.rival.name.zh}】防线稳固。善用阵型克制 (+35%)，待首位 SS 名臣寿终觉醒为英灵即可解锁强力英灵技！`,
              es: `${t(b.rival.name, 'es')} resistió. ¡Usa ventaja de formación (+35%) y despierta tu primer Espíritu SS para desbloquear habilidades!`,
            },
      ];
    }
    this.pushTicker(b.lines[0]);
    this.emit('full');
  }

  public closeLiveBattle(): void {
    const s = this.state;
    s.liveBattle = null;
    // Auto-deploy a fresh campaign wave (+1 Bonus Pack!) whenever all 3 rivals on the board are conquered
    if (s.rivalBoard.length > 0 && s.rivalBoard.every((r) => r.conquered)) {
      s.rivalBoard = generateRivalBoard(s.ageIndex, this.getArmyPower());
      s.packsAvailable += 1;
      this.pushTicker({
        en: 'FRONTIER CLEARED! +1 Bonus Pack & 3 new rival powers emerged across the continent!',
        zh: '全境平定！获赠 +1 奖励卡包，大陆远方已出现 3 处全新强敌与霸主帝国！',
        es: '¡FRONTERA CONQUISTADA! +1 Sobre extra y 3 nuevos reinos rivales descubiertos.',
      });
    }
    this.emit('full');
  }

  public claimOnlinePacks(): number {
    const count = this.state.onlinePacksReady;
    if (count <= 0) return 0;
    this.state.onlinePacksReady = 0;
    this.state.packsAvailable += count;
    this.pushTicker({
      en: `Online Supply Claimed: +${count} Humanity Pack${count > 1 ? 's' : ''}!`,
      zh: `已领取在线补给：+${count} 包全人类卡！`,
      es: `Suministro reclamado: ¡+${count} Sobre${count > 1 ? 's' : ''}!`,
    });
    this.emit('full');
    return count;
  }

  public rewardAdPacks(): boolean {
    if (this.state.adPackUsesLeft <= 0) return false;
    this.state.adPackUsesLeft -= 1;
    this.state.adViewsToday += 1;
    this.state.packsAvailable += 4;
    this.pushTicker({
      en: 'Ad Supply: +4 Humanity Packs received!',
      zh: '广告补给到账：获得 4 包卡包！',
      es: 'Suministro por anuncio: ¡+4 Sobres recibidos!',
    });
    this.emit('full');
    return true;
  }

  public rewardAdDoubleDaily(): boolean {
    if (this.state.dailyDoubled) return false;
    this.state.dailyDoubled = true;
    this.state.adViewsToday += 1;
    this.state.packsAvailable += 5;
    this.pushTicker({
      en: 'Daily Check-in Doubled: +5 Bonus Packs!',
      zh: '每日签到翻倍成功：+5 卡包！',
      es: 'Bono diario duplicado: ¡+5 Sobres extra!',
    });
    this.emit('full');
    return true;
  }

  public rewardAdWarOrders(): boolean {
    if (this.state.adWarOrdersLeft <= 0) return false;
    this.state.adWarOrdersLeft -= 1;
    this.state.adViewsToday += 1;
    this.state.warOrders = Math.min(this.state.maxWarOrders + 3, this.state.warOrders + 3);
    this.pushTicker({
      en: 'War Decree: +3 Expedition Orders granted!',
      zh: '军令补给：获得 +3 次出征军令！',
      es: 'Decreto bélico: ¡+3 Órdenes de expedición!',
    });
    this.emit('full');
    return true;
  }

  public rewardAdExtendReign(uid: string): boolean {
    if (this.state.adExtendReignLeft <= 0) return false;
    const card =
      this.state.livingRoster.find((c) => c.uid === uid) ??
      this.state.lastPull?.find(
        (c) => c.uid === uid && c.kind !== 'citizen' && !c.isDuplicateShard && !c.isAscendedSpirit
      );
    if (!card) return false;
    this.state.adExtendReignLeft -= 1;
    this.state.adViewsToday += 1;
    card.lifespan += 15;
    card.peakEnd = Math.min(card.lifespan - 2, card.peakEnd + 10);
    syncCardStatsForAge(card);
    this.pushTicker({
      en: `Elixir of Vitality: ${card.name.en}'s lifespan & peak extended!`,
      zh: `延年续命：【${card.name.zh}】寿命延长 15 载，巅峰期延长 10 载！`,
      es: `Elixir de vitalidad: ¡vida y apogeo de ${t(card.name, 'es')} extendidos!`,
    });
    this.emit('full');
    return true;
  }

  public rewardAdCrisisAid(): boolean {
    if (!this.state.activeCrisis) return false;
    this.state.adViewsToday += 1;
    const g = Math.round(200 * getAgeDef(this.state.ageIndex).popMultiplier);
    this.state.gold += g;
    this.state.packsAvailable += 1;
    const title = this.state.activeCrisis.title;
    const st = this.state.activeCrisis.settlement;
    this.state.activeCrisis = null;
    this.triggerFx(
      'crisis_win',
      { en: 'EMERGENCY AID!', zh: '紧急援助生效！', es: '¡AYUDA DE EMERGENCIA!' },
      {
        en: `Resolved "${title.en}" (+${g}G, +1 Pack)`,
        zh: `已平息【${title.zh}】，获赠 ${g} 金币与 1 卡包`,
        es: `Resuelto "${t(title, 'es')}" (+${g}G, +1 Sobre)`,
      },
      st
    );
    this.emit('full');
    return true;
  }

  /** TikTok Minis Retention Reward 1: Add to Desktop Shortcut (+2 Packs & scaled Gold) */
  public claimDesktopReward(): { packs: number; gold: number } {
    const packs = 2;
    const gold = Math.round(250 * getAgeDef(this.state.ageIndex).popMultiplier);
    this.state.packsAvailable += packs;
    this.state.gold += gold;
    this.addEraScore(2);
    this.triggerFx(
      'new_pull',
      { en: 'DESKTOP SHORTCUT BONUS!', zh: '桌面快捷奖励已领取！', es: '¡BONO DE ACCESO DIRECTO!' },
      {
        en: `+${packs} Humanity Packs & +${gold} Gold added!`,
        zh: `获赠 +${packs} 全人类卡包与 +${gold} 金币！`,
        es: `¡+${packs} Sobres y +${gold} de Oro añadidos!`,
      },
      'capital'
    );
    this.pushTicker({
      en: `Desktop Shortcut Bonus: +${packs} Packs & +${gold}G!`,
      zh: `桌面快捷奖励：+${packs} 卡包，+${gold} 金币！`,
      es: `Bono de inicio: +${packs} Sobres y +${gold}G.`,
    });
    this.emit('full');
    return { packs, gold };
  }

  /** TikTok Minis Retention Reward 2: Daily Sidebar Revisit Bonus (+2 Packs & scaled Gold) */
  public claimSidebarReward(): { packs: number; gold: number } {
    const packs = 2;
    const gold = Math.round(250 * getAgeDef(this.state.ageIndex).popMultiplier);
    this.state.packsAvailable += packs;
    this.state.gold += gold;
    this.addEraScore(2);
    this.triggerFx(
      'new_pull',
      { en: 'SIDEBAR REVISIT BONUS!', zh: '侧边栏回访奖励已到账！', es: '¡BONO DE BARRA LATERAL!' },
      {
        en: `+${packs} Humanity Packs & +${gold} Gold received!`,
        zh: `获赠 +${packs} 卡包与 +${gold} 金币，明日可再领！`,
        es: `¡+${packs} Sobres y +${gold} de Oro recibidos!`,
      },
      'capital'
    );
    this.pushTicker({
      en: `Sidebar Revisit Bonus: +${packs} Packs & +${gold}G!`,
      zh: `侧边栏回访奖励：+${packs} 卡包，+${gold} 金币！`,
      es: `Bono de barra lateral: +${packs} Sobres y +${gold}G.`,
    });
    this.emit('full');
    return { packs, gold };
  }

  /** TikTok Minis Retention Reward 3: Day-2 Return Milestone (+3 Packs / 2× via Rewarded Ad = +6 Packs!) */
  public claimDay2Reward(doubledViaAd = false): { packs: number; gold: number } {
    const mul = doubledViaAd ? 2 : 1;
    const packs = 3 * mul;
    const gold = Math.round(350 * getAgeDef(this.state.ageIndex).popMultiplier) * mul;
    this.state.packsAvailable += packs;
    this.state.gold += gold;
    if (doubledViaAd) this.state.adViewsToday += 1;
    this.addEraScore(4);
    this.triggerFx(
      'golden_age',
      {
        en: doubledViaAd ? 'DAY-2 REWARD DOUBLED (2×)!' : 'DAY-2 RETURN REWARD!',
        zh: doubledViaAd ? '次日豪礼双倍到账 (2×)！' : '次日回归豪礼已领取！',
        es: doubledViaAd ? '¡REGALO DÍA 2 DUPLICADO (2×)!' : '¡REGALO DE REGRESO DÍA 2!',
      },
      {
        en: `+${packs} Humanity Packs & +${gold} Gold added!`,
        zh: `获赠 +${packs} 卡包与 +${gold} 金币！`,
        es: `¡+${packs} Sobres y +${gold} de Oro añadidos!`,
      },
      'capital'
    );
    this.pushTicker({
      en: `Day-2 Return Milestone: +${packs} Packs & +${gold}G${doubledViaAd ? ' (2× Ad)' : ''}!`,
      zh: `次日回归大礼：+${packs} 卡包，+${gold} 金币${doubledViaAd ? '（视频双倍）' : ''}！`,
      es: `Regalo Día 2: +${packs} Sobres y +${gold}G${doubledViaAd ? ' (2× Anuncio)' : ''}.`,
    });
    this.emit('full');
    return { packs, gold };
  }

  public getSettlementLabel(id: SettlementId): BiText {
    return SETTLEMENT_META[id].name;
  }
}
