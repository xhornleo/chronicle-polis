import { CrisisEventDef } from './types';

/**
 * 24 Handcrafted Continental Random Events:
 * 14 High-Stakes Historical Crises + 10 Exciting Windfalls, Discoveries & Festivals
 * distributed cleanly across all 8 Continental Settlements!
 */
export const CONTINENTAL_EVENTS: CrisisEventDef[] = [
  // === 14 DRAMATIC CRISES ===
  {
    id: 'valley_plague',
    type: 'plague',
    settlement: 'granary_town',
    title: { en: 'Great Valley Fever', zh: '河谷热病蔓延' },
    desc: { en: 'A swift fever swept the granary wards. Quarantine with a Healer or dispatch emergency grain via Treasurer.', zh: '烈性热病席卷西原粮镇，需高生命医官封控煎药，或高商才财政官调拨救济粮。' },
    choices: [
      { label: { en: 'Quarantine & Herbal Cure', zh: '封镇煎药检疫' }, seat: 'healer', baseThreshold: 64, successText: { en: 'Epidemic halted! Gratitude swelled city coffers.', zh: '检疫大获成功，热病迅速平息并获赠卡包！' }, failText: { en: 'Healer fell short; 8% citizens perished.', zh: '医官生命不足，热病致损 8% 人口。' }, rewardGold: 240, rewardPacks: 1, failPopLossPct: 0.08, failGoldLossPct: 0.1 },
      { label: { en: 'Rush Emergency Grain', zh: '重金调药发粮' }, seat: 'treasurer', baseThreshold: 66, successText: { en: 'Caravans rushed medicine in time!', zh: '商队星夜调来药材，民心大定！' }, failText: { en: 'Speculators spiked prices; lost 7% Pop & 16% Gold.', zh: '商才不足遭囤药抬价，损 7% 人口与 16% 金币。' }, rewardGold: 280, rewardPacks: 1, failPopLossPct: 0.07, failGoldLossPct: 0.16 },
    ],
  },
  {
    id: 'border_raid',
    type: 'raid',
    settlement: 'fortress_north',
    title: { en: 'Northern Pass Raid', zh: '北境铁骑突袭' },
    desc: { en: 'Steppe riders probed the outer pass. Counter-charge with Strategos or spring fortress traps with Master Builder.', zh: '游牧精锐趁夜奇袭北隘哨所，可由大将军率军迎击，或总工程师启关防机关。' },
    choices: [
      { label: { en: 'Counter-Charge', zh: '率军出关反击' }, seat: 'general', baseThreshold: 68, successText: { en: 'Raiders shattered and war loot seized!', zh: '大将军亲破来敌，缴获军资与卡包！' }, failText: { en: 'Outer line cracked; lost 9% Pop & 18% Gold.', zh: '武勇不足外防失守，损 9% 人口与 18% 金币。' }, rewardGold: 320, rewardPacks: 1, failPopLossPct: 0.09, failGoldLossPct: 0.18 },
      { label: { en: 'Spring Stone Traps', zh: '启用滚石铁闸' }, seat: 'engineer', baseThreshold: 66, successText: { en: 'Traps crushed the vanguard with zero losses!', zh: '滚石铁闸完美触发，无损击退敌骑！' }, failText: { en: 'Gate winch jammed under fire.', zh: '机关卡死，损 7% 人口与 14% 金币。' }, rewardGold: 290, rewardPacks: 1, failPopLossPct: 0.07, failGoldLossPct: 0.14 },
    ],
  },
  {
    id: 'tax_rebellion',
    type: 'unrest',
    settlement: 'capital',
    title: { en: 'Province Tax Unrest', zh: '多城税赋风波' },
    desc: { en: 'Outer guilds protest capital levies. Calm the assembly with Archon or draft a fair code with Chief Scholar.', zh: '外围重镇抗议税赋过重，需执政官威望镇场，或首席学者起草均税法典。' },
    choices: [
      { label: { en: 'Address Assembly', zh: '亲赴大会安抚' }, seat: 'archon', baseThreshold: 64, successText: { en: 'Archon united all provinces!', zh: '执政官服众定局，各城献上贺礼！' }, failText: { en: 'Market strikes drained 20% Gold.', zh: '统御不足引发罢市，流失 20% 金币。' }, rewardGold: 260, rewardPacks: 1, failPopLossPct: 0.05, failGoldLossPct: 0.2 },
      { label: { en: 'Enact Civic Code', zh: '颁布均税法典' }, seat: 'scholar', baseThreshold: 66, successText: { en: 'Fair charter sparked lasting prosperity!', zh: '新法典赢得拥护，税收民心双涨！' }, failText: { en: 'Flawed edict sparked riots.', zh: '法条疏漏生乱，损 6% 人口与 15% 金币。' }, rewardGold: 250, rewardPacks: 1, failPopLossPct: 0.06, failGoldLossPct: 0.15 },
    ],
  },
  {
    id: 'great_flood',
    type: 'fire',
    settlement: 'capital',
    title: { en: 'Spring River Deluge', zh: '河心春汛特大洪水' },
    desc: { en: 'Snowmelt swelled the central river to the dike rim. Reinforce embankments or evacuate lowland wards.', zh: '上游融雪致河心水位暴涨逼近堤顶，需总工程师连夜固堤，或执政官统筹迁民。' },
    choices: [
      { label: { en: 'Reinforce Stone Dikes', zh: '连夜抢筑石堤' }, seat: 'engineer', baseThreshold: 66, successText: { en: 'Dikes held and fertile silt enriched farms!', zh: '石堤稳如磐石，退水肥泥更助丰收！' }, failText: { en: 'Levee breached, flooding lower docks.', zh: '堤坝决口，损 8% 人口与 14% 金币。' }, rewardGold: 300, rewardPacks: 1, failPopLossPct: 0.08, failGoldLossPct: 0.14 },
      { label: { en: 'Organize Flood Evacuation', zh: '统筹有序疏散' }, seat: 'archon', baseThreshold: 62, successText: { en: 'Orderly evacuation saved every family!', zh: '全城井然疏散无一伤亡，获百姓捐输！' }, failText: { en: 'Evacuation bottleneck cost supplies.', zh: '疏散混乱，损 6% 人口与 16% 金币。' }, rewardGold: 240, rewardPacks: 1, failPopLossPct: 0.06, failGoldLossPct: 0.16 },
    ],
  },
  {
    id: 'granary_fire',
    type: 'fire',
    settlement: 'granary_town',
    title: { en: 'Midnight Granary Blaze', zh: '西原粮仓深夜起火' },
    desc: { en: 'Sparks ignited dry wheat husks near the mills. Dig firebreaks with Master Builder or rally bucket brigades.', zh: '火星引燃风车旁麦垛直逼官仓，需总工程师拆墙隔火，或大将军率兵扑救。' },
    choices: [
      { label: { en: 'Cut Firebreaks', zh: '速建隔火隔离带' }, seat: 'engineer', baseThreshold: 65, successText: { en: 'Fire contained with granary intact!', zh: '隔火带截断火龙，官仓颗粒未损！' }, failText: { en: 'Smoke ruined grain reserves.', zh: '火势蔓延烧毁粮垛，损 7% 人口与 15% 金币。' }, rewardGold: 270, rewardPacks: 1, failPopLossPct: 0.07, failGoldLossPct: 0.15 },
      { label: { en: 'Garrison Bucket Line', zh: '军民接力扑灭' }, seat: 'general', baseThreshold: 65, successText: { en: 'Disciplined soldiers smothered the flames!', zh: '将士奋勇扑救保住粮仓，士气大振！' }, failText: { en: 'Heat drove back the bucket line.', zh: '浓烟迫退救火队，损 6% 人口与 16% 金币。' }, rewardGold: 260, rewardPacks: 1, failPopLossPct: 0.06, failGoldLossPct: 0.16 },
    ],
  },
  {
    id: 'locust_swarm',
    type: 'plague',
    settlement: 'granary_town',
    title: { en: 'Sky-Darkening Locusts', zh: '遮天蝗灾压境' },
    desc: { en: 'A vast locust cloud descended on the wheat terraces. Burn herbal smudge pots or buy emergency grain abroad.', zh: '遮天蝗群扑向西原梯田，需医官草木熏烟驱蝗，或财政官急购邻邦储备粮。' },
    choices: [
      { label: { en: 'Herbal Smoke Barriers', zh: '百草烟阵驱蝗' }, seat: 'healer', baseThreshold: 66, successText: { en: 'Pungent herbal smoke drove the swarm away!', zh: '药草烟墙逼退蝗群，保住整季麦田！' }, failText: { en: 'Swarm stripped half the terraces.', zh: '蝗虫啃噬梯田，损 8% 人口与 12% 金币。' }, rewardGold: 260, rewardPacks: 1, failPopLossPct: 0.08, failGoldLossPct: 0.12 },
      { label: { en: 'Import Reserve Grain', zh: '跨邦紧急调粮' }, seat: 'treasurer', baseThreshold: 64, successText: { en: 'Swift grain imports kept every hearth fed!', zh: '远道运粮稳住市价，顺带赚取差价！' }, failText: { en: 'Import costs drained treasury.', zh: '粮价飙涨，损 5% 人口与 18% 金币。' }, rewardGold: 310, rewardPacks: 1, failPopLossPct: 0.05, failGoldLossPct: 0.18 },
    ],
  },
  {
    id: 'pirate_blockade',
    type: 'raid',
    settlement: 'port_east',
    title: { en: 'Corsair Harbor Blockade', zh: '海盗封锁东湾航道' },
    desc: { en: 'Corsair galleys ambush merchant ships outside the lighthouse. Sortie the navy or outbid the pirate captains.', zh: '海盗战船在灯塔外劫掠商舟，可由大将军率舰破围，或财政官借商盟悬赏清剿。' },
    choices: [
      { label: { en: 'Naval Counter-Sortie', zh: '战舰出港破围' }, seat: 'general', baseThreshold: 70, successText: { en: 'Captured corsair flagship and gold chest!', zh: '击沉匪首座舰并缴获满满金银箱！' }, failText: { en: 'Corsairs escaped with merchant cargo.', zh: '海盗掠货遁逃，损 5% 人口与 20% 金币。' }, rewardGold: 380, rewardPacks: 2, failPopLossPct: 0.05, failGoldLossPct: 0.2 },
      { label: { en: 'Privateer Bounty Charter', zh: '商盟悬赏清剿' }, seat: 'treasurer', baseThreshold: 68, successText: { en: 'Mercenary captains cleared the bay!', zh: '悬赏令引来义军清海，航道大通！' }, failText: { en: 'Bounty stalled while trade froze.', zh: '商路停摆，流失 18% 金币。' }, rewardGold: 340, rewardPacks: 1, failPopLossPct: 0.04, failGoldLossPct: 0.18 },
    ],
  },
  {
    id: 'port_rat_plague',
    type: 'plague',
    settlement: 'port_east',
    title: { en: 'Harbor Quarantine Scare', zh: '东湾货船鼠疫警报' },
    desc: { en: 'A foreign spice barque docked carrying sick crewmen. Enforce strict port quarantine or trace contacts.', zh: '一艘远洋香料船靠岸惊现疫症，需医官雷厉封港检疫，或首席学者追踪染疫货单。' },
    choices: [
      { label: { en: 'Seal Pier & Fumigate', zh: '封锁码头硫磺熏蒸' }, seat: 'healer', baseThreshold: 67, successText: { en: 'Zero inland infections, harbor praised!', zh: '果断封港零外溢，全城赞誉！' }, failText: { en: 'Illness slipped into dockside lanes.', zh: '疫症外溢码头街区，损 8% 人口。' }, rewardGold: 280, rewardPacks: 1, failPopLossPct: 0.08, failGoldLossPct: 0.12 },
      { label: { en: 'Trace Cargo Manifests', zh: '核查货单精准隔离' }, seat: 'scholar', baseThreshold: 67, successText: { en: 'Surgical containment kept trade flowing!', zh: '精准隔离既止疫又保海贸不断！' }, failText: { en: 'Missed ledger delayed response.', zh: '漏查一船致损 7% 人口与 14% 金币。' }, rewardGold: 310, rewardPacks: 1, failPopLossPct: 0.07, failGoldLossPct: 0.14 },
    ],
  },
  {
    id: 'guild_strike',
    type: 'unrest',
    settlement: 'artisan_foundry',
    title: { en: 'Foundry Guild Strike', zh: '百工锻造行会罢工' },
    desc: { en: 'Master smiths extinguished their forges over bronze quotas. Negotiate fair wages or upgrade workshop safety.', zh: '百工城铁匠集体熄炉抗议工期过重，需执政官调停签契，或总工程师改良省力水锤。' },
    choices: [
      { label: { en: 'Sign Guild Accord', zh: '重定行会分红契' }, seat: 'archon', baseThreshold: 65, successText: { en: 'Rejuvenated guilds doubled forge output!', zh: '新契激发匠心，工坊产出反增！' }, failText: { en: 'Walkout stalled city workshops.', zh: '僵持不下致工坊停工，流失 17% 金币。' }, rewardGold: 290, rewardPacks: 1, failPopLossPct: 0.04, failGoldLossPct: 0.17 },
      { label: { en: 'Install Water-Hammers', zh: '改良水力锻锤减负' }, seat: 'engineer', baseThreshold: 66, successText: { en: 'Water-powered hammers thrilled every smith!', zh: '水力锻锤省力三倍，匠人欢呼复工！' }, failText: { en: 'Prototype axle snapped during demo.', zh: '试制失利，耗损 15% 金币。' }, rewardGold: 320, rewardPacks: 1, failPopLossPct: 0.03, failGoldLossPct: 0.15 },
    ],
  },
  {
    id: 'alchemy_blast',
    type: 'fire',
    settlement: 'artisan_foundry',
    title: { en: 'Crucible Furnace Surge', zh: '炼金工坊高炉炸炉' },
    desc: { en: 'An experimental sulfur kiln overheated beside the clockwork hall. Vent the furnace or treat injured apprentices.', zh: '高炉试炼新合金骤然过热，需总工程师开阀泄压，或首席学者用学理中和炉火。' },
    choices: [
      { label: { en: 'Vent Pressure Valves', zh: '急开泄压风道' }, seat: 'engineer', baseThreshold: 68, successText: { en: 'Furnace stabilized and yielded pure steel!', zh: '化险为夷反炼出一炉绝世精钢！' }, failText: { en: 'Blast damaged adjacent workshops.', zh: '炉体爆裂，损 5% 人口与 16% 金币。' }, rewardGold: 340, rewardPacks: 1, failPopLossPct: 0.05, failGoldLossPct: 0.16 },
      { label: { en: 'Neutralize Mix Formula', zh: '投石灰砂降温中和' }, seat: 'scholar', baseThreshold: 66, successText: { en: 'Formula discovery sparked new metallurgy!', zh: '中和奇方意外写就新冶金典籍！' }, failText: { en: 'Reaction cracked the kiln dome.', zh: '配比偏差震裂窑顶，损 15% 金币。' }, rewardGold: 300, rewardPacks: 1, failPopLossPct: 0.04, failGoldLossPct: 0.15 },
    ],
  },
  {
    id: 'smuggler_ring',
    type: 'unrest',
    settlement: 'silk_market',
    title: { en: 'Underground Salt Syndicate', zh: '丝路地下私盐大案' },
    desc: { en: 'Counterfeit silver seals flooded the bazaar. Audit every caravan ledger or raid the hidden warehouse.', zh: '假银印与私盐暗流涌入丝路商镇，需财政官逐册查账破案，或大将军连夜查抄暗仓。' },
    choices: [
      { label: { en: 'Audit Caravan Ledgers', zh: '查账追踪假银印' }, seat: 'treasurer', baseThreshold: 67, successText: { en: 'Confiscated syndicate gold vault!', zh: '顺藤摸瓜缴获私盐集团整库黄金！' }, failText: { en: 'Smugglers fled with tax silver.', zh: '案犯携银潜逃，流失 18% 金币。' }, rewardGold: 360, rewardPacks: 1, failPopLossPct: 0.03, failGoldLossPct: 0.18 },
      { label: { en: 'Midnight Garrison Raid', zh: '精锐夜袭查抄暗仓' }, seat: 'general', baseThreshold: 66, successText: { en: 'Swift raid seized contraband silk & coin!', zh: '雷霆收网查获大批丝绸与银箱！' }, failText: { en: 'Tipped-off smugglers burned clues.', zh: '走漏风声，损失 14% 金币。' }, rewardGold: 330, rewardPacks: 1, failPopLossPct: 0.04, failGoldLossPct: 0.14 },
    ],
  },
  {
    id: 'earthquake_tremor',
    type: 'fire',
    settlement: 'academy_hill',
    title: { en: 'Highland Tremor', zh: '观星高地地龙翻身' },
    desc: { en: 'A sudden quake rattled the observatory domes and marble terraces. Brace the arches or shelter the scholars.', zh: '高地突发强震撼动观星穹顶，需总工程师急撑拱柱，或医官迅速救治受惊学子。' },
    choices: [
      { label: { en: 'Brace Marble Arches', zh: '急架木撑固穹顶' }, seat: 'engineer', baseThreshold: 68, successText: { en: 'Not a single lens or scroll lost!', zh: '穹顶与珍贵星图安然无恙！' }, failText: { en: 'Outer colonnade required costly repair.', zh: '外廊倾塌修缮耗银 16%。' }, rewardGold: 310, rewardPacks: 1, failPopLossPct: 0.05, failGoldLossPct: 0.16 },
      { label: { en: 'Open Medical Pavilions', zh: '速设义诊帐安民心' }, seat: 'healer', baseThreshold: 64, successText: { en: 'Zero casualties and soaring civic unity!', zh: '全城零伤亡，百姓自发捐资助建！' }, failText: { en: 'Aftershocks disrupted town wards.', zh: '余震致损 6% 人口与 12% 金币。' }, rewardGold: 270, rewardPacks: 1, failPopLossPct: 0.06, failGoldLossPct: 0.12 },
    ],
  },
  {
    id: 'great_drought',
    type: 'plague',
    settlement: 'sanctuary_grove',
    title: { en: 'Century Highland Drought', zh: '百年大旱泉眼枯竭' },
    desc: { en: 'Sacred hillside springs dwindled under scorching skies. Dig deep aquifer wells or ration cistern water.', zh: '烈日连月致圣林山泉几近干涸，需总工程师深凿岩井，或执政官统筹节水度荒。' },
    choices: [
      { label: { en: 'Bore Deep Rock Wells', zh: '深凿岩层寻暗泉' }, seat: 'engineer', baseThreshold: 67, successText: { en: 'Struck an abundant underground river!', zh: '凿穿青岩涌出甘泉，惠泽全境！' }, failText: { en: 'Dry shafts delayed relief.', zh: '凿井受阻，损 7% 人口与 14% 金币。' }, rewardGold: 300, rewardPacks: 1, failPopLossPct: 0.07, failGoldLossPct: 0.14 },
      { label: { en: 'Equitable Water Charter', zh: '颁布均水节流令' }, seat: 'archon', baseThreshold: 64, successText: { en: 'Every town weathered the drought united!', zh: '全境齐心节水平安度荒！' }, failText: { en: 'Water disputes flared in outer wards.', zh: '争水生乱，损 6% 人口与 15% 金币。' }, rewardGold: 260, rewardPacks: 1, failPopLossPct: 0.06, failGoldLossPct: 0.15 },
    ],
  },
  {
    id: 'bridge_collapse',
    type: 'fire',
    settlement: 'silk_market',
    title: { en: 'Stone Arch Bridge Crack', zh: '跨河主桥石拱开裂' },
    desc: { en: 'Heavy marble wagons cracked the main trade bridge. Build a quick pontoon bypass or rebuild the keystone.', zh: '重车压裂商道主石桥，需总工程师连夜重嵌拱心石，或财政官租船渡河保通商。' },
    choices: [
      { label: { en: 'Reset Keystone Arch', zh: '连夜重嵌拱心石' }, seat: 'engineer', baseThreshold: 66, successText: { en: 'Stronger twin-arch bridge opened by dawn!', zh: '拂晓前加固完工，通行力更胜从前！' }, failText: { en: 'Bridge closure backed up caravans.', zh: '商队滞留三日，损 15% 金币。' }, rewardGold: 290, rewardPacks: 1, failPopLossPct: 0.03, failGoldLossPct: 0.15 },
      { label: { en: 'Organize Ferry Fleet', zh: '急调百艘渡船通商' }, seat: 'treasurer', baseThreshold: 64, successText: { en: 'Bustling river ferries turned a tidy profit!', zh: '百船摆渡商贸不断，反收一笔渡税！' }, failText: { en: 'Ferry bottleneck slowed spice sales.', zh: '摆渡拥堵，损失 14% 金币。' }, rewardGold: 310, rewardPacks: 1, failPopLossPct: 0.03, failGoldLossPct: 0.14 },
    ],
  },

  // === 10 EXCITING HISTORICAL OPPORTUNITIES, DISCOVERIES & FESTIVALS ===
  {
    id: 'comet_sighting',
    type: 'discovery',
    settlement: 'academy_hill',
    title: { en: 'Blazing Comet Overhead', zh: '长尾彗星划过天际' },
    desc: { en: 'A brilliant silver comet lit the night sky! Record its orbit for a science leap or declare an auspicious omen.', zh: '璀璨银彗星划破夜空！首席学者可观测轨道暴涨科研，或执政官借天象大振民心。' },
    choices: [
      { label: { en: 'Chart Comet Orbit', zh: '观测星轨著天书' }, seat: 'scholar', baseThreshold: 58, successText: { en: 'Breakthrough astronomy treatise! +2 Packs & Gold!', zh: '推演出精准星轨大获赞叹，获赠 2 卡包与厚金！' }, failText: { en: 'Cloudy skies obscured half the notes.', zh: '云雾遮星只录半卷，仍获少量赏银。' }, rewardGold: 340, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.04 },
      { label: { en: 'Proclaim Golden Omen', zh: '宣诏吉兆普天同庆' }, seat: 'archon', baseThreshold: 56, successText: { en: 'Joyful citizens poured gifts into the capital!', zh: '万民欢腾献礼，财库与卡包大涨！' }, failText: { en: 'Skeptics grumbled in the square.', zh: '议论微起，未起波澜。' }, rewardGold: 300, rewardPacks: 1, failPopLossPct: 0.01, failGoldLossPct: 0.03 },
    ],
  },
  {
    id: 'silk_caravan_arrival',
    type: 'opportunity',
    settlement: 'silk_market',
    title: { en: 'Exotic Royal Caravan', zh: '万里异域宝商来朝' },
    desc: { en: 'A hundred-camel caravan arrived bearing lapis, glass lenses & rare spices. Trade boldly or tax generously!', zh: '百峰驼队满载琉璃、香料与珍本抵镇！财政官大宗互市可获巨利，首席学者可换取奇书。' },
    choices: [
      { label: { en: 'Grand Spice Auction', zh: '主持大宗丝绸互市' }, seat: 'treasurer', baseThreshold: 58, successText: { en: 'Record bazaar auction! Massive Gold & +2 Packs!', zh: '丝路大市创下成交纪录，狂赚巨金与 2 卡包！' }, failText: { en: 'Shrewd foreign brokers bargained hard.', zh: '外商精明砍价，收益小幅缩水。' }, rewardGold: 460, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.05 },
      { label: { en: 'Acquire Rare Manuscripts', zh: '重礼换取异域典籍' }, seat: 'scholar', baseThreshold: 58, successText: { en: 'Translated lost treatises from three continents!', zh: '译出跨大陆古籍，全境学风大盛！' }, failText: { en: 'Scrolls proved partly fragmentary.', zh: '残卷难辨，略有耗费。' }, rewardGold: 320, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.05 },
    ],
  },
  {
    id: 'ancient_ruins',
    type: 'discovery',
    settlement: 'sanctuary_grove',
    title: { en: 'Sunken Precursor Ruins', zh: '圣林地下古文明遗迹' },
    desc: { en: 'Farmers uncovered an intact marble vault beneath the grove. Excavate carefully or decipher its bronze inscriptions.', zh: '农夫在圣林山坡掘出尘封古大理石秘库！总工程师精密发掘或学者破译青铜铭文皆有奇获。' },
    choices: [
      { label: { en: 'Careful Excavation', zh: '精密支架开掘秘库' }, seat: 'engineer', baseThreshold: 60, successText: { en: 'Unearthed ancient golden relics & +2 Packs!', zh: '出土完整金器与古玉，狂获 2 卡包与重金！' }, failText: { en: 'Loose rubble sealed the inner chamber.', zh: '碎石塌落封住内室，小有损耗。' }, rewardGold: 420, rewardPacks: 2, failPopLossPct: 0.02, failGoldLossPct: 0.05 },
      { label: { en: 'Decipher Bronze Tablets', zh: '破译上古青铜铭文' }, seat: 'scholar', baseThreshold: 60, successText: { en: 'Ancient wisdom unlocked bonus Packs & Gold!', zh: '破译失传星象历法，获赠 2 卡包！' }, failText: { en: 'Script baffled the junior scribes.', zh: '铭文晦涩，暂未译全。' }, rewardGold: 360, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.04 },
    ],
  },
  {
    id: 'scholars_debate',
    type: 'festival',
    settlement: 'academy_hill',
    title: { en: 'Hundred Schools Debate', zh: '观星学城百家大辩' },
    desc: { en: 'Philosophers from across the continent gathered to debate science & law. Host the forum for a surge of talent!', zh: '四海学者云集观星学城论道！首席学者亲自主持辩论或执政官广招贤才，皆可引来奇才。' },
    choices: [
      { label: { en: 'Chair the Grand Debate', zh: '亲自主持百家论道' }, seat: 'scholar', baseThreshold: 58, successText: { en: 'Brilliant synthesis drew famous minds (+2 Packs)!', zh: '舌战群儒名动大陆，引来贤才入幕 +2 卡包！' }, failText: { en: 'Debate grew loud yet peaceful.', zh: '众说纷纭，小耗茶果费。' }, rewardGold: 320, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.04 },
      { label: { en: 'Sponsor Talent Banquet', zh: '设琼林宴广揽群贤' }, seat: 'archon', baseThreshold: 56, successText: { en: 'Banquet attracted prodigies across the realm!', zh: '琼林盛宴美名远扬，获赠 2 卡包与贺金！' }, failText: { en: 'Lavish feast cost a bit extra.', zh: '宴席微超预算。' }, rewardGold: 350, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.05 },
    ],
  },
  {
    id: 'silver_mine_vein',
    type: 'discovery',
    settlement: 'fortress_north',
    title: { en: 'Rich Mountain Silver Vein', zh: '北山惊现特大富银矿' },
    desc: { en: 'Patrol scouts spotted glittering silver ore beneath the northern cliffs. Open a royal mine or escort ore convoys!', zh: '北境斥候在雪崖深处发现闪亮富银矿脉！总工程师开凿矿道或财政官开铸银币收益惊人。' },
    choices: [
      { label: { en: 'Open Timbered Mine', zh: '支护开凿皇家银矿' }, seat: 'engineer', baseThreshold: 60, successText: { en: 'Silver bullion flooded the treasury!', zh: '成箱白银源源运入国库，狂赚重金与 2 卡包！' }, failText: { en: 'Vein ran narrow near the fault.', zh: '矿脉偏薄，仅回本微赚。' }, rewardGold: 520, rewardPacks: 2, failPopLossPct: 0.02, failGoldLossPct: 0.04 },
      { label: { en: 'Mint Commemorative Coin', zh: '铸造帝国新银币' }, seat: 'treasurer', baseThreshold: 58, successText: { en: 'Trusted silver coinage supercharged trade!', zh: '新银币通行大陆，商贸金币大爆！' }, failText: { en: 'Minting took extra charcoal.', zh: '铸币成本略高。' }, rewardGold: 480, rewardPacks: 1, failPopLossPct: 0.01, failGoldLossPct: 0.04 },
    ],
  },
  {
    id: 'meteorite_iron',
    type: 'discovery',
    settlement: 'artisan_foundry',
    title: { en: 'Sky-Iron Meteorite Fall', zh: '天降陨铁落于东坡' },
    desc: { en: 'A glowing meteor crater yielded pure celestial nickel-iron! Forge legendary weapons or study the sky-stone.', zh: '一颗火流星坠落城外，掘出纯度极高的天外陨铁！大将军铸神兵或总工程师研精械！' },
    choices: [
      { label: { en: 'Forge Sky-Iron Blades', zh: '百炼锻造陨铁名剑' }, seat: 'general', baseThreshold: 60, successText: { en: 'Peerless blades inspired the whole army (+2 Packs)!', zh: '神兵出炉震慑四邻，军威大振获 +2 卡包！' }, failText: { en: 'Ore proved stubborn on the anvil.', zh: '陨铁极硬耗损风箱。' }, rewardGold: 360, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.04 },
      { label: { en: 'Craft Precision Gears', zh: '车制精密天文齿轮' }, seat: 'engineer', baseThreshold: 60, successText: { en: 'Masterwork clockwork wowed visiting envoys!', zh: '天铁仪象震惊使节，获厚礼与 2 卡包！' }, failText: { en: 'Tools dulled against the dense metal.', zh: '磨坏数柄钢凿。' }, rewardGold: 380, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.04 },
    ],
  },
  {
    id: 'wandering_master',
    type: 'opportunity',
    settlement: 'capital',
    title: { en: 'Wandering Master Artisan', zh: '隐世大匠游历王都' },
    desc: { en: 'A legendary incognito architect stopped at a valley inn. Invite them to advise your guild or endow a school!', zh: '一位隐姓埋名的传奇大匠途经王都客栈，执政官礼贤下士或医官切磋养生皆有大收获。' },
    choices: [
      { label: { en: 'Honor at Palace Feast', zh: '三顾礼聘入席论艺' }, seat: 'archon', baseThreshold: 56, successText: { en: 'Master left priceless blueprints & +2 Packs!', zh: '大匠欣然留下传世蓝图，获赠 2 卡包与厚金！' }, failText: { en: 'Master smiled and departed quietly.', zh: '大匠婉谢而去。' }, rewardGold: 320, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.03 },
      { label: { en: 'Exchange Herbal Lore', zh: '煮茶切磋古方技艺' }, seat: 'healer', baseThreshold: 56, successText: { en: 'Shared secret longevity tonics across the realm!', zh: '互换养生秘录，全境受益获 +2 卡包！' }, failText: { en: 'Pleasant tea, modest notes.', zh: '清谈半日，小有启发。' }, rewardGold: 300, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.03 },
    ],
  },
  {
    id: 'harvest_festival',
    type: 'festival',
    settlement: 'granary_town',
    title: { en: 'Bumper Harvest Festival', zh: '西原丰年秋收大典' },
    desc: { en: 'Golden wheat topped every silo across Westvale! Host a grand folk festival or export surplus grain.', zh: '今年风调雨顺麦浪盈仓！医官办丰年健康大典或财政官外销余粮皆是大丰收。' },
    choices: [
      { label: { en: 'Grand Harvest Jubilee', zh: '举办全境秋收狂欢' }, seat: 'healer', baseThreshold: 54, successText: { en: 'Healthy joyful populace boomed (+2 Packs)!', zh: '万家欢庆人丁兴旺，获赠 2 卡包与贺金！' }, failText: { en: 'Modest feast kept spirits warm.', zh: '乡民小聚，略有花费。' }, rewardGold: 290, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.03 },
      { label: { en: 'Export Surplus Grain', zh: '高价外销丰年余粮' }, seat: 'treasurer', baseThreshold: 56, successText: { en: 'Neighboring states paid top gold!', zh: '邻邦争购余粮，国库进账翻番！' }, failText: { en: 'Wagon tolls trimmed the profit.', zh: '运费微涨，小赚一笔。' }, rewardGold: 440, rewardPacks: 1, failPopLossPct: 0.01, failGoldLossPct: 0.04 },
    ],
  },
  {
    id: 'mysterious_chart',
    type: 'opportunity',
    settlement: 'port_east',
    title: { en: 'Mysterious Ocean Chart', zh: '海港神秘远洋海图' },
    desc: { en: 'A weather-beaten captain offers a gilded chart of distant spice isles. Buy the chart or verify its stars!', zh: '老船长在东湾兜售一卷镶金远洋香料海图，财政官果断购下或学者校对星位可挖巨宝！' },
    choices: [
      { label: { en: 'Fund Treasure Voyage', zh: '重金买图遣船探宝' }, seat: 'treasurer', baseThreshold: 60, successText: { en: 'Ships returned laden with spice & +2 Packs!', zh: '宝船满载异域奇珍凯旋，狂收重金与 2 卡包！' }, failText: { en: 'Reefs forced the crew to turn back early.', zh: '暗礁阻航，略亏船资。' }, rewardGold: 480, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.06 },
      { label: { en: 'Verify Celestial Latitudes', zh: '核验经纬改良海图' }, seat: 'scholar', baseThreshold: 58, successText: { en: 'Corrected chart revolutionized maritime trade!', zh: '校出绝密新航线，海贸暴涨获 +2 卡包！' }, failText: { en: 'Map proved half folklore.', zh: '图有谬误，权当奇闻。' }, rewardGold: 360, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.04 },
    ],
  },
  {
    id: 'border_defector',
    type: 'opportunity',
    settlement: 'fortress_north',
    title: { en: 'Rival Vanguard Defector', zh: '邻邦名将慕名投诚' },
    desc: { en: 'A renowned frontier officer rode under a white banner seeking service. Test their mettle or welcome them warmly.', zh: '邻邦一员能征善战的边将仰慕文明盛名策马投诚，大将军校场试武或执政官厚礼安抚！' },
    choices: [
      { label: { en: 'Duel in the Courtyard', zh: '校场切磋以武会友' }, seat: 'general', baseThreshold: 60, successText: { en: 'Impressed officer brought 2 elite supply Packs!', zh: '切磋折服名将，献上军资与 2 卡包！' }, failText: { en: 'Officer rode on seeking another lord.', zh: '未能折服，抱拳离去。' }, rewardGold: 360, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.03 },
      { label: { en: 'Grant Honor & Estate', zh: '授印赐宅诚意留贤' }, seat: 'archon', baseThreshold: 58, successText: { en: 'Word of your generosity drew heroes across the border!', zh: '礼贤美名传遍边境，喜获 2 卡包与贡金！' }, failText: { en: 'Local nobles objected to the stipend.', zh: '略耗赏银。' }, rewardGold: 320, rewardPacks: 2, failPopLossPct: 0.01, failGoldLossPct: 0.04 },
    ],
  },
];
