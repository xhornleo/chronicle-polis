import { BiText, OccupationKey, PersonCard, RegionKey, StatKey, Stats6, TraitDef } from './types';

interface VocationDef {
  occ: OccupationKey;
  title: BiText;
  boostA: StatKey;
  boostB: StatKey;
}

/** 64 Distinct Historical Vocations across 9 Guilds — exponential LEGO variety! */
export const VOCATIONS: VocationDef[] = [
  // Agriculture & Forestry (8)
  { occ: 'farmer', title: { en: 'Terrace Planter', zh: '梯田农夫' }, boostA: 'vitality', boostB: 'craft' },
  { occ: 'farmer', title: { en: 'Orchard Grafter', zh: '果园嫁接师' }, boostA: 'vitality', boostB: 'intellect' },
  { occ: 'farmer', title: { en: 'Valley Beekeeper', zh: '山谷养蜂人' }, boostA: 'vitality', boostB: 'commerce' },
  { occ: 'farmer', title: { en: 'Tea Master', zh: '高山制茶师' }, boostA: 'commerce', boostB: 'vitality' },
  { occ: 'farmer', title: { en: 'Silk Sericulturist', zh: '养蚕缫丝农' }, boostA: 'craft', boostB: 'commerce' },
  { occ: 'farmer', title: { en: 'Vineyard Vintner', zh: '坡地酿酒师' }, boostA: 'commerce', boostB: 'craft' },
  { occ: 'farmer', title: { en: 'Dike Irrigator', zh: '引水渠管' }, boostA: 'leadership', boostB: 'vitality' },
  { occ: 'farmer', title: { en: 'Highland Shepherd', zh: '高地牧羊人' }, boostA: 'vitality', boostB: 'might' },

  // Smiths & Metallurgy (8)
  { occ: 'smith', title: { en: 'Bronze Founder', zh: '青铜铸匠' }, boostA: 'craft', boostB: 'might' },
  { occ: 'smith', title: { en: 'Sword Temperer', zh: '淬火刀匠' }, boostA: 'might', boostB: 'craft' },
  { occ: 'smith', title: { en: 'Bell Caster', zh: '铸钟匠师' }, boostA: 'craft', boostB: 'leadership' },
  { occ: 'smith', title: { en: 'Armor Plater', zh: '锻甲铁匠' }, boostA: 'might', boostB: 'vitality' },
  { occ: 'smith', title: { en: 'Goldsmith Jeweler', zh: '金银细工匠' }, boostA: 'craft', boostB: 'commerce' },
  { occ: 'smith', title: { en: 'Glassblower', zh: '吹琉璃匠' }, boostA: 'craft', boostB: 'intellect' },
  { occ: 'smith', title: { en: 'Lock & Key Smith', zh: '精工锁匠' }, boostA: 'craft', boostB: 'intellect' },
  { occ: 'smith', title: { en: 'Kiln Potter', zh: '青瓷窑师' }, boostA: 'craft', boostB: 'commerce' },

  // Maritime & River (7)
  { occ: 'sailor', title: { en: 'Harbor Pilot', zh: '港湾引水员' }, boostA: 'commerce', boostB: 'intellect' },
  { occ: 'sailor', title: { en: 'Lighthouse Keeper', zh: '礁石守灯人' }, boostA: 'vitality', boostB: 'leadership' },
  { occ: 'sailor', title: { en: 'River Barge Captain', zh: '运河船长' }, boostA: 'commerce', boostB: 'might' },
  { occ: 'sailor', title: { en: 'Shipwright Master', zh: '造船大匠' }, boostA: 'craft', boostB: 'leadership' },
  { occ: 'sailor', title: { en: 'Pearl Diver', zh: '深海采珠人' }, boostA: 'vitality', boostB: 'commerce' },
  { occ: 'sailor', title: { en: 'Ocean Navigator', zh: '远洋领航员' }, boostA: 'intellect', boostB: 'leadership' },
  { occ: 'sailor', title: { en: 'Sail Weaver', zh: '织帆老手' }, boostA: 'craft', boostB: 'vitality' },

  // Scholars & Scribes (9)
  { occ: 'scholar', title: { en: 'Mapmaker Scribe', zh: '舆图画师' }, boostA: 'intellect', boostB: 'craft' },
  { occ: 'scholar', title: { en: 'Tax Archivist', zh: '账册书吏' }, boostA: 'intellect', boostB: 'commerce' },
  { occ: 'scholar', title: { en: 'Star Almanac Keeper', zh: '历法观象吏' }, boostA: 'intellect', boostB: 'vitality' },
  { occ: 'scholar', title: { en: 'Law Chronicler', zh: '律法注疏师' }, boostA: 'intellect', boostB: 'leadership' },
  { occ: 'scholar', title: { en: 'Woodblock Printer', zh: '雕版印书匠' }, boostA: 'craft', boostB: 'intellect' },
  { occ: 'scholar', title: { en: 'Court Translator', zh: '译馆通事' }, boostA: 'intellect', boostB: 'commerce' },
  { occ: 'scholar', title: { en: 'Music Theorist', zh: '乐律琴师' }, boostA: 'intellect', boostB: 'vitality' },
  { occ: 'scholar', title: { en: 'Academy Tutor', zh: '乡学夫子' }, boostA: 'intellect', boostB: 'leadership' },
  { occ: 'scholar', title: { en: 'Alchemical Scribe', zh: '丹青药录师' }, boostA: 'intellect', boostB: 'craft' },

  // Soldiers & Frontier (8)
  { occ: 'hoplite', title: { en: 'Pass Sentinel', zh: '关隘守卫' }, boostA: 'might', boostB: 'vitality' },
  { occ: 'hoplite', title: { en: 'Outrider Scout', zh: '轻骑斥候' }, boostA: 'might', boostB: 'leadership' },
  { occ: 'hoplite', title: { en: 'Siege Sapper', zh: '坑道工兵' }, boostA: 'might', boostB: 'craft' },
  { occ: 'hoplite', title: { en: 'Crossbow Marksman', zh: '神臂弩手' }, boostA: 'might', boostB: 'intellect' },
  { occ: 'hoplite', title: { en: 'Beacon Runner', zh: '烽火信使' }, boostA: 'vitality', boostB: 'might' },
  { occ: 'hoplite', title: { en: 'Falconer Ranger', zh: '驯鹰游骑' }, boostA: 'might', boostB: 'intellect' },
  { occ: 'hoplite', title: { en: 'Standard Bearer', zh: '掌旗骁卒' }, boostA: 'leadership', boostB: 'might' },
  { occ: 'hoplite', title: { en: 'Harbor Marine', zh: '水师陆战队' }, boostA: 'might', boostB: 'vitality' },

  // Healers & Medicine (7)
  { occ: 'healer', title: { en: 'Herbal Midwife', zh: '草药医婆' }, boostA: 'vitality', boostB: 'leadership' },
  { occ: 'healer', title: { en: 'Quarantine Apothecary', zh: '防疫药师' }, boostA: 'vitality', boostB: 'intellect' },
  { occ: 'healer', title: { en: 'Bone Setter', zh: '正骨游医' }, boostA: 'vitality', boostB: 'craft' },
  { occ: 'healer', title: { en: 'Acupuncture Healer', zh: '针灸郎中' }, boostA: 'vitality', boostB: 'intellect' },
  { occ: 'healer', title: { en: 'Mountain Herb Picker', zh: '深山采药客' }, boostA: 'vitality', boostB: 'might' },
  { occ: 'healer', title: { en: 'Field Surgeon', zh: '军营外伤医' }, boostA: 'vitality', boostB: 'leadership' },
  { occ: 'healer', title: { en: 'Tonic Brewer', zh: '膏方熬药师' }, boostA: 'vitality', boostB: 'commerce' },

  // Merchants & Guilds (9)
  { occ: 'merchant', title: { en: 'Salt Caravaneer', zh: '盐帮行商' }, boostA: 'commerce', boostB: 'vitality' },
  { occ: 'merchant', title: { en: 'Coin Assayer', zh: '验银掌柜' }, boostA: 'commerce', boostB: 'intellect' },
  { occ: 'merchant', title: { en: 'Silk Broker', zh: '丝绸牙商' }, boostA: 'commerce', boostB: 'leadership' },
  { occ: 'merchant', title: { en: 'Spice Auctioneer', zh: '香料拍卖师' }, boostA: 'commerce', boostB: 'leadership' },
  { occ: 'merchant', title: { en: 'Timber Factor', zh: '木行大掌柜' }, boostA: 'commerce', boostB: 'craft' },
  { occ: 'merchant', title: { en: 'Caravanserai Host', zh: '驿馆老板' }, boostA: 'commerce', boostB: 'vitality' },
  { occ: 'merchant', title: { en: 'Amber Trader', zh: '琥珀珠宝商' }, boostA: 'commerce', boostB: 'intellect' },
  { occ: 'merchant', title: { en: 'Book Dealer', zh: '典籍书商' }, boostA: 'commerce', boostB: 'intellect' },
  { occ: 'merchant', title: { en: 'Tea Caravan Chief', zh: '茶马帮首' }, boostA: 'commerce', boostB: 'might' },

  // Architects & Engineers (8)
  { occ: 'architect', title: { en: 'Stone Arch Mason', zh: '石拱桥匠' }, boostA: 'craft', boostB: 'vitality' },
  { occ: 'architect', title: { en: 'Canal Lockmaster', zh: '运河闸师' }, boostA: 'craft', boostB: 'leadership' },
  { occ: 'architect', title: { en: 'Lens & Clock Maker', zh: '磨镜钟表匠' }, boostA: 'craft', boostB: 'intellect' },
  { occ: 'architect', title: { en: 'Aqueduct Surveyor', zh: '引水渠测绘师' }, boostA: 'craft', boostB: 'intellect' },
  { occ: 'architect', title: { en: 'Catapult Wright', zh: '攻城机巧匠' }, boostA: 'craft', boostB: 'might' },
  { occ: 'architect', title: { en: 'Dome Sculptor', zh: '穹顶石雕师' }, boostA: 'craft', boostB: 'leadership' },
  { occ: 'architect', title: { en: 'Watermill Engineer', zh: '水车机械师' }, boostA: 'craft', boostB: 'vitality' },
  { occ: 'architect', title: { en: 'Mosaic Artisan', zh: '神庙镶嵌画师' }, boostA: 'craft', boostB: 'commerce' },
];

/** 48 Distinct LEGO Personality & Aptitude Tags (each character gets 3 distinct visible tags!) */
export const LEGO_TAGS: BiText[] = [
  { en: 'Photographic Memory', zh: '过目不忘' },
  { en: 'Born Strength', zh: '天生神力' },
  { en: 'Iron Integrity', zh: '铁面无私' },
  { en: 'Silver Tongue', zh: '巧舌如簧' },
  { en: 'Bookworm', zh: '嗜书如命' },
  { en: 'Sharp Calculator', zh: '精打细算' },
  { en: 'Deadeye Aim', zh: '百步穿杨' },
  { en: 'Master Brush', zh: '妙手丹青' },
  { en: 'Keen Appraiser', zh: '慧眼识珠' },
  { en: 'Unbending Spine', zh: '刚正不阿' },
  { en: 'Ice-Cold Calm', zh: '临危不乱' },
  { en: 'Divine Craft', zh: '鬼斧神工' },
  { en: 'Effortless Grace', zh: '游刃有余' },
  { en: 'Benevolent Heart', zh: '仁心济世' },
  { en: 'Foresight', zh: '洞察先机' },
  { en: 'Generous Spirit', zh: '豪爽仗义' },
  { en: 'Steely Resolve', zh: '沉毅果决' },
  { en: 'Polymath', zh: '博闻强识' },
  { en: 'Wild Inventor', zh: '奇思妙想' },
  { en: 'Grand Strategist', zh: '运筹帷幄' },
  { en: 'Iron Will', zh: '铁骨铮铮' },
  { en: 'Eager Learner', zh: '敏而好学' },
  { en: 'Man of Word', zh: '守信重诺' },
  { en: 'Fearless Nerve', zh: '胆识过人' },
  { en: 'Wind Reader', zh: '巧借东风' },
  { en: 'Crisis Solver', zh: '化险为夷' },
  { en: 'Tireless Worker', zh: '躬耕不辍' },
  { en: 'Original Mind', zh: '匠心独运' },
  { en: 'Nimble Hands', zh: '心灵手巧' },
  { en: 'Eagle Detail', zh: '见微知著' },
  { en: 'Night Owl', zh: '挑灯夜读' },
  { en: 'Early Riser', zh: '闻鸡起舞' },
  { en: 'Sea Legs', zh: '乘风破浪' },
  { en: 'Mountain Stride', zh: '健步如飞' },
  { en: 'Herb Nose', zh: '百草识香' },
  { en: 'Star Gazer', zh: '夜观天象' },
  { en: 'Crowd Charmer', zh: '一呼百应' },
  { en: 'Thrifty Keeper', zh: '节俭持家' },
  { en: 'Bold Gambler', zh: '敢为人先' },
  { en: 'Peacemaker', zh: '息事宁人' },
  { en: 'Perfectionist', zh: '精益求精' },
  { en: 'Wanderlust', zh: '行万里路' },
  { en: 'Storyteller', zh: '出口成章' },
  { en: 'Iron Lungs', zh: '中气十足' },
  { en: 'Frost Proof', zh: '寒暑不侵' },
  { en: 'Luck Magnet', zh: '吉星高照' },
  { en: 'Polyglot', zh: '通晓多语' },
  { en: 'Patient Mentor', zh: '诲人不倦' },
];

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Deterministically assigns 3 tailored LEGO tags to any Historical S/SS Legend! */
export function getHistoricalHeroTags(id: string, stats: Stats6, occ: OccupationKey): BiText[] {
  const h = hashStr(id);
  const topStat = (Object.keys(stats) as StatKey[]).sort((a, b) => stats[b] - stats[a])[0];
  const statTagIdx: Record<StatKey, number[]> = {
    leadership: [2, 10, 19, 36, 22],
    might: [1, 6, 16, 20, 23],
    intellect: [0, 4, 14, 17, 35],
    craft: [11, 18, 27, 28, 40],
    commerce: [3, 5, 8, 24, 38],
    vitality: [13, 25, 34, 43, 44],
  };
  const pool = statTagIdx[topStat];
  const t1 = LEGO_TAGS[pool[h % pool.length]];
  const t2 = LEGO_TAGS[(h + occ.length * 7 + 11) % LEGO_TAGS.length];
  const t3 = LEGO_TAGS[(Math.floor(h / 7) + 23) % LEGO_TAGS.length];
  const uniq = [t1];
  if (t2.zh !== t1.zh) uniq.push(t2);
  if (t3.zh !== t1.zh && t3.zh !== t2.zh) uniq.push(t3);
  return uniq;
}

/** Expanded Regional Name & Place Pools */
export const EXPANDED_REGIONS: Record<RegionKey, { male: BiText[]; female: BiText[]; places: BiText[] }> = {
  mediterranean: {
    male: [
      { en: 'Nikias', zh: '尼基亚斯' }, { en: 'Marcus', zh: '马库斯' }, { en: 'Lukas', zh: '卢卡斯' }, { en: 'Cassius', zh: '卡西乌斯' },
      { en: 'Damon', zh: '达蒙' }, { en: 'Titus', zh: '提图斯' }, { en: 'Alexios', zh: '阿莱克修斯' }, { en: 'Valerius', zh: '瓦莱里乌斯' },
      { en: 'Matteo', zh: '马泰奥' }, { en: 'Lorenzo', zh: '洛伦佐' }, { en: 'Stefan', zh: '斯特凡' }, { en: 'Gaius', zh: '盖乌斯' },
      { en: 'Julian', zh: '朱利安' }, { en: 'Theo', zh: '西奥' }, { en: 'Dorian', zh: '多里安' }, { en: 'Hector', zh: '赫克托' },
    ],
    female: [
      { en: 'Helena', zh: '海伦娜' }, { en: 'Livia', zh: '利维娅' }, { en: 'Chloe', zh: '克洛伊' }, { en: 'Aurelia', zh: '奥蕾莉亚' },
      { en: 'Daphne', zh: '达芙妮' }, { en: 'Sophia', zh: '索菲娅' }, { en: 'Chiara', zh: '基娅拉' }, { en: 'Beatrice', zh: '贝阿特丽丝' },
      { en: 'Irene', zh: '伊琳娜' }, { en: 'Camilla', zh: '卡米拉' }, { en: 'Phoebe', zh: '菲比' }, { en: 'Elena', zh: '埃琳娜' },
      { en: 'Clara', zh: '克拉拉' }, { en: 'Vittoria', zh: '维多利亚' }, { en: 'Lydia', zh: '莉迪亚' }, { en: 'Aria', zh: '阿里亚' },
    ],
    places: [
      { en: 'Corinth', zh: '科林斯' }, { en: 'Rhodes', zh: '罗德岛' }, { en: 'Ostia', zh: '奥斯蒂亚' }, { en: 'Delos', zh: '提洛岛' },
      { en: 'Smyrna', zh: '士麦那' }, { en: 'Venice', zh: '威尼斯' }, { en: 'Siena', zh: '锡耶纳' }, { en: 'Marseille', zh: '马赛' },
      { en: 'Thessaloniki', zh: '塞萨洛尼基' }, { en: 'Naples', zh: '那不勒斯' }, { en: 'Genoa', zh: '热那亚' }, { en: 'Verona', zh: '维罗纳' },
    ],
  },
  near_east: {
    male: [
      { en: 'Tariq', zh: '塔里克' }, { en: 'Cyrus', zh: '居鲁士' }, { en: 'Darius', zh: '大流士' }, { en: 'Amos', zh: '阿摩司' },
      { en: 'Sargon', zh: '萨尔贡' }, { en: 'Samir', zh: '萨米尔' }, { en: 'Karim', zh: '卡里姆' }, { en: 'Farid', zh: '法里德' },
      { en: 'Nabil', zh: '纳比勒' }, { en: 'Rami', zh: '拉米' }, { en: 'Zayd', zh: '扎伊德' }, { en: 'Hassan', zh: '哈桑' },
      { en: 'Omar', zh: '奥马尔' }, { en: 'Yusuf', zh: '优素福' }, { en: 'Malik', zh: '马利克' }, { en: 'Idris', zh: '伊德里斯' },
    ],
    female: [
      { en: 'Miriam', zh: '米丽娅姆' }, { en: 'Nadia', zh: '娜迪亚' }, { en: 'Esther', zh: '以斯帖' }, { en: 'Layla', zh: '莱拉' },
      { en: 'Zara', zh: '扎拉' }, { en: 'Farah', zh: '法拉' }, { en: 'Yasmin', zh: '雅丝敏' }, { en: 'Samira', zh: '萨米拉' },
      { en: 'Leila', zh: '蕾拉' }, { en: 'Amina', zh: '阿米娜' }, { en: 'Rana', zh: '拉娜' }, { en: 'Soraya', zh: '索拉雅' },
      { en: 'Dalia', zh: '达莉亚' }, { en: 'Hana', zh: '哈娜' }, { en: 'Noor', zh: '努尔' }, { en: 'Salma', zh: '萨尔玛' },
    ],
    places: [
      { en: 'Tyre', zh: '推罗' }, { en: 'Babylon', zh: '巴比伦' }, { en: 'Memphis', zh: '孟菲斯' }, { en: 'Petra', zh: '佩特拉' },
      { en: 'Palmyra', zh: '巴尔米拉' }, { en: 'Damascus', zh: '大马士革' }, { en: 'Shiraz', zh: '设拉子' }, { en: 'Aleppo', zh: '阿勒颇' },
      { en: 'Samarkand', zh: '撒马尔罕' }, { en: 'Bukhara', zh: '布哈拉' }, { en: 'Isfahan', zh: '伊斯法罕' }, { en: 'Byblos', zh: '比布鲁斯' },
    ],
  },
  east_asia: {
    male: [
      { en: 'Chen Wu', zh: '陈武' }, { en: 'Lin Bo', zh: '林伯' }, { en: 'Renjiro', zh: '仁次郎' }, { en: 'Su Ming', zh: '苏明' },
      { en: 'Zhou An', zh: '周安' }, { en: 'Gu Yan', zh: '顾炎' }, { en: 'Shen Qing', zh: '沈青' }, { en: 'Xu Hang', zh: '徐航' },
      { en: 'Lu Feng', zh: '陆峰' }, { en: 'Haruto', zh: '晴斗' }, { en: 'Min-jun', zh: '敏俊' }, { en: 'Song Yuan', zh: '宋远' },
      { en: 'Bai Heng', zh: '白衡' }, { en: 'Kenji', zh: '健二' }, { en: 'Ji-ho', zh: '志浩' }, { en: 'Wei Ran', zh: '卫然' },
    ],
    female: [
      { en: 'Mei Lin', zh: '梅林' }, { en: 'Yuki', zh: '由纪' }, { en: 'Qing He', zh: '清禾' }, { en: 'Hana', zh: '花织' },
      { en: 'Su Lan', zh: '苏兰' }, { en: 'Wen Xin', zh: '文心' }, { en: 'Yun Xi', zh: '云溪' }, { en: 'Sakura', zh: '樱子' },
      { en: 'Seo-yeon', zh: '瑞妍' }, { en: 'Shu Yao', zh: '舒瑶' }, { en: 'Aoi', zh: '葵衣' }, { en: 'Ning Xue', zh: '宁雪' },
      { en: 'Lian Hua', zh: '莲华' }, { en: 'Chihiro', zh: '千寻' }, { en: 'Ji-woo', zh: '智雨' }, { en: 'An Ning', zh: '安宁' },
    ],
    places: [
      { en: 'Luoyang', zh: '洛阳' }, { en: 'Quanzhou', zh: '泉州' }, { en: 'Nara', zh: '奈良' }, { en: 'Suzhou', zh: '苏州' },
      { en: 'Chang’an', zh: '长安' }, { en: 'Hangzhou', zh: '杭州' }, { en: 'Chengdu', zh: '成都' }, { en: 'Kyoto', zh: '京都' },
      { en: 'Gyeongju', zh: '庆州' }, { en: 'Yangzhou', zh: '扬州' }, { en: 'Dunhuang', zh: '敦煌' }, { en: 'Fuzhou', zh: '福州' },
    ],
  },
  indus: {
    male: [
      { en: 'Arjun', zh: '阿周那' }, { en: 'Vikram', zh: '维克拉姆' }, { en: 'Rohan', zh: '罗汉' }, { en: 'Dev', zh: '德夫' },
      { en: 'Kavi', zh: '卡维' }, { en: 'Aarav', zh: '阿劳夫' }, { en: 'Nikhil', zh: '尼基尔' }, { en: 'Surya', zh: '苏里亚' },
      { en: 'Kiran', zh: '基兰' }, { en: 'Rajan', zh: '拉詹' }, { en: 'Pranav', zh: '普拉纳夫' }, { en: 'Harsha', zh: '戒日' },
    ],
    female: [
      { en: 'Priya', zh: '普丽娅' }, { en: 'Ananya', zh: '阿娜妮娅' }, { en: 'Mira', zh: '米拉' }, { en: 'Tara', zh: '塔拉' },
      { en: 'Sita', zh: '悉多' }, { en: 'Kavya', zh: '卡维亚' }, { en: 'Devi', zh: '黛薇' }, { en: 'Nila', zh: '妮拉' },
      { en: 'Rani', zh: '拉妮' }, { en: 'Meera', zh: '米拉雅' }, { en: 'Asha', zh: '阿莎' }, { en: 'Indira', zh: '英迪拉' },
    ],
    places: [
      { en: 'Harappa', zh: '哈拉帕' }, { en: 'Varanasi', zh: '瓦拉纳西' }, { en: 'Taxila', zh: '呾叉始罗' }, { en: 'Calicut', zh: '卡利卡特' },
      { en: 'Nalanda', zh: '那烂陀' }, { en: 'Madurai', zh: '马杜赖' }, { en: 'Ujjain', zh: '乌贾因' }, { en: 'Jaipur', zh: '斋浦尔' },
    ],
  },
  mesoamerica: {
    male: [
      { en: 'Itzel', zh: '伊策尔' }, { en: 'Tlaloc', zh: '特拉洛克' }, { en: 'Mateo', zh: '马特奥' }, { en: 'Kaan', zh: '卡安' },
      { en: 'Balam', zh: '巴拉姆' }, { en: 'Tupac', zh: '图帕克' }, { en: 'Inti', zh: '因蒂' }, { en: 'Diego', zh: '迭戈' },
      { en: 'Chaac', zh: '查克' }, { en: 'Quetzal', zh: '克察尔' }, { en: 'Ramiro', zh: '拉米罗' }, { en: 'Nahuatl', zh: '纳瓦' },
    ],
    female: [
      { en: 'Citlali', zh: '西特拉莉' }, { en: 'Xochitl', zh: '索奇特尔' }, { en: 'Nayeli', zh: '纳耶莉' }, { en: 'Ixchel', zh: '伊希切尔' },
      { en: 'Yaretzi', zh: '亚雷齐' }, { en: 'Marisol', zh: '玛丽索' }, { en: 'Killa', zh: '基拉' }, { en: 'Amaru', zh: '阿玛鲁' },
      { en: 'Paloma', zh: '帕洛玛' }, { en: 'Talia', zh: '塔莉亚' }, { en: 'Itzayana', zh: '伊萨亚娜' }, { en: 'Lucia', zh: '露西亚' },
    ],
    places: [
      { en: 'Tikal', zh: '蒂卡尔' }, { en: 'Oaxaca', zh: '瓦哈卡' }, { en: 'Cusco', zh: '库斯科' }, { en: 'Palenque', zh: '帕伦克' },
      { en: 'Copan', zh: '科潘' }, { en: 'Quito', zh: '基多' }, { en: 'Cholula', zh: '乔卢拉' }, { en: 'Cajamarca', zh: '卡哈马卡' },
    ],
  },
  sub_saharan: {
    male: [
      { en: 'Kwame', zh: '夸梅' }, { en: 'Mansa', zh: '曼萨' }, { en: 'Kofi', zh: '科菲' }, { en: 'Sundi', zh: '松迪' },
      { en: 'Bakar', zh: '巴卡尔' }, { en: 'Tunde', zh: '通德' }, { en: 'Chidi', zh: '奇迪' }, { en: 'Jabari', zh: '贾巴里' },
      { en: 'Dawit', zh: '达维特' }, { en: 'Sekou', zh: '塞库' }, { en: 'Zola', zh: '佐拉' }, { en: 'Tafari', zh: '塔法里' },
    ],
    female: [
      { en: 'Amina', zh: '阿米娜' }, { en: 'Zuri', zh: '祖丽' }, { en: 'Nia', zh: '妮娅' }, { en: 'Sadia', zh: '萨迪亚' },
      { en: 'Makena', zh: '玛肯娜' }, { en: 'Ayana', zh: '阿亚娜' }, { en: 'Imani', zh: '伊玛尼' }, { en: 'Binta', zh: '宾塔' },
      { en: 'Selam', zh: '塞拉姆' }, { en: 'Kendra', zh: '肯德拉' }, { en: 'Nala', zh: '娜拉' }, { en: 'Femi', zh: '费米' },
    ],
    places: [
      { en: 'Timbuktu', zh: '廷巴克图' }, { en: 'Meroe', zh: '麦罗埃' }, { en: 'Aksum', zh: '阿克苏姆' }, { en: 'Gao', zh: '加奥' },
      { en: 'Djenne', zh: '杰内' }, { en: 'Kano', zh: '卡诺' }, { en: 'Kilwa', zh: '基尔瓦' }, { en: 'Gondar', zh: '贡德尔' },
    ],
  },
};

/** 24 Origins × 24 Turning Points × 24 Legacies × 16 Endings = 221,184+ story combinations! */
const STORY_ORIGINS: BiText[] = [
  { en: 'Raised beside a roaring river mill', zh: '自幼在轰鸣的水磨坊边长大' },
  { en: 'Born during a three-year harvest drought', zh: '降生于大旱三年的荒岁河谷' },
  { en: 'Apprenticed at age nine in a bustling market lane', zh: '九岁便在喧闹集市巷口当学徒' },
  { en: 'Grew up watching beacon fires along the mountain pass', zh: '自小在北境烽火台下听风长大' },
  { en: 'Raised in a crowded harbor tenement smelling of salt and pine tar', zh: '生于充满海盐与松焦油气味的码头大院' },
  { en: 'Orphaned early and raised by guild elders', zh: '幼年失怙却被行会老匠人合力抚养成人' },
  { en: 'Born into a traveling caravan family', zh: '生于常年穿梭商道的驼队之家' },
  { en: 'Taught to read from cracked clay tablets in a temple porch', zh: '在神庙廊下借着残破泥板自学识字' },
  { en: 'Grew up tending highland olive and pear terraces', zh: '自幼在陡峭梯田间照料果树与麦垄' },
  { en: 'Raised by a midwife who knew three hundred mountain herbs', zh: '由精通三百味草药的乡间医婆一手带大' },
  { en: 'Spent childhood salvaging driftwood and iron nails after storms', zh: '童年常在暴雨后沿河岸拾拣浮木与旧铁钉' },
  { en: 'Born in a peaceful border hamlet where three tongues were spoken', zh: '生于通行三种方言的边境驿站村落' },
  { en: 'Trained beneath a strict grandfather who measured everything twice', zh: '在凡事必复尺两遍的严厉祖父膝下学艺' },
  { en: 'Grew up sketching stars on tavern slates every clear night', zh: '每逢晴夜总爱在酒馆石板背面勾画星图' },
  { en: 'Born during a grand festival celebrating a newly opened road', zh: '生于新修驰道贯通全境的欢庆之夜' },
  { en: 'Raised in a quiet pottery kiln yard beside the western canal', zh: '在西岸运河旁的安静陶窑院落中长大' },
  { en: 'Spent youth hauling charcoal up snowy foundry switchbacks', zh: '少年时常背着木炭往返雪山锻炉山道' },
  { en: 'Learned arithmetic by counting spice sacks for desert merchants', zh: '靠帮沙漠商队清点香料麻袋练出一手心算' },
  { en: 'Grew up listening to sailors trade tales beneath the harbor lighthouse', zh: '从小在海港灯塔下听老水手讲述远海奇闻' },
  { en: 'Raised inside a sunlit glassblower studio on Bazaar Street', zh: '在商街满屋流光的琉璃作坊里度过童年' },
  { en: 'Born under a meteor shower that lit the entire southern valley', zh: '生于流星雨照亮整片河谷的奇夜' },
  { en: 'Trained as a bell-ringer who memorized every wind change in the hills', zh: '少年司职敲钟，听风便能辨明山谷晴雨' },
  { en: 'Grew up beside a sacred cherry grove copying ancient stone rubbings', zh: '幼年常在圣林古碑旁拓印前人铭文' },
  { en: 'Raised in a bustling river ferry house that never closed its doors', zh: '生于彻夜亮灯迎来送往的古渡口人家' },
];

const STORY_TURNING: BiText[] = [
  { en: 'when floodwaters threatened the lower granaries', zh: '那年春汛洪水逼近下游官仓' },
  { en: 'when winter fever swept across three crowded wards', zh: '隆冬热病席卷三座拥挤街坊之时' },
  { en: 'when raiders appeared on the ridge before dawn', zh: '黎明前夕山脊突现游骑烽烟之际' },
  { en: 'when an autumn gale shattered the harbor pier', zh: '一场秋飓风掀翻海湾木栈道之后' },
  { en: 'when a greedy tax collector falsified the town rolls', zh: '贪吏趁乱篡改田赋税册之时' },
  { en: 'when the main stone arch bridge cracked in a tremor', zh: '强震震裂城外唯一石拱桥之际' },
  { en: 'when a sudden frost ruined half the valley seedlings', zh: '倒春寒一夜冻坏半数河谷禾苗之后' },
  { en: 'when rival merchants blockaded the salt pass', zh: '邻邦商帮联手封锁食盐山口之际' },
  { en: 'when a bakery blaze raced toward the timber warehouses', zh: '长街火起直逼官府木料仓之时' },
  { en: 'when thick fog blinded three incoming grain barges', zh: '浓雾锁河令三艘粮船迷失航道之际' },
  { en: 'when the ancient cistern pipes rusted and ran dry', zh: '地下暗渠年久渗漏导致全城断水之时' },
  { en: 'when an imperial envoy arrived demanding maps by sunrise', zh: '使节星夜抵城限令天明前献出舆图之际' },
  { en: 'when foreign pilgrims brought strange seeds and instruments', zh: '远方旅人携来奇异谷种与铜仪之时' },
  { en: 'when a prolonged truce opened a forgotten highland trail', zh: '边境停火意外打通尘封古道之后' },
  { en: 'when two neighboring towns nearly came to blows over canal water', zh: '相邻两镇为争灌渠水源剑拔弩张之际' },
  { en: 'when an eclipse panicked the entire marketplace', zh: '日食突降令整座集市陷入恐慌之时' },
  { en: 'when a sunken cargo barge blocked the main lock gate', zh: '满载石料的驳船沉没堵死运河船闸之时' },
  { en: 'when counterfeit bronze coins shook merchant trust', zh: '私铸假币流入集市引发挤兑风波之际' },
  { en: 'when a blizzard buried the mountain supply caravan', zh: '暴雪封山困住整支越岭补给驼队之时' },
  { en: 'when wild boars and locusts struck the autumn fields', zh: '秋收前夕山兽与蝗群齐袭梯田之际' },
  { en: 'when a famous clocktower jammed before the coronation', zh: '庆典前夜城中大钟楼齿轮突然卡死之时' },
  { en: 'when a rival navy tested the bay’s chain boom at midnight', zh: '敌国轻舟趁夜偷袭海湾拦江铁索之际' },
  { en: 'when an old library roof leaked during monsoon rains', zh: '梅雨季书院屋顶漏水危及千卷孤本之时' },
  { en: 'when silk dyers ran out of indigo before the royal fair', zh: '大集前夕染坊靛蓝断货引发毁约危机之际' },
];

const STORY_LEGACIES: BiText[] = [
  { en: 'devised a clever counterweight sluice that saved two hundred households', zh: '巧制配重木闸化解险情，保住两百户百姓生计' },
  { en: 'rallied neighbors into an overnight relay and held the line until sunrise', zh: '连夜组织乡邻接力抢修，硬生生撑到黎明援军赶到' },
  { en: 'brewed bitter bark infusions and posted clean-water notices on every well', zh: '熬制草药汤剂并在每口水井旁贴出洁水告示稳住民心' },
  { en: 'mapped every hidden shoal and pass from memory so caravans traveled safely', zh: '凭惊人记忆绘出暗礁与隘口全图，让商队十年零折损' },
  { en: 'invented sealed clay credit tallies that revived cross-town trade overnight', zh: '想出火漆陶筹结算之法，一夜盘活五镇粮盐商贸' },
  { en: 'carved interlocking dry-stone arches that outlasted four kings', zh: '不用灰浆仅凭榫卯砌出坚固石拱，历经四代君王仍岿然不倒' },
  { en: 'taught forty market orphans to calculate weights and read ledgers for free', zh: '免费收留四十名集市孤儿教算账识字，带出一代精明账房' },
  { en: 'planted a ten-mile cypress windbreak that shielded farmland for generations', zh: '带领乡民种下十里柏树防风林，护住西原良田整整三代人' },
  { en: 'tempered lightweight tools and spearheads in the same sleepless forge', zh: '日夜拉风箱改良锻造火候，让农具与守城矛锋同样耐用' },
  { en: 'kept a forty-year weather journal that helped farmers time every sowing', zh: '坚持记下四十年阴晴水文日志，让全境春耕秋收再无盲目' },
  { en: 'steered boats through blinding fog using tuned bronze bell echoes', zh: '借校音铜钟回声辨明雾夜礁石，引着满载粮船平安靠港' },
  { en: 'brokered a fair water-sharing stone charter still honored decades later', zh: '起草刻石为凭的公平分水契约，数十年后仍为两城共守' },
  { en: 'grafted frost-proof wild roots onto orchard trees, doubling winter food stores', zh: '把耐寒野树根系嫁接入果园，让全城冬储果干翻了一倍' },
  { en: 'built a pedal waterwheel from salvaged wagon spokes for dry terraces', zh: '拆旧马车轮辐拼出脚踏水车，让高坡梯田头一回喝上清泉' },
  { en: 'preserved three chests of civic ledgers and exposed corrupt weights', zh: '冒险藏好原始官账并当众揭穿假秤，赢来全城百姓交口称赞' },
  { en: 'kept a roadside oil lamp lit every stormy night for fifty straight years', zh: '五十年如一日逢雨点亮路口孤灯，指引无数迷途行客找到石桥' },
  { en: 'cast a calibrated bronze standard weight adopted by every guild in the valley', zh: '铸出全境统一的青铜官秤法码，终结了数十年市井纠纷' },
  { en: 'trained homing pigeons that cut harvest price dispatches from six days to one', zh: '驯养信鸽驿网，让跨城粮价行情比快马提前五天送达' },
  { en: 'built floating bamboo pontoons that kept armies and grain moving across floods', zh: '连夜编扎竹筏浮桥，确保汛期粮车与援军畅行无阻' },
  { en: 'extracted brilliant purple dye from coastal shells and revived silk exports', zh: '从海滨贝壳中提炼出鲜亮紫染，让丝路商镇绸缎身价倍增' },
  { en: 'crafted wooden prosthetic tools that let wounded veterans return to their guilds', zh: '为负伤老兵巧造木械义手，助他们重返工坊自食其力' },
  { en: 'repaired a centuries-old astrolabe from scratch without a single blueprint', zh: '全凭心算重配三百枚铜齿，修好了停摆百年的观星古仪' },
  { en: 'organized neighborhood soup kitchens that kept every child fed through winter', zh: '带头设粥棚义仓，让寒冬荒年里全城孩童无一挨饿' },
  { en: 'devised wax-sealed waterproof scrolls that saved the archive during floods', zh: '首创蜂蜡油布护卷法，在连天暴雨中保住三千卷文明典籍' },
];

const STORY_ENDINGS: BiText[] = [
  { en: 'Neighbors still tell children their name at harvest feasts.', zh: '每逢丰收庆典，乡邻仍会在炉火边向孩童讲起这段往事。' },
  { en: 'Never sought noble title, asking only for sturdy boots and clear skies.', zh: '一生婉拒封赏，只求脚下皮靴耐穿、头顶晴空万里。' },
  { en: 'Left behind a battered leather notebook packed with sketches and proverbs.', zh: '离世时留下一本磨破边角的皮面笔记，满页皆是草图与箴言。' },
  { en: 'Their descendants still maintain the stone marker beside the bridge.', zh: '后人至今仍按时擦拭石桥旁那块刻着他们名姓的石碑。' },
  { en: 'Known across three provinces for an unmistakable laugh and honest scale.', zh: '三城之内无人不识那爽朗笑声与绝不缺斤少两的铜秤。' },
  { en: 'Outlived three monarchs while still strolling the market every morning.', zh: '熬过三代君王仍每天清晨准时穿过集市问候老友。' },
  { en: 'A quiet life whose ripples strengthened the entire realm.', zh: '平凡一生掀起的微澜，悄然托起了整座文明的根基。' },
  { en: 'City scribes later copied their tips into the official guild handbook.', zh: '城邦书吏后来把他们的经验郑重抄进了官修行会手册。' },
  { en: 'Apprentices still hang their worn copper ruler above the workshop door.', zh: '徒弟们至今仍把他们用旧的铜尺挂在工坊门楣上祈福。' },
  { en: 'A street corner tea stall still bears their cheerful nickname.', zh: '集市拐角那家老茶铺至今还用他们的绰号作招牌。' },
  { en: 'Passed down a secret family recipe treasured by travelers from afar.', zh: '留下一道独门食方，至今仍是过往商旅最爱的乡味。' },
  { en: 'Even rival envoys paused to bow at their roadside willow tree.', zh: '连邻邦使节路过城外那棵手植垂柳时都会驻马致意。' },
  { en: 'Proved that ordinary hands can tilt the scales of history.', zh: '用一双凡人之手，悄然拨动了整座大陆的历史指针。' },
  { en: 'Wrote a single line on their tombstone: “Left the road smoother than I found it.”', zh: '墓碑上只留一句话：我走过的路，比来时更平了些。' },
  { en: 'Folk songs along the river still hum the rhythm of their hammer.', zh: '河岸船夫号子里至今仍哼着当年工坊打铁的节拍。' },
  { en: 'Their tools remain on display inside the Capital Guildhall.', zh: '当年随身携带的匠具至今陈列在王都百工堂正厅。' },
];

export const EXPANDED_COMMON_TRAITS: TraitDef[] = [
  { id: 'steady_hands', name: { en: 'Steady Hands', zh: '踏实肯干' }, desc: { en: 'Steady Pop & Food base', zh: '稳定提供人口与粮食基数' }, tier: 'common', scope: 'city', effectType: 'pop_bonus', value: 0.04 },
  { id: 'long_lived', name: { en: 'Iron Longevity', zh: '长寿体魄' }, desc: { en: 'High stability & tax endurance', zh: '高稳定度与长期税基' }, tier: 'common', scope: 'city', effectType: 'gold_bonus', value: 0.05 },
  { id: 'stout_militia', name: { en: 'Stout Levy', zh: '健壮兵源' }, desc: { en: 'Converts into extra troops', zh: '入籍后转化更多常备兵' }, tier: 'common', scope: 'war', effectType: 'army_bonus', value: 0.05 },
  { id: 'keen_ledger', name: { en: 'Market Sense', zh: '精明账房' }, desc: { en: 'Extra caravan coin flow', zh: '提升商路贸易金币流' }, tier: 'common', scope: 'city', effectType: 'gold_bonus', value: 0.06 },
  { id: 'artisan_eye', name: { en: 'Artisan Eye', zh: '巧手匠心' }, desc: { en: 'Boosts workshop efficiency', zh: '稳步提升工坊建设效率' }, tier: 'common', scope: 'city', effectType: 'build_speed', value: 0.05 },
  { id: 'river_sense', name: { en: 'River Sense', zh: '通晓水脉' }, desc: { en: 'Improves irrigation & transport', zh: '提升河运与灌渠效率' }, tier: 'common', scope: 'city', effectType: 'pop_bonus', value: 0.05 },
  { id: 'night_watch', name: { en: 'Vigilant Watch', zh: '夜巡警觉' }, desc: { en: 'Reduces crisis damage', zh: '增强城防与危机预警' }, tier: 'common', scope: 'city', effectType: 'crisis_shield', value: 0.06 },
  { id: 'curious_mind', name: { en: 'Curious Mind', zh: '好学敏思' }, desc: { en: 'Steady science contribution', zh: '提供稳定科技灵感积累' }, tier: 'common', scope: 'city', effectType: 'sci_bonus', value: 0.05 },
  { id: 'silk_trader', name: { en: 'Silk Broker', zh: '丝路通商' }, desc: { en: 'Bazaar trade bonus', zh: '提升商镇互市抽成' }, tier: 'common', scope: 'city', effectType: 'gold_bonus', value: 0.06 },
  { id: 'iron_nerve', name: { en: 'Iron Nerve', zh: '临阵不惊' }, desc: { en: 'Frontline morale boost', zh: '增强前线阵型士气' }, tier: 'common', scope: 'war', effectType: 'army_bonus', value: 0.06 },
  { id: 'herbal_lore', name: { en: 'Herbal Lore', zh: '熟谙草木' }, desc: { en: 'Improves public health', zh: '增强疫病防护与民生' }, tier: 'common', scope: 'city', effectType: 'crisis_shield', value: 0.07 },
  { id: 'clock_tinker', name: { en: 'Clock Tinker', zh: '巧思机括' }, desc: { en: 'Engineering insight', zh: '加速工坊与机械产出' }, tier: 'common', scope: 'city', effectType: 'sci_bonus', value: 0.06 },
];

/** 10 Rare Extraordinary Traits that even random C/B/A humans can awaken! */
export const RARE_RANDOM_TRAITS: TraitDef[] = [
  { id: 'miracle_savant', name: { en: 'Uncommon Savant', zh: '平民奇才 · 过目不忘' }, desc: { en: 'Science +18% while seated', zh: '在世任职科技 +18%' }, tier: 'rare', scope: 'city', effectType: 'sci_bonus', value: 0.18 },
  { id: 'born_vanguard', name: { en: 'Born Vanguard', zh: '平民奇才 · 天生神力' }, desc: { en: 'War Power +18% while leading', zh: '在世带兵军力 +18%' }, tier: 'rare', scope: 'war', effectType: 'army_bonus', value: 0.18 },
  { id: 'midas_touch', name: { en: 'Caravan Savvy', zh: '平民奇才 · 百世奇商' }, desc: { en: 'Trade Gold +18% while seated', zh: '在世任职金币 +18%' }, tier: 'rare', scope: 'city', effectType: 'gold_bonus', value: 0.18 },
  { id: 'iron_healer', name: { en: 'Miracle Herbalist', zh: '平民奇才 · 济世良方' }, desc: { en: 'Crisis Shield +20% while seated', zh: '在世任职抗疫减损 +20%' }, tier: 'rare', scope: 'city', effectType: 'crisis_shield', value: 0.2 },
  { id: 'master_wright', name: { en: 'Divine Craftsman', zh: '平民奇才 · 巧夺天工' }, desc: { en: 'Realm Growth +16% while seated', zh: '在世任职建设效率 +16%' }, tier: 'rare', scope: 'city', effectType: 'build_speed', value: 0.16 },
  { id: 'star_navigator', name: { en: 'Star Navigator', zh: '平民奇才 · 破浪寻星' }, desc: { en: 'Maritime Gold +20%', zh: '海陆商贸金币 +20%' }, tier: 'rare', scope: 'city', effectType: 'gold_bonus', value: 0.2 },
  { id: 'shadow_scout', name: { en: 'Shadow Outrider', zh: '平民奇才 · 千里奔袭' }, desc: { en: 'Expedition Power +19%', zh: '远征奇袭军力 +19%' }, tier: 'rare', scope: 'war', effectType: 'army_bonus', value: 0.19 },
  { id: 'oracle_voice', name: { en: 'Oracle Voice', zh: '平民奇才 · 民心所向' }, desc: { en: 'Pop Growth +18%', zh: '全境人口增速 +18%' }, tier: 'rare', scope: 'city', effectType: 'pop_bonus', value: 0.18 },
  { id: 'lens_prodigy', name: { en: 'Optics Prodigy', zh: '平民奇才 · 格物致知' }, desc: { en: 'Science Output +19%', zh: '学城科研产出 +19%' }, tier: 'rare', scope: 'city', effectType: 'sci_bonus', value: 0.19 },
  { id: 'silver_arbiter', name: { en: 'Silver Arbiter', zh: '平民奇才 · 铁面公断' }, desc: { en: 'Crisis Shield +22%', zh: '化解危机成功率大增' }, tier: 'rare', scope: 'city', effectType: 'crisis_shield', value: 0.22 },
];

const REGIONS: RegionKey[] = ['mediterranean', 'near_east', 'east_asia', 'indus', 'mesoamerica', 'sub_saharan'];

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
function pickUniqueTags(count: number): BiText[] {
  const pool = [...LEGO_TAGS];
  const res: BiText[] = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    res.push(pool.splice(idx, 1)[0]);
  }
  return res;
}

export function getRandomCombinatorialSpace(): number {
  const avgNames = 14 * 2 * 10;
  const storyCombos = STORY_ORIGINS.length * STORY_TURNING.length * STORY_LEGACIES.length * STORY_ENDINGS.length;
  const traitCombos = EXPANDED_COMMON_TRAITS.length + RARE_RANDOM_TRAITS.length;
  const tagCombos = (LEGO_TAGS.length * (LEGO_TAGS.length - 1) * (LEGO_TAGS.length - 2)) / 6;
  return 6 * avgNames * VOCATIONS.length * storyCombos * traitCombos * tagCombos;
}

/**
 * Generates an exponentially varied procedural C / B / A human with 64 vocations,
 * 3 distinct LEGO personality tags, coherent 4-part story & deterministic avatar seed!
 */
export function buildCombinatorialCitizen(
  nextUid: (prefix: string) => string,
  syncStats: (card: PersonCard) => boolean,
  forceTierA = false,
  startAge = 0
): PersonCard {
  const region = pick(REGIONS);
  const regData = EXPANDED_REGIONS[region];
  const gender: 'm' | 'f' = Math.random() < 0.52 ? 'm' : 'f';
  const first = pick(gender === 'm' ? regData.male : regData.female);
  const place = pick(regData.places);
  const voc = pick(VOCATIONS);

  const origin = pick(STORY_ORIGINS);
  const turning = pick(STORY_TURNING);
  const legacy = pick(STORY_LEGACIES);
  const ending = pick(STORY_ENDINGS);

  const bio: BiText = {
    en: `${origin.en}; ${turning.en}, ${legacy.en}. ${ending.en}`,
    zh: `${origin.zh}；${turning.zh}，${legacy.zh}。${ending.zh}`,
  };
  const milestone: BiText = {
    en: `${turning.en[0].toUpperCase()}${turning.en.slice(1)}, ${legacy.en}.`,
    zh: `${turning.zh}，${legacy.zh}。`,
  };

  const tierRoll = Math.random();
  const isTierA = forceTierA || tierRoll < 0.14;
  const isTierB = !isTierA && tierRoll < 0.48;
  const rarity: 'A' | 'B' | 'C' = isTierA ? 'A' : isTierB ? 'B' : 'C';

  const luckyMythicRoll = isTierA || Math.random() < 0.08;
  const trait = luckyMythicRoll ? pick(RARE_RANDOM_TRAITS) : pick(EXPANDED_COMMON_TRAITS);
  const tags = pickUniqueTags(isTierA ? 3 : 2);

  const arcRoll = Math.random();
  let lifespan = 56;
  let peakStart = 24;
  let peakEnd = 46;
  const kind: PersonCard['kind'] = isTierA ? 'prodigy' : 'citizen';
  let peakDescEn = '';
  let peakDescZh = '';

  const baseMin = isTierA ? 32 : isTierB ? 24 : 15;
  const baseMax = isTierA ? 58 : isTierB ? 48 : 38;
  const peakStats: Stats6 = {
    leadership: randInt(baseMin, baseMax),
    might: randInt(baseMin, baseMax),
    intellect: randInt(baseMin, baseMax),
    craft: randInt(baseMin, baseMax),
    commerce: randInt(baseMin, baseMax),
    vitality: randInt(baseMin + 4, baseMax + 6),
  };

  if (isTierA && arcRoll < 0.42) {
    lifespan = randInt(17, 27);
    peakStart = randInt(8, 13);
    peakEnd = lifespan - 1;
    peakStats[voc.boostA] = randInt(88, 96);
    peakStats[voc.boostB] = randInt(68, 82);
    peakStats.vitality = randInt(32, 48);
    peakDescEn = `Youth Prodigy: Peaks at ${peakStart}–${peakEnd}y`;
    peakDescZh = `少年奇才：${peakStart}–${peakEnd} 岁即达巅峰`;
  } else if (isTierA) {
    lifespan = randInt(58, 82);
    peakStart = randInt(25, 36);
    peakEnd = randInt(peakStart + 14, lifespan - 5);
    peakStats[voc.boostA] = randInt(82, 92);
    peakStats[voc.boostB] = randInt(72, 84);
    peakDescEn = `Master Specialist: Peaks at ${peakStart}–${peakEnd}y`;
    peakDescZh = `行业大匠：${peakStart}–${peakEnd} 岁迎来全盛`;
  } else if (arcRoll < 0.25) {
    lifespan = randInt(78, 98);
    peakStart = randInt(38, 48);
    peakEnd = randInt(66, lifespan - 4);
    peakStats[voc.boostA] = randInt(54, 72);
    peakStats.vitality = randInt(68, 86);
    peakDescEn = `Longevity Elder: Thrives ${peakStart}–${peakEnd}y`;
    peakDescZh = `高寿长者：${peakStart}–${peakEnd} 岁历久弥坚`;
  } else if (arcRoll < 0.55) {
    lifespan = randInt(50, 72);
    peakStart = randInt(22, 30);
    peakEnd = randInt(38, Math.min(58, lifespan - 4));
    peakStats[voc.boostA] = randInt(isTierB ? 58 : 44, isTierB ? 74 : 60);
    peakStats[voc.boostB] = randInt(isTierB ? 48 : 34, isTierB ? 64 : 50);
    peakDescEn = `Steady Prime: Peaks at ${peakStart}–${peakEnd}y`;
    peakDescZh = `壮年栋梁：${peakStart}–${peakEnd} 岁为黄金期`;
  } else {
    lifespan = randInt(40, 62);
    peakStart = randInt(16, 22);
    peakEnd = randInt(28, Math.min(44, lifespan - 3));
    peakStats[voc.boostA] = randInt(isTierB ? 60 : 48, isTierB ? 76 : 62);
    peakDescEn = `Early Bloom: Peaks at ${peakStart}–${peakEnd}y`;
    peakDescZh = `早慧英才：${peakStart}–${peakEnd} 岁展露锋芒`;
  }

  const card: PersonCard = {
    uid: nextUid(isTierA ? 'prodigy' : 'cit'),
    name: { en: `${first.en} of ${place.en}`, zh: `${place.zh}的${first.zh}` },
    title: isTierA ? { en: `${voc.title.en} Prodigy`, zh: `${voc.title.zh} · 奇才` } : voc.title,
    eraLabel: { en: `${place.en} Citizen`, zh: `${place.zh}生灵` },
    region,
    rarity,
    kind,
    currentAge: startAge,
    lifespan,
    peakStart,
    peakEnd,
    peakNote: { en: peakDescEn, zh: peakDescZh },
    level: 1,
    shards: 0,
    peakStats,
    stats: { ...peakStats },
    trait,
    bio,
    milestone,
    tags,
    avatar: {
      seed: randInt(1, 9999999),
      region,
      gender,
      ageBracket: 'adult',
      hairStyle: randInt(0, 13),
      beardStyle: gender === 'm' ? randInt(0, 9) : 0,
      occupation: voc.occ,
      expression: isTierA ? 'sharp' : 'calm',
    },
  };

  syncStats(card);
  return card;
}
