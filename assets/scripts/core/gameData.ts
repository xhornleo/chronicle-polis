import { CONTINENTAL_EVENTS } from './eventsData';
import { HISTORICAL_FIGURES } from './historicalRoster';
import {
  AgeDef,
  BiText,
  CouncilSeatId,
  CrisisEventDef,
  FormationId,
  HeroicTemplate,
  HistoricalBondDef,
  MilestoneQuestDef,
  OccupationKey,
  PolicyCardDef,
  RegionKey,
  SettlementId,
  StatKey,
  TechNodeDef,
  TraitDef,
  WonderDef,
} from './types';

export const STAT_META: Record<StatKey, { label: BiText; short: BiText; color: string }> = {
  leadership: { label: { en: 'Leadership', zh: '统御' }, short: { en: 'LDR', zh: '统' }, color: '#d97706' },
  might: { label: { en: 'Might', zh: '武勇' }, short: { en: 'MGT', zh: '武' }, color: '#dc2626' },
  intellect: { label: { en: 'Intellect', zh: '智识' }, short: { en: 'INT', zh: '智' }, color: '#2563eb' },
  craft: { label: { en: 'Craft', zh: '创造' }, short: { en: 'CRF', zh: '创' }, color: '#7c3aed' },
  commerce: { label: { en: 'Commerce', zh: '商才' }, short: { en: 'COM', zh: '商' }, color: '#ca8a04' },
  vitality: { label: { en: 'Vitality', zh: '生命' }, short: { en: 'VIT', zh: '命' }, color: '#16a34a' },
};

export const SETTLEMENT_META: Record<SettlementId, { name: BiText; unlockAge: number; desc: BiText; adjacency: BiText }> = {
  capital: {
    name: { en: 'Riverheart Capital', zh: '河心王都' },
    unlockAge: 0,
    desc: { en: 'Heart of your growing civilization', zh: '文明发源与中央议会所在' },
    adjacency: { en: 'River Confluence: +20% Pop & Gold', zh: '河流交汇相邻加成：人口与税收 +20%' },
  },
  granary_town: {
    name: { en: 'Westvale Granary', zh: '西原粮镇' },
    unlockAge: 1,
    desc: { en: 'Fertile terraced plains feeding your empire', zh: '梯田麦浪与蒸汽工坊重镇' },
    adjacency: { en: 'Terraced Wheat: +25% Pop Growth', zh: '金色麦田相邻加成：人口增速 +25%' },
  },
  academy_hill: {
    name: { en: 'Lyceum Ridge', zh: '观星学城' },
    unlockAge: 2,
    desc: { en: 'Highland seat of scholars & optics', zh: '高地学园与皇家观星台所在' },
    adjacency: { en: 'Highland Peaks: +30% Science', zh: '高地山脉相邻加成：科研产出 +30%' },
  },
  fortress_north: {
    name: { en: 'Ironpass Bastion', zh: '北隘要塞' },
    unlockAge: 2,
    desc: { en: 'Northern mountain citadel & legion camp', zh: '镇守北境雪山隘口的雄关兵营' },
    adjacency: { en: 'Mountain Pass: +25% Army Power', zh: '雪山隘口相邻加成：常备军力 +25%' },
  },
  port_east: {
    name: { en: 'Sunbay Grand Port', zh: '东湾巨港' },
    unlockAge: 3,
    desc: { en: 'Coastal trade hub & oceanic armada', zh: '通商四海的灯塔良港与舰队母港' },
    adjacency: { en: 'Harbor Bay: +35% Trade Gold', zh: '深水海湾相邻加成：海贸金币 +35%' },
  },
  silk_market: {
    name: { en: 'Silk Crossroads', zh: '丝路商镇' },
    unlockAge: 1,
    desc: { en: 'Bustling caravan bazaar linking inland trade routes', zh: '驼队云集的内陆丝绸香料集散重镇' },
    adjacency: { en: 'Trade Crossroads: +28% Caravan Gold', zh: '商道交汇相邻加成：商队税收 +28%' },
  },
  artisan_foundry: {
    name: { en: 'Clockwork Foundry', zh: '百工锻城' },
    unlockAge: 2,
    desc: { en: 'Waterwheel forges & master clockwork workshops', zh: '水力锻锤与精密机械工坊汇集的匠人之城' },
    adjacency: { en: 'River Forge: +24% Science & Army', zh: '沿河工坊相邻加成：科研与军备 +24%' },
  },
  sanctuary_grove: {
    name: { en: 'Oracle Sanctuary', zh: '圣林神殿' },
    unlockAge: 1,
    desc: { en: 'Sacred highland grove of temples & blooming cherries', zh: '高地樱林与古典神殿环绕的文明精神圣地' },
    adjacency: { en: 'Sacred Grove: +26% Pop & Spirit', zh: '圣林灵脉相邻加成：人口与英灵护佑 +26%' },
  },
};

/** Civ VI-Inspired 3-Slot Government Policy Cards (Red Military / Yellow Economic / Blue Science) */
export const POLICY_CARDS: PolicyCardDef[] = [
  // Military (Red)
  { id: 'pol_conscription', slot: 'military', unlockAge: 0, name: { en: 'Citizen Levy', zh: '全民皆兵' }, desc: { en: 'Army Power +22%', zh: '全军战力 +22%' }, effect: 'army_pct', value: 0.22 },
  { id: 'pol_raid_spoils', slot: 'military', unlockAge: 1, name: { en: 'War Spoils', zh: '以战养战' }, desc: { en: 'Battle Loot Gold +45%', zh: '远征战利品金币 +45%' }, effect: 'war_loot_pct', value: 0.45 },
  { id: 'pol_tactics', slot: 'military', unlockAge: 2, name: { en: 'Grand Tactics', zh: '兵阵演武' }, desc: { en: 'Formation Counter Bonus Doubled (+36%)', zh: '战前阵型克制加成翻倍至 +36%' }, effect: 'counter_double', value: 1 },
  // Economic (Yellow)
  { id: 'pol_urban_tax', slot: 'economic', unlockAge: 0, name: { en: 'Market Charter', zh: '重商税法' }, desc: { en: 'Gold Output +28%', zh: '疆域金币产出 +28%' }, effect: 'gold_pct', value: 0.28 },
  { id: 'pol_post_roads', slot: 'economic', unlockAge: 0, name: { en: 'Imperial Roads', zh: '驿道富民' }, desc: { en: 'Map Bubble Rewards +55%', zh: '地图气泡收集收益 +55%' }, effect: 'bubble_pct', value: 0.55 },
  { id: 'pol_census', slot: 'economic', unlockAge: 1, name: { en: 'Grand Census', zh: '休养生息' }, desc: { en: 'Pop Cap & Growth +35%', zh: '人口上限与自然增速 +35%' }, effect: 'pop_pct', value: 0.35 },
  // Science & Culture (Blue)
  { id: 'pol_academy', slot: 'science', unlockAge: 0, name: { en: 'Natural Philosophy', zh: '百家争鸣' }, desc: { en: 'Science Output +28%', zh: '疆域科技产出 +28%' }, effect: 'sci_pct', value: 0.28 },
  { id: 'pol_eureka', slot: 'science', unlockAge: 1, name: { en: 'Eureka Guild', zh: '格物尤里卡' }, desc: { en: 'Eureka Discount Boosted to -50%', zh: '尤里卡科技减费强化至 -50%' }, effect: 'eureka_boost', value: 0.1 },
  { id: 'pol_pantheon', slot: 'science', unlockAge: 2, name: { en: 'Heroic Rites', zh: '英灵大祭' }, desc: { en: 'All SS Spirit Blessings +35%', zh: '全部 SS 英灵全局护佑倍率 +35%' }, effect: 'spirit_pct', value: 0.35 },
];

/** Civ VI-Inspired Iconic World Wonders (1 buildable Wonder per Continental City!) */
export const WONDERS: WonderDef[] = [
  { id: 'wonder_colosseum', settlement: 'capital', unlockAge: 0, name: { en: 'Grand Amphitheater', zh: '王都大斗兽场' }, desc: { en: 'Pop Growth +35% & Era Score +8', zh: '人口增速 +35%，时代辉煌度 +8' }, goldCost: 650, sciCost: 220, effectType: 'pop_pct', value: 0.35 },
  { id: 'wonder_pyramids', settlement: 'granary_town', unlockAge: 1, name: { en: 'Great Pyramids', zh: '西原大金字塔' }, desc: { en: 'Gold & Pop Output +35%', zh: '全境金币与人口 +35%' }, goldCost: 2200, sciCost: 900, effectType: 'gold_pct', value: 0.35 },
  { id: 'wonder_library', settlement: 'academy_hill', unlockAge: 2, name: { en: 'Great Library', zh: '亚历山大图书馆' }, desc: { en: 'Science Output +50%', zh: '全境科技产出 +50%' }, goldCost: 7500, sciCost: 3400, effectType: 'sci_pct', value: 0.5 },
  { id: 'wonder_greatwall', settlement: 'fortress_north', unlockAge: 2, name: { en: 'Ironpass Great Wall', zh: '北境万里长城' }, desc: { en: 'Army Power +45%', zh: '全军战力 +45%' }, goldCost: 8200, sciCost: 3200, effectType: 'army_pct', value: 0.45 },
  { id: 'wonder_colossus', settlement: 'port_east', unlockAge: 3, name: { en: 'Colossus of Sunbay', zh: '东湾太阳神巨像' }, desc: { en: 'Trade Gold +60%', zh: '海贸金币产出 +60%' }, goldCost: 24000, sciCost: 11000, effectType: 'gold_pct', value: 0.6 },
  { id: 'wonder_bazaar', settlement: 'silk_market', unlockAge: 1, name: { en: 'Grand Silk Caravanserai', zh: '丝路大商馆' }, desc: { en: 'Gold Output +42%', zh: '全境金币产出 +42%' }, goldCost: 2600, sciCost: 950, effectType: 'gold_pct', value: 0.42 },
  { id: 'wonder_foundry', settlement: 'artisan_foundry', unlockAge: 2, name: { en: 'Clockwork Colossus Tower', zh: '巨匠机械钟塔' }, desc: { en: 'Army Power +48%', zh: '全军战力与军备 +48%' }, goldCost: 8400, sciCost: 3600, effectType: 'army_pct', value: 0.48 },
  { id: 'wonder_oracle', settlement: 'sanctuary_grove', unlockAge: 1, name: { en: 'Temple of the Oracle', zh: '德尔斐圣林神殿' }, desc: { en: 'Science & Pop +40%', zh: '全境科研与人口 +40%' }, goldCost: 2400, sciCost: 1100, effectType: 'sci_pct', value: 0.4 },
];

/** 10 Iconic Historical Synergy Bonds (collecting real historical sets permanently powers up your entire Realm!) */
export const HISTORICAL_BONDS: HistoricalBondDef[] = [
  { id: 'bond_med_war', name: { en: 'Titans of the Med', zh: '地中海三雄' }, desc: { en: 'Army Power +28%', zh: '全军战力永久 +28%' }, memberIds: ['caesar', 'hannibal', 'leonidas'], effectType: 'army_pct', value: 0.28 },
  { id: 'bond_athens', name: { en: 'School of Athens', zh: '雅典三圣哲' }, desc: { en: 'Science Output +35%', zh: '科技产出永久 +35%' }, memberIds: ['socrates', 'plato', 'aristotle'], effectType: 'sci_pct', value: 0.35 },
  { id: 'bond_three_kingdoms', name: { en: 'Three Kingdoms', zh: '三国风云录' }, desc: { en: 'Army Power +30%', zh: '全军战力永久 +30%' }, memberIds: ['zhugeliang', 'caocao', 'guanyu'], effectType: 'army_pct', value: 0.3 },
  { id: 'bond_tang_poets', name: { en: 'Golden Tang Verse', zh: '盛唐诗仙诗圣' }, desc: { en: 'Pop Growth +35%', zh: '人口上限与增速 +35%' }, memberIds: ['libai', 'dufu', 'taizong'], effectType: 'pop_pct', value: 0.35 },
  { id: 'bond_physics', name: { en: 'Pillars of Physics', zh: '物理学三大巨头' }, desc: { en: 'Science Output +42%', zh: '科技产出永久 +42%' }, memberIds: ['newton', 'einstein', 'curie'], effectType: 'sci_pct', value: 0.42 },
  { id: 'bond_renaissance', name: { en: 'Renaissance Trio', zh: '文艺复兴三杰' }, desc: { en: 'Gold & Growth +35%', zh: '金币与建设效率 +35%' }, memberIds: ['davinci', 'michelangelo', 'raphael'], effectType: 'gold_pct', value: 0.35 },
  { id: 'bond_voyagers', name: { en: 'Age of Discovery', zh: '大航海先驱' }, desc: { en: 'Trade Gold +38%', zh: '海陆商贸金币 +38%' }, memberIds: ['zhenghe', 'magellan', 'vascodagama'], effectType: 'gold_pct', value: 0.38 },
  { id: 'bond_healers', name: { en: 'Oath of Healers', zh: '杏林救世宗师' }, desc: { en: 'Pop Growth +32%', zh: '人口上限与增速 +32%' }, memberIds: ['hippocrates', 'huatuo', 'lishizhen'], effectType: 'pop_pct', value: 0.32 },
  { id: 'bond_music', name: { en: 'Symphony Masters', zh: '交响乐三圣' }, desc: { en: 'Pop & Morale +30%', zh: '人口与民心产出 +30%' }, memberIds: ['bach', 'mozart', 'beethoven'], effectType: 'pop_pct', value: 0.3 },
  { id: 'bond_emperors', name: { en: 'Imperial Founders', zh: '千古一统霸主' }, desc: { en: 'Army & Tax +32%', zh: '全军战力永久 +32%' }, memberIds: ['qinshihuang', 'augustus', 'cyrus'], effectType: 'army_pct', value: 0.32 },
];

/** Chained 15-Second Dopamine Milestone Quests (always gives the player an immediate gratifying next goal!) */
export const MILESTONE_QUESTS: MilestoneQuestDef[] = [
  { id: 'q_pack_1', title: { en: 'Tear open 1 Humanity Pack', zh: '撕开第 1 包全人类卡包' }, rewardPacks: 2, rewardGold: 180, checkType: 'packs', target: 1 },
  { id: 'q_train_1', title: { en: 'Train any Official 1 time', zh: '给任意朝堂名臣「历练升级」1 次' }, rewardPacks: 2, rewardGold: 240, checkType: 'train', target: 1 },
  { id: 'q_city_1', title: { en: 'Upgrade Riverheart Capital to Lv.2', zh: '点击河心王都，扩建升至 Lv.2' }, rewardPacks: 2, rewardGold: 320, checkType: 'city_up', target: 2 },
  { id: 'q_battle_1', title: { en: 'Win 1 Frontier Campaign', zh: '前往征战，击败 1 处周边敌邦' }, rewardPacks: 3, rewardGold: 450, checkType: 'battle', target: 1 },
  { id: 'q_tech_1', title: { en: 'Research your first Tech', zh: '在科技树点亮第 1 项文明科技' }, rewardPacks: 2, rewardGold: 480, checkType: 'tech', target: 1 },
  { id: 'q_pack_5', title: { en: 'Open 5 Humanity Packs total', zh: '累计撕开 5 包卡，提升抽卡坛等级' }, rewardPacks: 3, rewardGold: 650, checkType: 'packs', target: 5 },
  { id: 'q_train_5', title: { en: 'Train Officials 5 times', zh: '累计历练培养名臣 5 次' }, rewardPacks: 3, rewardGold: 900, checkType: 'train', target: 5 },
  { id: 'q_tech_3', title: { en: 'Unlock 3 Age-I Technologies', zh: '点亮 3 项科技，准备迈入青铜邦联' }, rewardPacks: 4, rewardGold: 1400, checkType: 'tech', target: 3 },
  { id: 'q_battle_3', title: { en: 'Conquer 3 Rival Strongholds', zh: '累计征服 3 处大陆敌邦' }, rewardPacks: 4, rewardGold: 2200, checkType: 'battle', target: 3 },
  { id: 'q_wonder_1', title: { en: 'Build your first World Wonder', zh: '在任意重镇建成第 1 座世界奇观' }, rewardPacks: 5, rewardGold: 3500, checkType: 'wonder', target: 1 },
  { id: 'q_era_2', title: { en: 'Ascend to Bronze League', zh: '文明跃迁进入【青铜邦联】' }, rewardPacks: 5, rewardGold: 4500, checkType: 'era', target: 1 },
  { id: 'q_codex_10', title: { en: 'Collect 10 Historical Figures', zh: '历史名臣图鉴点亮 10 位人物' }, rewardPacks: 5, rewardGold: 6000, checkType: 'codex', target: 10 },
  { id: 'q_era_3', title: { en: 'Ascend to Classical Kingdom', zh: '文明跃迁进入【古典王国】' }, rewardPacks: 6, rewardGold: 12000, checkType: 'era', target: 2 },
  { id: 'q_codex_25', title: { en: 'Collect 25 Historical Figures', zh: '历史名臣图鉴点亮 25 位人物' }, rewardPacks: 8, rewardGold: 25000, checkType: 'codex', target: 25 },
];

export const COUNCIL_SEATS: { id: CouncilSeatId; settlement: SettlementId; name: BiText; stat: StatKey; role: BiText }[] = [
  { id: 'archon', settlement: 'capital', name: { en: 'Archon', zh: '执政官' }, stat: 'leadership', role: { en: 'Realm Pop & Tax', zh: '疆域人口与税收' } },
  { id: 'general', settlement: 'fortress_north', name: { en: 'Strategos', zh: '大将军' }, stat: 'might', role: { en: 'Army & Campaigns', zh: '率军出征' } },
  { id: 'scholar', settlement: 'academy_hill', name: { en: 'Chief Scholar', zh: '首席学者' }, stat: 'intellect', role: { en: 'Tech Speed', zh: '科技研发' } },
  { id: 'engineer', settlement: 'capital', name: { en: 'Master Builder', zh: '总工程师' }, stat: 'craft', role: { en: 'Roads & Ramparts', zh: '驰道与城防' } },
  { id: 'treasurer', settlement: 'port_east', name: { en: 'Harbor Master', zh: '财政官' }, stat: 'commerce', role: { en: 'Trade Routes', zh: '海陆商贸' } },
  { id: 'healer', settlement: 'granary_town', name: { en: 'High Healer', zh: '首席医官' }, stat: 'vitality', role: { en: 'Plague & Growth', zh: '民生抗疫' } },
];

export const FORMATIONS: { id: FormationId; name: BiText; beats: FormationId; desc: BiText }[] = [
  { id: 'phalanx', name: { en: 'Shield Wall', zh: '重盾方阵' }, beats: 'cavalry', desc: { en: 'Counters Cavalry', zh: '克制铁骑' } },
  { id: 'cavalry', name: { en: 'Cavalry Charge', zh: '铁骑冲锋' }, beats: 'volley', desc: { en: 'Counters Volley', zh: '克制齐射' } },
  { id: 'volley', name: { en: 'Ranged Volley', zh: '弓炮齐射' }, beats: 'phalanx', desc: { en: 'Counters Shield', zh: '克制盾阵' } },
];

export const AGES: AgeDef[] = [
  {
    index: 0,
    id: 'stone',
    name: { en: 'River Tribe', zh: '河谷部落' },
    subtitle: { en: 'Age I · 1 Settlement', zh: '第一纪元 · 1 座河谷聚落' },
    reqPop: 0,
    reqTechCount: 0,
    popMultiplier: 1,
    territoryRadius: 2.7,
    settlementCount: 1,
    gridLabel: '1 City',
  },
  {
    index: 1,
    id: 'bronze',
    name: { en: 'Bronze League', zh: '青铜邦联' },
    subtitle: { en: 'Age II · 4 Towns Linked', zh: '第二纪元 · 四镇驰道相连' },
    reqPop: 2800,
    reqTechCount: 3,
    popMultiplier: 2.2,
    territoryRadius: 4.1,
    settlementCount: 4,
    gridLabel: '4 Cities',
  },
  {
    index: 2,
    id: 'classical',
    name: { en: 'Classical Kingdom', zh: '古典王国' },
    subtitle: { en: 'Age III · 7 Cities Flourish', zh: '第三纪元 · 七城星罗棋布' },
    reqPop: 16000,
    reqTechCount: 6,
    popMultiplier: 5.0,
    territoryRadius: 5.5,
    settlementCount: 7,
    gridLabel: '7 Cities',
  },
  {
    index: 3,
    id: 'imperial',
    name: { en: 'Continental Empire', zh: '大陆帝国' },
    subtitle: { en: 'Age IV · 8 Cities & Grand Port', zh: '第四纪元 · 八城雄踞大陆' },
    reqPop: 85000,
    reqTechCount: 10,
    popMultiplier: 12.0,
    territoryRadius: 6.9,
    settlementCount: 8,
    gridLabel: '8 Cities',
  },
  {
    index: 4,
    id: 'enlightenment',
    name: { en: 'Enlightenment Realm', zh: '启蒙霸权' },
    subtitle: { en: 'Age V · Grand 8-City Empire', zh: '第五纪元 · 八城启蒙帝国' },
    reqPop: 380000,
    reqTechCount: 13,
    popMultiplier: 28.0,
    territoryRadius: 8.6,
    settlementCount: 8,
    gridLabel: '8-City Empire',
  },
];

export const TECH_NODES: TechNodeDef[] = [
  { id: 'hearth_farming', ageIndex: 0, lane: 'civic', icon: 'wheat', name: { en: 'Valley Granary', zh: '河谷粮窖' }, desc: { en: 'Pop Cap +45%', zh: '人口上限 +45%' }, mapUnlockLabel: { en: 'Builds Capital Silos', zh: '王都周边建起粮窖' }, sciCost: 85, goldCost: 140, bonusType: 'pop_cap', bonusValue: 0.45, eurekaHint: { en: 'Eureka: Open 1 Pack (-40%)', zh: '尤里卡：抽开 1 包卡减费 40%' } },
  { id: 'stone_circle', ageIndex: 0, lane: 'science', icon: 'book', name: { en: 'Star Megaliths', zh: '巨石观象' }, desc: { en: 'Science +40%', zh: '科技产出 +40%' }, mapUnlockLabel: { en: 'Raises Ridge Megaliths', zh: '高地竖立观星巨石' }, sciCost: 130, goldCost: 220, bonusType: 'science', bonusValue: 0.4, eurekaHint: { en: 'Eureka: Seat 3 Officials (-40%)', zh: '尤里卡：委任 3 位官员减费 40%' } },
  { id: 'flint_spears', ageIndex: 0, lane: 'military', icon: 'sword', name: { en: 'Flint Spears', zh: '燧石长矛' }, desc: { en: 'Army Power +30%', zh: '军力 +30%' }, mapUnlockLabel: { en: 'Builds Frontier Outpost', zh: '北境设立木营哨所' }, sciCost: 180, goldCost: 300, bonusType: 'army', bonusValue: 0.3, eurekaHint: { en: 'Eureka: Win 1 Battle (-40%)', zh: '尤里卡：赢得 1 场征战减费 40%' } },

  { id: 'irrigation', ageIndex: 1, lane: 'civic', prereqId: 'hearth_farming', icon: 'wheat', name: { en: 'Plains Irrigation', zh: '平原灌溉' }, desc: { en: 'Pop Cap +60%', zh: '人口上限 +60%' }, mapUnlockLabel: { en: 'Founds Westvale Granary Town', zh: '西原建立粮镇与风车' }, sciCost: 520, goldCost: 850, bonusType: 'pop_cap', bonusValue: 0.6, eurekaHint: { en: 'Eureka: Reach 1,200 Pop (-40%)', zh: '尤里卡：人口达 1,200 减费 40%' } },
  { id: 'clay_script', ageIndex: 1, lane: 'science', prereqId: 'stone_circle', icon: 'book', name: { en: 'Clay Archives', zh: '泥板书院' }, desc: { en: 'Science +55%', zh: '科技产出 +55%' }, mapUnlockLabel: { en: 'Builds Highway & Archives', zh: '修通驰道与泥板书院' }, sciCost: 820, goldCost: 1350, bonusType: 'science', bonusValue: 0.55, eurekaHint: { en: 'Eureka: Open 3 Packs (-40%)', zh: '尤里卡：累计开 3 包卡减费 40%' } },
  { id: 'bronze_wall', ageIndex: 1, lane: 'military', prereqId: 'flint_spears', icon: 'wall', name: { en: 'Bronze Palisade', zh: '青铜关隘' }, desc: { en: 'Army Power +38%', zh: '军力 +38%' }, mapUnlockLabel: { en: 'Fortifies Capital Walls', zh: '王都筑起青铜木墙' }, sciCost: 1200, goldCost: 1950, bonusType: 'army', bonusValue: 0.38, eurekaHint: { en: 'Eureka: Conquer 2 Rivals (-40%)', zh: '尤里卡：征服 2 个敌邦减费 40%' } },

  { id: 'aqueduct', ageIndex: 2, lane: 'civic', prereqId: 'irrigation', icon: 'aqueduct', name: { en: 'Stone Aqueduct', zh: '石砌引水渠' }, desc: { en: 'Pop Cap +85%', zh: '人口上限 +85%' }, mapUnlockLabel: { en: 'Links Cities with Aqueduct', zh: '跨河架起引水渠连城' }, sciCost: 3400, goldCost: 5600, bonusType: 'pop_cap', bonusValue: 0.85, eurekaHint: { en: 'Eureka: Build 1 Wonder (-40%)', zh: '尤里卡：建成 1 座奇观减费 40%' } },
  { id: 'lighthouse', ageIndex: 2, lane: 'science', prereqId: 'clay_script', icon: 'lighthouse', name: { en: 'Lyceum & Optics', zh: '学城与光学' }, desc: { en: 'Gold +60% & Sci +35%', zh: '金币 +60%，科技 +35%' }, mapUnlockLabel: { en: 'Founds Lyceum Ridge City', zh: '落成观星学城与灯塔' }, sciCost: 5200, goldCost: 8400, bonusType: 'gold', bonusValue: 0.6, eurekaHint: { en: 'Eureka: Seat 5 Officials (-40%)', zh: '尤里卡：委任 5 位官员减费 40%' } },
  { id: 'marble_ramparts', ageIndex: 2, lane: 'military', prereqId: 'bronze_wall', icon: 'wall', name: { en: 'Ironpass Fortress', zh: '北隘石关' }, desc: { en: 'Army Power +55%', zh: '军力 +55%' }, mapUnlockLabel: { en: 'Founds Northern Mountain Fort', zh: '北山筑起铁关要塞城' }, sciCost: 7800, goldCost: 12500, bonusType: 'army', bonusValue: 0.55, eurekaHint: { en: 'Eureka: Conquer 4 Rivals (-40%)', zh: '尤里卡：征服 4 个敌邦减费 40%' } },

  { id: 'guild_harbor', ageIndex: 3, lane: 'civic', prereqId: 'aqueduct', icon: 'ship', name: { en: 'Sunbay Grand Port', zh: '东湾巨港' }, desc: { en: 'Gold Output +80%', zh: '金币产出 +80%' }, mapUnlockLabel: { en: 'Founds Eastern Coastal Port', zh: '东海湾开辟巨港商都' }, sciCost: 22000, goldCost: 36000, bonusType: 'gold', bonusValue: 0.8, eurekaHint: { en: 'Eureka: Reach 15K Pop (-40%)', zh: '尤里卡：人口破 1.5 万减费 40%' } },
  { id: 'observatory', ageIndex: 3, lane: 'science', prereqId: 'lighthouse', icon: 'dome', name: { en: 'Royal Observatory', zh: '皇家观星台' }, desc: { en: 'Science +95%', zh: '科技产出 +95%' }, mapUnlockLabel: { en: 'Crowns Academy Hill Dome', zh: '学城落成蓝顶观星台' }, sciCost: 36000, goldCost: 58000, bonusType: 'science', bonusValue: 0.95, eurekaHint: { en: 'Eureka: 2+ SS Spirits (-40%)', zh: '尤里卡：拥有 2 位 SS 英灵减费 40%' } },
  { id: 'bastion_keep', ageIndex: 3, lane: 'military', prereqId: 'marble_ramparts', icon: 'sword', name: { en: 'Imperial Citadel', zh: '帝国雄城' }, desc: { en: 'Army Power +75%', zh: '军力 +75%' }, mapUnlockLabel: { en: 'Upgrades Capital to 4-Tower Keep', zh: '王都升级为四塔堡垒' }, sciCost: 56000, goldCost: 90000, bonusType: 'army', bonusValue: 0.75, eurekaHint: { en: 'Eureka: Conquer 6 Rivals (-40%)', zh: '尤里卡：征服 6 个敌邦减费 40%' } },

  { id: 'steam_foundry', ageIndex: 4, lane: 'civic', prereqId: 'guild_harbor', icon: 'gear', name: { en: 'Steam Manufactory', zh: '蒸汽工坊' }, desc: { en: 'Pop Cap +120%', zh: '人口上限 +120%' }, mapUnlockLabel: { en: 'Industrializes Westvale Town', zh: '西原粮镇升级蒸汽工坊' }, sciCost: 140000, goldCost: 220000, bonusType: 'pop_cap', bonusValue: 1.2, eurekaHint: { en: 'Eureka: Build 3 Wonders (-40%)', zh: '尤里卡：建成 3 座奇观减费 40%' } },
  { id: 'printing_press', ageIndex: 4, lane: 'science', prereqId: 'observatory', icon: 'book', name: { en: 'Enlightenment Press', zh: '启蒙印刷术' }, desc: { en: 'Science +140%', zh: '科技产出 +140%' }, mapUnlockLabel: { en: 'Crowns Capital Golden Dome', zh: '王都加冕启蒙黄金穹顶' }, sciCost: 240000, goldCost: 380000, bonusType: 'science', bonusValue: 1.4, eurekaHint: { en: 'Eureka: Enter Golden Age (-40%)', zh: '尤里卡：开启黄金时代减费 40%' } },
  { id: 'cannon_armada', ageIndex: 4, lane: 'military', prereqId: 'bastion_keep', icon: 'cannon', name: { en: 'Imperial Armada', zh: '远洋火炮舰队' }, desc: { en: 'Army Power +110%', zh: '军力 +110%' }, mapUnlockLabel: { en: 'Deploys Galleons at Sunbay', zh: '东湾巨港列装三桅战舰' }, sciCost: 400000, goldCost: 650000, bonusType: 'army', bonusValue: 1.1, eurekaHint: { en: 'Eureka: Conquer 9 Rivals (-40%)', zh: '尤里卡：征服 9 个敌邦减费 40%' } },
];

/**
 * Full 220-Figure Global Real Historical Roster (SS Eternal Legends + S Historical Masters).
 * Every single entry carries verified real birth-death years, real lifespan, peak fame window, bio & milestone.
 */
export const HEROIC_SPIRITS: HeroicTemplate[] = HISTORICAL_FIGURES;

export const REGION_NAMES: Record<RegionKey, { label: BiText; male: BiText[]; female: BiText[]; places: BiText[] }> = {
  mediterranean: {
    label: { en: 'Aegean', zh: '爱琴海' },
    male: [{ en: 'Nikias', zh: '尼基亚斯' }, { en: 'Marcus', zh: '马库斯' }, { en: 'Lukas', zh: '卢卡斯' }, { en: 'Cassius', zh: '卡西乌斯' }, { en: 'Damon', zh: '达蒙' }, { en: 'Titus', zh: '提图斯' }],
    female: [{ en: 'Helena', zh: '海伦娜' }, { en: 'Livia', zh: '利维娅' }, { en: 'Chloe', zh: '克洛伊' }, { en: 'Aurelia', zh: '奥蕾莉亚' }, { en: 'Daphne', zh: '达芙妮' }, { en: 'Sophia', zh: '索菲娅' }],
    places: [{ en: 'Corinth', zh: '科林斯' }, { en: 'Rhodes', zh: '罗德岛' }, { en: 'Ostia', zh: '奥斯蒂亚' }, { en: 'Delos', zh: '提洛岛' }, { en: 'Smyrna', zh: '士麦那' }],
  },
  near_east: {
    label: { en: 'Levant', zh: '两河近东' },
    male: [{ en: 'Tariq', zh: '塔里克' }, { en: 'Cyrus', zh: '居鲁士' }, { en: 'Darius', zh: '大流士' }, { en: 'Amos', zh: '阿摩司' }, { en: 'Sargon', zh: '萨尔贡' }, { en: 'Samir', zh: '萨米尔' }],
    female: [{ en: 'Miriam', zh: '米丽娅姆' }, { en: 'Nadia', zh: '娜迪亚' }, { en: 'Esther', zh: '以斯帖' }, { en: 'Layla', zh: '莱拉' }, { en: 'Zara', zh: '扎拉' }, { en: 'Farah', zh: '法拉' }],
    places: [{ en: 'Tyre', zh: '推罗' }, { en: 'Babylon', zh: '巴比伦' }, { en: 'Memphis', zh: '孟菲斯' }, { en: 'Petra', zh: '佩特拉' }, { en: 'Palmyra', zh: '巴尔米拉' }],
  },
  east_asia: {
    label: { en: 'East Asia', zh: '东亚' },
    male: [{ en: 'Chen Wu', zh: '陈武' }, { en: 'Lin Bo', zh: '林伯' }, { en: 'Renjiro', zh: '仁次郎' }, { en: 'Su Ming', zh: '苏明' }, { en: 'Zhou An', zh: '周安' }, { en: 'Gu Yan', zh: '顾炎' }],
    female: [{ en: 'Mei Lin', zh: '梅林' }, { en: 'Yuki', zh: '由纪' }, { en: 'Qing He', zh: '清禾' }, { en: 'Hana', zh: '花织' }, { en: 'Su Lan', zh: '苏兰' }, { en: 'Wen Xin', zh: '文心' }],
    places: [{ en: 'Luoyang', zh: '洛阳' }, { en: 'Quanzhou', zh: '泉州' }, { en: 'Nara', zh: '奈良' }, { en: 'Suzhou', zh: '苏州' }, { en: 'Chang’an', zh: '长安' }],
  },
  indus: {
    label: { en: 'Indus', zh: '印度河' },
    male: [{ en: 'Arjun', zh: '阿周那' }, { en: 'Vikram', zh: '维克拉姆' }, { en: 'Rohan', zh: '罗汉' }, { en: 'Dev', zh: '德夫' }, { en: 'Kavi', zh: '卡维' }],
    female: [{ en: 'Priya', zh: '普丽娅' }, { en: 'Ananya', zh: '阿娜妮娅' }, { en: 'Mira', zh: '米拉' }, { en: 'Tara', zh: '塔拉' }, { en: 'Sita', zh: '悉多' }],
    places: [{ en: 'Harappa', zh: '哈拉帕' }, { en: 'Varanasi', zh: '瓦拉纳西' }, { en: 'Taxila', zh: '呾叉始罗' }, { en: 'Calicut', zh: '卡利卡特' }],
  },
  mesoamerica: {
    label: { en: 'Mesoamerica', zh: '中美洲' },
    male: [{ en: 'Itzel', zh: '伊策尔' }, { en: 'Tlaloc', zh: '特拉洛克' }, { en: 'Mateo', zh: '马特奥' }, { en: 'Kaan', zh: '卡安' }, { en: 'Balam', zh: '巴拉姆' }],
    female: [{ en: 'Citlali', zh: '西特拉莉' }, { en: 'Xochitl', zh: '索奇特尔' }, { en: 'Nayeli', zh: '纳耶莉' }, { en: 'Ixchel', zh: '伊希切尔' }],
    places: [{ en: 'Tikal', zh: '蒂卡尔' }, { en: 'Oaxaca', zh: '瓦哈卡' }, { en: 'Cusco', zh: '库斯科' }, { en: 'Palenque', zh: '帕伦克' }],
  },
  sub_saharan: {
    label: { en: 'Sahel & Kush', zh: '萨赫勒' },
    male: [{ en: 'Kwame', zh: '夸梅' }, { en: 'Mansa', zh: '曼萨' }, { en: 'Kofi', zh: '科菲' }, { en: 'Sundi', zh: '松迪' }, { en: 'Idris', zh: '伊德里斯' }],
    female: [{ en: 'Amina', zh: '阿米娜' }, { en: 'Zuri', zh: '祖丽' }, { en: 'Nia', zh: '妮娅' }, { en: 'Sadia', zh: '萨迪亚' }],
    places: [{ en: 'Timbuktu', zh: '廷巴克图' }, { en: 'Meroe', zh: '麦罗埃' }, { en: 'Aksum', zh: '阿克苏姆' }, { en: 'Gao', zh: '加奥' }],
  },
};

export const OCCUPATION_LABELS: Record<OccupationKey, BiText> = {
  farmer: { en: 'Grain Farmer', zh: '农夫' },
  smith: { en: 'Bronze Smith', zh: '铁匠' },
  sailor: { en: 'River Sailor', zh: '水手' },
  scholar: { en: 'Scribe', zh: '抄写员' },
  hoplite: { en: 'Border Guard', zh: '边防兵' },
  healer: { en: 'Herbalist', zh: '草药师' },
  merchant: { en: 'Caravan Trader', zh: '行商' },
  architect: { en: 'Stone Mason', zh: '石匠' },
  monarch: { en: 'Elder Chief', zh: '长老' },
};

/** 32 Rich Micro-History Stories for C / B / A Randomized Humans */
export const GRAFTED_DEEDS: BiText[] = [
  { en: 'Dug a deep limestone well during a three-year drought, saving two hundred valley neighbors.', zh: '大旱三年时带头凿穿石灰岩挖出深井，救活河谷两百乡邻。' },
  { en: 'Ran eighty miles over two nights to warn lowland towns before mountain raiders struck.', zh: '两夜徒步奔走百里向河谷城镇报信，让全境提前避开劫掠。' },
  { en: 'Tended hillside olive groves for ninety tranquil years and outlived four monarchs.', zh: '在坡地静静照料橄榄林九十载，熬过四代君王仍身板硬朗。' },
  { en: 'Mapped hidden river shoals from memory on the back of a tavern slate for passing barges.', zh: '在码头酒馆石板背面凭记忆画出全河暗礁水路图，造福往来船夫。' },
  { en: 'Braced the cracked northern gate timbers overnight before a dawn siege began.', zh: '在黎明攻城前连夜打楔加固开裂的北关城门横梁，撑住第一波撞城锤。' },
  { en: 'Taught forty market orphans to count silver weights and read caravan ledgers for free.', zh: '在集市角落免费教四十名孤儿认秤记账，带出一整代精明账房。' },
  { en: 'Brewed bitter willow-bark tea that broke a winter fever outbreak across three wards.', zh: '熬制柳皮苦茶分发三坊百姓，硬生生压住了席卷冬夜的热病。' },
  { en: 'Carved interlocking stone bridge arches that stood untouched through three earthquakes.', zh: '不用灰浆只靠榫卯凿出石拱桥，历经三次强震仍稳如磐石。' },
  { en: 'Guided salt caravans across arid highlands for twenty years without losing a single mule.', zh: '横穿旱原贩运食盐二十年，商队从未折损一人一骡。' },
  { en: 'Kept a forty-year rain diary on clay tablets that helped farmers predict river floods.', zh: '在泥板上坚持记录四十年阴晴水文，帮全城农夫摸清河水涨落规律。' },
  { en: 'Tempered plowshares and spearheads in the same midnight forge during harvest wars.', zh: '农忙铸犁、战时打矛，一只深夜不熄的风箱养活了半条铁匠街。' },
  { en: 'Spotted a faint lantern signal through sea fog and steered three grain ships safely to harbor.', zh: '浓雾夜里凭微弱灯火辨明航标，引着三艘运粮船避开礁石安全进港。' },
  { en: 'Grafted wild pear branches onto frost-hardy roots, doubling orchard yields in cold years.', zh: '把野梨枝嫁接到耐寒砧木上，让高地果园在冷春照样丰收。' },
  { en: 'Hid three chests of town tax rolls in a dry cistern so corrupt collectors could not falsify debts.', zh: '把三箱原始税册藏进枯井，粉碎了贪吏趁乱篡改田赋账簿的企图。' },
  { en: 'Organized bucket brigades from the canal and halted a bakery fire before it reached the granary.', zh: '火起瞬间组织长街水桶接力，在烈焰烧到官仓前十步硬生生截断火势。' },
  { en: 'Built a pedal-driven waterwheel from salvaged wagon spokes that watered twelve terraced plots.', zh: '拆旧马车轮辐拼出脚踏水车，让十二亩高坡梯田头一回喝上河水。' },
  { en: 'Sang rowing chants so steady that exhausted oarsmen outpaced pirate galleys to safety.', zh: '在海盗追击的夜里唱起沉稳号子，带着精疲力竭的桨手划出险境。' },
  { en: 'Repaired shattered temple mosaics with colored river pebbles when marble funds ran dry.', zh: '在城邦缺钱修缮神庙时，捡来五色鹅卵石补全了崩落的地面镶嵌画。' },
  { en: 'Traded wool coats for rare medicinal roots from steppe nomads at the height of a border truce.', zh: '趁边境短暂停火用羊毛大衣换回草原奇药，填满了城中半座药库。' },
  { en: 'Raised homing pigeons on a rooftop coop that delivered harvest prices three days faster than riders.', zh: '在屋顶驯养信鸽，把邻邦粮价行情比快马提前三天送回商行。' },
  { en: 'Carved wooden prosthetic hands for two veterans so they could return to carpentry.', zh: '为两位断臂老兵雕出带卡扣的木手，让他们重新拿起了木工刨子。' },
  { en: 'Tracked down a rusted underground pipe leak by listening with an inverted clay bowl at dawn.', zh: '拂晓时把陶碗扣在地上听声辩位，一口气找出城中渗漏三年的暗渠裂口。' },
  { en: 'Compiled three hundred folk recipes for salted fish and dried plums to keep garrisons fed in winter.', zh: '整理三百种腌鱼脯果干古法，让北境冬防哨所头一回吃上不坏的军粮。' },
  { en: 'Refused a noble bribe and ruled that the river ferry must stay free for schoolchildren.', zh: '当庭退回权贵重金，立下铁规：渡船每日晨昏免费送学童过河。' },
  { en: 'Wove waterproof flax sails coated in pine resin that survived two autumn typhoons.', zh: '以松脂浸润亚麻织出防水船帆，连扛两场秋飓风未裂一寸。' },
  { en: 'Planted a five-mile shelterbelt of cypress trees that stopped desert sand from burying the west road.', zh: '沿西路种下十里柏树防风林，把步步逼近的黄沙挡在城外三十年。' },
  { en: 'Tuned the bronze watchtower bell so its tone carried clearly across the entire misty valley.', zh: '反复锉磨校音重铸烽火台铜钟，雾夜一敲，三十里河谷清晰可闻。' },
  { en: 'Kept a roadside lamp lit every rainy night for fifty years so lost travelers could find the bridge.', zh: '五十年间逢雨必在路口点亮油灯，无数迷途旅人借这盏微光找到石桥。' },
];

/** Randomized Archetype Templates for A-tier Random Masters & Prodigies */
export const A_TIER_ARCHETYPES: {
  title: BiText;
  occupation: OccupationKey;
  primaryStat: StatKey;
  secondaryStat: StatKey;
  trait: TraitDef;
  story: BiText;
}[] = [
  {
    title: { en: 'Master Siegewright', zh: '机关巧匠 · 奇才' },
    occupation: 'architect',
    primaryStat: 'craft',
    secondaryStat: 'intellect',
    trait: { id: 'a_craft', name: { en: 'Clockwork Intuition', zh: '随机奇才 · 巧夺天工' }, desc: { en: 'Build & Craft Boost +12% while seated', zh: '在世任职：工程与创造 +12%' }, tier: 'rare', scope: 'city', effectType: 'build_speed', value: 0.12 },
    story: { en: 'Self-taught carpenter who drafted counterweighted trebuchets and river locks from pure instinct.', zh: '自学成才的木工奇才，仅凭直觉便绘出配重投石机与连环船闸图纸。' },
  },
  {
    title: { en: 'Vanguard Centurion', zh: '百战骁将 · 奇才' },
    occupation: 'hoplite',
    primaryStat: 'might',
    secondaryStat: 'leadership',
    trait: { id: 'a_might', name: { en: 'Iron Phalanx Grit', zh: '随机奇才 · 陷阵死士' }, desc: { en: 'War Power +13% while leading', zh: '在世带兵：军力 +13%' }, tier: 'rare', scope: 'war', effectType: 'army_bonus', value: 0.13 },
    story: { en: 'Rose from common spearman to hold three mountain passes without ever losing a banner.', zh: '从普通长矛卒一步步杀出威名，连守三座险关未曾折损一面战旗。' },
  },
  {
    title: { en: 'Starlight Cartographer', zh: '观星学士 · 奇才' },
    occupation: 'scholar',
    primaryStat: 'intellect',
    secondaryStat: 'craft',
    trait: { id: 'a_sci', name: { en: 'Celestial Reckoning', zh: '随机奇才 · 格物推演' }, desc: { en: 'City Science +13% while seated', zh: '在世任职：科技产出 +13%' }, tier: 'rare', scope: 'city', effectType: 'sci_bonus', value: 0.13 },
    story: { en: 'Mapped eclipses and ocean currents using only a copper ruler and patience.', zh: '仅凭一把铜尺与十载记录，便精准推演出日食周期与季风洋流。' },
  },
  {
    title: { en: 'Grand Guild Factor', zh: '商盟大掌柜 · 奇才' },
    occupation: 'merchant',
    primaryStat: 'commerce',
    secondaryStat: 'leadership',
    trait: { id: 'a_com', name: { en: 'Silver Arbitrage', zh: '随机奇才 · 汇通天下' }, desc: { en: 'City Gold +14% while seated', zh: '在世任职：商贸金币 +14%' }, tier: 'rare', scope: 'city', effectType: 'gold_bonus', value: 0.14 },
    story: { en: 'Invented sealed credit tallies that let merchants settle grain trades across five cities without hauling coin.', zh: '首创火漆信用筹票，让五城商队不必押运沉重银箱即可跨城结算。' },
  },
  {
    title: { en: 'Plague-Breaker Sage', zh: '济世良医 · 奇才' },
    occupation: 'healer',
    primaryStat: 'vitality',
    secondaryStat: 'intellect',
    trait: { id: 'a_vit', name: { en: 'Botanical Remedy', zh: '随机奇才 · 妙手回春' }, desc: { en: 'Crisis Shield +16% while seated', zh: '在世任职：抗疫减损 +16%' }, tier: 'rare', scope: 'city', effectType: 'crisis_shield', value: 0.16 },
    story: { en: 'Cataloged four hundred mountain herbs and stopped a port quarantine from turning into famine.', zh: '走遍群山收录四百味草药，曾凭一剂清热方化解海港封城危机。' },
  },
];

export const COMMON_TRAITS: TraitDef[] = [
  { id: 'steady_hands', name: { en: 'Steady Hands', zh: '踏实肯干' }, desc: { en: 'Adds steady Pop & Food base', zh: '稳定提供人口与粮食基数' }, tier: 'common', scope: 'city', effectType: 'pop_bonus', value: 0.04 },
  { id: 'long_lived', name: { en: 'Iron Longevity', zh: '长寿体魄' }, desc: { en: 'High stability & tax endurance', zh: '高稳定度与长期税基' }, tier: 'common', scope: 'city', effectType: 'gold_bonus', value: 0.05 },
  { id: 'stout_militia', name: { en: 'Stout Levy', zh: '健壮兵源' }, desc: { en: 'Converts into extra troops', zh: '入籍后转化更多常备兵' }, tier: 'common', scope: 'war', effectType: 'army_bonus', value: 0.05 },
  { id: 'keen_ledger', name: { en: 'Market Sense', zh: '精明账房' }, desc: { en: 'Adds extra caravan coin flow', zh: '提升商路贸易金币流' }, tier: 'common', scope: 'city', effectType: 'gold_bonus', value: 0.06 },
  { id: 'artisan_eye', name: { en: 'Artisan Eye', zh: '巧手匠心' }, desc: { en: 'Boosts workshop output', zh: '稳步提升工坊与建设效率' }, tier: 'common', scope: 'city', effectType: 'build_speed', value: 0.05 },
];

export const PRODIGY_TRAITS: TraitDef[] = [
  { id: 'geo_savant', name: { en: 'Geometric Savant', zh: '天妒·几何直觉' }, desc: { en: 'Early childhood peak: +18% Science while seated', zh: '少年即巅峰：在世任职科技 +18%' }, tier: 'rare', scope: 'city', effectType: 'sci_bonus', value: 0.18 },
  { id: 'last_stand', name: { en: 'Fearless Prodigy', zh: '天妒·绝境兵锋' }, desc: { en: 'Early youth peak: +18% War Power while seated', zh: '少年即巅峰：在世带兵战力 +18%' }, tier: 'rare', scope: 'war', effectType: 'army_bonus', value: 0.18 },
  { id: 'golden_tongue', name: { en: 'Child Orator', zh: '天妒·天生演说' }, desc: { en: 'Early youth peak: +18% Gold while seated', zh: '少年即巅峰：在世任职金币 +18%' }, tier: 'rare', scope: 'city', effectType: 'gold_bonus', value: 0.18 },
];

export const RIVAL_TEMPLATES: { name: BiText; archetype: BiText; formation: FormationId }[] = [
  { name: { en: 'Red River Raiders', zh: '红河劫掠帮' }, archetype: { en: 'Light Raiders', zh: '轻骑流寇' }, formation: 'cavalry' },
  { name: { en: 'Flint Ridge Clans', zh: '燧石岭部族' }, archetype: { en: 'Shield Militia', zh: '山地盾阵' }, formation: 'phalanx' },
  { name: { en: 'Copper Valley Town', zh: '红铜谷邑' }, archetype: { en: 'Slinger Garrison', zh: '投石弓手' }, formation: 'volley' },
  { name: { en: 'Laconian Iron State', zh: '铁血尚武邦' }, archetype: { en: 'Heavy Hoplites', zh: '重装方阵' }, formation: 'phalanx' },
  { name: { en: 'Purple Banner League', zh: '紫旗商贸盟' }, archetype: { en: 'Crossbow Guard', zh: '劲弩卫队' }, formation: 'volley' },
  { name: { en: 'Steppe Horse Khans', zh: '铁骑草原汗国' }, archetype: { en: 'Steppe Lancers', zh: '草原轻骑' }, formation: 'cavalry' },
  { name: { en: 'Aurelian Empire', zh: '金鹰帝国军团' }, archetype: { en: 'Testudo Phalanx', zh: '龟甲重步' }, formation: 'phalanx' },
  { name: { en: 'Sovereign Armada', zh: '日不落火炮阵' }, archetype: { en: 'Cannon Volley', zh: '火炮齐射' }, formation: 'volley' },
];

export const CRISIS_EVENTS: CrisisEventDef[] = CONTINENTAL_EVENTS;
