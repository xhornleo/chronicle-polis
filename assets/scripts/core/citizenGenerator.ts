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
  { occ: 'farmer', title: { en: 'Terrace Planter', zh: '梯田农夫', es: 'Labrador de Terrazas' }, boostA: 'vitality', boostB: 'craft' },
  { occ: 'farmer', title: { en: 'Orchard Grafter', zh: '果园嫁接师', es: 'Injertador de Huertos' }, boostA: 'vitality', boostB: 'intellect' },
  { occ: 'farmer', title: { en: 'Valley Beekeeper', zh: '山谷养蜂人', es: 'Apicultor del Valle' }, boostA: 'vitality', boostB: 'commerce' },
  { occ: 'farmer', title: { en: 'Tea Master', zh: '高山制茶师', es: 'Maestro del Té' }, boostA: 'commerce', boostB: 'vitality' },
  { occ: 'farmer', title: { en: 'Silk Sericulturist', zh: '养蚕缫丝农', es: 'Sericultor de Seda' }, boostA: 'craft', boostB: 'commerce' },
  { occ: 'farmer', title: { en: 'Vineyard Vintner', zh: '坡地酿酒师', es: 'Vinicultor de Ladera' }, boostA: 'commerce', boostB: 'craft' },
  { occ: 'farmer', title: { en: 'Dike Irrigator', zh: '引水渠管', es: 'Regador de Diques' }, boostA: 'leadership', boostB: 'vitality' },
  { occ: 'farmer', title: { en: 'Highland Shepherd', zh: '高地牧羊人', es: 'Pastor de Altura' }, boostA: 'vitality', boostB: 'might' },

  // Smiths & Metallurgy (8)
  { occ: 'smith', title: { en: 'Bronze Founder', zh: '青铜铸匠', es: 'Fundidor de Bronce' }, boostA: 'craft', boostB: 'might' },
  { occ: 'smith', title: { en: 'Sword Temperer', zh: '淬火刀匠', es: 'Templador de Espadas' }, boostA: 'might', boostB: 'craft' },
  { occ: 'smith', title: { en: 'Bell Caster', zh: '铸钟匠师', es: 'Fundidor de Campanas' }, boostA: 'craft', boostB: 'leadership' },
  { occ: 'smith', title: { en: 'Armor Plater', zh: '锻甲铁匠', es: 'Maestro Armero' }, boostA: 'might', boostB: 'vitality' },
  { occ: 'smith', title: { en: 'Goldsmith Jeweler', zh: '金银细工匠', es: 'Orfebre Joyero' }, boostA: 'craft', boostB: 'commerce' },
  { occ: 'smith', title: { en: 'Glassblower', zh: '吹琉璃匠', es: 'Soplador de Vidrio' }, boostA: 'craft', boostB: 'intellect' },
  { occ: 'smith', title: { en: 'Lock & Key Smith', zh: '精工锁匠', es: 'Cerrajero Maestro' }, boostA: 'craft', boostB: 'intellect' },
  { occ: 'smith', title: { en: 'Kiln Potter', zh: '青瓷窑师', es: 'Alfarero de Horno' }, boostA: 'craft', boostB: 'commerce' },

  // Maritime & River (7)
  { occ: 'sailor', title: { en: 'Harbor Pilot', zh: '港湾引水员', es: 'Práctico de Puerto' }, boostA: 'commerce', boostB: 'intellect' },
  { occ: 'sailor', title: { en: 'Lighthouse Keeper', zh: '礁石守灯人', es: 'Farero del Arrecife' }, boostA: 'vitality', boostB: 'leadership' },
  { occ: 'sailor', title: { en: 'River Barge Captain', zh: '运河船长', es: 'Capitán de Barcaza' }, boostA: 'commerce', boostB: 'might' },
  { occ: 'sailor', title: { en: 'Shipwright Master', zh: '造船大匠', es: 'Maestro Carpintero Naval' }, boostA: 'craft', boostB: 'leadership' },
  { occ: 'sailor', title: { en: 'Pearl Diver', zh: '深海采珠人', es: 'Buzo de Perlas' }, boostA: 'vitality', boostB: 'commerce' },
  { occ: 'sailor', title: { en: 'Ocean Navigator', zh: '远洋领航员', es: 'Navegante Oceánico' }, boostA: 'intellect', boostB: 'leadership' },
  { occ: 'sailor', title: { en: 'Sail Weaver', zh: '织帆老手', es: 'Tejedor de Velas' }, boostA: 'craft', boostB: 'vitality' },

  // Scholars & Scribes (9)
  { occ: 'scholar', title: { en: 'Mapmaker Scribe', zh: '舆图画师', es: 'Escriba Cartógrafo' }, boostA: 'intellect', boostB: 'craft' },
  { occ: 'scholar', title: { en: 'Tax Archivist', zh: '账册书吏', es: 'Archivero Fiscal' }, boostA: 'intellect', boostB: 'commerce' },
  { occ: 'scholar', title: { en: 'Star Almanac Keeper', zh: '历法观象吏', es: 'Guardián del Almanaque' }, boostA: 'intellect', boostB: 'vitality' },
  { occ: 'scholar', title: { en: 'Law Chronicler', zh: '律法注疏师', es: 'Cronista Jurídico' }, boostA: 'intellect', boostB: 'leadership' },
  { occ: 'scholar', title: { en: 'Woodblock Printer', zh: '雕版印书匠', es: 'Impresor Xilógrafo' }, boostA: 'craft', boostB: 'intellect' },
  { occ: 'scholar', title: { en: 'Court Translator', zh: '译馆通事', es: 'Intérprete de la Corte' }, boostA: 'intellect', boostB: 'commerce' },
  { occ: 'scholar', title: { en: 'Music Theorist', zh: '乐律琴师', es: 'Teórico Musical' }, boostA: 'intellect', boostB: 'vitality' },
  { occ: 'scholar', title: { en: 'Academy Tutor', zh: '乡学夫子', es: 'Tutor de Academia' }, boostA: 'intellect', boostB: 'leadership' },
  { occ: 'scholar', title: { en: 'Alchemical Scribe', zh: '丹青药录师', es: 'Escriba Alquímico' }, boostA: 'intellect', boostB: 'craft' },

  // Soldiers & Frontier (8)
  { occ: 'hoplite', title: { en: 'Pass Sentinel', zh: '关隘守卫', es: 'Centinela del Paso' }, boostA: 'might', boostB: 'vitality' },
  { occ: 'hoplite', title: { en: 'Outrider Scout', zh: '轻骑斥候', es: 'Explorador Montado' }, boostA: 'might', boostB: 'leadership' },
  { occ: 'hoplite', title: { en: 'Siege Sapper', zh: '坑道工兵', es: 'Zapador de Asedio' }, boostA: 'might', boostB: 'craft' },
  { occ: 'hoplite', title: { en: 'Crossbow Marksman', zh: '神臂弩手', es: 'Ballestero Tirador' }, boostA: 'might', boostB: 'intellect' },
  { occ: 'hoplite', title: { en: 'Beacon Runner', zh: '烽火信使', es: 'Corredor de Almenaras' }, boostA: 'vitality', boostB: 'might' },
  { occ: 'hoplite', title: { en: 'Falconer Ranger', zh: '驯鹰游骑', es: 'Batidor Cetrero' }, boostA: 'might', boostB: 'intellect' },
  { occ: 'hoplite', title: { en: 'Standard Bearer', zh: '掌旗骁卒', es: 'Abanderado' }, boostA: 'leadership', boostB: 'might' },
  { occ: 'hoplite', title: { en: 'Harbor Marine', zh: '水师陆战队', es: 'Infante Naval' }, boostA: 'might', boostB: 'vitality' },

  // Healers & Medicine (7)
  { occ: 'healer', title: { en: 'Herbal Midwife', zh: '草药医婆', es: 'Partera Herbal' }, boostA: 'vitality', boostB: 'leadership' },
  { occ: 'healer', title: { en: 'Quarantine Apothecary', zh: '防疫药师', es: 'Boticario de Cuarentena' }, boostA: 'vitality', boostB: 'intellect' },
  { occ: 'healer', title: { en: 'Bone Setter', zh: '正骨游医', es: 'Algebrista Errante' }, boostA: 'vitality', boostB: 'craft' },
  { occ: 'healer', title: { en: 'Acupuncture Healer', zh: '针灸郎中', es: 'Sanador Acupuntor' }, boostA: 'vitality', boostB: 'intellect' },
  { occ: 'healer', title: { en: 'Mountain Herb Picker', zh: '深山采药客', es: 'Recolector de Hierbas' }, boostA: 'vitality', boostB: 'might' },
  { occ: 'healer', title: { en: 'Field Surgeon', zh: '军营外伤医', es: 'Cirujano de Campaña' }, boostA: 'vitality', boostB: 'leadership' },
  { occ: 'healer', title: { en: 'Tonic Brewer', zh: '膏方熬药师', es: 'Preparador de Tónicos' }, boostA: 'vitality', boostB: 'commerce' },

  // Merchants & Guilds (9)
  { occ: 'merchant', title: { en: 'Salt Caravaneer', zh: '盐帮行商', es: 'Caravanero de Sal' }, boostA: 'commerce', boostB: 'vitality' },
  { occ: 'merchant', title: { en: 'Coin Assayer', zh: '验银掌柜', es: 'Ensayador de Monedas' }, boostA: 'commerce', boostB: 'intellect' },
  { occ: 'merchant', title: { en: 'Silk Broker', zh: '丝绸牙商', es: 'Corredor de Seda' }, boostA: 'commerce', boostB: 'leadership' },
  { occ: 'merchant', title: { en: 'Spice Auctioneer', zh: '香料拍卖师', es: 'Subastador de Especias' }, boostA: 'commerce', boostB: 'leadership' },
  { occ: 'merchant', title: { en: 'Timber Factor', zh: '木行大掌柜', es: 'Factor de Maderas' }, boostA: 'commerce', boostB: 'craft' },
  { occ: 'merchant', title: { en: 'Caravanserai Host', zh: '驿馆老板', es: 'Posadero de Caravasar' }, boostA: 'commerce', boostB: 'vitality' },
  { occ: 'merchant', title: { en: 'Amber Trader', zh: '琥珀珠宝商', es: 'Mercader de Ámbar' }, boostA: 'commerce', boostB: 'intellect' },
  { occ: 'merchant', title: { en: 'Book Dealer', zh: '典籍书商', es: 'Librero Anticuario' }, boostA: 'commerce', boostB: 'intellect' },
  { occ: 'merchant', title: { en: 'Tea Caravan Chief', zh: '茶马帮首', es: 'Jefe de Caravana de Té' }, boostA: 'commerce', boostB: 'might' },

  // Architects & Engineers (8)
  { occ: 'architect', title: { en: 'Stone Arch Mason', zh: '石拱桥匠', es: 'Cantero de Arcos' }, boostA: 'craft', boostB: 'vitality' },
  { occ: 'architect', title: { en: 'Canal Lockmaster', zh: '运河闸师', es: 'Maestro de Esclusas' }, boostA: 'craft', boostB: 'leadership' },
  { occ: 'architect', title: { en: 'Lens & Clock Maker', zh: '磨镜钟表匠', es: 'Óptico y Relojero' }, boostA: 'craft', boostB: 'intellect' },
  { occ: 'architect', title: { en: 'Aqueduct Surveyor', zh: '引水渠测绘师', es: 'Agrimensor de Acueductos' }, boostA: 'craft', boostB: 'intellect' },
  { occ: 'architect', title: { en: 'Catapult Wright', zh: '攻城机巧匠', es: 'Constructor de Catapultas' }, boostA: 'craft', boostB: 'might' },
  { occ: 'architect', title: { en: 'Dome Sculptor', zh: '穹顶石雕师', es: 'Escultor de Cúpulas' }, boostA: 'craft', boostB: 'leadership' },
  { occ: 'architect', title: { en: 'Watermill Engineer', zh: '水车机械师', es: 'Ingeniero Hidráulico' }, boostA: 'craft', boostB: 'vitality' },
  { occ: 'architect', title: { en: 'Mosaic Artisan', zh: '神庙镶嵌画师', es: 'Artesano de Mosaicos' }, boostA: 'craft', boostB: 'commerce' },
];

/** 48 Distinct LEGO Personality & Aptitude Tags (each character gets 3 distinct visible tags!) */
export const LEGO_TAGS: BiText[] = [
  { en: 'Photographic Memory', zh: '过目不忘', es: 'Memoria Fotográfica' },
  { en: 'Born Strength', zh: '天生神力', es: 'Fuerza Innata' },
  { en: 'Iron Integrity', zh: '铁面无私', es: 'Integridad Férrea' },
  { en: 'Silver Tongue', zh: '巧舌如簧', es: 'Lengua de Plata' },
  { en: 'Bookworm', zh: '嗜书如命', es: 'Ratón de Biblioteca' },
  { en: 'Sharp Calculator', zh: '精打细算', es: 'Calculador Preciso' },
  { en: 'Deadeye Aim', zh: '百步穿杨', es: 'Puntería Letal' },
  { en: 'Master Brush', zh: '妙手丹青', es: 'Pincel Maestro' },
  { en: 'Keen Appraiser', zh: '慧眼识珠', es: 'Tasador Perspicaz' },
  { en: 'Unbending Spine', zh: '刚正不阿', es: 'Rectitud Inflexible' },
  { en: 'Ice-Cold Calm', zh: '临危不乱', es: 'Calma Glacial' },
  { en: 'Divine Craft', zh: '鬼斧神工', es: 'Oficio Divino' },
  { en: 'Effortless Grace', zh: '游刃有余', es: 'Gracia Natural' },
  { en: 'Benevolent Heart', zh: '仁心济世', es: 'Corazón Benevolente' },
  { en: 'Foresight', zh: '洞察先机', es: 'Visión de Futuro' },
  { en: 'Generous Spirit', zh: '豪爽仗义', es: 'Espíritu Generoso' },
  { en: 'Steely Resolve', zh: '沉毅果决', es: 'Voluntad de Acero' },
  { en: 'Polymath', zh: '博闻强识', es: 'Polímata' },
  { en: 'Wild Inventor', zh: '奇思妙想', es: 'Inventor Audaz' },
  { en: 'Grand Strategist', zh: '运筹帷幄', es: 'Gran Estratega' },
  { en: 'Iron Will', zh: '铁骨铮铮', es: 'Voluntad Férrea' },
  { en: 'Eager Learner', zh: '敏而好学', es: 'Aprendiz Ávido' },
  { en: 'Man of Word', zh: '守信重诺', es: 'Hombre de Palabra' },
  { en: 'Fearless Nerve', zh: '胆识过人', es: 'Nervio Intrépido' },
  { en: 'Wind Reader', zh: '巧借东风', es: 'Lector de Vientos' },
  { en: 'Crisis Solver', zh: '化险为夷', es: 'Resuelve Crisis' },
  { en: 'Tireless Worker', zh: '躬耕不辍', es: 'Incansable' },
  { en: 'Original Mind', zh: '匠心独运', es: 'Mente Original' },
  { en: 'Nimble Hands', zh: '心灵手巧', es: 'Manos Ágiles' },
  { en: 'Eagle Detail', zh: '见微知著', es: 'Ojo de Águila' },
  { en: 'Night Owl', zh: '挑灯夜读', es: 'Noctámbulo' },
  { en: 'Early Riser', zh: '闻鸡起舞', es: 'Madrugador' },
  { en: 'Sea Legs', zh: '乘风破浪', es: 'Lobo de Mar' },
  { en: 'Mountain Stride', zh: '健步如飞', es: 'Paso de Montaña' },
  { en: 'Herb Nose', zh: '百草识香', es: 'Olfato Herbal' },
  { en: 'Star Gazer', zh: '夜观天象', es: 'Observador Estelar' },
  { en: 'Crowd Charmer', zh: '一呼百应', es: 'Carisma Arrollador' },
  { en: 'Thrifty Keeper', zh: '节俭持家', es: 'Ahorrador' },
  { en: 'Bold Gambler', zh: '敢为人先', es: 'Pionero Audaz' },
  { en: 'Peacemaker', zh: '息事宁人', es: 'Pacificador' },
  { en: 'Perfectionist', zh: '精益求精', es: 'Perfeccionista' },
  { en: 'Wanderlust', zh: '行万里路', es: 'Alma Viajera' },
  { en: 'Storyteller', zh: '出口成章', es: 'Narrador Nato' },
  { en: 'Iron Lungs', zh: '中气十足', es: 'Pulmones de Hierro' },
  { en: 'Frost Proof', zh: '寒暑不侵', es: 'Resistente al Frío' },
  { en: 'Luck Magnet', zh: '吉星高照', es: 'Imán de Suerte' },
  { en: 'Polyglot', zh: '通晓多语', es: 'Políglota' },
  { en: 'Patient Mentor', zh: '诲人不倦', es: 'Mentor Paciente' },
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
      { en: 'Nikias', zh: '尼基亚斯', es: 'Nicias' }, { en: 'Marcus', zh: '马库斯', es: 'Marco' }, { en: 'Lukas', zh: '卢卡斯', es: 'Lucas' }, { en: 'Cassius', zh: '卡西乌斯', es: 'Casio' },
      { en: 'Damon', zh: '达蒙', es: 'Damón' }, { en: 'Titus', zh: '提图斯', es: 'Tito' }, { en: 'Alexios', zh: '阿莱克修斯', es: 'Alejo' }, { en: 'Valerius', zh: '瓦莱里乌斯', es: 'Valerio' },
      { en: 'Matteo', zh: '马泰奥', es: 'Mateo' }, { en: 'Lorenzo', zh: '洛伦佐', es: 'Lorenzo' }, { en: 'Stefan', zh: '斯特凡', es: 'Esteban' }, { en: 'Gaius', zh: '盖乌斯', es: 'Cayo' },
      { en: 'Julian', zh: '朱利安', es: 'Julián' }, { en: 'Theo', zh: '西奥', es: 'Teo' }, { en: 'Dorian', zh: '多里安', es: 'Dorian' }, { en: 'Hector', zh: '赫克托', es: 'Héctor' },
    ],
    female: [
      { en: 'Helena', zh: '海伦娜', es: 'Elena' }, { en: 'Livia', zh: '利维娅', es: 'Livia' }, { en: 'Chloe', zh: '克洛伊', es: 'Cloe' }, { en: 'Aurelia', zh: '奥蕾莉亚', es: 'Aurelia' },
      { en: 'Daphne', zh: '达芙妮', es: 'Dafne' }, { en: 'Sophia', zh: '索菲娅', es: 'Sofía' }, { en: 'Chiara', zh: '基娅拉', es: 'Clara' }, { en: 'Beatrice', zh: '贝阿特丽丝', es: 'Beatriz' },
      { en: 'Irene', zh: '伊琳娜', es: 'Irene' }, { en: 'Camilla', zh: '卡米拉', es: 'Camila' }, { en: 'Phoebe', zh: '菲比', es: 'Febe' }, { en: 'Elena', zh: '埃琳娜', es: 'Elena' },
      { en: 'Clara', zh: '克拉拉', es: 'Clara' }, { en: 'Vittoria', zh: '维多利亚', es: 'Victoria' }, { en: 'Lydia', zh: '莉迪亚', es: 'Lidia' }, { en: 'Aria', zh: '阿里亚', es: 'Aria' },
    ],
    places: [
      { en: 'Corinth', zh: '科林斯', es: 'Corinto' }, { en: 'Rhodes', zh: '罗德岛', es: 'Rodas' }, { en: 'Ostia', zh: '奥斯蒂亚', es: 'Ostia' }, { en: 'Delos', zh: '提洛岛', es: 'Delos' },
      { en: 'Smyrna', zh: '士麦那', es: 'Esmirna' }, { en: 'Venice', zh: '威尼斯', es: 'Venecia' }, { en: 'Siena', zh: '锡耶纳', es: 'Siena' }, { en: 'Marseille', zh: '马赛', es: 'Marsella' },
      { en: 'Thessaloniki', zh: '塞萨洛尼基', es: 'Tesalónica' }, { en: 'Naples', zh: '那不勒斯', es: 'Nápoles' }, { en: 'Genoa', zh: '热那亚', es: 'Génova' }, { en: 'Verona', zh: '维罗纳', es: 'Verona' },
    ],
  },
  near_east: {
    male: [
      { en: 'Tariq', zh: '塔里克', es: 'Tariq' }, { en: 'Cyrus', zh: '居鲁士', es: 'Ciro' }, { en: 'Darius', zh: '大流士', es: 'Darío' }, { en: 'Amos', zh: '阿摩司', es: 'Amós' },
      { en: 'Sargon', zh: '萨尔贡', es: 'Sargón' }, { en: 'Samir', zh: '萨米尔', es: 'Samir' }, { en: 'Karim', zh: '卡里姆', es: 'Karim' }, { en: 'Farid', zh: '法里德', es: 'Farid' },
      { en: 'Nabil', zh: '纳比勒', es: 'Nabil' }, { en: 'Rami', zh: '拉米', es: 'Rami' }, { en: 'Zayd', zh: '扎伊德', es: 'Zayd' }, { en: 'Hassan', zh: '哈桑', es: 'Hassan' },
      { en: 'Omar', zh: '奥马尔', es: 'Omar' }, { en: 'Yusuf', zh: '优素福', es: 'Yusuf' }, { en: 'Malik', zh: '马利克', es: 'Malik' }, { en: 'Idris', zh: '伊德里斯', es: 'Idris' },
    ],
    female: [
      { en: 'Miriam', zh: '米丽娅姆', es: 'Miriam' }, { en: 'Nadia', zh: '娜迪亚', es: 'Nadia' }, { en: 'Esther', zh: '以斯帖', es: 'Ester' }, { en: 'Layla', zh: '莱拉', es: 'Layla' },
      { en: 'Zara', zh: '扎拉', es: 'Zara' }, { en: 'Farah', zh: '法拉', es: 'Farah' }, { en: 'Yasmin', zh: '雅丝敏', es: 'Yasmín' }, { en: 'Samira', zh: '萨米拉', es: 'Samira' },
      { en: 'Leila', zh: '蕾拉', es: 'Leila' }, { en: 'Amina', zh: '阿米娜', es: 'Amina' }, { en: 'Rana', zh: '拉娜', es: 'Rana' }, { en: 'Soraya', zh: '索拉雅', es: 'Soraya' },
      { en: 'Dalia', zh: '达莉亚', es: 'Dalia' }, { en: 'Hana', zh: '哈娜', es: 'Hana' }, { en: 'Noor', zh: '努尔', es: 'Noor' }, { en: 'Salma', zh: '萨尔玛', es: 'Salma' },
    ],
    places: [
      { en: 'Tyre', zh: '推罗', es: 'Tiro' }, { en: 'Babylon', zh: '巴比伦', es: 'Babilonia' }, { en: 'Memphis', zh: '孟菲斯', es: 'Menfis' }, { en: 'Petra', zh: '佩特拉', es: 'Petra' },
      { en: 'Palmyra', zh: '巴尔米拉', es: 'Palmira' }, { en: 'Damascus', zh: '大马士革', es: 'Damasco' }, { en: 'Shiraz', zh: '设拉子', es: 'Shiraz' }, { en: 'Aleppo', zh: '阿勒颇', es: 'Alepo' },
      { en: 'Samarkand', zh: '撒马尔罕', es: 'Samarcanda' }, { en: 'Bukhara', zh: '布哈拉', es: 'Bujará' }, { en: 'Isfahan', zh: '伊斯法罕', es: 'Isfahán' }, { en: 'Byblos', zh: '比布鲁斯', es: 'Biblos' },
    ],
  },
  east_asia: {
    male: [
      { en: 'Chen Wu', zh: '陈武', es: 'Chen Wu' }, { en: 'Lin Bo', zh: '林伯', es: 'Lin Bo' }, { en: 'Renjiro', zh: '仁次郎', es: 'Renjiro' }, { en: 'Su Ming', zh: '苏明', es: 'Su Ming' },
      { en: 'Zhou An', zh: '周安', es: 'Zhou An' }, { en: 'Gu Yan', zh: '顾炎', es: 'Gu Yan' }, { en: 'Shen Qing', zh: '沈青', es: 'Shen Qing' }, { en: 'Xu Hang', zh: '徐航', es: 'Xu Hang' },
      { en: 'Lu Feng', zh: '陆峰', es: 'Lu Feng' }, { en: 'Haruto', zh: '晴斗', es: 'Haruto' }, { en: 'Min-jun', zh: '敏俊', es: 'Min-jun' }, { en: 'Song Yuan', zh: '宋远', es: 'Song Yuan' },
      { en: 'Bai Heng', zh: '白衡', es: 'Bai Heng' }, { en: 'Kenji', zh: '健二', es: 'Kenji' }, { en: 'Ji-ho', zh: '志浩', es: 'Ji-ho' }, { en: 'Wei Ran', zh: '卫然', es: 'Wei Ran' },
    ],
    female: [
      { en: 'Mei Lin', zh: '梅林', es: 'Mei Lin' }, { en: 'Yuki', zh: '由纪', es: 'Yuki' }, { en: 'Qing He', zh: '清禾', es: 'Qing He' }, { en: 'Hana', zh: '花织', es: 'Hana' },
      { en: 'Su Lan', zh: '苏兰', es: 'Su Lan' }, { en: 'Wen Xin', zh: '文心', es: 'Wen Xin' }, { en: 'Yun Xi', zh: '云溪', es: 'Yun Xi' }, { en: 'Sakura', zh: '樱子', es: 'Sakura' },
      { en: 'Seo-yeon', zh: '瑞妍', es: 'Seo-yeon' }, { en: 'Shu Yao', zh: '舒瑶', es: 'Shu Yao' }, { en: 'Aoi', zh: '葵衣', es: 'Aoi' }, { en: 'Ning Xue', zh: '宁雪', es: 'Ning Xue' },
      { en: 'Lian Hua', zh: '莲华', es: 'Lian Hua' }, { en: 'Chihiro', zh: '千寻', es: 'Chihiro' }, { en: 'Ji-woo', zh: '智雨', es: 'Ji-woo' }, { en: 'An Ning', zh: '安宁', es: 'An Ning' },
    ],
    places: [
      { en: 'Luoyang', zh: '洛阳', es: 'Luoyang' }, { en: 'Quanzhou', zh: '泉州', es: 'Quanzhou' }, { en: 'Nara', zh: '奈良', es: 'Nara' }, { en: 'Suzhou', zh: '苏州', es: 'Suzhou' },
      { en: 'Chang’an', zh: '长安', es: 'Chang’an' }, { en: 'Hangzhou', zh: '杭州', es: 'Hangzhou' }, { en: 'Chengdu', zh: '成都', es: 'Chengdu' }, { en: 'Kyoto', zh: '京都', es: 'Kioto' },
      { en: 'Gyeongju', zh: '庆州', es: 'Gyeongju' }, { en: 'Yangzhou', zh: '扬州', es: 'Yangzhou' }, { en: 'Dunhuang', zh: '敦煌', es: 'Dunhuang' }, { en: 'Fuzhou', zh: '福州', es: 'Fuzhou' },
    ],
  },
  indus: {
    male: [
      { en: 'Arjun', zh: '阿周那', es: 'Arjun' }, { en: 'Vikram', zh: '维克拉姆', es: 'Vikram' }, { en: 'Rohan', zh: '罗汉', es: 'Rohan' }, { en: 'Dev', zh: '德夫', es: 'Dev' },
      { en: 'Kavi', zh: '卡维', es: 'Kavi' }, { en: 'Aarav', zh: '阿劳夫', es: 'Aarav' }, { en: 'Nikhil', zh: '尼基尔', es: 'Nikhil' }, { en: 'Surya', zh: '苏里亚', es: 'Surya' },
      { en: 'Kiran', zh: '基兰', es: 'Kiran' }, { en: 'Rajan', zh: '拉詹', es: 'Rajan' }, { en: 'Pranav', zh: '普拉纳夫', es: 'Pranav' }, { en: 'Harsha', zh: '戒日', es: 'Harsha' },
    ],
    female: [
      { en: 'Priya', zh: '普丽娅', es: 'Priya' }, { en: 'Ananya', zh: '阿娜妮娅', es: 'Ananya' }, { en: 'Mira', zh: '米拉', es: 'Mira' }, { en: 'Tara', zh: '塔拉', es: 'Tara' },
      { en: 'Sita', zh: '悉多', es: 'Sita' }, { en: 'Kavya', zh: '卡维亚', es: 'Kavya' }, { en: 'Devi', zh: '黛薇', es: 'Devi' }, { en: 'Nila', zh: '妮拉', es: 'Nila' },
      { en: 'Rani', zh: '拉妮', es: 'Rani' }, { en: 'Meera', zh: '米拉雅', es: 'Meera' }, { en: 'Asha', zh: '阿莎', es: 'Asha' }, { en: 'Indira', zh: '英迪拉', es: 'Indira' },
    ],
    places: [
      { en: 'Harappa', zh: '哈拉帕', es: 'Harappa' }, { en: 'Varanasi', zh: '瓦拉纳西', es: 'Benarés' }, { en: 'Taxila', zh: '呾叉始罗', es: 'Taxila' }, { en: 'Calicut', zh: '卡利卡特', es: 'Calicut' },
      { en: 'Nalanda', zh: '那烂陀', es: 'Nalanda' }, { en: 'Madurai', zh: '马杜赖', es: 'Madurai' }, { en: 'Ujjain', zh: '乌贾因', es: 'Ujjain' }, { en: 'Jaipur', zh: '斋浦尔', es: 'Jaipur' },
    ],
  },
  mesoamerica: {
    male: [
      { en: 'Itzel', zh: '伊策尔', es: 'Itzel' }, { en: 'Tlaloc', zh: '特拉洛克', es: 'Tláloc' }, { en: 'Mateo', zh: '马特奥', es: 'Mateo' }, { en: 'Kaan', zh: '卡安', es: 'Kaan' },
      { en: 'Balam', zh: '巴拉姆', es: 'Balam' }, { en: 'Tupac', zh: '图帕克', es: 'Túpac' }, { en: 'Inti', zh: '因蒂', es: 'Inti' }, { en: 'Diego', zh: '迭戈', es: 'Diego' },
      { en: 'Chaac', zh: '查克', es: 'Chaac' }, { en: 'Quetzal', zh: '克察尔', es: 'Quetzal' }, { en: 'Ramiro', zh: '拉米罗', es: 'Ramiro' }, { en: 'Nahuatl', zh: '纳瓦', es: 'Náhuatl' },
    ],
    female: [
      { en: 'Citlali', zh: '西特拉莉', es: 'Citlali' }, { en: 'Xochitl', zh: '索奇特尔', es: 'Xóchitl' }, { en: 'Nayeli', zh: '纳耶莉', es: 'Nayeli' }, { en: 'Ixchel', zh: '伊希切尔', es: 'Ixchel' },
      { en: 'Yaretzi', zh: '亚雷齐', es: 'Yaretzi' }, { en: 'Marisol', zh: '玛丽索', es: 'Marisol' }, { en: 'Killa', zh: '基拉', es: 'Killa' }, { en: 'Amaru', zh: '阿玛鲁', es: 'Amaru' },
      { en: 'Paloma', zh: '帕洛玛', es: 'Paloma' }, { en: 'Talia', zh: '塔莉亚', es: 'Talia' }, { en: 'Itzayana', zh: '伊萨亚娜', es: 'Itzayana' }, { en: 'Lucia', zh: '露西亚', es: 'Lucía' },
    ],
    places: [
      { en: 'Tikal', zh: '蒂卡尔', es: 'Tikal' }, { en: 'Oaxaca', zh: '瓦哈卡', es: 'Oaxaca' }, { en: 'Cusco', zh: '库斯科', es: 'Cuzco' }, { en: 'Palenque', zh: '帕伦克', es: 'Palenque' },
      { en: 'Copan', zh: '科潘', es: 'Copán' }, { en: 'Quito', zh: '基多', es: 'Quito' }, { en: 'Cholula', zh: '乔卢拉', es: 'Cholula' }, { en: 'Cajamarca', zh: '卡哈马卡', es: 'Cajamarca' },
    ],
  },
  sub_saharan: {
    male: [
      { en: 'Kwame', zh: '夸梅', es: 'Kwame' }, { en: 'Mansa', zh: '曼萨', es: 'Mansa' }, { en: 'Kofi', zh: '科菲', es: 'Kofi' }, { en: 'Sundi', zh: '松迪', es: 'Sundi' },
      { en: 'Bakar', zh: '巴卡尔', es: 'Bakar' }, { en: 'Tunde', zh: '通德', es: 'Tunde' }, { en: 'Chidi', zh: '奇迪', es: 'Chidi' }, { en: 'Jabari', zh: '贾巴里', es: 'Jabari' },
      { en: 'Dawit', zh: '达维特', es: 'Dawit' }, { en: 'Sekou', zh: '塞库', es: 'Sekou' }, { en: 'Zola', zh: '佐拉', es: 'Zola' }, { en: 'Tafari', zh: '塔法里', es: 'Tafari' },
    ],
    female: [
      { en: 'Amina', zh: '阿米娜', es: 'Amina' }, { en: 'Zuri', zh: '祖丽', es: 'Zuri' }, { en: 'Nia', zh: '妮娅', es: 'Nia' }, { en: 'Sadia', zh: '萨迪亚', es: 'Sadia' },
      { en: 'Makena', zh: '玛肯娜', es: 'Makena' }, { en: 'Ayana', zh: '阿亚娜', es: 'Ayana' }, { en: 'Imani', zh: '伊玛尼', es: 'Imani' }, { en: 'Binta', zh: '宾塔', es: 'Binta' },
      { en: 'Selam', zh: '塞拉姆', es: 'Selam' }, { en: 'Kendra', zh: '肯德拉', es: 'Kendra' }, { en: 'Nala', zh: '娜拉', es: 'Nala' }, { en: 'Femi', zh: '费米', es: 'Femi' },
    ],
    places: [
      { en: 'Timbuktu', zh: '廷巴克图', es: 'Tombuctú' }, { en: 'Meroe', zh: '麦罗埃', es: 'Meroe' }, { en: 'Aksum', zh: '阿克苏姆', es: 'Aksum' }, { en: 'Gao', zh: '加奥', es: 'Gao' },
      { en: 'Djenne', zh: '杰内', es: 'Djenné' }, { en: 'Kano', zh: '卡诺', es: 'Kano' }, { en: 'Kilwa', zh: '基尔瓦', es: 'Kilwa' }, { en: 'Gondar', zh: '贡德尔', es: 'Gondar' },
    ],
  },
};

/** 24 Origins × 24 Turning Points × 24 Legacies × 16 Endings = 221,184+ story combinations! */
const STORY_ORIGINS: BiText[] = [
  { en: 'Raised beside a roaring river mill', zh: '自幼在轰鸣的水磨坊边长大', es: 'Creció junto a un estruendoso molino de río' },
  { en: 'Born during a three-year harvest drought', zh: '降生于大旱三年的荒岁河谷', es: 'Nació durante una sequía de tres años' },
  { en: 'Apprenticed at age nine in a bustling market lane', zh: '九岁便在喧闹集市巷口当学徒', es: 'Fue aprendiz desde los nueve años en un bullicioso mercado' },
  { en: 'Grew up watching beacon fires along the mountain pass', zh: '自小在北境烽火台下听风长大', es: 'Creció vigilando las almenaras del paso montañoso' },
  { en: 'Raised in a crowded harbor tenement smelling of salt and pine tar', zh: '生于充满海盐与松焦油气味的码头大院', es: 'Se crio en un muelle abarrotado con olor a sal y brea' },
  { en: 'Orphaned early and raised by guild elders', zh: '幼年失怙却被行会老匠人合力抚养成人', es: 'Quedó huérfano muy pronto y lo criaron los maestros del gremio' },
  { en: 'Born into a traveling caravan family', zh: '生于常年穿梭商道的驼队之家', es: 'Nació en el seno de una familia de caravaneros' },
  { en: 'Taught to read from cracked clay tablets in a temple porch', zh: '在神庙廊下借着残破泥板自学识字', es: 'Aprendió a leer en tablillas de arcilla bajo el pórtico de un templo' },
  { en: 'Grew up tending highland olive and pear terraces', zh: '自幼在陡峭梯田间照料果树与麦垄', es: 'Creció cuidando terrazas de olivos y perales en la altura' },
  { en: 'Raised by a midwife who knew three hundred mountain herbs', zh: '由精通三百味草药的乡间医婆一手带大', es: 'Lo crio una partera experta en trescientas hierbas serranas' },
  { en: 'Spent childhood salvaging driftwood and iron nails after storms', zh: '童年常在暴雨后沿河岸拾拣浮木与旧铁钉', es: 'Pasó su infancia recogiendo madera y clavos tras las tormentas' },
  { en: 'Born in a peaceful border hamlet where three tongues were spoken', zh: '生于通行三种方言的边境驿站村落', es: 'Nació en una aldea fronteriza donde se hablaban tres lenguas' },
  { en: 'Trained beneath a strict grandfather who measured everything twice', zh: '在凡事必复尺两遍的严厉祖父膝下学艺', es: 'Se formó bajo un abuelo estricto que siempre medía dos veces' },
  { en: 'Grew up sketching stars on tavern slates every clear night', zh: '每逢晴夜总爱在酒馆石板背面勾画星图', es: 'Creció dibujando estrellas en pizarras de taberna cada noche despejada' },
  { en: 'Born during a grand festival celebrating a newly opened road', zh: '生于新修驰道贯通全境的欢庆之夜', es: 'Nació durante el festival de inauguración de una gran calzada' },
  { en: 'Raised in a quiet pottery kiln yard beside the western canal', zh: '在西岸运河旁的安静陶窑院落中长大', es: 'Se crio en un tranquilo taller de alfarería junto al canal oeste' },
  { en: 'Spent youth hauling charcoal up snowy foundry switchbacks', zh: '少年时常背着木炭往返雪山锻炉山道', es: 'Pasó su juventud subiendo carbón por senderos nevados hasta las forjas' },
  { en: 'Learned arithmetic by counting spice sacks for desert merchants', zh: '靠帮沙漠商队清点香料麻袋练出一手心算', es: 'Aprendió aritmética contando sacos de especias para mercaderes' },
  { en: 'Grew up listening to sailors trade tales beneath the harbor lighthouse', zh: '从小在海港灯塔下听老水手讲述远海奇闻', es: 'Creció escuchando relatos de marineros bajo el faro del puerto' },
  { en: 'Raised inside a sunlit glassblower studio on Bazaar Street', zh: '在商街满屋流光的琉璃作坊里度过童年', es: 'Se crio en un luminoso taller de vidrio de la Calle del Bazar' },
  { en: 'Born under a meteor shower that lit the entire southern valley', zh: '生于流星雨照亮整片河谷的奇夜', es: 'Nació bajo una lluvia de meteoros que iluminó todo el valle' },
  { en: 'Trained as a bell-ringer who memorized every wind change in the hills', zh: '少年司职敲钟，听风便能辨明山谷晴雨', es: 'Se entrenó como campanero reconociendo cada cambio del viento' },
  { en: 'Grew up beside a sacred cherry grove copying ancient stone rubbings', zh: '幼年常在圣林古碑旁拓印前人铭文', es: 'Creció junto a un bosque sagrado copiando antiguas inscripciones' },
  { en: 'Raised in a bustling river ferry house that never closed its doors', zh: '生于彻夜亮灯迎来送往的古渡口人家', es: 'Se crio en una casa de barqueros que jamás cerraba sus puertas' },
];

const STORY_TURNING: BiText[] = [
  { en: 'when floodwaters threatened the lower granaries', zh: '那年春汛洪水逼近下游官仓', es: 'cuando las crecidas amenazaron los graneros bajos' },
  { en: 'when winter fever swept across three crowded wards', zh: '隆冬热病席卷三座拥挤街坊之时', es: 'cuando una fiebre invernal barrió tres barrios densos' },
  { en: 'when raiders appeared on the ridge before dawn', zh: '黎明前夕山脊突现游骑烽烟之际', es: 'cuando unos asaltantes aparecieron en la cresta antes del alba' },
  { en: 'when an autumn gale shattered the harbor pier', zh: '一场秋飓风掀翻海湾木栈道之后', es: 'cuando un vendaval otoñal destrozó el muelle del puerto' },
  { en: 'when a greedy tax collector falsified the town rolls', zh: '贪吏趁乱篡改田赋税册之时', es: 'cuando un recaudador codicioso falsificó los registros locales' },
  { en: 'when the main stone arch bridge cracked in a tremor', zh: '强震震裂城外唯一石拱桥之际', es: 'cuando un temblor agrietó el puente de piedra principal' },
  { en: 'when a sudden frost ruined half the valley seedlings', zh: '倒春寒一夜冻坏半数河谷禾苗之后', es: 'cuando una helada súbita arruinó la mitad de la siembra' },
  { en: 'when rival merchants blockaded the salt pass', zh: '邻邦商帮联手封锁食盐山口之际', es: 'cuando mercaderes rivales bloquearon el paso de la sal' },
  { en: 'when a bakery blaze raced toward the timber warehouses', zh: '长街火起直逼官府木料仓之时', es: 'cuando un incendio avanzó hacia los almacenes de madera' },
  { en: 'when thick fog blinded three incoming grain barges', zh: '浓雾锁河令三艘粮船迷失航道之际', es: 'cuando una niebla espesa cegó tres barcazas de grano' },
  { en: 'when the ancient cistern pipes rusted and ran dry', zh: '地下暗渠年久渗漏导致全城断水之时', es: 'cuando las viejas cañerías se secaron por completo' },
  { en: 'when an imperial envoy arrived demanding maps by sunrise', zh: '使节星夜抵城限令天明前献出舆图之际', es: 'cuando un enviado imperial exigió mapas antes del amanecer' },
  { en: 'when foreign pilgrims brought strange seeds and instruments', zh: '远方旅人携来奇异谷种与铜仪之时', es: 'cuando peregrinos trajeron semillas e instrumentos extraños' },
  { en: 'when a prolonged truce opened a forgotten highland trail', zh: '边境停火意外打通尘封古道之后', es: 'cuando una larga tregua abrió una senda olvidada de montaña' },
  { en: 'when two neighboring towns nearly came to blows over canal water', zh: '相邻两镇为争灌渠水源剑拔弩张之际', es: 'cuando dos pueblos vecinos casi pelearon por el agua del canal' },
  { en: 'when an eclipse panicked the entire marketplace', zh: '日食突降令整座集市陷入恐慌之时', es: 'cuando un eclipse desató el pánico en todo el mercado' },
  { en: 'when a sunken cargo barge blocked the main lock gate', zh: '满载石料的驳船沉没堵死运河船闸之时', es: 'cuando una barcaza hundida bloqueó la esclusa principal' },
  { en: 'when counterfeit bronze coins shook merchant trust', zh: '私铸假币流入集市引发挤兑风波之际', es: 'cuando monedas falsas sacudieron la confianza comercial' },
  { en: 'when a blizzard buried the mountain supply caravan', zh: '暴雪封山困住整支越岭补给驼队之时', es: 'cuando una ventisca sepultó la caravana de suministros' },
  { en: 'when wild boars and locusts struck the autumn fields', zh: '秋收前夕山兽与蝗群齐袭梯田之际', es: 'cuando jabalíes y langostas azotaron los campos de otoño' },
  { en: 'when a famous clocktower jammed before the coronation', zh: '庆典前夜城中大钟楼齿轮突然卡死之时', es: 'cuando el gran reloj de la torre se atascó antes de la coronación' },
  { en: 'when a rival navy tested the bay’s chain boom at midnight', zh: '敌国轻舟趁夜偷袭海湾拦江铁索之际', es: 'cuando una flota rival tanteó la cadena de la bahía a medianoche' },
  { en: 'when an old library roof leaked during monsoon rains', zh: '梅雨季书院屋顶漏水危及千卷孤本之时', es: 'cuando el techo de la biblioteca cedió bajo las lluvias' },
  { en: 'when silk dyers ran out of indigo before the royal fair', zh: '大集前夕染坊靛蓝断货引发毁约危机之际', es: 'cuando los tintoreros se quedaron sin índigo antes de la feria real' },
];

const STORY_LEGACIES: BiText[] = [
  { en: 'devised a clever counterweight sluice that saved two hundred households', zh: '巧制配重木闸化解险情，保住两百户百姓生计', es: 'ideó una compuerta de contrapeso que salvó a doscientas familias' },
  { en: 'rallied neighbors into an overnight relay and held the line until sunrise', zh: '连夜组织乡邻接力抢修，硬生生撑到黎明援军赶到', es: 'organizó relevos nocturnos con vecinos y resistió hasta el alba' },
  { en: 'brewed bitter bark infusions and posted clean-water notices on every well', zh: '熬制草药汤剂并在每口水井旁贴出洁水告示稳住民心', es: 'preparó infusiones medicinales y vigiló la pureza de cada pozo' },
  { en: 'mapped every hidden shoal and pass from memory so caravans traveled safely', zh: '凭惊人记忆绘出暗礁与隘口全图，让商队十年零折损', es: 'trazó de memoria cada paso y bajío para que las caravanas viajaran seguras' },
  { en: 'invented sealed clay credit tallies that revived cross-town trade overnight', zh: '想出火漆陶筹结算之法，一夜盘活五镇粮盐商贸', es: 'inventó fichas selladas de crédito que reactivaron el comercio al instante' },
  { en: 'carved interlocking dry-stone arches that outlasted four kings', zh: '不用灰浆仅凭榫卯砌出坚固石拱，历经四代君王仍岿然不倒', es: 'talló arcos de piedra en seco que sobrevivieron a cuatro reyes' },
  { en: 'taught forty market orphans to calculate weights and read ledgers for free', zh: '免费收留四十名集市孤儿教算账识字，带出一代精明账房', es: 'enseñó gratis a cuarenta huérfanos a pesar plata y leer libros de cuentas' },
  { en: 'planted a ten-mile cypress windbreak that shielded farmland for generations', zh: '带领乡民种下十里柏树防风林，护住西原良田整整三代人', es: 'plantó una barrera de cipreses que protegió los campos por generaciones' },
  { en: 'tempered lightweight tools and spearheads in the same sleepless forge', zh: '日夜拉风箱改良锻造火候，让农具与守城矛锋同样耐用', es: 'templó herramientas ligeras y lanzas en la misma fragua incansable' },
  { en: 'kept a forty-year weather journal that helped farmers time every sowing', zh: '坚持记下四十年阴晴水文日志，让全境春耕秋收再无盲目', es: 'llevó un diario climático de cuarenta años para guiar cada siembra' },
  { en: 'steered boats through blinding fog using tuned bronze bell echoes', zh: '借校音铜钟回声辨明雾夜礁石，引着满载粮船平安靠港', es: 'guió barcos entre la niebla usando ecos de campanas de bronce afinadas' },
  { en: 'brokered a fair water-sharing stone charter still honored decades later', zh: '起草刻石为凭的公平分水契约，数十年后仍为两城共守', es: 'negoció una carta en piedra para repartir el agua, aún respetada' },
  { en: 'grafted frost-proof wild roots onto orchard trees, doubling winter food stores', zh: '把耐寒野树根系嫁接入果园，让全城冬储果干翻了一倍', es: 'injertó raíces resistentes al hielo y duplicó las reservas de invierno' },
  { en: 'built a pedal waterwheel from salvaged wagon spokes for dry terraces', zh: '拆旧马车轮辐拼出脚踏水车，让高坡梯田头一回喝上清泉', es: 'fabricó una noria de pedales con radios reciclados para regar terrazas' },
  { en: 'preserved three chests of civic ledgers and exposed corrupt weights', zh: '冒险藏好原始官账并当众揭穿假秤，赢来全城百姓交口称赞', es: 'resguardó tres arcones de archivos cívicos y expuso pesas trucadas' },
  { en: 'kept a roadside oil lamp lit every stormy night for fifty straight years', zh: '五十年如一日逢雨点亮路口孤灯，指引无数迷途行客找到石桥', es: 'mantuvo una lámpara encendida cada noche de tormenta por cincuenta años' },
  { en: 'cast a calibrated bronze standard weight adopted by every guild in the valley', zh: '铸出全境统一的青铜官秤法码，终结了数十年市井纠纷', es: 'fundió una pesa patrón de bronce adoptada por todos los gremios' },
  { en: 'trained homing pigeons that cut harvest price dispatches from six days to one', zh: '驯养信鸽驿网，让跨城粮价行情比快马提前五天送达', es: 'adiestró palomas mensajeras que redujeron los avisos de seis días a uno' },
  { en: 'built floating bamboo pontoons that kept armies and grain moving across floods', zh: '连夜编扎竹筏浮桥，确保汛期粮车与援军畅行无阻', es: 'construyó puentes flotantes de bambú para cruzar las crecidas' },
  { en: 'extracted brilliant purple dye from coastal shells and revived silk exports', zh: '从海滨贝壳中提炼出鲜亮紫染，让丝路商镇绸缎身价倍增', es: 'extrajo tinte púrpura de conchas costeras y revitalizó la seda' },
  { en: 'crafted wooden prosthetic tools that let wounded veterans return to their guilds', zh: '为负伤老兵巧造木械义手，助他们重返工坊自食其力', es: 'creó prótesis de madera que devolvieron su oficio a veteranos heridos' },
  { en: 'repaired a centuries-old astrolabe from scratch without a single blueprint', zh: '全凭心算重配三百枚铜齿，修好了停摆百年的观星古仪', es: 'reparó un astrolabio centenario desde cero sin un solo plano' },
  { en: 'organized neighborhood soup kitchens that kept every child fed through winter', zh: '带头设粥棚义仓，让寒冬荒年里全城孩童无一挨饿', es: 'organizó comedores vecinales que alimentaron a cada niño en invierno' },
  { en: 'devised wax-sealed waterproof scrolls that saved the archive during floods', zh: '首创蜂蜡油布护卷法，在连天暴雨中保住三千卷文明典籍', es: 'creó pergaminos sellados con cera que salvaron el archivo en inundaciones' },
];

const STORY_ENDINGS: BiText[] = [
  { en: 'Neighbors still tell children their name at harvest feasts.', zh: '每逢丰收庆典，乡邻仍会在炉火边向孩童讲起这段往事。', es: 'Los vecinos aún cuentan su nombre a los niños en la cosecha.' },
  { en: 'Never sought noble title, asking only for sturdy boots and clear skies.', zh: '一生婉拒封赏，只求脚下皮靴耐穿、头顶晴空万里。', es: 'Jamás buscó títulos; solo pidió botas firmes y cielos claros.' },
  { en: 'Left behind a battered leather notebook packed with sketches and proverbs.', zh: '离世时留下一本磨破边角的皮面笔记，满页皆是草图与箴言。', es: 'Dejó un cuaderno de cuero gastado lleno de bocetos y proverbios.' },
  { en: 'Their descendants still maintain the stone marker beside the bridge.', zh: '后人至今仍按时擦拭石桥旁那块刻着他们名姓的石碑。', es: 'Sus descendientes aún cuidan la piedra conmemorativa junto al puente.' },
  { en: 'Known across three provinces for an unmistakable laugh and honest scale.', zh: '三城之内无人不识那爽朗笑声与绝不缺斤少两的铜秤。', es: 'Famoso en tres provincias por su risa franca y su balanza justa.' },
  { en: 'Outlived three monarchs while still strolling the market every morning.', zh: '熬过三代君王仍每天清晨准时穿过集市问候老友。', es: 'Sobrevivió a tres monarcas paseando por el mercado cada mañana.' },
  { en: 'A quiet life whose ripples strengthened the entire realm.', zh: '平凡一生掀起的微澜，悄然托起了整座文明的根基。', es: 'Una vida discreta cuyas huellas fortalecieron todo el reino.' },
  { en: 'City scribes later copied their tips into the official guild handbook.', zh: '城邦书吏后来把他们的经验郑重抄进了官修行会手册。', es: 'Los escribas copiaron sus métodos en el manual oficial del gremio.' },
  { en: 'Apprentices still hang their worn copper ruler above the workshop door.', zh: '徒弟们至今仍把他们用旧的铜尺挂在工坊门楣上祈福。', es: 'Los aprendices aún cuelgan su regla de cobre sobre la puerta.' },
  { en: 'A street corner tea stall still bears their cheerful nickname.', zh: '集市拐角那家老茶铺至今还用他们的绰号作招牌。', es: 'Un puesto de té en la esquina aún lleva su alegre apodo.' },
  { en: 'Passed down a secret family recipe treasured by travelers from afar.', zh: '留下一道独门食方，至今仍是过往商旅最爱的乡味。', es: 'Legó una receta familiar muy apreciada por los viajeros.' },
  { en: 'Even rival envoys paused to bow at their roadside willow tree.', zh: '连邻邦使节路过城外那棵手植垂柳时都会驻马致意。', es: 'Hasta los enviados rivales se detenían ante su sauce del camino.' },
  { en: 'Proved that ordinary hands can tilt the scales of history.', zh: '用一双凡人之手，悄然拨动了整座大陆的历史指针。', es: 'Demostró que unas manos sencillas pueden inclinar la historia.' },
  { en: 'Wrote a single line on their tombstone: “Left the road smoother than I found it.”', zh: '墓碑上只留一句话：我走过的路，比来时更平了些。', es: 'Dejó una sola línea en su lápida: «Dejé el camino mejor de como lo hallé».' },
  { en: 'Folk songs along the river still hum the rhythm of their hammer.', zh: '河岸船夫号子里至今仍哼着当年工坊打铁的节拍。', es: 'Las canciones del río aún tararean el ritmo de su martillo.' },
  { en: 'Their tools remain on display inside the Capital Guildhall.', zh: '当年随身携带的匠具至今陈列在王都百工堂正厅。', es: 'Sus herramientas siguen expuestas en la Casa Gremial de la Capital.' },
];

export const EXPANDED_COMMON_TRAITS: TraitDef[] = [
  { id: 'steady_hands', name: { en: 'Steady Hands', zh: '踏实肯干', es: 'Manos Firmes' }, desc: { en: 'Steady Pop & Food base', zh: '稳定提供人口与粮食基数', es: 'Base estable de población y alimento' }, tier: 'common', scope: 'city', effectType: 'pop_bonus', value: 0.04 },
  { id: 'long_lived', name: { en: 'Iron Longevity', zh: '长寿体魄', es: 'Longevidad Férrea' }, desc: { en: 'High stability & tax endurance', zh: '高稳定度与长期税基', es: 'Alta estabilidad y tributos duraderos' }, tier: 'common', scope: 'city', effectType: 'gold_bonus', value: 0.05 },
  { id: 'stout_militia', name: { en: 'Stout Levy', zh: '健壮兵源', es: 'Leva Robusta' }, desc: { en: 'Converts into extra troops', zh: '入籍后转化更多常备兵', es: 'Aporta tropas adicionales' }, tier: 'common', scope: 'war', effectType: 'army_bonus', value: 0.05 },
  { id: 'keen_ledger', name: { en: 'Market Sense', zh: '精明账房', es: 'Instinto Mercantil' }, desc: { en: 'Extra caravan coin flow', zh: '提升商路贸易金币流', es: 'Más flujo de oro en caravanas' }, tier: 'common', scope: 'city', effectType: 'gold_bonus', value: 0.06 },
  { id: 'artisan_eye', name: { en: 'Artisan Eye', zh: '巧手匠心', es: 'Ojo Artesano' }, desc: { en: 'Boosts workshop efficiency', zh: '稳步提升工坊建设效率', es: 'Mejora la eficiencia de talleres' }, tier: 'common', scope: 'city', effectType: 'build_speed', value: 0.05 },
  { id: 'river_sense', name: { en: 'River Sense', zh: '通晓水脉', es: 'Instinto Fluvial' }, desc: { en: 'Improves irrigation & transport', zh: '提升河运与灌渠效率', es: 'Mejora el riego y transporte fluvial' }, tier: 'common', scope: 'city', effectType: 'pop_bonus', value: 0.05 },
  { id: 'night_watch', name: { en: 'Vigilant Watch', zh: '夜巡警觉', es: 'Guardia Vigilante' }, desc: { en: 'Reduces crisis damage', zh: '增强城防与危机预警', es: 'Reduce los daños de crisis' }, tier: 'common', scope: 'city', effectType: 'crisis_shield', value: 0.06 },
  { id: 'curious_mind', name: { en: 'Curious Mind', zh: '好学敏思', es: 'Mente Curiosa' }, desc: { en: 'Steady science contribution', zh: '提供稳定科技灵感积累', es: 'Aporte constante de ciencia' }, tier: 'common', scope: 'city', effectType: 'sci_bonus', value: 0.05 },
  { id: 'silk_trader', name: { en: 'Silk Broker', zh: '丝路通商', es: 'Corredor de Seda' }, desc: { en: 'Bazaar trade bonus', zh: '提升商镇互市抽成', es: 'Bono comercial en el bazar' }, tier: 'common', scope: 'city', effectType: 'gold_bonus', value: 0.06 },
  { id: 'iron_nerve', name: { en: 'Iron Nerve', zh: '临阵不惊', es: 'Nervio de Acero' }, desc: { en: 'Frontline morale boost', zh: '增强前线阵型士气', es: 'Impulsa la moral en primera línea' }, tier: 'common', scope: 'war', effectType: 'army_bonus', value: 0.06 },
  { id: 'herbal_lore', name: { en: 'Herbal Lore', zh: '熟谙草木', es: 'Saber Herbal' }, desc: { en: 'Improves public health', zh: '增强疫病防护与民生', es: 'Mejora la salud pública' }, tier: 'common', scope: 'city', effectType: 'crisis_shield', value: 0.07 },
  { id: 'clock_tinker', name: { en: 'Clock Tinker', zh: '巧思机括', es: 'Maestro de Relojes' }, desc: { en: 'Engineering insight', zh: '加速工坊与机械产出', es: 'Impulso en ingeniería y talleres' }, tier: 'common', scope: 'city', effectType: 'sci_bonus', value: 0.06 },
];

/** 10 Rare Extraordinary Traits that even random C/B/A humans can awaken! */
export const RARE_RANDOM_TRAITS: TraitDef[] = [
  { id: 'miracle_savant', name: { en: 'Uncommon Savant', zh: '平民奇才 · 过目不忘', es: 'Sabio Excepcional' }, desc: { en: 'Science +18% while seated', zh: '在世任职科技 +18%', es: 'Ciencia +18% en el cargo' }, tier: 'rare', scope: 'city', effectType: 'sci_bonus', value: 0.18 },
  { id: 'born_vanguard', name: { en: 'Born Vanguard', zh: '平民奇才 · 天生神力', es: 'Vanguardia Nata' }, desc: { en: 'War Power +18% while leading', zh: '在世带兵军力 +18%', es: 'Poder Militar +18% al mando' }, tier: 'rare', scope: 'war', effectType: 'army_bonus', value: 0.18 },
  { id: 'midas_touch', name: { en: 'Caravan Savvy', zh: '平民奇才 · 百世奇商', es: 'Genio Mercantil' }, desc: { en: 'Trade Gold +18% while seated', zh: '在世任职金币 +18%', es: 'Oro Comercial +18% en el cargo' }, tier: 'rare', scope: 'city', effectType: 'gold_bonus', value: 0.18 },
  { id: 'iron_healer', name: { en: 'Miracle Herbalist', zh: '平民奇才 · 济世良方', es: 'Herbolario Prodigioso' }, desc: { en: 'Crisis Shield +20% while seated', zh: '在世任职抗疫减损 +20%', es: 'Escudo ante Crisis +20% en el cargo' }, tier: 'rare', scope: 'city', effectType: 'crisis_shield', value: 0.2 },
  { id: 'master_wright', name: { en: 'Divine Craftsman', zh: '平民奇才 · 巧夺天工', es: 'Artesano Sublime' }, desc: { en: 'Realm Growth +16% while seated', zh: '在世任职建设效率 +16%', es: 'Crecimiento del Reino +16% en el cargo' }, tier: 'rare', scope: 'city', effectType: 'build_speed', value: 0.16 },
  { id: 'star_navigator', name: { en: 'Star Navigator', zh: '平民奇才 · 破浪寻星', es: 'Navegante Estelar' }, desc: { en: 'Maritime Gold +20%', zh: '海陆商贸金币 +20%', es: 'Oro Marítimo +20%' }, tier: 'rare', scope: 'city', effectType: 'gold_bonus', value: 0.2 },
  { id: 'shadow_scout', name: { en: 'Shadow Outrider', zh: '平民奇才 · 千里奔袭', es: 'Batidor Sombrío' }, desc: { en: 'Expedition Power +19%', zh: '远征奇袭军力 +19%', es: 'Poder de Expedición +19%' }, tier: 'rare', scope: 'war', effectType: 'army_bonus', value: 0.19 },
  { id: 'oracle_voice', name: { en: 'Oracle Voice', zh: '平民奇才 · 民心所向', es: 'Voz del Oráculo' }, desc: { en: 'Pop Growth +18%', zh: '全境人口增速 +18%', es: 'Crecimiento de Pob. +18%' }, tier: 'rare', scope: 'city', effectType: 'pop_bonus', value: 0.18 },
  { id: 'lens_prodigy', name: { en: 'Optics Prodigy', zh: '平民奇才 · 格物致知', es: 'Prodigio de la Óptica' }, desc: { en: 'Science Output +19%', zh: '学城科研产出 +19%', es: 'Producción de Ciencia +19%' }, tier: 'rare', scope: 'city', effectType: 'sci_bonus', value: 0.19 },
  { id: 'silver_arbiter', name: { en: 'Silver Arbiter', zh: '平民奇才 · 铁面公断', es: 'Árbitro de Plata' }, desc: { en: 'Crisis Shield +22%', zh: '化解危机成功率大增', es: 'Escudo ante Crisis +22%' }, tier: 'rare', scope: 'city', effectType: 'crisis_shield', value: 0.22 },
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

  const originEs = origin.es ?? origin.en;
  const turningEs = turning.es ?? turning.en;
  const legacyEs = legacy.es ?? legacy.en;
  const endingEs = ending.es ?? ending.en;

  const bio: BiText = {
    en: `${origin.en}; ${turning.en}, ${legacy.en}. ${ending.en}`,
    zh: `${origin.zh}；${turning.zh}，${legacy.zh}。${ending.zh}`,
    es: `${originEs}; ${turningEs}, ${legacyEs}. ${endingEs}`,
  };
  const milestone: BiText = {
    en: `${turning.en[0].toUpperCase()}${turning.en.slice(1)}, ${legacy.en}.`,
    zh: `${turning.zh}，${legacy.zh}。`,
    es: `${turningEs[0].toUpperCase()}${turningEs.slice(1)}, ${legacyEs}.`,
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
  let peakDescEs = '';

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
    peakDescEs = `Prodigio Joven: Cima entre ${peakStart} y ${peakEnd} años`;
  } else if (isTierA) {
    lifespan = randInt(58, 82);
    peakStart = randInt(25, 36);
    peakEnd = randInt(peakStart + 14, lifespan - 5);
    peakStats[voc.boostA] = randInt(82, 92);
    peakStats[voc.boostB] = randInt(72, 84);
    peakDescEn = `Master Specialist: Peaks at ${peakStart}–${peakEnd}y`;
    peakDescZh = `行业大匠：${peakStart}–${peakEnd} 岁迎来全盛`;
    peakDescEs = `Maestro Especialista: Cima entre ${peakStart} y ${peakEnd} años`;
  } else if (arcRoll < 0.25) {
    lifespan = randInt(78, 98);
    peakStart = randInt(38, 48);
    peakEnd = randInt(66, lifespan - 4);
    peakStats[voc.boostA] = randInt(54, 72);
    peakStats.vitality = randInt(68, 86);
    peakDescEn = `Longevity Elder: Thrives ${peakStart}–${peakEnd}y`;
    peakDescZh = `高寿长者：${peakStart}–${peakEnd} 岁历久弥坚`;
    peakDescEs = `Anciano Longevo: Pleno entre ${peakStart} y ${peakEnd} años`;
  } else if (arcRoll < 0.55) {
    lifespan = randInt(50, 72);
    peakStart = randInt(22, 30);
    peakEnd = randInt(38, Math.min(58, lifespan - 4));
    peakStats[voc.boostA] = randInt(isTierB ? 58 : 44, isTierB ? 74 : 60);
    peakStats[voc.boostB] = randInt(isTierB ? 48 : 34, isTierB ? 64 : 50);
    peakDescEn = `Steady Prime: Peaks at ${peakStart}–${peakEnd}y`;
    peakDescZh = `壮年栋梁：${peakStart}–${peakEnd} 岁为黄金期`;
    peakDescEs = `Madurez Firme: Cima entre ${peakStart} y ${peakEnd} años`;
  } else {
    lifespan = randInt(40, 62);
    peakStart = randInt(16, 22);
    peakEnd = randInt(28, Math.min(44, lifespan - 3));
    peakStats[voc.boostA] = randInt(isTierB ? 60 : 48, isTierB ? 76 : 62);
    peakDescEn = `Early Bloom: Peaks at ${peakStart}–${peakEnd}y`;
    peakDescZh = `早慧英才：${peakStart}–${peakEnd} 岁展露锋芒`;
    peakDescEs = `Talento Precoz: Cima entre ${peakStart} y ${peakEnd} años`;
  }

  const firstEs = first.es ?? first.en;
  const placeEs = place.es ?? place.en;
  const vocEs = voc.title.es ?? voc.title.en;

  const card: PersonCard = {
    uid: nextUid(isTierA ? 'prodigy' : 'cit'),
    name: { en: `${first.en} of ${place.en}`, zh: `${place.zh}的${first.zh}`, es: `${firstEs} de ${placeEs}` },
    title: isTierA
      ? { en: `${voc.title.en} Prodigy`, zh: `${voc.title.zh} · 奇才`, es: `${vocEs} · Prodigio` }
      : voc.title,
    eraLabel: { en: `${place.en} Citizen`, zh: `${place.zh}生灵`, es: `Ciudadano de ${placeEs}` },
    region,
    rarity,
    kind,
    currentAge: startAge,
    lifespan,
    peakStart,
    peakEnd,
    peakNote: { en: peakDescEn, zh: peakDescZh, es: peakDescEs },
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
