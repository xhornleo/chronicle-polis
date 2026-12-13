export type Lang = 'en' | 'zh' | 'es';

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
  effectType: 'army_pct' | 'gold_pct' | 'sci_pct' | 'pop_pct' | 'culture_pct';
  value: number;
  /** Relationship archetype rendered in Hero Dossier Graph & Council Resonance links */
  relationType?: 'alliance' | 'rivalry' | 'mentorship';
  /** Short evocative historical flavor quote */
  lore?: BiText;
  /** Extra Battle Ultimate damage multiplier when active with a bonded partner */
  comboBonusPct?: number;
}

export type CivPolicyBranchId = 'tradition' | 'liberty' | 'honor' | 'rationalism';

export type CivPolicyEffect =
  | 'capital_pct'
  | 'wonder_disc'
  | 'happiness_flat'
  | 'growth_pct'
  | 'city_disc'
  | 'trade_slot'
  | 'pack_speed'
  | 'army_pct'
  | 'kill_culture'
  | 'war_order_speed'
  | 'loot_crit'
  | 'happy_sci_pct'
  | 'eureka_extra'
  | 'council_score_pct'
  | 'golden_all_pct';

export interface CivPolicyNodeDef {
  id: string;
  branch: CivPolicyBranchId;
  /** 0 = Branch Opener, 1..3 = Tenets, 4 = Automatic Branch Finisher */
  tier: 0 | 1 | 2 | 3 | 4;
  name: BiText;
  desc: BiText;
  effect: CivPolicyEffect;
  value: number;
  prereqId?: string;
  isOpener?: boolean;
  isFinisher?: boolean;
}

export type CityFocusId = 'balanced' | 'growth' | 'gold' | 'science' | 'culture' | 'military';
export type CityProjectId = 'festival' | 'symposium' | 'muster';
export type DiplomaticAttitude = 'friendly' | 'guarded' | 'hostile' | 'vassal';

export type SpiritDoctrineId = 'vanguard' | 'bulwark' | 'tactician' | 'siege' | 'sovereign' | 'corsair';
export type BossTraitId = 'iron_tortoise' | 'rapid_barrage' | 'berserk_charge' | 'greek_fire_regen';
export type IdeologyId = 'freedom' | 'order' | 'autocracy';
export type CivOriginId = 'river_cradle' | 'steppe_horde' | 'star_academy' | 'maritime_league';

export interface SpiritDoctrineDef {
  id: SpiritDoctrineId;
  statKey: StatKey;
  vfxType: SkillVfxType;
  accent: string;
  badge: BiText;
  skillName: BiText;
  mechanicTag: BiText;
  mechanicDesc: BiText;
}

export interface BossTraitDef {
  id: BossTraitId;
  accent: string;
  name: BiText;
  desc: BiText;
  counterHint: BiText;
  counterDoctrines: readonly SpiritDoctrineId[];
}

export interface IdeologyDef {
  id: IdeologyId;
  unlockAge: number;
  accent: string;
  name: BiText;
  subtitle: BiText;
  pros: BiText;
  cons: BiText;
}

export interface CivOriginDef {
  id: CivOriginId;
  accent: string;
  name: BiText;
  subtitle: BiText;
  pros: BiText;
  cons: BiText;
}

export interface RivalDiplomacyState {
  attitude: DiplomaticAttitude;
  tradeActive: boolean;
  researchPact: boolean;
  tributeCooldownSec: number;
  /** Frontier border threat (0..100); hostile & unchecked Great Empires raid at 100 */
  threat?: number;
}

export type VictoryId = 'domination' | 'science' | 'culture' | 'grandeur';

export interface VictoryDef {
  id: VictoryId;
  name: BiText;
  subtitle: BiText;
  desc: BiText;
  accent: string;
}

export interface HappinessBreakdown {
  total: number;
  mood: 'jubilant' | 'content' | 'unhappy';
  sources: {
    base: number;
    wonders: number;
    cities: number;
    policies: number;
    council: number;
    festival: number;
    ideology: number;
    popPressure: number;
  };
  growthMul: number;
  econMul: number;
  combatMul: number;
  goldenPtsPerSec: number;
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
  es?: string;
}

export interface Stats6 {
  leadership: number;
  might: number;
  intellect: number;
  craft: number;
  commerce: number;
  vitality: number;
}

export type SkillVfxType =
  | 'meteor_barrage'
  | 'arrow_tempest'
  | 'dragon_slash'
  | 'aegis_sanctuary'
  | 'arcane_nova';

export interface ActiveSkillDef {
  id: string;
  name: BiText;
  desc: BiText;
  vfxType: 'cavalry_charge' | 'shield_wall' | 'solar_beam' | 'radium_wave' | SkillVfxType;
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

export interface CardAppearance {
  faceIdx: number;
  bodyIdx: number;
  headgear: string;
  harmonyIdx: number;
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
  /** Persisted modular HD-2D paper-doll look (faceIdx, bodyIdx, headgear, harmonyIdx) so a card keeps the exact same look everywhere & never collides */
  appearance?: CardAppearance;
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

export type TechIconKey =
  | 'wheat'
  | 'wall'
  | 'book'
  | 'ship'
  | 'sword'
  | 'dome'
  | 'gear'
  | 'cannon'
  | 'aqueduct'
  | 'lighthouse'
  | 'scroll'
  | 'spear'
  | 'irrigation'
  | 'archive'
  | 'fortress'
  | 'citadel'
  | 'phalanx'
  | 'cavalry'
  | 'archer'
  | 'compass'
  | 'coin'
  | 'crown'
  | 'star'
  | 'sparkle'
  | 'sci'
  | 'army';

export interface TechNodeDef {
  id: string;
  ageIndex: number;
  lane: TechLane;
  prereqId?: string;
  icon: TechIconKey;
  name: BiText;
  desc: BiText;
  mapUnlockLabel: BiText;
  sciCost: number;
  goldCost: number;
  bonusType: 'food' | 'gold' | 'science' | 'army' | 'pop_cap' | 'crisis';
  bonusValue: number;
  /** Optional secondary multiplicative or Sanctum hero-rate bonus */
  secondaryBonusType?: 'food' | 'gold' | 'science' | 'army' | 'pop_cap' | 'crisis' | 'sanctum_rate';
  secondaryBonusValue?: number;
  /** Civ VI Eureka condition hint — fulfilling it cuts Tech cost by 40%! */
  eurekaHint: BiText;
}

export type GreatEmpireStrongholdTheme = 'red' | 'obsidian' | 'bronze';

export interface GreatEmpireDef {
  id: string;
  name: BiText;
  archetype: BiText;
  formation: FormationId;
  generalId: string;
  generalName: BiText;
  generalTitle: BiText;
  skillName: BiText;
  skillDesc: BiText;
  vfxType: SkillVfxType;
  powerRatio: number;
  strongholdTheme: GreatEmpireStrongholdTheme;
  bonusPacks: number;
  /** Signature Boss battle mechanic requiring Spirit/Formation counterplay */
  bossTrait: BossTraitId;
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
  /** True for the iconic Great Empire Boss in Slot 3 */
  isGreatEmpire?: boolean;
  empireId?: string;
  strongholdTheme?: GreatEmpireStrongholdTheme;
  enemyGeneralId?: string;
  enemyGeneralName?: BiText;
  enemyGeneralTitle?: BiText;
  enemySkillName?: BiText;
  enemySkillDesc?: BiText;
  enemySkillVfx?: SkillVfxType;
  /** Signature Boss battle mechanic copied from GreatEmpireDef */
  bossTrait?: BossTraitId;
  /** Civ V Diplomacy state: Trade Caravans, Research Pacts, Tribute, Attitude */
  diplomacy?: RivalDiplomacyState;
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

export interface BattlePopupFx {
  id: number;
  text: string;
  x: number;
  y: number;
  color: string;
  age: number;
  maxAge: number;
  scale: number;
}

export interface LiveBattleState {
  rival: RivalPolisDef;
  formation: FormationId;
  /** Enemy's live active formation (starts as rival.formation; Commander shifts formation in Wave 2!) */
  enemyFormation: FormationId;
  counterState: 'advantage' | 'neutral' | 'disadvantage';
  counterPct?: number;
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
  /** Total Hero Ultimates cast this battle (repeatable 1–2× per fight!) */
  skillCastCount: number;
  /** Grace timer (2.5s) after 100% Rage before hands-free auto-cast triggers */
  autoCastTimer: number;
  skillCutinTimer: number;
  skillDamageDealt: number;
  skillHealDone: number;
  /** True when the latest Hero Ultimate interrupted Enemy Windup for 1.6× Crit + Stun */
  lastSkillWasPerfect: boolean;
  /** 1 = Vanguard Clash, 2 = Enemy Commander Surge (~55% HP) */
  wave: 1 | 2;
  /** Mid-battle formation switch cooldown (seconds, 4.0s) */
  formationSwitchCd: number;
  enemyShifted: boolean;
  /** Enemy 2.2s red telegraphed Special Strike windup countdown */
  enemyWindupTimer: number;
  enemyWindupMax: number;
  enemyWindupCount: number;
  /** Enemy stun timer inflicted by Perfect Counter */
  enemyStunTimer: number;
  /** Micro hit-stop freeze timer on Perfect Counter */
  hitStopTimer: number;
  /** Screen shake timer on heavy impacts */
  shakeTimer: number;
  /** Crimson flash timer when Enemy Special Strike lands */
  enemyStrikeFlashTimer: number;
  /** Golden counter flash / pixel slash timer */
  counterFlashTimer: number;
  /** Mid-battle tactical alert banner */
  bannerText: BiText | null;
  bannerTone: 'gold' | 'crimson' | 'cyan';
  bannerTimer: number;
  /** Floating pixel combat popups */
  popups: BattlePopupFx[];
  /** Mid-battle mastery counters for bonus loot & summary */
  tacticalCounters: number;
  perfectCounters: number;
  /** Internal accumulator for formation perks & floating damage ticks */
  perkTimer: number;
  activeSpiritCard: PersonCard | null;
  strategosCard: PersonCard | null;
  /** True when fighting a Great Empire led by a named Enemy General with auto-casting Ultimate */
  isGreatEmpire: boolean;
  /** Named Enemy General card (from HISTORICAL_FIGURES) for HD-2D pixel portrait & battlefield sprite */
  enemyGeneralCard: PersonCard | null;
  /** Enemy General auto-charging Ultimate Gauge (0 -> 100%, ~4.5s per cycle) */
  enemyUltGauge: number;
  /** Total times Enemy General unleashed their signature Ultimate Skill */
  enemyUltTriggerCount: number;
  /** Active Enemy General Cut-In + Signature Skill VFX timer (1.6s) */
  enemyUltFxTimer: number;
  /** Last damage burst dealt by Enemy General Ultimate */
  enemyUltDamageDealt: number;
  /** Resolved 5-element HD-2D VFX type for Ally SS Spirit Ultimate */
  allySkillVfxType: SkillVfxType;
  /** Resolved 5-element HD-2D VFX type for Enemy General Ultimate */
  enemySkillVfxType: SkillVfxType;
  /** Hit recoil flash timers for Allied & Enemy Generals */
  allyGeneralHitTimer: number;
  enemyGeneralHitTimer: number;
  /** Bond Synergy Combo partner (when Active SS Spirit shares an active Historical Bond!) */
  comboPartnerCard?: PersonCard | null;
  comboBondName?: BiText | null;
  comboBonusPct?: number;
  /** Spirit Doctrine & Boss Trait real-time tactical combat mechanics */
  allyDoctrine?: SpiritDoctrineId | null;
  bossTrait?: BossTraitId | null;
  allyShieldHp: number;
  allyShieldTimer: number;
  allyAuraTimer: number;
  enemySunderTimer: number;
  enemyBurnTimer: number;
  enemyBurnDps: number;
  enemySlowTimer: number;
  plunderStacks: number;
  bossFrenzyActive: boolean;
  bossBarrierHp: number;
  finished: boolean;
  won: boolean;
  lines: BiText[];
}

export interface VisualFxEvent {
  id: number;
  type:
    | 'tech_unlock'
    | 'era_up'
    | 'star_up'
    | 'ascend'
    | 'peak_reached'
    | 'crisis_win'
    | 'crisis_fail'
    | 'new_pull'
    | 'eureka'
    | 'golden_age'
    | 'wonder'
    | 'policy'
    | 'diplomacy'
    | 'victory';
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
  /** Civ V Culture resource used to adopt branching Social Policies */
  culture: number;
  soldiers: number;
  packsAvailable: number;
  /** Online playtime accumulator (seconds) toward the next free Humanity Pack */
  onlinePackChargeSec: number;
  /** Number of online-recharged packs currently banked ready to claim */
  onlinePacksReady: number;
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
  /** Player-chosen SS Eternal Spirit UID deployed to lead battles (null = auto strongest SS) */
  activeBattleSpiritUid?: string | null;
  council: Record<CouncilSeatId, string | null>;
  unlockedTechIds: string[];
  /** Civ VI Eureka-boosted tech IDs (-40% Science & Gold cost!) */
  eurekaTechIds: string[];
  /** Civ VI 3-Slot Government Policy Cards (Military / Economic / Science) */
  activePolicies: Record<PolicySlotType, string>;
  /** Civ V Branching Social Policy Trees (Tradition / Liberty / Honor / Rationalism) */
  unlockedCivPolicyIds: string[];
  /** Civ V Mutually Exclusive Late-Game Ideology (Freedom / Order / Autocracy) */
  ideologyId?: IdeologyId | null;
  /** Playable Civilization Origin selected at New Era / New Dynasty */
  civOrigin?: CivOriginId;
  /** Completed Dynasty Ascension loops (0 = first run; grants +15% Legacy & tougher rivals) */
  dynastyCount?: number;
  /** Civ VI Era Score & Civ V Happiness Golden Age Engine */
  eraScore: number;
  eraScoreTarget: number;
  goldenAgeProgress: number;
  goldenAgeTarget: number;
  goldenAgeSec: number;
  /** Civ V City Focus per settlement & Empire City Project cooldowns */
  cityFocus: Record<SettlementId, CityFocusId>;
  cityProjectCdSec: Record<CityProjectId, number>;
  happinessFestivalSec: number;
  /** Civ V 4 Victory Tracks + "Just One More Turn" Legacy Prestige */
  victoryClaimedIds: VictoryId[];
  victoryBannerId: VictoryId | null;
  greatEmpiresDefeated: number;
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
  /** UID of an SS Eternal Spirit who just completed mortal life & ascended (triggers First Spirit Guide modal once!) */
  newlyAscendedSpiritUid: string | null;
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
