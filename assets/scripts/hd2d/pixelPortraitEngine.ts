import { create2DCanvas, get2DContext, isDrawableImage } from '../core/canvas2d';
import { HISTORICAL_FIGURES } from '../core/historicalRoster';
import { CardAppearance, HeroicTemplate, PersonCard, Rarity, RegionKey } from '../core/types';
import {
  BODIES_ATLAS_CELL,
  FACES_ATLAS_CELL,
  MODULAR_BODIES,
  MODULAR_FACES,
  ModularBodyMeta,
  ModularFaceMeta,
  ModularRoleKey,
} from './modularPixelManifest';

export type PixelArchetypeKey = ModularRoleKey;
export const PIXEL_ARCHETYPE_KEYS: readonly PixelArchetypeKey[] = [
  'emperor', 'general', 'scholar', 'merchant', 'artisan', 'oracle', 'warden', 'pioneer',
] as const;

export const PIXEL_ASSET_PATHS = {
  pixel_faces_atlas: 'art/pixel/faces_atlas.png',
  pixel_bodies_atlas: 'art/pixel/bodies_atlas.png',
  pixel_capital_hd2d: 'art/pixel/capital_lv6.png',
} as const;

const ROLE_OVERRIDE_GROUPS: Record<PixelArchetypeKey, string> = {
  emperor: 'caesar augustus pericles marcus_aurelius cicero trajan hadrian constantine justinian theodora cleopatra cyrus ramesses2 hammurabi hatshepsut darius1 sargon nebuchadnezzar2 zenobia harun suleiman xerxes ashoka mansamusa pachacuti akbar shahjahan qinshihuang wudi taizong wuzetian kangxi sejong charlemagne elizabeth1 catherine2 peter1 frederick2 lincoln washington churchill roosevelt mandela gandhi bolivar meiji victoria louis14 solon shangyang wanganshi',
  general: 'leonidas alexander scipio hannibal spartacus boudica saladin mehmed2 chandragupta chanakya sunzi hanxin zhugeliang yuefei caocao guanyu huoqubing weiqing qijiguang genghis kublai nobunaga tokugawa yisunsin napoleon joan richard1 belisarius musashi shaka nelson zhukov patton takeda elcid subutai',
  warden: 'mulan huamulan sacagawea tubman amundsen shackleton leif tecumseh geronimo zhangqian banchao xuanzang robinhood boone earhart gagarin armstrong',
  scholar: 'aristotle socrates plato herodotus thucydides euclid pythagoras plutarch ptolemy eratosthenes epictetus seneca hypatia alkhwarizmi ibnkhaldun alidrisi averroes maimonides ramanujan aryabhata brahmagupta confucius mencius simaqian zuchongzhi shenkuo guoshoujing newton einstein curie galileo darwin turing gauss euler faraday maxwell mendel copernicus kepler descartes kant locke voltaire lovelace hopper noether feynman hawking bohr heisenberg planck lavoisier mendeleev franklin adamsmith keynes spinoza leibniz pascal bacon rousseau montesquieu qianxuesen',
  merchant: 'ibnbattuta khadija zhenghe marcopolo magellan columbus vascodagama cook medici fugger fanli shenwansan rockefeller carnegie henry_navigator drake',
  artisan: 'archimedes imhotep sinan aljazari davinci michelangelo raphael donatello brunelleschi gaudi rembrandt vangogh picasso monet vermeer hokusai tesla edison watt gutenberg cailun bisheng luban zhangheng songyingxing wright benz ford nobel stradivari bernerslee bell marconi eiffel',
  oracle: 'hippocrates galen ibnsina alrazi sushruta homer sappho virgil ovid omarkhayyam rumi hafez kalidasa bianque huatuo lishizhen zhangzhongjing tuyouyou nightingale fleming jenner pasteur libai dufu sushi liqingzhao quyuan laozi zhuangzi buddha shakespeare dante goethe cervantes austen tolstoy dostoevsky hugo dickens basho murasaki mozart beethoven bach chopin vivaldi tchaikovsky wagner debussy caoxueqin',
  pioneer: 'shennong yu dayu libing jiasixie xuguangqi huangdaopo yuanlongping carver borlaug',
};

const HERO_ARCHETYPE_OVERRIDES: Record<string, PixelArchetypeKey> = {};
for (const role of PIXEL_ARCHETYPE_KEYS) {
  for (const id of ROLE_OVERRIDE_GROUPS[role].split(' ')) HERO_ARCHETYPE_OVERRIDES[id] = role;
}

const ARCHETYPE_RULES: readonly [PixelArchetypeKey, RegExp, RegExp][] = [
  ['warden', /outrider|scout|marksman|archer|crossbow|beacon runner|falconer|ranger|shepherd|lighthouse|pearl diver|explorer|tracker|frontier|pathfinder/, /斥候|弩手|烽火|游骑|牧羊|守灯|采珠|探险|边疆/],
  ['oracle', /healer|physician|surgeon|doctor|apothecary|midwife|herb|tonic|acupuncture|bone setter|poet|bard|muse|lyric|music|novelist|playwright|composer|mystic|oracle|sage|prophet|monk|alchem/, /医|药|诗|词|乐|琴|歌|剧|僧|道|先知|神谕|丹青/],
  ['general', /general|commander|conqueror|strategist|warrior|samurai|knight|gladiator|marshal|admiral|sentinel|sapper|standard bearer|marine|hoplite|warlord/, /将|帅|统领|战神|骑士|武士|兵|守卫|工兵|掌旗|水师/],
  ['emperor', /emperor|empress|king|queen|pharaoh|sultan|caliph|statesman|archon|consul|dictator|sovereign|regent|legislator|princeps|chancellor|orator/, /帝|王|皇|法老|苏丹|哈里发|执政|宰相|大帝|女王/],
  ['artisan', /architect|inventor|engineer|smith|mason|sculptor|painter|artist|artisan|founder|clock|wright|printer|potter|glassblower|jeweler|shipwright|sail weaver|automata|builder|mechanic|catapult/, /匠|建筑|发明|工程|石雕|画师|雕塑|造船|织帆|印书|铸|锻|窑|锁|钟表/],
  ['merchant', /merchant|trader|broker|navigator|voyager|traveler|caravan|captain|pilot|banker|magnate|auctioneer|dealer|assayer|factor|host|expedition/, /商|行商|掌柜|船长|领航|引水|航海|银行|驿馆|帮首|旅行/],
  ['scholar', /philosopher|scientist|mathematician|astronomer|physicist|chemist|biologist|historian|scribe|archivist|chronicler|tutor|scholar|polymath|cartographer|translator|almanac/, /哲|科学|数学|天文|物理|化学|史|书吏|学|夫子|通事|观象|舆图|律法/],
];

function resolveArchetypeCommon(id: string, titleEn: string, titleZh: string, occ: string, intellect: number, vitality: number): PixelArchetypeKey {
  if (id && HERO_ARCHETYPE_OVERRIDES[id]) return HERO_ARCHETYPE_OVERRIDES[id];
  for (const [role, reEn, reZh] of ARCHETYPE_RULES) {
    if (reEn.test(titleEn) || reZh.test(titleZh)) return role;
  }
  switch (occ) {
    case 'monarch': return 'emperor';
    case 'hoplite': return intellect > vitality ? 'warden' : 'general';
    case 'scholar': return 'scholar';
    case 'merchant': case 'sailor': return 'merchant';
    case 'architect': case 'smith': return 'artisan';
    case 'healer': return 'oracle';
    default: return 'pioneer';
  }
}

export function resolveHeroArchetype(card: PersonCard): PixelArchetypeKey {
  return resolveArchetypeCommon(
    (card.templateId || card.avatar?.heroIconId || '').toLowerCase(),
    (card.title?.en || '').toLowerCase(),
    card.title?.zh || '',
    card.avatar?.occupation || 'farmer',
    card.peakStats?.intellect ?? 0,
    card.peakStats?.vitality ?? 0
  );
}

function resolveArchetypeForHeroTemplate(tpl: HeroicTemplate): PixelArchetypeKey {
  return resolveArchetypeCommon(tpl.id.toLowerCase(), (tpl.title?.en || '').toLowerCase(), tpl.title?.zh || '', tpl.occupation, tpl.stats.intellect, tpl.stats.vitality);
}

export const MODULAR_HEADGEAR_IDS = [
  'none', 'golden_laurel', 'imperial_crown', 'mian_crown', 'plumed_helm', 'scholar_cap',
  'feathered_hat', 'jeweled_tiara', 'jade_hairpin', 'brass_goggles', 'royal_halo',
  'desert_keffiyeh', 'starlight_diadem', 'round_glasses', 'monocle', 'tricorne_hat',
  'pharaoh_nemes', 'sun_plume_crown', 'floral_wreath', 'war_circlet', 'turban_jewel',
  'shoulder_clasp', 'samurai_kabuto', 'ottoman_plume', 'baroque_ribbon',
  'mayan_jade_headdress', 'viking_winged_circlet', 'gilded_spectacles', 'imperial_medallion',
] as const;

export type HeadgearId = (typeof MODULAR_HEADGEAR_IDS)[number];
const HEADGEAR_ID_SET = new Set<string>(MODULAR_HEADGEAR_IDS);
const isHeadgearId = (v: string | undefined | null): v is HeadgearId => typeof v === 'string' && HEADGEAR_ID_SET.has(v);

const FACE_BY_ID = new Map<string, ModularFaceMeta>(MODULAR_FACES.map((f) => [f.id, f]));
const BODY_BY_ID = new Map<string, ModularBodyMeta>(MODULAR_BODIES.map((b) => [b.id, b]));

export interface ResolvedPaperDoll extends CardAppearance {
  faceIdx: number;
  bodyIdx: number;
  headgear: HeadgearId;
  harmonyIdx: number;
}

type HeroPaperDollPreset = [faceId: string, bodyId: string, headgear?: HeadgearId, harmonyIdx?: number];

const HERO_PAPERDOLL_PRESETS: Record<string, HeroPaperDollPreset> = {
  qinshihuang: ['ea_emperor', 'ea_dragon_robe', 'mian_crown', 0], wudi: ['ea_emperor', 'ming_crane_robe', 'mian_crown', 1],
  taizong: ['ea_emperor', 'steppe_warlord', 'mian_crown', 0], kangxi: ['master_craftsman', 'ming_crane_robe', 'scholar_cap', 2],
  sejong: ['master_craftsman', 'ea_dragon_robe', 'scholar_cap', 2], wuzetian: ['ea_empress', 'royal_empress_gown', 'jeweled_tiara', 1],
  liqingzhao: ['tang_poetess_f', 'tang_pipa_dress', 'jade_hairpin', 0], murasaki: ['ea_poet_f', 'tang_pipa_dress', 'jade_hairpin', 4],
  tuyouyou: ['ea_poet_f', 'herbalist_healer', 'round_glasses', 0], confucius: ['elder_sage', 'roman_senator', 'scholar_cap', 0],
  laozi: ['elder_sage', 'herbalist_healer', 'royal_halo', 0], zhuangzi: ['elder_sage', 'ea_voyager', 'floral_wreath', 3],
  sunzi: ['samurai_strategist', 'steppe_warlord', 'war_circlet', 1], zhugeliang: ['ea_emperor', 'grand_archivist', 'scholar_cap', 2],
  yuefei: ['ea_emperor', 'crimson_halberdier', 'war_circlet', 1], caocao: ['ne_vizier', 'imperial_sovereign', 'mian_crown', 4],
  guanyu: ['med_warrior', 'crimson_halberdier', 'war_circlet', 3], hanxin: ['ea_emperor', 'paladin_knight', 'war_circlet', 1],
  mulan: ['desert_warrior_f', 'samurai_armor', 'war_circlet', 1], huamulan: ['ea_poet_f', 'steppe_warlord', 'war_circlet', 1],
  zhenghe: ['ne_vizier', 'ming_crane_robe', 'scholar_cap', 2], zhangqian: ['ea_emperor', 'ea_voyager', 'desert_keffiyeh', 5],
  xuanzang: ['wise_monk', 'grand_archivist', 'royal_halo', 5], buddha: ['wise_monk', 'greek_oracle_chiton', 'royal_halo', 0],
  libai: ['ea_emperor', 'baroque_composer_coat', 'floral_wreath', 2], dufu: ['elder_sage', 'ming_crane_robe', 'scholar_cap', 7],
  sushi: ['master_craftsman', 'grand_archivist', 'scholar_cap', 6], huatuo: ['wise_monk', 'herbalist_healer', 'scholar_cap', 0],
  lishizhen: ['elder_sage', 'alchemist_scientist', 'floral_wreath', 3], shennong: ['elder_sage', 'agrarian_pioneer', 'floral_wreath', 0],
  yuanlongping: ['master_craftsman', 'agrarian_pioneer', 'round_glasses', 0], cailun: ['ea_emperor', 'master_artisan', 'scholar_cap', 0],
  luban: ['master_craftsman', 'master_artisan', 'brass_goggles', 0], genghis: ['steppe_khan', 'steppe_warlord', 'war_circlet', 5],
  kublai: ['steppe_khan', 'ea_dragon_robe', 'imperial_crown', 1], subutai: ['steppe_khan', 'norse_chainmail', 'war_circlet', 5],
  nobunaga: ['samurai_strategist', 'samurai_armor', 'samurai_kabuto', 1], tokugawa: ['samurai_strategist', 'ming_crane_robe', 'samurai_kabuto', 7],
  musashi: ['samurai_strategist', 'ea_voyager', 'none', 7], takeda: ['med_warrior', 'samurai_armor', 'samurai_kabuto', 1],
  yisunsin: ['grizzled_captain', 'samurai_armor', 'war_circlet', 2], hokusai: ['elder_sage', 'master_architect', 'none', 2],
  marcus_aurelius: ['med_sage', 'roman_senator', 'golden_laurel', 0], caesar: ['victorian_scientist', 'imperial_sovereign', 'golden_laurel', 1],
  augustus: ['silver_diplomat', 'roman_senator', 'golden_laurel', 1], pericles: ['med_sage', 'greek_oracle_chiton', 'plumed_helm', 2],
  cicero: ['silver_diplomat', 'grand_archivist', 'golden_laurel', 0], trajan: ['grizzled_captain', 'greek_hoplite', 'golden_laurel', 1],
  hadrian: ['med_sage', 'imperial_sovereign', 'golden_laurel', 2], constantine: ['grizzled_captain', 'imperial_sovereign', 'imperial_crown', 4],
  justinian: ['ne_vizier', 'roman_senator', 'imperial_crown', 4], theodora: ['roman_empress', 'royal_empress_gown', 'jeweled_tiara', 4],
  leonidas: ['med_warrior', 'greek_hoplite', 'plumed_helm', 1], alexander: ['italian_inventor', 'greek_hoplite', 'golden_laurel', 2],
  hannibal: ['ottoman_sultan', 'greek_hoplite', 'war_circlet', 5], scipio: ['victorian_scientist', 'paladin_knight', 'plumed_helm', 2],
  spartacus: ['nordic_chief', 'greek_hoplite', 'war_circlet', 1], socrates: ['elder_sage', 'greek_oracle_chiton', 'none', 7],
  plato: ['med_sage', 'grand_archivist', 'floral_wreath', 2], aristotle: ['renaissance_sculptor', 'roman_senator', 'golden_laurel', 1],
  archimedes: ['med_sage', 'renaissance_astronomer', 'brass_goggles', 0], hippocrates: ['med_sage', 'herbalist_healer', 'floral_wreath', 0],
  homer: ['elder_sage', 'grand_archivist', 'golden_laurel', 5], sappho: ['roman_empress', 'emerald_muse_gown', 'floral_wreath', 0],
  hypatia: ['med_scholar_f', 'renaissance_astronomer', 'starlight_diadem', 2], euclid: ['med_sage', 'master_architect', 'none', 0],
  pythagoras: ['elder_sage', 'renaissance_astronomer', 'starlight_diadem', 4], cleopatra: ['egypt_pharaoh_f', 'egypt_pharaoh', 'pharaoh_nemes', 0],
  hatshepsut: ['egypt_pharaoh_f', 'royal_empress_gown', 'pharaoh_nemes', 2], ramesses2: ['ne_vizier', 'egypt_pharaoh', 'pharaoh_nemes', 0],
  imhotep: ['wise_monk', 'egypt_pharaoh', 'none', 0], cyrus: ['ottoman_sultan', 'imperial_sovereign', 'imperial_crown', 5],
  darius1: ['ne_vizier', 'silk_vizier', 'imperial_crown', 1], hammurabi: ['med_warrior', 'silk_vizier', 'imperial_crown', 5],
  saladin: ['ottoman_sultan', 'steppe_warlord', 'desert_keffiyeh', 3], suleiman: ['ottoman_sultan', 'ottoman_caftan', 'ottoman_plume', 0],
  mehmed2: ['ottoman_sultan', 'crimson_halberdier', 'ottoman_plume', 1], harun: ['ne_vizier', 'ottoman_caftan', 'turban_jewel', 2],
  zenobia: ['desert_warrior_f', 'royal_empress_gown', 'jeweled_tiara', 5], khadija: ['egypt_pharaoh_f', 'silk_vizier', 'jeweled_tiara', 0],
  ibnbattuta: ['ne_vizier', 'persian_navigator', 'desert_keffiyeh', 0], ibnsina: ['ne_vizier', 'herbalist_healer', 'turban_jewel', 2],
  alkhwarizmi: ['ne_vizier', 'renaissance_astronomer', 'turban_jewel', 6], ashoka: ['wise_monk', 'imperial_sovereign', 'turban_jewel', 5],
  akbar: ['ottoman_sultan', 'silk_vizier', 'ottoman_plume', 1], gandhi: ['wise_monk', 'roman_senator', 'round_glasses', 0],
  ramanujan: ['ne_vizier', 'alchemist_scientist', 'none', 2], mansamusa: ['african_griot', 'silk_vizier', 'imperial_crown', 0],
  shaka: ['african_griot', 'mayan_feathered_mantle', 'sun_plume_crown', 5], mandela: ['african_griot', 'imperial_admiral', 'imperial_medallion', 3],
  pachacuti: ['mayan_astronomer', 'mayan_feathered_mantle', 'mayan_jade_headdress', 0], nezahualcoyotl: ['mayan_astronomer', 'inca_sun_priest', 'mayan_jade_headdress', 3],
  montezuma: ['inca_ruler', 'mayan_feathered_mantle', 'sun_plume_crown', 1], sacagawea: ['bob_explorer_f', 'forest_ranger', 'floral_wreath', 3],
  tecumseh: ['inca_ruler', 'forest_ranger', 'sun_plume_crown', 5], davinci: ['renaissance_sculptor', 'master_architect', 'feathered_hat', 0],
  michelangelo: ['renaissance_sculptor', 'sculptor_apron', 'none', 0], donatello: ['italian_inventor', 'sculptor_apron', 'feathered_hat', 5],
  galileo: ['med_sage', 'alchemist_scientist', 'feathered_hat', 2], copernicus: ['italian_inventor', 'renaissance_astronomer', 'scholar_cap', 1],
  marcopolo: ['italian_inventor', 'persian_navigator', 'feathered_hat', 0], columbus: ['grizzled_captain', 'viking_navigator_cloak', 'feathered_hat', 2],
  magellan: ['grizzled_captain', 'persian_navigator', 'feathered_hat', 1], medici: ['italian_inventor', 'silk_vizier', 'feathered_hat', 1],
  gutenberg: ['master_craftsman', 'sculptor_apron', 'round_glasses', 0], charlemagne: ['nordic_chief', 'paladin_knight', 'imperial_crown', 2],
  richard1: ['nordic_chief', 'crimson_halberdier', 'imperial_crown', 1], joan: ['norse_shieldmaiden', 'paladin_knight', 'royal_halo', 2],
  boudica: ['norse_shieldmaiden', 'norse_chainmail', 'viking_winged_circlet', 1], elizabeth1: ['elizabethan_noble_f', 'elizabethan_ruff_gown', 'imperial_crown', 0],
  catherine2: ['elizabethan_noble_f', 'imperial_sovereign', 'jeweled_tiara', 2], victoria: ['renaissance_lady', 'elizabethan_ruff_gown', 'imperial_crown', 4],
  peter1: ['italian_inventor', 'imperial_admiral', 'tricorne_hat', 2], louis14: ['baroque_composer', 'imperial_sovereign', 'imperial_crown', 0],
  washington: ['silver_diplomat', 'imperial_admiral', 'tricorne_hat', 0], napoleon: ['victorian_scientist', 'imperial_admiral', 'tricorne_hat', 1],
  nelson: ['grizzled_captain', 'imperial_admiral', 'tricorne_hat', 2], lincoln: ['grizzled_captain', 'victorian_engineer_coat', 'imperial_medallion', 7],
  churchill: ['master_craftsman', 'imperial_admiral', 'monocle', 7], newton: ['baroque_composer', 'alchemist_scientist', 'gilded_spectacles', 0],
  einstein: ['renaissance_sculptor', 'alchemist_scientist', 'none', 2], curie: ['renaissance_lady', 'grand_archivist', 'starlight_diadem', 6],
  darwin: ['elder_sage', 'forest_ranger', 'round_glasses', 3], tesla: ['italian_inventor', 'victorian_engineer_coat', 'brass_goggles', 2],
  edison: ['master_craftsman', 'victorian_engineer_coat', 'brass_goggles', 5], watt: ['victorian_scientist', 'victorian_engineer_coat', 'brass_goggles', 0],
  turing: ['victorian_scientist', 'alchemist_scientist', 'gilded_spectacles', 6], lovelace: ['prodigy_inventor_f', 'victorian_engineer_coat', 'gilded_spectacles', 4],
  hopper: ['prodigy_inventor_f', 'alchemist_scientist', 'round_glasses', 2], nightingale: ['bob_explorer_f', 'royal_empress_gown', 'floral_wreath', 2],
  earhart: ['bob_explorer_f', 'viking_navigator_cloak', 'brass_goggles', 5], franklin: ['elder_sage', 'victorian_engineer_coat', 'round_glasses', 0],
  shakespeare: ['italian_inventor', 'grand_archivist', 'feathered_hat', 1], mozart: ['baroque_composer', 'baroque_composer_coat', 'baroque_ribbon', 0],
  bach: ['baroque_composer', 'grand_archivist', 'gilded_spectacles', 7], vivaldi: ['italian_inventor', 'baroque_composer_coat', 'baroque_ribbon', 1],
  beethoven: ['renaissance_sculptor', 'baroque_composer_coat', 'none', 7], austen: ['elizabethan_noble_f', 'emerald_muse_gown', 'baroque_ribbon', 0],
  vangogh: ['scout_boy', 'sculptor_apron', 'none', 2], leif: ['nordic_chief', 'viking_navigator_cloak', 'viking_winged_circlet', 6],
  robinhood: ['scout_boy', 'forest_ranger', 'feathered_hat', 3],
};

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const getHeroSeed = (card: PersonCard): number =>
  hashString(`${card.templateId || card.avatar?.heroIconId || card.uid || card.name?.en || 'hero'}|${card.region}|${card.avatar?.seed ?? 0}|${card.name?.en || ''}`);

export const getAppearancePairKey = (doll: Pick<ResolvedPaperDoll, 'faceIdx' | 'bodyIdx'>): string => `${doll.faceIdx}:${doll.bodyIdx}`;
export const getAppearanceComboKey = (doll: Pick<ResolvedPaperDoll, 'faceIdx' | 'bodyIdx' | 'headgear'>): string => `${doll.faceIdx}:${doll.bodyIdx}:${doll.headgear}`;

const packVarietyOverrides = new Map<string, ResolvedPaperDoll>();
const ELDER_FACES = new Set(['med_sage', 'elder_sage', 'silver_diplomat', 'grizzled_captain', 'african_griot', 'renaissance_sculptor']);
const YOUTH_FACES = new Set(['scout_boy', 'bob_explorer_f', 'ea_poet_f', 'prodigy_inventor_f']);
const isBodyGenderCompatible = (body: ModularBodyMeta, gender: 'm' | 'f'): boolean => body.gender === 'any' || body.gender === gender;

function scoreFaceForProfile(face: ModularFaceMeta, gender: 'm' | 'f', region: RegionKey, role: PixelArchetypeKey, ageBracket: string | undefined, seed: number): number {
  let score = face.gender === gender ? 140 : -260;
  if (face.region === region) score += 48;
  else if (
    (face.region === 'near_east' && (region === 'indus' || region === 'mesoamerica' || region === 'sub_saharan')) ||
    (region === 'near_east' && face.region === 'mediterranean')
  ) score += 14;
  const roleIdx = face.roles.indexOf(role);
  if (roleIdx === 0) score += 28;
  else if (roleIdx > 0) score += 16;
  if ((ageBracket === 'elder' || ageBracket === 'venerable') && ELDER_FACES.has(face.id)) score += 18;
  else if (ageBracket === 'youth' && YOUTH_FACES.has(face.id)) score += 16;
  return score + (hashString(`${seed}|face|${face.id}`) % 29);
}

function scoreBodyForProfile(body: ModularBodyMeta, gender: 'm' | 'f', region: RegionKey, role: PixelArchetypeKey, seed: number): number {
  let score = body.gender === gender ? 42 : body.gender === 'any' ? 24 : -240;
  if (body.region === region) score += 32;
  else if (
    (body.region === 'near_east' && (region === 'indus' || region === 'sub_saharan')) ||
    (region === 'east_asia' && body.id === 'herbalist_healer')
  ) score += 12;
  const roleIdx = body.roles.indexOf(role);
  if (roleIdx === 0) score += 44;
  else if (roleIdx > 0) score += 24;
  return score + (hashString(`${seed}|body|${body.id}`) % 27);
}

const REGION_HEADGEAR_POOLS: Record<'east_asia' | 'near_east' | 'americas' | 'med', Record<PixelArchetypeKey, HeadgearId[]>> = {
  east_asia: {
    emperor: ['mian_crown', 'scholar_cap', 'imperial_medallion', 'royal_halo', 'samurai_kabuto', 'imperial_crown'],
    general: ['samurai_kabuto', 'war_circlet', 'mian_crown', 'shoulder_clasp', 'imperial_medallion', 'plumed_helm'],
    scholar: ['scholar_cap', 'round_glasses', 'gilded_spectacles', 'imperial_medallion', 'none', 'jade_hairpin'],
    merchant: ['scholar_cap', 'feathered_hat', 'shoulder_clasp', 'imperial_medallion', 'monocle', 'none'],
    artisan: ['brass_goggles', 'scholar_cap', 'gilded_spectacles', 'shoulder_clasp', 'none', 'round_glasses'],
    oracle: ['jade_hairpin', 'floral_wreath', 'starlight_diadem', 'royal_halo', 'baroque_ribbon', 'none'],
    warden: ['war_circlet', 'samurai_kabuto', 'shoulder_clasp', 'floral_wreath', 'none', 'viking_winged_circlet'],
    pioneer: ['floral_wreath', 'round_glasses', 'shoulder_clasp', 'none', 'scholar_cap', 'jade_hairpin'],
  },
  near_east: {
    emperor: ['ottoman_plume', 'turban_jewel', 'pharaoh_nemes', 'imperial_crown', 'imperial_medallion', 'royal_halo'],
    general: ['desert_keffiyeh', 'ottoman_plume', 'war_circlet', 'turban_jewel', 'shoulder_clasp', 'plumed_helm'],
    scholar: ['turban_jewel', 'gilded_spectacles', 'round_glasses', 'starlight_diadem', 'ottoman_plume', 'none'],
    merchant: ['desert_keffiyeh', 'turban_jewel', 'ottoman_plume', 'shoulder_clasp', 'imperial_medallion', 'monocle'],
    artisan: ['turban_jewel', 'brass_goggles', 'gilded_spectacles', 'shoulder_clasp', 'none', 'round_glasses'],
    oracle: ['starlight_diadem', 'floral_wreath', 'royal_halo', 'pharaoh_nemes', 'turban_jewel', 'jeweled_tiara'],
    warden: ['desert_keffiyeh', 'war_circlet', 'shoulder_clasp', 'turban_jewel', 'none', 'floral_wreath'],
    pioneer: ['desert_keffiyeh', 'floral_wreath', 'shoulder_clasp', 'none', 'turban_jewel', 'round_glasses'],
  },
  americas: {
    emperor: ['mayan_jade_headdress', 'sun_plume_crown', 'imperial_crown', 'royal_halo', 'imperial_medallion', 'jeweled_tiara'],
    general: ['sun_plume_crown', 'mayan_jade_headdress', 'war_circlet', 'shoulder_clasp', 'viking_winged_circlet', 'plumed_helm'],
    scholar: ['mayan_jade_headdress', 'starlight_diadem', 'floral_wreath', 'gilded_spectacles', 'imperial_medallion', 'none'],
    merchant: ['sun_plume_crown', 'imperial_medallion', 'shoulder_clasp', 'mayan_jade_headdress', 'feathered_hat', 'none'],
    artisan: ['brass_goggles', 'mayan_jade_headdress', 'shoulder_clasp', 'gilded_spectacles', 'none', 'round_glasses'],
    oracle: ['mayan_jade_headdress', 'sun_plume_crown', 'starlight_diadem', 'royal_halo', 'floral_wreath', 'none'],
    warden: ['war_circlet', 'sun_plume_crown', 'floral_wreath', 'shoulder_clasp', 'viking_winged_circlet', 'none'],
    pioneer: ['floral_wreath', 'shoulder_clasp', 'mayan_jade_headdress', 'none', 'sun_plume_crown', 'round_glasses'],
  },
  med: {
    emperor: ['golden_laurel', 'imperial_crown', 'jeweled_tiara', 'tricorne_hat', 'imperial_medallion', 'baroque_ribbon'],
    general: ['plumed_helm', 'viking_winged_circlet', 'war_circlet', 'tricorne_hat', 'golden_laurel', 'shoulder_clasp'],
    scholar: ['gilded_spectacles', 'round_glasses', 'golden_laurel', 'monocle', 'starlight_diadem', 'baroque_ribbon'],
    merchant: ['feathered_hat', 'monocle', 'tricorne_hat', 'imperial_medallion', 'shoulder_clasp', 'gilded_spectacles'],
    artisan: ['brass_goggles', 'feathered_hat', 'gilded_spectacles', 'round_glasses', 'baroque_ribbon', 'none'],
    oracle: ['baroque_ribbon', 'starlight_diadem', 'floral_wreath', 'royal_halo', 'jeweled_tiara', 'golden_laurel'],
    warden: ['viking_winged_circlet', 'feathered_hat', 'war_circlet', 'floral_wreath', 'shoulder_clasp', 'none'],
    pioneer: ['floral_wreath', 'feathered_hat', 'shoulder_clasp', 'baroque_ribbon', 'none', 'round_glasses'],
  },
};

function getHeadgearCandidatesForProfile(region: RegionKey, role: PixelArchetypeKey, rarity: Rarity, face: ModularFaceMeta, seed: number): HeadgearId[] {
  const primary: HeadgearId[] = face.hasHairOrnaments
    ? (rarity === 'SS'
      ? ['royal_halo', 'jeweled_tiara', 'starlight_diadem', 'imperial_medallion', 'shoulder_clasp', 'gilded_spectacles', 'baroque_ribbon', 'none']
      : role === 'emperor'
        ? ['jeweled_tiara', 'imperial_medallion', 'royal_halo', 'shoulder_clasp', 'starlight_diadem', 'baroque_ribbon', 'none']
        : role === 'oracle'
          ? ['starlight_diadem', 'floral_wreath', 'imperial_medallion', 'jade_hairpin', 'royal_halo', 'shoulder_clasp', 'none']
          : ['shoulder_clasp', 'imperial_medallion', 'jeweled_tiara', 'starlight_diadem', 'gilded_spectacles', 'floral_wreath', 'baroque_ribbon', 'none'])
    : REGION_HEADGEAR_POOLS[
        region === 'east_asia' ? 'east_asia'
        : region === 'near_east' || region === 'indus' ? 'near_east'
        : region === 'mesoamerica' || region === 'sub_saharan' ? 'americas'
        : 'med'
      ][role];

  const uSeed = seed >>> 0;
  const rotated: HeadgearId[] = [];
  const shift = primary.length > 0 ? uSeed % primary.length : 0;
  for (let i = 0; i < primary.length; i++) {
    const hg = primary[(i + shift) % primary.length];
    if (hg && !rotated.includes(hg)) rotated.push(hg);
  }
  const allShift = uSeed % MODULAR_HEADGEAR_IDS.length;
  for (let i = 0; i < MODULAR_HEADGEAR_IDS.length; i++) {
    const hg = MODULAR_HEADGEAR_IDS[(i + allShift) % MODULAR_HEADGEAR_IDS.length];
    if (hg && hg !== 'none' && !rotated.includes(hg)) rotated.push(hg);
  }
  if (!rotated.includes('none')) rotated.push('none');
  return rotated;
}

interface HistoricalAppearanceRegistry {
  readonly byId: Map<string, ResolvedPaperDoll>;
  readonly usedPairs: Set<string>;
  readonly usedCombos: Set<string>;
  readonly sourceLength: number;
}

let cachedHistoricalRegistry: HistoricalAppearanceRegistry | null = null;

function buildHistoricalAppearanceRegistry(): HistoricalAppearanceRegistry {
  const byId = new Map<string, ResolvedPaperDoll>();
  const usedPairs = new Set<string>();
  const usedCombos = new Set<string>();
  const faceUseCount = new Int32Array(MODULAR_FACES.length);
  const bodyUseCount = new Int32Array(MODULAR_BODIES.length);
  const faceHeadgearUse = new Map<string, number>();

  const indexed = HISTORICAL_FIGURES.map((tpl, idx) => ({
    tpl, idx, hasPreset: Boolean(HERO_PAPERDOLL_PRESETS[tpl.id.toLowerCase()]),
  })).sort((a, b) =>
    a.hasPreset !== b.hasPreset ? (a.hasPreset ? -1 : 1)
    : a.tpl.rarity !== b.tpl.rarity ? (a.tpl.rarity === 'SS' ? -1 : 1)
    : a.idx - b.idx
  );

  const faceScores = new Float64Array(MODULAR_FACES.length);
  const bodyScores = new Float64Array(MODULAR_BODIES.length);

  for (const { tpl } of indexed) {
    const heroKey = tpl.id.toLowerCase();
    const role = resolveArchetypeForHeroTemplate(tpl);
    const seed = hashString(`${tpl.id}|${tpl.region}|${tpl.name.en}`);
    const ageBracket = tpl.lifespan >= 72 ? 'elder' : tpl.peakEnd <= 35 ? 'youth' : 'adult';
    const preset = HERO_PAPERDOLL_PRESETS[heroKey];

    let chosenFaceIdx = -1, chosenBodyIdx = -1;
    const presetFaceId = preset?.[0] || '', presetBodyId = preset?.[1] || '';

    if (preset) {
      const pf = FACE_BY_ID.get(presetFaceId), pb = BODY_BY_ID.get(presetBodyId);
      if (pf && pb && pf.gender === tpl.gender && isBodyGenderCompatible(pb, tpl.gender) && !usedPairs.has(`${pf.index}:${pb.index}`)) {
        chosenFaceIdx = pf.index;
        chosenBodyIdx = pb.index;
      }
    }

    if (chosenFaceIdx < 0 || chosenBodyIdx < 0) {
      for (let fi = 0; fi < MODULAR_FACES.length; fi++) faceScores[fi] = scoreFaceForProfile(MODULAR_FACES[fi], tpl.gender, tpl.region, role, ageBracket, seed);
      for (let bi = 0; bi < MODULAR_BODIES.length; bi++) bodyScores[bi] = scoreBodyForProfile(MODULAR_BODIES[bi], tpl.gender, tpl.region, role, seed);

      let bestScore = -Infinity;
      for (let fi = 0; fi < MODULAR_FACES.length; fi++) {
        const f = MODULAR_FACES[fi];
        if (f.gender !== tpl.gender) continue;
        const fBase = faceScores[fi] + (presetFaceId && f.id === presetFaceId ? 58 : 0) - faceUseCount[fi] * 1.45;
        for (let bi = 0; bi < MODULAR_BODIES.length; bi++) {
          const b = MODULAR_BODIES[bi];
          if (!isBodyGenderCompatible(b, tpl.gender) || usedPairs.has(`${fi}:${bi}`)) continue;
          const total = fBase + bodyScores[bi] + (presetBodyId && b.id === presetBodyId ? 48 : 0) - bodyUseCount[bi] * 1.45 + (hashString(`${seed}|p|${fi}|${bi}`) % 17);
          if (total > bestScore) { bestScore = total; chosenFaceIdx = fi; chosenBodyIdx = bi; }
        }
      }
      if (chosenFaceIdx < 0 || chosenBodyIdx < 0) {
        outer: for (let fi = 0; fi < MODULAR_FACES.length; fi++) {
          for (let bi = 0; bi < MODULAR_BODIES.length; bi++) {
            if (!usedPairs.has(`${fi}:${bi}`)) { chosenFaceIdx = fi; chosenBodyIdx = bi; break outer; }
          }
        }
      }
    }

    if (chosenFaceIdx < 0) chosenFaceIdx = 0;
    if (chosenBodyIdx < 0) chosenBodyIdx = 0;

    let headgear: HeadgearId;
    if (preset?.[2] && isHeadgearId(preset[2])) {
      headgear = preset[2];
    } else {
      const candidates = getHeadgearCandidatesForProfile(tpl.region, role, tpl.rarity, MODULAR_FACES[chosenFaceIdx], seed);
      let bestHg = candidates[0] ?? 'none', bestHgScore = -Infinity;
      const topLimit = Math.min(candidates.length, 6);
      for (let k = 0; k < topLimit; k++) {
        const hg = candidates[k];
        const sc = (topLimit - k) * 3 - (faceHeadgearUse.get(`${chosenFaceIdx}:${hg}`) ?? 0) * 4;
        if (sc > bestHgScore) { bestHgScore = sc; bestHg = hg; }
      }
      headgear = bestHg;
    }

    const harmonyIdx = preset?.[3] !== undefined ? preset[3] % OCTOPATH_HARMONIES.length : seed % 5 === 0 ? 0 : seed % OCTOPATH_HARMONIES.length;
    const doll: ResolvedPaperDoll = { faceIdx: chosenFaceIdx, bodyIdx: chosenBodyIdx, headgear, harmonyIdx };
    byId.set(heroKey, doll);
    usedPairs.add(getAppearancePairKey(doll));
    usedCombos.add(getAppearanceComboKey(doll));
    faceUseCount[chosenFaceIdx]++;
    bodyUseCount[chosenBodyIdx]++;
    faceHeadgearUse.set(`${chosenFaceIdx}:${headgear}`, (faceHeadgearUse.get(`${chosenFaceIdx}:${headgear}`) ?? 0) + 1);
  }
  return { byId, usedPairs, usedCombos, sourceLength: HISTORICAL_FIGURES.length };
}

function getHistoricalRegistry(): HistoricalAppearanceRegistry {
  if (!cachedHistoricalRegistry || cachedHistoricalRegistry.sourceLength !== HISTORICAL_FIGURES.length) {
    cachedHistoricalRegistry = buildHistoricalAppearanceRegistry();
  }
  return cachedHistoricalRegistry;
}

export const getHistoricalAppearanceTable = (): ReadonlyMap<string, ResolvedPaperDoll> => getHistoricalRegistry().byId;
export const getUsedHistoricalPairKeys = (): ReadonlySet<string> => getHistoricalRegistry().usedPairs;
export const getUsedHistoricalComboKeys = (): ReadonlySet<string> => getHistoricalRegistry().usedCombos;

function normalizePersistedAppearance(raw: { faceIdx: number; bodyIdx: number; headgear: string; harmonyIdx: number } | undefined | null): ResolvedPaperDoll | null {
  if (!raw || !Number.isInteger(raw.faceIdx) || !Number.isInteger(raw.bodyIdx) || raw.faceIdx < 0 || raw.faceIdx >= MODULAR_FACES.length || raw.bodyIdx < 0 || raw.bodyIdx >= MODULAR_BODIES.length) return null;
  const harmonyIdx = typeof raw.harmonyIdx === 'number' && Number.isFinite(raw.harmonyIdx)
    ? ((Math.floor(raw.harmonyIdx) % OCTOPATH_HARMONIES.length) + OCTOPATH_HARMONIES.length) % OCTOPATH_HARMONIES.length
    : 0;
  return { faceIdx: raw.faceIdx, bodyIdx: raw.bodyIdx, headgear: isHeadgearId(raw.headgear) ? raw.headgear : 'none', harmonyIdx };
}

function resolveCanonicalBasePaperDoll(card: PersonCard): ResolvedPaperDoll {
  const heroId = (card.templateId || card.avatar?.heroIconId || '').toLowerCase();
  const regEntry = heroId ? getHistoricalRegistry().byId.get(heroId) : undefined;
  if (regEntry) return { ...regEntry };

  const role = resolveHeroArchetype(card), seed = getHeroSeed(card), gender = card.avatar?.gender || 'm';
  let bestFace = MODULAR_FACES[0], bestFaceScore = -Infinity;
  for (const f of MODULAR_FACES) {
    if (f.gender !== gender) continue;
    const sc = scoreFaceForProfile(f, gender, card.region, role, card.avatar?.ageBracket, seed);
    if (sc > bestFaceScore) { bestFaceScore = sc; bestFace = f; }
  }
  let bestBody = MODULAR_BODIES[0], bestBodyScore = -Infinity;
  for (const b of MODULAR_BODIES) {
    if (!isBodyGenderCompatible(b, gender)) continue;
    const sc = scoreBodyForProfile(b, gender, card.region, role, seed);
    if (sc > bestBodyScore) { bestBodyScore = sc; bestBody = b; }
  }
  const headgear = getHeadgearCandidatesForProfile(card.region, role, card.rarity, bestFace, seed)[0] ?? 'none';
  return { faceIdx: bestFace.index, bodyIdx: bestBody.index, headgear, harmonyIdx: seed % 5 === 0 ? 0 : seed % OCTOPATH_HARMONIES.length };
}

export function resolvePaperDoll(card: PersonCard): ResolvedPaperDoll {
  return normalizePersistedAppearance(card.appearance)
    ?? (card.uid ? packVarietyOverrides.get(card.uid) : undefined)
    ?? resolveCanonicalBasePaperDoll(card);
}

export function collectOccupiedAppearanceKeys(existingCards?: readonly PersonCard[] | null, excludeUids?: ReadonlySet<string>): { occupiedCombos: Set<string>; occupiedPairs: Set<string> } {
  const reg = getHistoricalRegistry();
  const occupiedCombos = new Set<string>(reg.usedCombos);
  const occupiedPairs = new Set<string>(reg.usedPairs);
  if (existingCards) {
    for (const c of existingCards) {
      if (!c || (excludeUids && c.uid && excludeUids.has(c.uid))) continue;
      const d = resolvePaperDoll(c);
      occupiedCombos.add(getAppearanceComboKey(d));
      occupiedPairs.add(getAppearancePairKey(d));
    }
  }
  return { occupiedCombos, occupiedPairs };
}

export function assignUniqueCardAppearance(
  card: PersonCard,
  existingCards?: readonly PersonCard[] | null,
  sharedOccupied?: { occupiedCombos: Set<string>; occupiedPairs: Set<string> }
): ResolvedPaperDoll {
  const heroId = (card.templateId || card.avatar?.heroIconId || '').toLowerCase();
  const regEntry = heroId ? getHistoricalRegistry().byId.get(heroId) : undefined;
  if (regEntry) {
    const doll = { ...regEntry };
    card.appearance = doll;
    if (sharedOccupied) {
      sharedOccupied.occupiedCombos.add(getAppearanceComboKey(doll));
      sharedOccupied.occupiedPairs.add(getAppearancePairKey(doll));
    }
    return doll;
  }

  const occupied = sharedOccupied ?? collectOccupiedAppearanceKeys(existingCards, card.uid ? new Set([card.uid]) : undefined);
  const role = resolveHeroArchetype(card), seed = getHeroSeed(card), gender = card.avatar?.gender || 'm';
  const rankedFaces = MODULAR_FACES.filter((f) => f.gender === gender).sort(
    (a, b) => scoreFaceForProfile(b, gender, card.region, role, card.avatar?.ageBracket, seed) - scoreFaceForProfile(a, gender, card.region, role, card.avatar?.ageBracket, seed)
  );
  const rankedBodies = MODULAR_BODIES.filter((b) => isBodyGenderCompatible(b, gender)).sort(
    (a, b) => scoreBodyForProfile(b, gender, card.region, role, seed) - scoreBodyForProfile(a, gender, card.region, role, seed)
  );

  for (const requireFreshPair of [true, false]) {
    for (const f of rankedFaces) {
      const hgCandidates = getHeadgearCandidatesForProfile(card.region, role, card.rarity, f, seed);
      for (const b of rankedBodies) {
        const pairKey = `${f.index}:${b.index}`;
        if (requireFreshPair && occupied.occupiedPairs.has(pairKey)) continue;
        for (const hg of hgCandidates) {
          const comboKey = `${pairKey}:${hg}`;
          if (!occupied.occupiedCombos.has(comboKey)) {
            const doll: ResolvedPaperDoll = { faceIdx: f.index, bodyIdx: b.index, headgear: hg, harmonyIdx: requireFreshPair && seed % 5 === 0 ? 0 : seed % OCTOPATH_HARMONIES.length };
            card.appearance = doll;
            occupied.occupiedPairs.add(pairKey);
            occupied.occupiedCombos.add(comboKey);
            return doll;
          }
        }
      }
    }
  }
  const fallback = resolveCanonicalBasePaperDoll(card);
  card.appearance = fallback;
  return fallback;
}

const RARITY_PRIORITY: Record<Rarity, number> = { SS: 5, S: 4, A: 3, B: 2, C: 1 };

function packAlreadySatisfiesTripleUniqueness(cards: readonly PersonCard[]): boolean {
  const faces = new Set<number>(), bodies = new Set<number>(), headgears = new Set<string>();
  for (const card of cards) {
    const p = normalizePersistedAppearance(card.appearance);
    if (!p) return false;
    const f = MODULAR_FACES[p.faceIdx], b = MODULAR_BODIES[p.bodyIdx];
    const gender = card.avatar?.gender || f?.gender || 'm';
    if (!f || !b || f.gender !== gender || !isBodyGenderCompatible(b, gender) || faces.has(p.faceIdx) || bodies.has(p.bodyIdx) || headgears.has(p.headgear)) return false;
    faces.add(p.faceIdx); bodies.add(p.bodyIdx); headgears.add(p.headgear);
  }
  return true;
}

export function assignPackVisualVariety(cards: readonly PersonCard[] | null | undefined, existingCards?: readonly PersonCard[] | null): void {
  if (!cards || cards.length === 0) return;
  if (packAlreadySatisfiesTripleUniqueness(cards)) {
    for (const card of cards) {
      const p = normalizePersistedAppearance(card.appearance);
      if (p && card.uid) packVarietyOverrides.set(card.uid, p);
    }
    return;
  }

  const batchUids = new Set<string>(cards.map((c) => c?.uid).filter((u): u is string => Boolean(u)));
  const { occupiedCombos, occupiedPairs } = collectOccupiedAppearanceKeys(existingCards, batchUids);
  const ordered = [...cards].sort((a, b) => (RARITY_PRIORITY[b.rarity] - RARITY_PRIORITY[a.rarity]) || ((a.isDuplicateShard ? 1 : 0) - (b.isDuplicateShard ? 1 : 0)));
  const usedFaces = new Set<number>(), usedBodies = new Set<number>(), usedHeadgears = new Set<string>(), usedHarmonies = new Set<number>();

  for (let i = 0; i < ordered.length; i++) {
    const card = ordered[i];
    if (!card) continue;
    if (card.uid) packVarietyOverrides.delete(card.uid);

    const base = resolveCanonicalBasePaperDoll(card), role = resolveHeroArchetype(card);
    const seed = (getHeroSeed(card) ^ Math.imul(i + 1, 2654435761)) >>> 0;
    const gender: 'm' | 'f' = card.avatar?.gender || MODULAR_FACES[base.faceIdx]?.gender || 'm';
    const isHistorical = card.kind === 'hero' && Boolean(card.templateId || card.avatar?.heroIconId);

    let faceIdx = base.faceIdx;
    if (!MODULAR_FACES[faceIdx] || MODULAR_FACES[faceIdx].gender !== gender || usedFaces.has(faceIdx)) {
      const best = MODULAR_FACES.filter((f) => f.gender === gender && !usedFaces.has(f.index))
        .sort((a, b) => scoreFaceForProfile(b, gender, card.region, role, card.avatar?.ageBracket, seed) - scoreFaceForProfile(a, gender, card.region, role, card.avatar?.ageBracket, seed))[0]
        ?? MODULAR_FACES.find((f) => !usedFaces.has(f.index));
      if (best) faceIdx = best.index;
    }

    let bodyIdx = base.bodyIdx;
    if (!MODULAR_BODIES[bodyIdx] || !isBodyGenderCompatible(MODULAR_BODIES[bodyIdx], gender) || usedBodies.has(bodyIdx) || (!isHistorical && occupiedPairs.has(`${faceIdx}:${bodyIdx}`))) {
      const best = MODULAR_BODIES.filter((b) => isBodyGenderCompatible(b, gender) && !usedBodies.has(b.index))
        .sort((a, b) => (scoreBodyForProfile(b, gender, card.region, role, seed) + (!isHistorical && !occupiedPairs.has(`${faceIdx}:${b.index}`) ? 120 : 0)) - (scoreBodyForProfile(a, gender, card.region, role, seed) + (!isHistorical && !occupiedPairs.has(`${faceIdx}:${a.index}`) ? 120 : 0)))[0]
        ?? MODULAR_BODIES.find((b) => !usedBodies.has(b.index));
      if (best) bodyIdx = best.index;
    }

    const faceMeta = MODULAR_FACES[faceIdx] ?? MODULAR_FACES[0];
    const orderedHg: HeadgearId[] = [];
    const addHg = (hg: HeadgearId | undefined) => { if (hg && !orderedHg.includes(hg)) orderedHg.push(hg); };
    if (isHistorical && faceIdx === base.faceIdx && bodyIdx === base.bodyIdx) addHg(base.headgear);
    for (const hg of getHeadgearCandidatesForProfile(card.region, role, card.rarity, faceMeta, seed)) addHg(hg);
    for (const hg of MODULAR_HEADGEAR_IDS) addHg(hg);

    let headgear: HeadgearId = orderedHg.find((hg) => !usedHeadgears.has(hg) && ((isHistorical && faceIdx === base.faceIdx && bodyIdx === base.bodyIdx && hg === base.headgear) || !occupiedCombos.has(`${faceIdx}:${bodyIdx}:${hg}`)))
      ?? orderedHg.find((hg) => !usedHeadgears.has(hg))
      ?? orderedHg[0] ?? 'none';

    let harmonyIdx = base.harmonyIdx;
    if (usedHarmonies.has(harmonyIdx)) {
      for (let step = 1; step <= OCTOPATH_HARMONIES.length; step++) {
        const cand = (harmonyIdx + step) % OCTOPATH_HARMONIES.length;
        if (!usedHarmonies.has(cand)) { harmonyIdx = cand; break; }
      }
    }

    usedFaces.add(faceIdx); usedBodies.add(bodyIdx); usedHeadgears.add(headgear); usedHarmonies.add(harmonyIdx);
    const doll: ResolvedPaperDoll = { faceIdx, bodyIdx, headgear, harmonyIdx };
    occupiedPairs.add(getAppearancePairKey(doll));
    occupiedCombos.add(getAppearanceComboKey(doll));
    card.appearance = doll;
    if (card.uid) packVarietyOverrides.set(card.uid, doll);
  }
  while (packVarietyOverrides.size > 256) {
    const oldest = packVarietyOverrides.keys().next().value;
    if (oldest !== undefined) packVarietyOverrides.delete(oldest); else break;
  }
}

function lookupFirstImage(images: Record<string, HTMLImageElement> | null | undefined, keys: readonly string[]): HTMLImageElement | null {
  if (!images) return null;
  for (const key of keys) if (isDrawableImage(images[key])) return images[key];
  return null;
}

export const lookupFacesAtlas = (images: Record<string, HTMLImageElement> | null | undefined): HTMLImageElement | null => lookupFirstImage(images, ['pixel_faces_atlas', 'faces_atlas']);
export const lookupBodiesAtlas = (images: Record<string, HTMLImageElement> | null | undefined): HTMLImageElement | null => lookupFirstImage(images, ['pixel_bodies_atlas', 'bodies_atlas']);

export function lookupArchetypeImage(archetype: PixelArchetypeKey, images: Record<string, HTMLImageElement> | null | undefined): HTMLImageElement | null {
  if (!images) return null;
  const bodies = lookupBodiesAtlas(images);
  if (lookupFacesAtlas(images) && bodies) return bodies;
  return lookupFirstImage(images, [`pixel_archetype_${archetype}`, `archetype_${archetype}`, `pixel_${archetype}`, archetype]);
}

export const hasPixelArchetypeImage = (card: PersonCard, images: Record<string, HTMLImageElement> | null | undefined): boolean =>
  Boolean(lookupFacesAtlas(images) && lookupBodiesAtlas(images)) || lookupArchetypeImage(resolveHeroArchetype(card), images) !== null;

interface OctopathHarmony {
  targetHue: number; hueBlend: number; satScale: number; lumBias: number; accentRgb: [number, number, number];
}

const OCTOPATH_HARMONIES: readonly OctopathHarmony[] = [
  { targetHue: -1, hueBlend: 0, satScale: 1.0, lumBias: 0, accentRgb: [245, 197, 66] },
  { targetHue: 352, hueBlend: 0.56, satScale: 1.04, lumBias: 0.0, accentRgb: [239, 96, 84] },
  { targetHue: 222, hueBlend: 0.58, satScale: 1.02, lumBias: -0.01, accentRgb: [96, 165, 250] },
  { targetHue: 152, hueBlend: 0.58, satScale: 0.96, lumBias: -0.01, accentRgb: [52, 211, 153] },
  { targetHue: 274, hueBlend: 0.58, satScale: 0.98, lumBias: 0.01, accentRgb: [192, 132, 252] },
  { targetHue: 24, hueBlend: 0.54, satScale: 0.96, lumBias: 0.01, accentRgb: [251, 146, 60] },
  { targetHue: 192, hueBlend: 0.60, satScale: 1.0, lumBias: -0.01, accentRgb: [34, 211, 238] },
  { targetHue: 215, hueBlend: 0.34, satScale: 0.54, lumBias: -0.02, accentRgb: [226, 200, 140] },
];

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255, max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = (max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4) * 60;
  return [h, s, l];
}

function hueToRgb(p: number, q: number, t: number): number {
  const tt = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
  return tt < 1 / 6 ? p + (q - p) * 6 * tt : tt < 0.5 ? q : tt < 2 / 3 ? p + (q - p) * (2 / 3 - tt) * 6 : p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s <= 0.001) { const v = Math.round(Math.max(0, Math.min(1, l)) * 255); return [v, v, v]; }
  const hn = (((h % 360) + 360) % 360) / 360, q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return [
    Math.round(Math.max(0, Math.min(1, hueToRgb(p, q, hn + 1 / 3))) * 255),
    Math.round(Math.max(0, Math.min(1, hueToRgb(p, q, hn))) * 255),
    Math.round(Math.max(0, Math.min(1, hueToRgb(p, q, hn - 1 / 3))) * 255),
  ];
}

const tintedBodyCache = new Map<string, HTMLCanvasElement>();
let tintedBodyAtlasRef: HTMLImageElement | null = null;

function buildTintedBodyCell(bodiesAtlas: HTMLImageElement, body: ModularBodyMeta, harmonyIdx: number): HTMLCanvasElement {
  if (tintedBodyAtlasRef !== bodiesAtlas) { tintedBodyCache.clear(); tintedBodyAtlasRef = bodiesAtlas; }
  const hIdx = harmonyIdx % OCTOPATH_HARMONIES.length;
  const key = `${body.index}:${hIdx}`;
  const hit = tintedBodyCache.get(key);
  if (hit) return hit;

  const S = BODIES_ATLAS_CELL, c = create2DCanvas(S, S, true), ctx = get2DContext(c, true);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(bodiesAtlas, body.sx, body.sy, S, S, 0, 0, S, S);
  const harmony = OCTOPATH_HARMONIES[hIdx];
  if (harmony.targetHue >= 0) {
    try {
      const imgData = ctx.getImageData(0, 0, S, S), data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const [hue, sat, lum] = rgbToHsl(r, g, b);
        if (lum < 0.20 || lum > 0.84 || sat < 0.16) continue;
        const isCoolCloth = hue >= 92 && hue <= 326 && sat >= 0.20;
        const isCrimson = (hue >= 326 || hue <= 12) && sat >= 0.36 && r >= 82 && r - g >= 34 && g < r * 0.55 && b < r * 0.66;
        if (isCoolCloth || isCrimson) {
          const diff = ((harmony.targetHue - hue + 540) % 360) - 180;
          const nh = (hue + diff * harmony.hueBlend + 360) % 360;
          const [nr, ng, nb] = hslToRgb(nh, Math.max(0.16, Math.min(0.76, sat * harmony.satScale)), Math.max(0.18, Math.min(0.78, lum + harmony.lumBias)));
          data[i] = nr; data[i + 1] = ng; data[i + 2] = nb;
        }
      }
      ctx.putImageData(imgData, 0, 0);
    } catch { /* ignore tainted canvas */ }
  }
  if (tintedBodyCache.size > 160) tintedBodyCache.clear();
  tintedBodyCache.set(key, c);
  return c;
}

function applySunlitRimLight(canvas: HTMLCanvasElement, rarity: Rarity): void {
  const boost = rarity === 'SS' ? 0.24 : rarity === 'S' ? 0.18 : 0.11;
  try {
    const ctx = get2DContext(canvas, true), w = canvas.width, h = canvas.height, imgData = ctx.getImageData(0, 0, w, h), d = imgData.data;
    const rimR = rarity === 'S' ? 236 : 255, rimG = rarity === 'S' ? 210 : 242, rimB = rarity === 'S' ? 255 : 196;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const o = (y * w + x) * 4;
        if (d[o + 3] < 128 || 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2] < 48) continue;
        if (d[((y - 1) * w + (x + 1)) * 4 + 3] < 128 && d[(y * w + (x + 1)) * 4 + 3] < 128) {
          d[o] = Math.min(255, Math.round(d[o] + (rimR - d[o]) * boost));
          d[o + 1] = Math.min(255, Math.round(d[o + 1] + (rimG - d[o + 1]) * boost));
          d[o + 2] = Math.min(255, Math.round(d[o + 2] + (rimB - d[o + 2]) * boost));
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch { /* ignore */ }
}

const PIXEL_PALETTE: Record<string, string> = {
  o: '#231715', g: '#f5b82e', h: '#fff4b8', s: '#9a5b13', v: '#c084fc', l: '#f3e8ff', p: '#6b21a8',
  c: '#dc2626', r: '#fca5a5', m: '#7f1d1d', t: '#22d3ee', b: '#cbd5e1', d: '#64748b', e: '#34d399',
  f: '#065f46', w: '#fef3c7', n: '#1e293b', k: '#334155', u: '#92400e', y: '#d97706', a: '#fb7185',
};

function stampPixelSprite(ctx: CanvasRenderingContext2D, rows: readonly string[], ox: number, oy: number): void {
  const rx = Math.round(ox), ry = Math.round(oy);
  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      const color = PIXEL_PALETTE[line[c]];
      if (color) { ctx.fillStyle = color; ctx.fillRect(rx + c, ry + r, 1, 1); }
    }
  }
}

type HeadgearAnchor = 'crown' | 'forehead' | 'eyes' | 'collar' | 'halo';
const HEADGEAR_COMPACT: Record<Exclude<HeadgearId, 'none'>, [HeadgearAnchor, number, string]> = {
  golden_laurel: ['forehead', -1, '....oo.........oo..../..oohgo.......oghho../.ohggso.......osgggo./oohgso.........osghoo/.oogo..oo...oo..ogoo./..oo..ohgo.ogho..oo../.......ooooooo.......'],
  imperial_crown: ['crown', -5, '........oho......../..o....ohgho....o../.oho..oogcgoo..oho./.ogooooogggooooogo./.ogcggggghgggggcgo./..ohgggggggggggho../..osgggogggogggso../..ooooooooooooooo..'],
  mian_crown: ['crown', -4, '.ooooooooooooooooooooo./ohgggggggggggggggggggho/onnnnnnnnnnnnnnnnnnnnno/.oo.e.ooogggggooo.e.oo./..w...oohggggghoo...w../..e...ooossssssoo...e../..w.....ooooooo.....w..'],
  plumed_helm: ['crown', -6, '......ooooooo....../....oorrcccccoo..../...orccrccccccoo.../...occcmmccccmmo.../....ooogggggooo..../...oohggggggghoo.../..oogggggggggggoo../..oosssgggggsssoo../...ooooooooooooo...'],
  scholar_cap: ['crown', -4, '.......ooooooo......./......onknnnnko....../.....onnnngnnnno...../oooooonnnghgnooooooo./onknnnnnngggnnnnnnkno/oooooonnnnnnnnnooooo./......ooooooooo......'],
  feathered_hat: ['crown', -5, '.............ooo.../............owwwo../.....oooooooowwo.../...oomcccccmowoo.../..omcccrccccmoo..../.oomccccccccccoo.../oohgggggggggggghoo./.oooooooooooooooo..'],
  jeweled_tiara: ['crown', -3, '.......ooo......./.....oohlhoo...../...oohgvgghoo..../..ohggvplvgggo.../..osggggggggso.../...oooooooooo....'],
  jade_hairpin: ['crown', -2, '............oooo.../...........oeehho../....oooooooeefeeo../...ohggggggeeoo..../....oooooo.o.g...../.............e.....'],
  brass_goggles: ['forehead', 0, '..oooooo...oooooo../.ouhggguo.ouhggguo./ougtwwtguoougtwwtgu/ougyttgyuoougyttgyu/.ougggguo.ougggguo./..oooooo...oooooo..'],
  royal_halo: ['halo', 0, '........ooooooo......../.....ooohhhhhhhooo...../...oohgsoooooosghoo..../..ohgso.........osgho../.ohgo.............ogho./.ogo...............ogo.'],
  desert_keffiyeh: ['crown', -4, '....ooooooooooooo..../..oowwwwwwwwwwwwwoo../.oohggggggggggggghoo./.oonnnnnnnnnnnnnnnoo./.oohggggggggggggghoo./..oo.............oo..'],
  starlight_diadem: ['forehead', -2, '........o......../.......olo......./..oo..olvlo..oo../.obboobvvvboobbo./..oobbdpppdbboo../....ooooooooo....'],
  round_glasses: ['eyes', -2, '.ggggg...ggggg./g.....ggg.....g/g..h.......h..g/g.............g/.ggggg...ggggg.'],
  monocle: ['eyes', -2, '.........ggggg./........g.....g/........g..h..g/........g.....g/.........gggggg/..............g/.............g.'],
  tricorne_hat: ['crown', -4, '.......ooooooo......./.....oonknnnnkoo...../...oonnnngggnnnnoo.../.oonnnnnngcgnnnnnnoo./oohggggggggggggggghoo/onnnnnnnnnnnnnnnnnnno/.ooooooooooooooooooo.'],
  pharaoh_nemes: ['forehead', -4, '.......ooo......./......ohgho....../....ooogcgooo..../..oohgttggttghoo./.oogttggggggttgoo/..ooooooooooooo..'],
  sun_plume_crown: ['crown', -5, '..o....o.o....o../.oeo..oohho..oeo./.oeooohggghoooeo./..ooohggcgghooo../..oohggggggghoo../..oosgggsgggsso../...ooooooooooo...'],
  floral_wreath: ['forehead', -2, '...ooo.....ooo.../..oeeao...oaeeo../.oefaeeo.oeeafeo./.oeeoeeaoaeeoeeo./..oo..ooooo..oo..'],
  war_circlet: ['forehead', 0, '......ooooo....../..oooobhgbboooo../.obddbggcggbddbo./..oooobddbbbooo../......ooooo......'],
  turban_jewel: ['crown', -5, '......ooooooo....../....oowwwhwwwoo..../...owwwwohoowwwo.../..owwwwohchhowwwo../..owggwogggowggwo../..oowwwwwwwwwwwwo../...ooooooooooooo...'],
  shoulder_clasp: ['collar', 2, '..ooo...ooo../.ohgho.ohgho./.ogcgooogcgo./..ooohghooo../.....ooo.....'],
  samurai_kabuto: ['crown', -6, '.oo...........oo./ohgo.........ogho/.oggo..ooo..oggo./..oggoohghooggo../...ooomcccmmoo.../..oomcccccccmmo../..omccgggggccmo../..oonnnnnnnnnoo../...ooooooooooo...'],
  ottoman_plume: ['crown', -6, '.......ooo......./......owhwo....../......owwwo....../....oooghgooo..../..ooeeefgfeeeoo../.oeehgggcgggheeo./.oeeefgggggfeeeo./..oohggggggghoo../...ooooooooooo...'],
  baroque_ribbon: ['crown', -4, '..oooo.....oooo../.orccro.o.orccro./.occccohgocccco../..omccogcgccmo.../...ooohghooo...../.....o...o.......'],
  mayan_jade_headdress: ['crown', -6, '.o..o...o...o..o./oeooeo.oho.oeooeo/.oeefoohghoofeeo./..ooeehggghheeoo./..oohggeeegghoo../..oosgggegggsso../...ooooooooooo...'],
  viking_winged_circlet: ['forehead', -3, '.oo...........oo./obbo.........obbo/obdbo..ooo..obdbo/.obbboohghoobbbo./..ooddgggggddoo../....ooooooooo....'],
  gilded_spectacles: ['eyes', -2, '.ohgho...ohgho./ogthtgohgothtgo/ogtttgg.ggtttgo/.ogggo...ogggo./..ooo.....ooo..'],
  imperial_medallion: ['collar', 2, '..ooo.....ooo../.ohgso...osgho./..oohgo.oghoo../....ohgcgho..../....ogcrcgo..../.....ohgho...../......ooo......'],
};

function drawModularHeadgear(ctx: CanvasRenderingContext2D, headgear: HeadgearId, faceOx: number, faceOy: number, face: ModularFaceMeta, collarX: number, collarY: number): void {
  if (headgear === 'none') return;
  const def = HEADGEAR_COMPACT[headgear];
  if (!def) return;
  const [anchor, dy, raw] = def, rows = raw.split('/'), sw = rows[0]?.length ?? 0;
  let ox = Math.round(faceOx + face.centerX - sw / 2);
  let oy = faceOy + face.topY + dy;
  if (anchor === 'forehead') oy = faceOy + face.topY + Math.round((face.eyeY - face.topY) * 0.42) + dy;
  else if (anchor === 'eyes') oy = faceOy + face.eyeY + dy;
  else if (anchor === 'collar') { ox = Math.round(collarX - sw / 2); oy = Math.round(collarY + dy); }
  else if (anchor === 'halo') oy = Math.max(1, faceOy + face.topY - 7);
  stampPixelSprite(ctx, rows, ox, oy);
}

interface CompositedHeroSprite { canvas: HTMLCanvasElement; headCenterX: number; headTopY: number; collarY: number; }

export function buildModularHeroSprite(card: PersonCard, images: Record<string, HTMLImageElement> | null | undefined): CompositedHeroSprite | null {
  const facesAtlas = lookupFacesAtlas(images), bodiesAtlas = lookupBodiesAtlas(images);
  if (!facesAtlas || !bodiesAtlas) return null;
  const doll = resolvePaperDoll(card), face = MODULAR_FACES[doll.faceIdx] ?? MODULAR_FACES[0], body = MODULAR_BODIES[doll.bodyIdx] ?? MODULAR_BODIES[0];
  const W = 128, H = 144, out = create2DCanvas(W, H, true), ctx = get2DContext(out, true);
  ctx.imageSmoothingEnabled = false;

  const bodyOx = Math.round(W / 2 - body.collarX), bodyOy = 30;
  const collarX = bodyOx + body.collarX, collarY = bodyOy + body.collarY;
  const faceOx = Math.round(collarX - face.centerX), faceOy = Math.round(collarY - face.chinY + 2);

  if (doll.headgear === 'royal_halo') drawModularHeadgear(ctx, 'royal_halo', faceOx, faceOy, face, collarX, collarY);
  ctx.drawImage(buildTintedBodyCell(bodiesAtlas, body, doll.harmonyIdx), bodyOx, bodyOy);
  ctx.drawImage(facesAtlas, face.sx, face.sy, FACES_ATLAS_CELL, FACES_ATLAS_CELL, faceOx, faceOy, FACES_ATLAS_CELL, FACES_ATLAS_CELL);
  if (doll.headgear !== 'royal_halo') drawModularHeadgear(ctx, doll.headgear, faceOx, faceOy, face, collarX, collarY);
  applySunlitRimLight(out, card.rarity);
  return { canvas: out, headCenterX: collarX, headTopY: Math.max(0, faceOy + face.topY), collarY };
}

const BAYER4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

function fillDitheredVerticalBand(ctx: CanvasRenderingContext2D, w: number, y0: number, y1: number, stops: readonly [number, number, number][]): void {
  const span = Math.max(1, y1 - y0), segs = stops.length - 1;
  for (let y = y0; y < y1; y++) {
    const t = ((y - y0) / span) * segs, idx = Math.min(segs - 1, Math.floor(t)), frac = t - idx;
    const c0 = stops[idx], c1 = stops[idx + 1];
    const hex0 = `rgb(${c0[0]},${c0[1]},${c0[2]})`, hex1 = `rgb(${c1[0]},${c1[1]},${c1[2]})`;
    if (frac <= 0.04) { ctx.fillStyle = hex0; ctx.fillRect(0, y, w, 1); continue; }
    if (frac >= 0.96) { ctx.fillStyle = hex1; ctx.fillRect(0, y, w, 1); continue; }
    const rowB = BAYER4[y & 3], thresh = Math.floor(frac * 16);
    for (let x = 0; x < w; x++) { ctx.fillStyle = rowB[x & 3] < thresh ? hex1 : hex0; ctx.fillRect(x, y, 1, 1); }
  }
}

function drawPixelSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, core: string, arm: string, big: boolean): void {
  ctx.fillStyle = arm;
  ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3);
  if (big) { ctx.fillRect(x - 2, y, 1, 1); ctx.fillRect(x + 2, y, 1, 1); ctx.fillRect(x, y - 2, 1, 1); ctx.fillRect(x, y + 2, 1, 1); }
  ctx.fillStyle = core; ctx.fillRect(x, y, 1, 1);
}

function drawOctopathPixelBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, rarity: Rarity, seed: number, fullBody: boolean): void {
  if (rarity === 'C') {
    fillDitheredVerticalBand(ctx, w, 0, h, [[212, 186, 146], [235, 214, 176], [246, 232, 200], [204, 182, 144]]);
    const hillY = fullBody ? h - 42 : h - 22, wallY = fullBody ? h - 28 : h - 14;
    ctx.fillStyle = '#9ca87a';
    for (let x = 0; x < w; x++) { const wy = hillY + Math.round(Math.sin((x + (seed % 23)) * 0.08) * 3 + Math.cos(x * 0.04) * 2); ctx.fillRect(x, wy, 1, h - wy); }
    ctx.fillStyle = '#8d7458'; ctx.fillRect(0, wallY, w, h - wallY);
    ctx.fillStyle = '#d9c5a0'; ctx.fillRect(0, wallY, w, 2);
    ctx.fillStyle = '#6b5540'; ctx.fillRect(0, wallY + 2, w, 1);
    ctx.fillStyle = '#745e47';
    for (let by = wallY + 4; by < h; by += 6) { ctx.fillRect(0, by, w, 1); for (let bx = ((by / 6) & 1) * 6; bx < w; bx += 12) ctx.fillRect(bx, by - 4, 1, 5); }
    ctx.fillStyle = '#fffbeb';
    for (let i = 0; i < 6; i++) ctx.fillRect(w - 6 - ((seed + i * 17) % Math.floor(w * 0.65)), 5 + ((seed + i * 11) % Math.floor(h * 0.45)), 1, 1);
  } else if (rarity === 'B') {
    fillDitheredVerticalBand(ctx, w, 0, h, [[56, 118, 178], [96, 166, 218], [158, 212, 238], [94, 152, 194]]);
    const seaY = fullBody ? h - 38 : h - 20, colW = fullBody ? 10 : 7;
    ctx.fillStyle = '#3b82b6'; ctx.fillRect(0, seaY, w, h - seaY);
    ctx.fillStyle = '#bae6fd';
    for (let i = 0; i < 12; i++) { const ry = seaY + 2 + (i % 5) * 3; if (ry < h) ctx.fillRect((seed * 3 + i * 19) % (w - 6), ry, 3 + (i % 3), 1); }
    for (const cx of [0, w - colW]) {
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(cx, 0, colW, h);
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(cx + (cx === 0 ? colW - 2 : 1), 0, 1, h);
      ctx.fillStyle = '#64748b'; ctx.fillRect(cx + (cx === 0 ? colW - 1 : 0), 0, 1, h);
      ctx.fillStyle = '#94a3b8'; ctx.fillRect(cx, 12, colW, 2); ctx.fillRect(cx, h - 18, colW, 2);
    }
    if (fullBody) { ctx.fillStyle = '#94a3b8'; ctx.fillRect(0, h - 16, w, 16); ctx.fillStyle = '#e2e8f0'; ctx.fillRect(0, h - 16, w, 2); }
  } else if (rarity === 'A') {
    fillDitheredVerticalBand(ctx, w, 0, h, [[11, 38, 52], [18, 62, 78], [25, 86, 102], [14, 44, 56]]);
    const books = ['#b45309', '#991b1b', '#0f766e', '#d97706', '#e2e8f0', '#6d28d9'];
    for (let sy = 10; sy < h - 16; sy += 14) {
      ctx.fillStyle = '#1b1412'; ctx.fillRect(4, sy + 7, w - 8, 2);
      ctx.fillStyle = '#4a3525'; ctx.fillRect(4, sy + 6, w - 8, 1);
      for (let bx = 6; bx < w - 8; bx += 3) {
        if ((bx + sy + seed) % 7 === 0) continue;
        const bh = 4 + ((bx * 3 + sy) % 3);
        ctx.fillStyle = books[(bx + sy + seed) % books.length]; ctx.fillRect(bx, sy + 6 - bh, 2, bh);
        if ((bx + sy) % 4 === 0) { ctx.fillStyle = '#fde68a'; ctx.fillRect(bx, sy + 7 - bh, 2, 1); }
      }
    }
    for (let y = 0; y < Math.min(46, h); y++) {
      for (let x = Math.max(0, w - 46); x < w; x++) {
        const dist = Math.hypot(x - (w - 8), y - 8);
        if (dist < 32 && BAYER4[y & 3][x & 3] < Math.floor((1 - dist / 32) * 0.55 * 16)) {
          ctx.fillStyle = dist < 12 ? '#fde68a' : '#2dd4bf'; ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    if (fullBody) { ctx.fillStyle = '#172a34'; ctx.fillRect(0, h - 16, w, 16); ctx.fillStyle = '#22d3ee'; ctx.fillRect(0, h - 16, w, 1); }
  } else if (rarity === 'S') {
    fillDitheredVerticalBand(ctx, w, 0, h, [[26, 12, 54], [48, 22, 92], [76, 36, 134], [34, 16, 68]]);
    const cx = Math.floor(w / 2), glassBot = fullBody ? h - 22 : h - 6;
    for (let y = 4; y < glassBot; y++) {
      for (let x = 8; x < w - 8; x++) {
        const dx = Math.abs(x - cx);
        if (y < 4 + (dx * dx / (w * 0.42)) * 0.35) continue;
        if ((x + y) % 10 === 0 || (x - y + 256) % 10 === 0) { ctx.fillStyle = '#1e1036'; ctx.fillRect(x, y, 1, 1); }
        else if ((x + y) % 20 < 10 && ((x + y) & 1) === 0 && BAYER4[y & 3][x & 3] < 4) { ctx.fillStyle = '#a855f7'; ctx.fillRect(x, y, 1, 1); }
      }
    }
    for (let i = 0; i < 8; i++) drawPixelSparkle(ctx, 8 + ((seed * 5 + i * 23) % (w - 16)), 6 + ((seed * 3 + i * 13) % Math.floor(h * 0.58)), '#faf5ff', '#c084fc', i % 3 === 0);
    if (fullBody) {
      ctx.fillStyle = '#241042'; ctx.fillRect(0, h - 18, w, 18);
      ctx.fillStyle = '#a855f7'; ctx.fillRect(0, h - 18, w, 1);
      ctx.fillStyle = '#e9d5ff'; ctx.fillRect(8, h - 16, w - 16, 1);
    }
  } else {
    fillDitheredVerticalBand(ctx, w, 0, h, [[22, 16, 12], [46, 30, 16], [78, 50, 20], [30, 20, 14]]);
    const colW = fullBody ? 12 : 8;
    for (const cx of [0, w - colW]) {
      ctx.fillStyle = '#3b2818'; ctx.fillRect(cx, 0, colW, h);
      ctx.fillStyle = '#855826'; ctx.fillRect(cx + 2, 0, 2, h);
      ctx.fillStyle = '#d99a2e'; ctx.fillRect(cx + (cx === 0 ? colW - 2 : 1), 0, 1, h);
      ctx.fillStyle = '#1c120b'; ctx.fillRect(cx + (cx === 0 ? colW - 1 : 0), 0, 1, h);
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(cx, 8, colW, 2);
      ctx.fillStyle = '#fef08a'; ctx.fillRect(cx, 8, colW, 1);
    }
    for (let y = 0; y < h; y++) {
      for (let x = colW; x < w - colW; x++) {
        const diag = x + y * 0.72, best = Math.min(Math.abs(diag - w * 0.86), Math.abs(diag - w * 1.18), Math.abs(diag - w * 0.56));
        if (best < 10 && BAYER4[y & 3][x & 3] < Math.floor((1 - best / 10) * (1 - y / (h * 1.25)) * 0.65 * 16)) {
          ctx.fillStyle = best < 3.5 ? '#fef3c7' : '#f59e0b'; ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    const haloCx = Math.floor(w / 2), haloCy = fullBody ? 38 : 30, haloR = fullBody ? 24 : 21;
    for (let y = haloCy - haloR; y <= haloCy + haloR; y++) {
      for (let x = haloCx - haloR; x <= haloCx + haloR; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const d = Math.hypot(x - haloCx, y - haloCy);
        if (d >= haloR - 1.5 && d <= haloR + 0.6 && ((x + y) & 1) === 0) { ctx.fillStyle = '#fbbf24'; ctx.fillRect(x, y, 1, 1); }
      }
    }
    for (let i = 0; i < 11; i++) drawPixelSparkle(ctx, colW + 2 + ((seed * 7 + i * 29) % (w - colW * 2 - 4)), 5 + ((seed * 5 + i * 17) % Math.floor(h * 0.72)), '#fffbeb', '#f59e0b', i % 3 === 0);
    if (fullBody) {
      ctx.fillStyle = '#241812'; ctx.fillRect(0, h - 18, w, 18);
      ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, h - 18, w, 2);
      ctx.fillStyle = '#fef08a'; ctx.fillRect(0, h - 18, w, 1);
    }
  }
}

const SS_CROWN_CREST = '......oho....../..o..ohgho..o../.oho.ogcgo.oho./.ogooogggooogo./..ohgggggggho../..osgggggggso../...ooooooooo...'.split('/');
const S_STAR_CREST = '.....o...../....olo..../..o.ovvo.o./.olovlvvolo/..o.ovpo.o./....opo..../.....o.....'.split('/');
const RELIC_BADGES: Record<PixelArchetypeKey, readonly string[]> = {
  emperor: ['...ooo...', '..ohgho..', '.ogocogo.', '.oggggso.', '..ogsso..', '...ogo...', '...ogo...', '..ohgho..', '...ooo...'],
  general: ['......oo.', '.....obbo', '....obdbo', '...obdbo.', '.ooobdo..', '.ohgho...', '..ogo....', '.ogso....', '.ooo.....'],
  scholar: ['..ooooo..', '.owwwwwo.', '.owtwwwo.', '.owwwtwo.', '.owttwwo.', '.owwwwwo.', '..ogggo..', '...oso...', '.........'],
  merchant: ['..ooooo..', '.ohgggho.', '.oghhhgo.', '.oghggho.', '.oggggso.', '.ogsssso.', '..ooooo..', '.........', '.........'],
  artisan: ['...ooo...', '..ogggo..', '.ogohogo.', '.ogooo.o.', '..oggso..', '...oso...', '...oso...', '..osss...', '..oooo...'],
  oracle: ['...ooo...', '..ogggo..', '.oghlhgo.', '.oglhlgo.', '.oghlhgo.', '..ogggo..', '...oso...', '..ooooo..', '.........'],
  warden: ['....ooo..', '...oeeeo.', '..oeegeo.', '.oeeggeo.', '.oeegeo..', '..oeeo...', '...oo....', '.........', '.........'],
  pioneer: ['....oo...', '...ohgo..', '..ohghgo.', '..oghgso.', '..ohghgo.', '...ogso..', '...ogo...', '...oso...', '...ooo...'],
};

function drawPixelFallbackHero(ctx: CanvasRenderingContext2D, w: number, h: number, harmony: OctopathHarmony, fullBody: boolean): void {
  const cx = Math.floor(w / 2), [ar, ag, ab] = harmony.accentRgb, topY = fullBody ? 24 : 16, bodyY = topY + 23, bodyH = fullBody ? h - bodyY - 16 : h - bodyY;
  ctx.fillStyle = '#231715'; ctx.fillRect(cx - 11, topY - 1, 22, 24);
  ctx.fillStyle = '#5c4033'; ctx.fillRect(cx - 10, topY, 20, 8);
  ctx.fillStyle = '#e6b88a'; ctx.fillRect(cx - 9, topY + 7, 18, 15);
  ctx.fillStyle = '#c48d60'; ctx.fillRect(cx - 9, topY + 18, 18, 4);
  ctx.fillStyle = '#231715'; ctx.fillRect(cx - 5, topY + 12, 2, 3); ctx.fillRect(cx + 3, topY + 12, 2, 3);
  ctx.fillStyle = '#fffbeb'; ctx.fillRect(cx - 5, topY + 12, 1, 1); ctx.fillRect(cx + 3, topY + 12, 1, 1);
  ctx.fillStyle = '#231715'; ctx.fillRect(cx - 21, bodyY, 42, bodyH);
  ctx.fillStyle = `rgb(${Math.round(ar * 0.62)},${Math.round(ag * 0.62)},${Math.round(ab * 0.62)})`; ctx.fillRect(cx - 20, bodyY + 1, 40, bodyH - 2);
  ctx.fillStyle = `rgb(${Math.min(255, Math.round(ar * 0.92))},${Math.min(255, Math.round(ag * 0.92))},${Math.min(255, Math.round(ab * 0.92))})`; ctx.fillRect(cx + 2, bodyY + 1, 16, Math.min(22, bodyH - 4));
  ctx.fillStyle = '#f5b82e'; ctx.fillRect(cx - 10, bodyY + 1, 20, 3);
}

const PORTRAIT_CACHE_MAX = 160;
const portraitCache = new Map<string, HTMLCanvasElement>();

function cacheGet(key: string): HTMLCanvasElement | undefined {
  const hit = portraitCache.get(key);
  if (hit) { portraitCache.delete(key); portraitCache.set(key, hit); }
  return hit;
}

function cacheSet(key: string, canvas: HTMLCanvasElement): void {
  if (portraitCache.has(key)) portraitCache.delete(key);
  portraitCache.set(key, canvas);
  while (portraitCache.size > PORTRAIT_CACHE_MAX) {
    const oldest = portraitCache.keys().next().value;
    if (oldest !== undefined) portraitCache.delete(oldest); else break;
  }
}

export function clearPixelPortraitCache(): void {
  portraitCache.clear();
  tintedBodyCache.clear();
}

function stampCrestAndBadge(bctx: CanvasRenderingContext2D, w: number, h: number, rarity: Rarity, archetype: PixelArchetypeKey, fullBody: boolean): void {
  if (rarity === 'SS') stampPixelSprite(bctx, SS_CROWN_CREST, Math.floor((w - 15) / 2), fullBody ? 2 : 1);
  else if (rarity === 'S') stampPixelSprite(bctx, S_STAR_CREST, Math.floor((w - 11) / 2), fullBody ? 2 : 1);
  const badge = RELIC_BADGES[archetype];
  if (!badge) return;
  const sz = fullBody ? 12 : 11, pad = fullBody ? 15 : 13;
  bctx.fillStyle = fullBody ? 'rgba(20, 14, 12, 0.78)' : 'rgba(20, 14, 12, 0.76)';
  bctx.fillRect(w - pad, h - pad, sz, sz);
  bctx.fillStyle = rarity === 'SS' ? '#f5b82e' : rarity === 'S' ? '#c084fc' : '#94a3b8';
  bctx.fillRect(w - pad, h - pad, sz, 1);
  bctx.fillRect(w - pad, h - pad + sz - 1, sz, 1);
  bctx.fillRect(w - pad, h - pad, 1, sz);
  bctx.fillRect(w - pad + sz - 1, h - pad, 1, sz);
  stampPixelSprite(bctx, badge, w - pad + (fullBody ? 2 : 1), h - pad + (fullBody ? 2 : 1));
}

function renderPortraitCommon(card: PersonCard, images: Record<string, HTMLImageElement> | null | undefined, outW: number, outH: number, fullBody: boolean): HTMLCanvasElement {
  const archetype = resolveHeroArchetype(card), doll = resolvePaperDoll(card);
  const hasModular = Boolean(lookupFacesAtlas(images) && lookupBodiesAtlas(images));
  const cacheKey = `${fullBody ? 'v6fb' : 'v6hs'}|${card.uid}|${card.templateId || ''}|${card.rarity}|${doll.faceIdx}|${doll.bodyIdx}|${doll.headgear}|${doll.harmonyIdx}|${hasModular ? 1 : 0}|${outW}x${outH}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const bw = fullBody ? 128 : 96, bh = fullBody ? 160 : 96;
  const buf = create2DCanvas(bw, bh), bctx = get2DContext(buf);
  bctx.imageSmoothingEnabled = false;
  drawOctopathPixelBackdrop(bctx, bw, bh, card.rarity, getHeroSeed(card), fullBody);

  if (fullBody) {
    for (let sy = 144; sy <= 152; sy++) {
      for (let sx = 34; sx <= 94; sx++) {
        const d = ((sx - 64) / 30) ** 2 + ((sy - 148) / 4) ** 2;
        if (d <= 1 && (d < 0.55 || ((sx + sy) & 1) === 0)) { bctx.fillStyle = 'rgba(18, 12, 10, 0.55)'; bctx.fillRect(sx, sy, 1, 1); }
      }
    }
  }

  const hero = buildModularHeroSprite(card, images);
  if (hero) {
    bctx.imageSmoothingEnabled = false;
    if (fullBody) {
      bctx.drawImage(hero.canvas, Math.floor((bw - hero.canvas.width) / 2), bh - hero.canvas.height - 8);
    } else {
      const crop = 92;
      const sx = Math.max(0, Math.min(hero.canvas.width - crop, Math.round(hero.headCenterX - crop / 2)));
      const sy = Math.max(0, Math.min(hero.canvas.height - crop, Math.round(hero.headTopY - 12)));
      bctx.drawImage(hero.canvas, sx, sy, crop, crop, 2, 4, crop, crop);
    }
  } else {
    drawPixelFallbackHero(bctx, bw, bh, OCTOPATH_HARMONIES[doll.harmonyIdx % OCTOPATH_HARMONIES.length], fullBody);
  }

  stampCrestAndBadge(bctx, bw, bh, card.rarity, archetype, fullBody);
  const out = create2DCanvas(outW, outH), octx = get2DContext(out);
  octx.imageSmoothingEnabled = false;
  octx.drawImage(buf, 0, 0, bw, bh, 0, 0, outW, outH);
  cacheSet(cacheKey, out);
  return out;
}

export const renderPixelHeadshotCanvas = (card: PersonCard, images: Record<string, HTMLImageElement> | null | undefined, size = 192): HTMLCanvasElement =>
  renderPortraitCommon(card, images, Math.max(48, Math.round(size)), Math.max(48, Math.round(size)), false);

export const renderPixelFullBodyCanvas = (card: PersonCard, images: Record<string, HTMLImageElement> | null | undefined, w = 224, h = 280): HTMLCanvasElement =>
  renderPortraitCommon(card, images, Math.max(64, Math.round(w)), Math.max(80, Math.round(h)), true);
