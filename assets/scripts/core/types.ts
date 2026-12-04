export type Lang = 'en' | 'zh';

export type StatKey = 'leadership' | 'might' | 'intellect' | 'craft' | 'commerce' | 'vitality';

/** 5-Tier Rarity System: C/B/A = procedural random humans, S/SS = fixed real historical icons */
export type Rarity = 'C' | 'B' | 'A' | 'S' | 'SS';

export type CardKind = 'citizen' | 'prodigy' | 'hero';

export type RegionKey =
  | 'mediterranean'
  | 'near_east'
  | 'east_asia'
  | 'indus'
  | 'mesoamerica'
  | 'sub_saharan';

export type OccupationKey =
  | 'farmer'
  | 'smith'
  | 'sailor'
  | 'scholar'
  | 'hoplite'
  | 'healer'
  | 'merchant'
  | 'architect'
  | 'monarch';

export type CouncilSeatId =
  | 'archon'
  | 'general'
  | 'scholar'
  | 'engineer'
  | 'treasurer'
  | 'healer';

export type TechLane = 'civic' | 'science' | 'military';

export type PolicySlotType = 'military' | 'economic' | 'science';

export interface PolicyCardDef {
  id: string;
  slot: PolicySlotType;
  unlockAge: number;
  name: BiText;
  desc: BiText;
  effect:
    | 'army_pct'
    | 'war_loot_pct'
    | 'counter_double'
    | 'gold_pct'
    | 'bubble_pct'
    | 'pop_pct'
    | 'sci_pct'
    | 'spirit_pct'
    | 'eureka_boost';
  value: number;
}

export interface WonderDef {
  id: string;
  settlement: SettlementId;
  unlockAge: number;
  name: BiText;
  desc: BiText;
  goldCost: number;
  sciCost: number;
  effectType: 'gold_pct' | 'sci_pct' | 'pop_pct' | 'army_pct' | 'era_score_bonus';
  value: number;
}

export interface HistoricalBondDef {
  id: string;
  name: BiText;
  desc: BiText;
  memberIds: string[];
  effectType: 'army_pct' | 'gold_pct' | 'sci_pct' | 'pop_pct';
  value: number;
}

export interface MilestoneQuestDef {
  id: string;
  title: BiText;
  rewardPacks: number;
  rewardGold: number;
  checkType: 'packs' | 'train' | 'city_up' | 'tech' | 'battle' | 'seats' | 'wonder' | 'era' | 'codex' | 'pop';
  target: number;
}

export type FormationId = 'phalanx' | 'cavalry' | 'volley';

export type SettlementId =
  | 'capital'
  | 'granary_town'
  | 'fortress_north'
  | 'academy_hill'
  | 'port_east'
  | 'silk_market'
  | 'artisan_foundry'
  | 'sanctuary_grove';

export interface BiText {
  en: string;
  zh: string;
}

export interface Stats6 {
  leadership: number;
  might: number;
  intellect: number;
  craft: number;
  commerce: number;
  vitality: number;
}

export interface ActiveSkillDef {
  id: string;
  name: BiText;
  desc: BiText;
  vfxType: 'cavalry_charge' | 'shield_wall' | 'solar_beam' | 'radium_wave';
  damagePct: number;
  healPct: number;
}

export interface TraitDef {
  id: string;
  name: BiText;
  desc: BiText;
  tier: 'common' | 'rare' | 'mythic';
  scope: 'city' | 'war';
  effectType:
    | 'pop_bonus'
    | 'gold_bonus'
    | 'sci_bonus'
    | 'army_bonus'
    | 'crisis_shield'
    | 'build_speed';
  value: number;
}

export interface AvatarSpec {
  seed: number;
  region: RegionKey;
  gender: 'm' | 'f';
  ageBracket: 'youth' | 'young' | 'adult' | 'elder' | 'venerable';
  hairStyle: number;
  beardStyle: number;
  occupation: OccupationKey;
  expression: 'calm' | 'sharp' | 'joy' | 'fragile' | 'stoic';
  heroIconId?: string;
}

export interface PersonCard {
  uid: string;
  templateId?: string;
  name: BiText;
  title: BiText;
  eraLabel: BiText;
  region: RegionKey;
  rarity: Rarity;
  kind: CardKind;
  currentAge: number;
  lifespan: number;
  peakStart: number;
  peakEnd: number;
  peakNote: BiText;
  level: number;
  shards: number;
  peakStats: Stats6;
  stats: Stats6;
  trait: TraitDef;
  activeSkill?: ActiveSkillDef;
  bio: BiText;
  /** Key real-life achievement or famous turning point shown in Character Detail Modal */
  milestone?: BiText;
  /** LEGO personality & aptitude tags (2–3 distinct character tags!) */
  tags?: BiText[];
  avatar: AvatarSpec;
  /** ONLY SS ascends to Pantheon / Hall of Legends after mortal lifespan ends */
  isAscendedSpirit?: boolean;
  /** True when pulling an already-owned S/SS — turns directly into empowerment shards, no second body! */
  isDuplicateShard?: boolean;
  settled?: boolean;
}

export interface HeroicTemplate {
  id: string;
  name: BiText;
  title: BiText;
  eraLabel: BiText;
  region: RegionKey;
  rarity: 'S' | 'SS';
  lifespan: number;
  peakStart: number;
  peakEnd: number;
  peakNote: BiText;
  gender: 'm' | 'f';
  occupation: OccupationKey;
  stats: Stats6;
  trait: TraitDef;
  activeSkill?: ActiveSkillDef;
  bio: BiText;
  milestone?: BiText;
}

export interface AgeDef {
  index: number;
  id: string;
  name: BiText;
  subtitle: BiText;
  reqPop: number;
  reqTechCount: number;
  popMultiplier: number;
  territoryRadius: number;
  settlementCount: number;
  gridLabel: string;
}

export interface TechNodeDef {
  id: string;
  ageIndex: number;
  lane: TechLane;
  prereqId?: string;
  icon: 'wheat' | 'wall' | 'book' | 'ship' | 'sword' | 'dome' | 'gear' | 'cannon' | 'aqueduct' | 'lighthouse';
  name: BiText;
  desc: BiText;
  mapUnlockLabel: BiText;
  sciCost: number;
  goldCost: number;
  bonusType: 'food' | 'gold' | 'science' | 'army' | 'pop_cap' | 'crisis';
  bonusValue: number;
  /** Civ VI Eureka condition hint — fulfilling it cuts Tech cost by 40%! */
  eurekaHint: BiText;
}

export interface RivalPolisDef {
  id: string;
  name: BiText;
  archetype: BiText;
  ageIndex: number;
  tier: 'easy' | 'balanced' | 'boss';
  formation: FormationId;
  power: number;
  rewardGold: number;
  rewardTributePerSec: number;
  rewardPacks: number;
  conquered?: boolean;
}

export interface CrisisChoice {
  label: BiText;
  seat: CouncilSeatId;
  baseThreshold: number;
  successText: BiText;
  failText: BiText;
  rewardGold: number;
  rewardPacks: number;
  failPopLossPct: number;
  failGoldLossPct: number;
}

export interface CrisisEventDef {
  id: string;
  type: 'plague' | 'fire' | 'raid' | 'unrest' | 'opportunity' | 'discovery' | 'festival';
  settlement: SettlementId;
  title: BiText;
  desc: BiText;
  choices: [CrisisChoice, CrisisChoice];
}

export interface HarvestBubble {
  id: string;
  settlement: SettlementId;
  kind: 'gold' | 'science' | 'pop';
  amount: number;
}

export interface LiveBattleState {
  rival: RivalPolisDef;
  formation: FormationId;
  counterState: 'advantage' | 'neutral' | 'disadvantage';
  yourPower: number;
  enemyPower: number;
  yourHp: number;
  yourMaxHp: number;
  enemyHp: number;
  enemyMaxHp: number;
  elapsed: number;
  duration: number;
  skillCharge: number;
  skillUsed: boolean;
  skillCutinTimer: number;
  skillDamageDealt: number;
  skillHealDone: number;
  activeSpiritCard: PersonCard | null;
  strategosCard: PersonCard | null;
  finished: boolean;
  won: boolean;
  lines: BiText[];
}

export interface VisualFxEvent {
  id: number;
  type: 'tech_unlock' | 'era_up' | 'star_up' | 'ascend' | 'peak_reached' | 'crisis_win' | 'crisis_fail' | 'new_pull' | 'eureka' | 'golden_age' | 'wonder';
  title: BiText;
  subtitle: BiText;
  settlement?: SettlementId;
}

export interface GameState {
  lang: Lang;
  realmName: BiText;
  year: number;
  timeScale: 1 | 2;
  isTimePaused: boolean;
  ageIndex: number;
  territoryRadius: number;
  population: number;
  popCap: number;
  food: number;
  gold: number;
  science: number;
  soldiers: number;
  packsAvailable: number;
  pityCounter: number;
  totalPacksOpened: number;
  dailyClaimed: boolean;
  dailyDoubled: boolean;
  adViewsToday: number;
  adPackUsesLeft: number;
  adWarOrdersLeft: number;
  adScoutRefreshLeft: number;
  adExtendReignLeft: number;
  warOrders: number;
  maxWarOrders: number;
  warOrderRegenSec: number;
  scoutRefreshesFree: number;
  /** Tracks every S/SS templateId ever drawn so duplicates ALWAYS become shards, never duplicate bodies! */
  everOwnedTemplateIds: string[];
  archivedShards: Record<string, number>;
  livingRoster: PersonCard[];
  /** ONLY ascended SS Heroic Spirits enter the Pantheon */
  heroicSpirits: PersonCard[];
  council: Record<CouncilSeatId, string | null>;
  unlockedTechIds: string[];
  /** Civ VI Eureka-boosted tech IDs (-40% Science & Gold cost!) */
  eurekaTechIds: string[];
  /** Civ VI 3-Slot Government Policy Cards (Military / Economic / Science) */
  activePolicies: Record<PolicySlotType, string>;
  /** Civ VI Era Score & Golden Age */
  eraScore: number;
  eraScoreTarget: number;
  goldenAgeSec: number;
  /** Civ VI Iconic Wonders built on continental settlements */
  builtWonderIds: string[];
  /** Direct Gold-invested City Upgrade Levels (Lv.1..10 per settlement!) */
  settlementUpgrades: Record<SettlementId, number>;
  /** Gacha Sanctum Level & XP: EVERY card pulled (even C/B) levels up the Sanctum & permanently boosts S/SS drop rates! */
  sanctumLevel: number;
  sanctumXp: number;
  /** Number of times player actively trained/leveled characters */
  totalTrainCount: number;
  /** Chained milestone quests already claimed */
  claimedQuestIds: string[];
  /** True when the current pack triggered a Golden Jackpot Crit! */
  lastPackJackpot: boolean;
  /** Optional multi-pack summary when ripping 5 packs at once */
  lastMultiPullSummary: { packs: number; totalCards: number; newHeroes: number; shards: number; popGain: number; goldGain: number; soldierGain: number } | null;
  recentTechUnlock: TechNodeDef | null;
  rivalBoard: RivalPolisDef[];
  conqueredCount: number;
  tributePerSec: number;
  activeCrisis: CrisisEventDef | null;
  bubbles: HarvestBubble[];
  lastPull: PersonCard[] | null;
  lastPullFlipped: boolean[];
  liveBattle: LiveBattleState | null;
  ticker: BiText[];
  settlementLevels: Record<SettlementId, number>;
  fxBanner: VisualFxEvent | null;
  mapPulseTimer: number;
  mapPulseSettlement: SettlementId;
  mapPulseLabel: BiText | null;
}
