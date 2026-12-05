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

/**
 * Chronicle Polis V7 — Octopath Traveler HD-2D Modular 36-Face × 36-Outfit × 28-Accessory Paper-Doll Engine
 *
 * True integer-grid pixel art (`imageSmoothingEnabled = false` throughout):
 *  1. 36 distinct HD-2D faces (`faces_atlas.png`, 4×9 × 64×64) + 36 distinct headless outfits (`bodies_atlas.png`, 4×9 × 112×112)
 *     composited strictly at `(body.collarX, body.collarY)` <-> `(face.centerX, face.chinY)` -> 1,296 base pairs!
 *  2. 28 crisp integer-pixel modular headgear, eyewear & ornament overlays anchored to head crown/eye-line/collar -> 36,000+ looks!
 *  3. Global Bijective Appearance Registry guaranteeing ALL 500 historical figures have 500/500 ZERO-collision `(faceIdx, bodyIdx)` pairs!
 *  4. Global Roster Uniqueness for procedural C/B/A citizens + `assignPackVisualVariety(cards)` guaranteeing
 *     5/5 unique faces, 5/5 unique outfits, AND 5/5 unique headgears in every pack pull!
 *  5. Bayer 4×4 dithered Octopath architectural backdrops per rarity (C/B/A/S/SS) + LRU nearest-neighbor cache.
 */

export type PixelArchetypeKey = ModularRoleKey;

export const PIXEL_ARCHETYPE_KEYS: readonly PixelArchetypeKey[] = [
  'emperor',
  'general',
  'scholar',
  'merchant',
  'artisan',
  'oracle',
  'warden',
  'pioneer',
] as const;

export const PIXEL_ASSET_PATHS = {
  pixel_faces_atlas: 'art/pixel/faces_atlas.png',
  pixel_bodies_atlas: 'art/pixel/bodies_atlas.png',
  pixel_capital_hd2d: 'art/pixel/capital_lv6.png',
} as const;

// ============================================================================
// 1. Deterministic Hero & Vocation -> 8 Role Archetypes Mapper
// ============================================================================

const HERO_ARCHETYPE_OVERRIDES: Record<string, PixelArchetypeKey> = {
  // Emperors, Monarchs & Statesmen
  caesar: 'emperor', augustus: 'emperor', pericles: 'emperor', marcus_aurelius: 'emperor',
  cicero: 'emperor', trajan: 'emperor', hadrian: 'emperor', constantine: 'emperor',
  justinian: 'emperor', theodora: 'emperor', cleopatra: 'emperor', cyrus: 'emperor',
  ramesses2: 'emperor', hammurabi: 'emperor', hatshepsut: 'emperor', darius1: 'emperor',
  sargon: 'emperor', nebuchadnezzar2: 'emperor', zenobia: 'emperor', harun: 'emperor',
  suleiman: 'emperor', xerxes: 'emperor', ashoka: 'emperor', mansamusa: 'emperor',
  pachacuti: 'emperor', akbar: 'emperor', shahjahan: 'emperor', qinshihuang: 'emperor',
  wudi: 'emperor', taizong: 'emperor', wuzetian: 'emperor', kangxi: 'emperor',
  sejong: 'emperor', charlemagne: 'emperor', elizabeth1: 'emperor', catherine2: 'emperor',
  peter1: 'emperor', frederick2: 'emperor', lincoln: 'emperor', washington: 'emperor',
  churchill: 'emperor', roosevelt: 'emperor', mandela: 'emperor', gandhi: 'emperor',
  bolivar: 'emperor', meiji: 'emperor', victoria: 'emperor', louis14: 'emperor',
  solon: 'emperor', shangyang: 'emperor', wanganshi: 'emperor',

  // Generals, Strategists & Commanders
  leonidas: 'general', alexander: 'general', scipio: 'general', hannibal: 'general',
  spartacus: 'general', boudica: 'general', saladin: 'general', mehmed2: 'general',
  chandragupta: 'general', chanakya: 'general', sunzi: 'general', hanxin: 'general',
  zhugeliang: 'general', yuefei: 'general', caocao: 'general', guanyu: 'general',
  huoqubing: 'general', weiqing: 'general', qijiguang: 'general', genghis: 'general',
  kublai: 'general', nobunaga: 'general', tokugawa: 'general', yisunsin: 'general',
  napoleon: 'general', joan: 'general', richard1: 'general', belisarius: 'general',
  musashi: 'general', shaka: 'general', nelson: 'general', zhukov: 'general',
  patton: 'general', takeda: 'general', elcid: 'general', subutai: 'general',

  // Frontier Scouts, Rangers & Trailblazers
  mulan: 'warden', huamulan: 'warden', sacagawea: 'warden', tubman: 'warden',
  amundsen: 'warden', shackleton: 'warden', leif: 'warden', tecumseh: 'warden',
  geronimo: 'warden', zhangqian: 'warden', banchao: 'warden', xuanzang: 'warden',
  robinhood: 'warden', boone: 'warden', earhart: 'warden', gagarin: 'warden',
  armstrong: 'warden',

  // Philosophers, Scientists & Scholars
  aristotle: 'scholar', socrates: 'scholar', plato: 'scholar', herodotus: 'scholar',
  thucydides: 'scholar', euclid: 'scholar', pythagoras: 'scholar', plutarch: 'scholar',
  ptolemy: 'scholar', eratosthenes: 'scholar', epictetus: 'scholar', seneca: 'scholar',
  hypatia: 'scholar', alkhwarizmi: 'scholar', ibnkhaldun: 'scholar', alidrisi: 'scholar',
  averroes: 'scholar', maimonides: 'scholar', ramanujan: 'scholar', aryabhata: 'scholar',
  brahmagupta: 'scholar', confucius: 'scholar', mencius: 'scholar', simaqian: 'scholar',
  zuchongzhi: 'scholar', shenkuo: 'scholar', guoshoujing: 'scholar', newton: 'scholar',
  einstein: 'scholar', curie: 'scholar', galileo: 'scholar', darwin: 'scholar',
  turing: 'scholar', gauss: 'scholar', euler: 'scholar', faraday: 'scholar',
  maxwell: 'scholar', mendel: 'scholar', copernicus: 'scholar', kepler: 'scholar',
  descartes: 'scholar', kant: 'scholar', locke: 'scholar', voltaire: 'scholar',
  lovelace: 'scholar', hopper: 'scholar', noether: 'scholar', feynman: 'scholar',
  hawking: 'scholar', bohr: 'scholar', heisenberg: 'scholar', planck: 'scholar',
  lavoisier: 'scholar', mendeleev: 'scholar', franklin: 'scholar', adamsmith: 'scholar',
  keynes: 'scholar', spinoza: 'scholar', leibniz: 'scholar', pascal: 'scholar',
  bacon: 'scholar', rousseau: 'scholar', montesquieu: 'scholar', qianxuesen: 'scholar',

  // Silk Road Navigators & Merchants
  ibnbattuta: 'merchant', khadija: 'merchant', zhenghe: 'merchant', marcopolo: 'merchant',
  magellan: 'merchant', columbus: 'merchant', vascodagama: 'merchant', cook: 'merchant',
  medici: 'merchant', fugger: 'merchant', fanli: 'merchant', shenwansan: 'merchant',
  rockefeller: 'merchant', carnegie: 'merchant', henry_navigator: 'merchant', drake: 'merchant',

  // Master Architects, Inventors & Artists
  archimedes: 'artisan', imhotep: 'artisan', sinan: 'artisan', aljazari: 'artisan',
  davinci: 'artisan', michelangelo: 'artisan', raphael: 'artisan', donatello: 'artisan',
  brunelleschi: 'artisan', gaudi: 'artisan', rembrandt: 'artisan', vangogh: 'artisan',
  picasso: 'artisan', monet: 'artisan', vermeer: 'artisan', hokusai: 'artisan',
  tesla: 'artisan', edison: 'artisan', watt: 'artisan', gutenberg: 'artisan',
  cailun: 'artisan', bisheng: 'artisan', luban: 'artisan', zhangheng: 'artisan',
  songyingxing: 'artisan', wright: 'artisan', benz: 'artisan', ford: 'artisan',
  nobel: 'artisan', stradivari: 'artisan', bernerslee: 'artisan', bell: 'artisan',
  marconi: 'artisan', eiffel: 'artisan',

  // Poets, Mystics, Musicians & Healers
  hippocrates: 'oracle', galen: 'oracle', ibnsina: 'oracle', alrazi: 'oracle',
  sushruta: 'oracle', homer: 'oracle', sappho: 'oracle', virgil: 'oracle',
  ovid: 'oracle', omarkhayyam: 'oracle', rumi: 'oracle', hafez: 'oracle',
  kalidasa: 'oracle', bianque: 'oracle', huatuo: 'oracle', lishizhen: 'oracle',
  zhangzhongjing: 'oracle', tuyouyou: 'oracle', nightingale: 'oracle', fleming: 'oracle',
  jenner: 'oracle', pasteur: 'oracle', libai: 'oracle', dufu: 'oracle',
  sushi: 'oracle', liqingzhao: 'oracle', quyuan: 'oracle', laozi: 'oracle',
  zhuangzi: 'oracle', buddha: 'oracle', shakespeare: 'oracle', dante: 'oracle',
  goethe: 'oracle', cervantes: 'oracle', austen: 'oracle', tolstoy: 'oracle',
  dostoevsky: 'oracle', hugo: 'oracle', dickens: 'oracle', basho: 'oracle',
  murasaki: 'oracle', mozart: 'oracle', beethoven: 'oracle', bach: 'oracle',
  chopin: 'oracle', vivaldi: 'oracle', tchaikovsky: 'oracle', wagner: 'oracle',
  debussy: 'oracle', caoxueqin: 'oracle',

  // Civic Folk Pioneers & Agrarian Heroes
  shennong: 'pioneer', yu: 'pioneer', dayu: 'pioneer', libing: 'pioneer',
  jiasixie: 'pioneer', xuguangqi: 'pioneer', huangdaopo: 'pioneer', yuanlongping: 'pioneer',
  carver: 'pioneer', borlaug: 'pioneer',
};

export function resolveHeroArchetype(card: PersonCard): PixelArchetypeKey {
  const id = (card.templateId || card.avatar?.heroIconId || '').toLowerCase();
  if (id && HERO_ARCHETYPE_OVERRIDES[id]) {
    return HERO_ARCHETYPE_OVERRIDES[id];
  }

  const titleEn = (card.title?.en || '').toLowerCase();
  const titleZh = card.title?.zh || '';
  const occ = card.avatar?.occupation || 'farmer';

  if (
    /outrider|scout|marksman|archer|crossbow|beacon runner|falconer|ranger|shepherd|lighthouse|pearl diver|explorer|tracker|frontier|pathfinder/.test(titleEn) ||
    /斥候|弩手|烽火|游骑|牧羊|守灯|采珠|探险|边疆/.test(titleZh)
  ) {
    return 'warden';
  }
  if (
    /healer|physician|surgeon|doctor|apothecary|midwife|herb|tonic|acupuncture|bone setter|poet|bard|muse|lyric|music|novelist|playwright|composer|mystic|oracle|sage|prophet|monk|alchem/.test(titleEn) ||
    /医|药|诗|词|乐|琴|歌|剧|僧|道|先知|神谕|丹青/.test(titleZh)
  ) {
    return 'oracle';
  }
  if (
    /general|commander|conqueror|strategist|warrior|samurai|knight|gladiator|marshal|admiral|sentinel|sapper|standard bearer|marine|hoplite|warlord/.test(titleEn) ||
    /将|帅|统领|战神|骑士|武士|兵|守卫|工兵|掌旗|水师/.test(titleZh)
  ) {
    return 'general';
  }
  if (
    /emperor|empress|king|queen|pharaoh|sultan|caliph|statesman|archon|consul|dictator|sovereign|regent|legislator|princeps|chancellor|orator/.test(titleEn) ||
    /帝|王|皇|法老|苏丹|哈里发|执政|宰相|大帝|女王/.test(titleZh)
  ) {
    return 'emperor';
  }
  if (
    /architect|inventor|engineer|smith|mason|sculptor|painter|artist|artisan|founder|clock|wright|printer|potter|glassblower|jeweler|shipwright|sail weaver|automata|builder|mechanic|catapult/.test(titleEn) ||
    /匠|建筑|发明|工程|石雕|画师|雕塑|造船|织帆|印书|铸|锻|窑|锁|钟表/.test(titleZh)
  ) {
    return 'artisan';
  }
  if (
    /merchant|trader|broker|navigator|voyager|traveler|caravan|captain|pilot|banker|magnate|auctioneer|dealer|assayer|factor|host|expedition/.test(titleEn) ||
    /商|行商|掌柜|船长|领航|引水|航海|银行|驿馆|帮首|旅行/.test(titleZh)
  ) {
    return 'merchant';
  }
  if (
    /philosopher|scientist|mathematician|astronomer|physicist|chemist|biologist|historian|scribe|archivist|chronicler|tutor|scholar|polymath|cartographer|translator|almanac/.test(titleEn) ||
    /哲|科学|数学|天文|物理|化学|史|书吏|学|夫子|通事|观象|舆图|律法/.test(titleZh)
  ) {
    return 'scholar';
  }

  switch (occ) {
    case 'monarch': return 'emperor';
    case 'hoplite': return (card.peakStats?.intellect ?? 0) > (card.peakStats?.vitality ?? 0) ? 'warden' : 'general';
    case 'scholar': return 'scholar';
    case 'merchant':
    case 'sailor': return 'merchant';
    case 'architect':
    case 'smith': return 'artisan';
    case 'healer': return 'oracle';
    case 'farmer':
    default: return 'pioneer';
  }
}

// ============================================================================
// 2. Modular 36-Face × 36-Body × 28-Headgear Lookup & Historical Curations
// ============================================================================

export type HeadgearId =
  | 'none'
  | 'golden_laurel'
  | 'imperial_crown'
  | 'mian_crown'
  | 'plumed_helm'
  | 'scholar_cap'
  | 'feathered_hat'
  | 'jeweled_tiara'
  | 'jade_hairpin'
  | 'brass_goggles'
  | 'royal_halo'
  | 'desert_keffiyeh'
  | 'starlight_diadem'
  | 'round_glasses'
  | 'monocle'
  | 'tricorne_hat'
  | 'pharaoh_nemes'
  | 'sun_plume_crown'
  | 'floral_wreath'
  | 'war_circlet'
  | 'turban_jewel'
  | 'shoulder_clasp'
  | 'samurai_kabuto'
  | 'ottoman_plume'
  | 'baroque_ribbon'
  | 'mayan_jade_headdress'
  | 'viking_winged_circlet'
  | 'gilded_spectacles'
  | 'imperial_medallion';

export const MODULAR_HEADGEAR_IDS: readonly HeadgearId[] = [
  'none',
  'golden_laurel',
  'imperial_crown',
  'mian_crown',
  'plumed_helm',
  'scholar_cap',
  'feathered_hat',
  'jeweled_tiara',
  'jade_hairpin',
  'brass_goggles',
  'royal_halo',
  'desert_keffiyeh',
  'starlight_diadem',
  'round_glasses',
  'monocle',
  'tricorne_hat',
  'pharaoh_nemes',
  'sun_plume_crown',
  'floral_wreath',
  'war_circlet',
  'turban_jewel',
  'shoulder_clasp',
  'samurai_kabuto',
  'ottoman_plume',
  'baroque_ribbon',
  'mayan_jade_headdress',
  'viking_winged_circlet',
  'gilded_spectacles',
  'imperial_medallion',
] as const;

const HEADGEAR_ID_SET = new Set<string>(MODULAR_HEADGEAR_IDS);

function isHeadgearId(v: string | undefined | null): v is HeadgearId {
  return typeof v === 'string' && HEADGEAR_ID_SET.has(v);
}

const FACE_BY_ID = new Map<string, ModularFaceMeta>(MODULAR_FACES.map((f) => [f.id, f]));
const BODY_BY_ID = new Map<string, ModularBodyMeta>(MODULAR_BODIES.map((b) => [b.id, b]));

export interface ResolvedPaperDoll extends CardAppearance {
  faceIdx: number;
  bodyIdx: number;
  headgear: HeadgearId;
  harmonyIdx: number;
}

type HeroPaperDollPreset = [faceId: string, bodyId: string, headgear?: HeadgearId, harmonyIdx?: number];

/**
 * Hand-curated historical signature paper-doll mappings for iconic legends across all civilizations.
 * Leverages all 36 faces × 36 bodies × 28 overlays so iconic figures look unmistakably authentic
 * while the Global Bijective Historical Table guarantees 500 / 500 ZERO-collision (faceIdx, bodyIdx) pairs!
 */
const HERO_PAPERDOLL_PRESETS: Record<string, HeroPaperDollPreset> = {
  // East Asian Emperors, Samurai, Strategists & Poets
  qinshihuang: ['ea_emperor', 'ea_dragon_robe', 'mian_crown', 0],
  wudi: ['ea_emperor', 'ming_crane_robe', 'mian_crown', 1],
  taizong: ['ea_emperor', 'steppe_warlord', 'mian_crown', 0],
  kangxi: ['master_craftsman', 'ming_crane_robe', 'scholar_cap', 2],
  sejong: ['master_craftsman', 'ea_dragon_robe', 'scholar_cap', 2],
  wuzetian: ['ea_empress', 'royal_empress_gown', 'jeweled_tiara', 1],
  liqingzhao: ['tang_poetess_f', 'tang_pipa_dress', 'jade_hairpin', 0],
  murasaki: ['ea_poet_f', 'tang_pipa_dress', 'jade_hairpin', 4],
  tuyouyou: ['ea_poet_f', 'herbalist_healer', 'round_glasses', 0],
  confucius: ['elder_sage', 'roman_senator', 'scholar_cap', 0],
  laozi: ['elder_sage', 'herbalist_healer', 'royal_halo', 0],
  zhuangzi: ['elder_sage', 'ea_voyager', 'floral_wreath', 3],
  sunzi: ['samurai_strategist', 'steppe_warlord', 'war_circlet', 1],
  zhugeliang: ['ea_emperor', 'grand_archivist', 'scholar_cap', 2],
  yuefei: ['ea_emperor', 'crimson_halberdier', 'war_circlet', 1],
  caocao: ['ne_vizier', 'imperial_sovereign', 'mian_crown', 4],
  guanyu: ['med_warrior', 'crimson_halberdier', 'war_circlet', 3],
  hanxin: ['ea_emperor', 'paladin_knight', 'war_circlet', 1],
  mulan: ['desert_warrior_f', 'samurai_armor', 'war_circlet', 1],
  huamulan: ['ea_poet_f', 'steppe_warlord', 'war_circlet', 1],
  zhenghe: ['ne_vizier', 'ming_crane_robe', 'scholar_cap', 2],
  zhangqian: ['ea_emperor', 'ea_voyager', 'desert_keffiyeh', 5],
  xuanzang: ['wise_monk', 'grand_archivist', 'royal_halo', 5],
  buddha: ['wise_monk', 'greek_oracle_chiton', 'royal_halo', 0],
  libai: ['ea_emperor', 'baroque_composer_coat', 'floral_wreath', 2],
  dufu: ['elder_sage', 'ming_crane_robe', 'scholar_cap', 7],
  sushi: ['master_craftsman', 'grand_archivist', 'scholar_cap', 6],
  huatuo: ['wise_monk', 'herbalist_healer', 'scholar_cap', 0],
  lishizhen: ['elder_sage', 'alchemist_scientist', 'floral_wreath', 3],
  shennong: ['elder_sage', 'agrarian_pioneer', 'floral_wreath', 0],
  yuanlongping: ['master_craftsman', 'agrarian_pioneer', 'round_glasses', 0],
  cailun: ['ea_emperor', 'master_artisan', 'scholar_cap', 0],
  luban: ['master_craftsman', 'master_artisan', 'brass_goggles', 0],
  genghis: ['steppe_khan', 'steppe_warlord', 'war_circlet', 5],
  kublai: ['steppe_khan', 'ea_dragon_robe', 'imperial_crown', 1],
  subutai: ['steppe_khan', 'norse_chainmail', 'war_circlet', 5],
  nobunaga: ['samurai_strategist', 'samurai_armor', 'samurai_kabuto', 1],
  tokugawa: ['samurai_strategist', 'ming_crane_robe', 'samurai_kabuto', 7],
  musashi: ['samurai_strategist', 'ea_voyager', 'none', 7],
  takeda: ['med_warrior', 'samurai_armor', 'samurai_kabuto', 1],
  yisunsin: ['grizzled_captain', 'samurai_armor', 'war_circlet', 2],
  hokusai: ['elder_sage', 'master_architect', 'none', 2],

  // Classical Greco-Roman & Mediterranean
  marcus_aurelius: ['med_sage', 'roman_senator', 'golden_laurel', 0],
  caesar: ['victorian_scientist', 'imperial_sovereign', 'golden_laurel', 1],
  augustus: ['silver_diplomat', 'roman_senator', 'golden_laurel', 1],
  pericles: ['med_sage', 'greek_oracle_chiton', 'plumed_helm', 2],
  cicero: ['silver_diplomat', 'grand_archivist', 'golden_laurel', 0],
  trajan: ['grizzled_captain', 'greek_hoplite', 'golden_laurel', 1],
  hadrian: ['med_sage', 'imperial_sovereign', 'golden_laurel', 2],
  constantine: ['grizzled_captain', 'imperial_sovereign', 'imperial_crown', 4],
  justinian: ['ne_vizier', 'roman_senator', 'imperial_crown', 4],
  theodora: ['roman_empress', 'royal_empress_gown', 'jeweled_tiara', 4],
  leonidas: ['med_warrior', 'greek_hoplite', 'plumed_helm', 1],
  alexander: ['italian_inventor', 'greek_hoplite', 'golden_laurel', 2],
  hannibal: ['ottoman_sultan', 'greek_hoplite', 'war_circlet', 5],
  scipio: ['victorian_scientist', 'paladin_knight', 'plumed_helm', 2],
  spartacus: ['nordic_chief', 'greek_hoplite', 'war_circlet', 1],
  socrates: ['elder_sage', 'greek_oracle_chiton', 'none', 7],
  plato: ['med_sage', 'grand_archivist', 'floral_wreath', 2],
  aristotle: ['renaissance_sculptor', 'roman_senator', 'golden_laurel', 1],
  archimedes: ['med_sage', 'renaissance_astronomer', 'brass_goggles', 0],
  hippocrates: ['med_sage', 'herbalist_healer', 'floral_wreath', 0],
  homer: ['elder_sage', 'grand_archivist', 'golden_laurel', 5],
  sappho: ['roman_empress', 'emerald_muse_gown', 'floral_wreath', 0],
  hypatia: ['med_scholar_f', 'renaissance_astronomer', 'starlight_diadem', 2],
  euclid: ['med_sage', 'master_architect', 'none', 0],
  pythagoras: ['elder_sage', 'renaissance_astronomer', 'starlight_diadem', 4],

  // Egypt, Near East, Persia, Indus, Africa & Americas
  cleopatra: ['egypt_pharaoh_f', 'egypt_pharaoh', 'pharaoh_nemes', 0],
  hatshepsut: ['egypt_pharaoh_f', 'royal_empress_gown', 'pharaoh_nemes', 2],
  ramesses2: ['ne_vizier', 'egypt_pharaoh', 'pharaoh_nemes', 0],
  imhotep: ['wise_monk', 'egypt_pharaoh', 'none', 0],
  cyrus: ['ottoman_sultan', 'imperial_sovereign', 'imperial_crown', 5],
  darius1: ['ne_vizier', 'silk_vizier', 'imperial_crown', 1],
  hammurabi: ['med_warrior', 'silk_vizier', 'imperial_crown', 5],
  saladin: ['ottoman_sultan', 'steppe_warlord', 'desert_keffiyeh', 3],
  suleiman: ['ottoman_sultan', 'ottoman_caftan', 'ottoman_plume', 0],
  mehmed2: ['ottoman_sultan', 'crimson_halberdier', 'ottoman_plume', 1],
  harun: ['ne_vizier', 'ottoman_caftan', 'turban_jewel', 2],
  zenobia: ['desert_warrior_f', 'royal_empress_gown', 'jeweled_tiara', 5],
  khadija: ['egypt_pharaoh_f', 'silk_vizier', 'jeweled_tiara', 0],
  ibnbattuta: ['ne_vizier', 'persian_navigator', 'desert_keffiyeh', 0],
  ibnsina: ['ne_vizier', 'herbalist_healer', 'turban_jewel', 2],
  alkhwarizmi: ['ne_vizier', 'renaissance_astronomer', 'turban_jewel', 6],
  ashoka: ['wise_monk', 'imperial_sovereign', 'turban_jewel', 5],
  akbar: ['ottoman_sultan', 'silk_vizier', 'ottoman_plume', 1],
  gandhi: ['wise_monk', 'roman_senator', 'round_glasses', 0],
  ramanujan: ['ne_vizier', 'alchemist_scientist', 'none', 2],
  mansamusa: ['african_griot', 'silk_vizier', 'imperial_crown', 0],
  shaka: ['african_griot', 'mayan_feathered_mantle', 'sun_plume_crown', 5],
  mandela: ['african_griot', 'imperial_admiral', 'imperial_medallion', 3],
  pachacuti: ['mayan_astronomer', 'mayan_feathered_mantle', 'mayan_jade_headdress', 0],
  nezahualcoyotl: ['mayan_astronomer', 'inca_sun_priest', 'mayan_jade_headdress', 3],
  montezuma: ['inca_ruler', 'mayan_feathered_mantle', 'sun_plume_crown', 1],
  sacagawea: ['bob_explorer_f', 'forest_ranger', 'floral_wreath', 3],
  tecumseh: ['inca_ruler', 'forest_ranger', 'sun_plume_crown', 5],

  // European Medieval, Renaissance, Enlightenment & Modern
  davinci: ['renaissance_sculptor', 'master_architect', 'feathered_hat', 0],
  michelangelo: ['renaissance_sculptor', 'sculptor_apron', 'none', 0],
  donatello: ['italian_inventor', 'sculptor_apron', 'feathered_hat', 5],
  galileo: ['med_sage', 'alchemist_scientist', 'feathered_hat', 2],
  copernicus: ['italian_inventor', 'renaissance_astronomer', 'scholar_cap', 1],
  marcopolo: ['italian_inventor', 'persian_navigator', 'feathered_hat', 0],
  columbus: ['grizzled_captain', 'viking_navigator_cloak', 'feathered_hat', 2],
  magellan: ['grizzled_captain', 'persian_navigator', 'feathered_hat', 1],
  medici: ['italian_inventor', 'silk_vizier', 'feathered_hat', 1],
  gutenberg: ['master_craftsman', 'sculptor_apron', 'round_glasses', 0],
  charlemagne: ['nordic_chief', 'paladin_knight', 'imperial_crown', 2],
  richard1: ['nordic_chief', 'crimson_halberdier', 'imperial_crown', 1],
  joan: ['norse_shieldmaiden', 'paladin_knight', 'royal_halo', 2],
  boudica: ['norse_shieldmaiden', 'norse_chainmail', 'viking_winged_circlet', 1],
  elizabeth1: ['elizabethan_noble_f', 'elizabethan_ruff_gown', 'imperial_crown', 0],
  catherine2: ['elizabethan_noble_f', 'imperial_sovereign', 'jeweled_tiara', 2],
  victoria: ['renaissance_lady', 'elizabethan_ruff_gown', 'imperial_crown', 4],
  peter1: ['italian_inventor', 'imperial_admiral', 'tricorne_hat', 2],
  louis14: ['baroque_composer', 'imperial_sovereign', 'imperial_crown', 0],
  washington: ['silver_diplomat', 'imperial_admiral', 'tricorne_hat', 0],
  napoleon: ['victorian_scientist', 'imperial_admiral', 'tricorne_hat', 1],
  nelson: ['grizzled_captain', 'imperial_admiral', 'tricorne_hat', 2],
  lincoln: ['grizzled_captain', 'victorian_engineer_coat', 'imperial_medallion', 7],
  churchill: ['master_craftsman', 'imperial_admiral', 'monocle', 7],
  newton: ['baroque_composer', 'alchemist_scientist', 'gilded_spectacles', 0],
  einstein: ['renaissance_sculptor', 'alchemist_scientist', 'none', 2],
  curie: ['renaissance_lady', 'grand_archivist', 'starlight_diadem', 6],
  darwin: ['elder_sage', 'forest_ranger', 'round_glasses', 3],
  tesla: ['italian_inventor', 'victorian_engineer_coat', 'brass_goggles', 2],
  edison: ['master_craftsman', 'victorian_engineer_coat', 'brass_goggles', 5],
  watt: ['victorian_scientist', 'victorian_engineer_coat', 'brass_goggles', 0],
  turing: ['victorian_scientist', 'alchemist_scientist', 'gilded_spectacles', 6],
  lovelace: ['prodigy_inventor_f', 'victorian_engineer_coat', 'gilded_spectacles', 4],
  hopper: ['prodigy_inventor_f', 'alchemist_scientist', 'round_glasses', 2],
  nightingale: ['bob_explorer_f', 'royal_empress_gown', 'floral_wreath', 2],
  earhart: ['bob_explorer_f', 'viking_navigator_cloak', 'brass_goggles', 5],
  franklin: ['elder_sage', 'victorian_engineer_coat', 'round_glasses', 0],
  shakespeare: ['italian_inventor', 'grand_archivist', 'feathered_hat', 1],
  mozart: ['baroque_composer', 'baroque_composer_coat', 'baroque_ribbon', 0],
  bach: ['baroque_composer', 'grand_archivist', 'gilded_spectacles', 7],
  vivaldi: ['italian_inventor', 'baroque_composer_coat', 'baroque_ribbon', 1],
  beethoven: ['renaissance_sculptor', 'baroque_composer_coat', 'none', 7],
  austen: ['elizabethan_noble_f', 'emerald_muse_gown', 'baroque_ribbon', 0],
  vangogh: ['scout_boy', 'sculptor_apron', 'none', 2],
  leif: ['nordic_chief', 'viking_navigator_cloak', 'viking_winged_circlet', 6],
  robinhood: ['scout_boy', 'forest_ranger', 'feathered_hat', 3],
};

// ============================================================================
// 3. Global Bijective Historical Registry + Roster & Pack Anti-Duplication
// ============================================================================

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getHeroSeed(card: PersonCard): number {
  const key = card.templateId || card.avatar?.heroIconId || card.uid || card.name?.en || 'hero';
  return hashString(`${key}|${card.region}|${card.avatar?.seed ?? 0}|${card.name?.en || ''}`);
}

export function getAppearancePairKey(doll: Pick<ResolvedPaperDoll, 'faceIdx' | 'bodyIdx'>): string {
  return `${doll.faceIdx}:${doll.bodyIdx}`;
}

export function getAppearanceComboKey(doll: Pick<ResolvedPaperDoll, 'faceIdx' | 'bodyIdx' | 'headgear'>): string {
  return `${doll.faceIdx}:${doll.bodyIdx}:${doll.headgear}`;
}

/** Active pack-pull variety overrides keyed by `card.uid` so 5 cards NEVER share face, outfit, or headgear! */
const packVarietyOverrides = new Map<string, ResolvedPaperDoll>();

function resolveArchetypeForHeroTemplate(tpl: HeroicTemplate): PixelArchetypeKey {
  const id = tpl.id.toLowerCase();
  if (HERO_ARCHETYPE_OVERRIDES[id]) return HERO_ARCHETYPE_OVERRIDES[id];

  const titleEn = (tpl.title?.en || '').toLowerCase();
  const titleZh = tpl.title?.zh || '';
  if (
    /outrider|scout|marksman|archer|crossbow|beacon runner|falconer|ranger|shepherd|lighthouse|pearl diver|explorer|tracker|frontier|pathfinder/.test(titleEn) ||
    /斥候|弩手|烽火|游骑|牧羊|守灯|采珠|探险|边疆/.test(titleZh)
  ) {
    return 'warden';
  }
  if (
    /healer|physician|surgeon|doctor|apothecary|midwife|herb|tonic|acupuncture|bone setter|poet|bard|muse|lyric|music|novelist|playwright|composer|mystic|oracle|sage|prophet|monk|alchem/.test(titleEn) ||
    /医|药|诗|词|乐|琴|歌|剧|僧|道|先知|神谕|丹青/.test(titleZh)
  ) {
    return 'oracle';
  }
  if (
    /general|commander|conqueror|strategist|warrior|samurai|knight|gladiator|marshal|admiral|sentinel|sapper|standard bearer|marine|hoplite|warlord/.test(titleEn) ||
    /将|帅|统领|战神|骑士|武士|兵|守卫|工兵|掌旗|水师/.test(titleZh)
  ) {
    return 'general';
  }
  if (
    /emperor|empress|king|queen|pharaoh|sultan|caliph|statesman|archon|consul|dictator|sovereign|regent|legislator|princeps|chancellor|orator/.test(titleEn) ||
    /帝|王|皇|法老|苏丹|哈里发|执政|宰相|大帝|女王/.test(titleZh)
  ) {
    return 'emperor';
  }
  if (
    /architect|inventor|engineer|smith|mason|sculptor|painter|artist|artisan|founder|clock|wright|printer|potter|glassblower|jeweler|shipwright|sail weaver|automata|builder|mechanic|catapult/.test(titleEn) ||
    /匠|建筑|发明|工程|石雕|画师|雕塑|造船|织帆|印书|铸|锻|窑|锁|钟表/.test(titleZh)
  ) {
    return 'artisan';
  }
  if (
    /merchant|trader|broker|navigator|voyager|traveler|caravan|captain|pilot|banker|magnate|auctioneer|dealer|assayer|factor|host|expedition/.test(titleEn) ||
    /商|行商|掌柜|船长|领航|引水|航海|银行|驿馆|帮首|旅行/.test(titleZh)
  ) {
    return 'merchant';
  }
  if (
    /philosopher|scientist|mathematician|astronomer|physicist|chemist|biologist|historian|scribe|archivist|chronicler|tutor|scholar|polymath|cartographer|translator|almanac/.test(titleEn) ||
    /哲|科学|数学|天文|物理|化学|史|书吏|学|夫子|通事|观象|舆图|律法/.test(titleZh)
  ) {
    return 'scholar';
  }

  switch (tpl.occupation) {
    case 'monarch': return 'emperor';
    case 'hoplite': return tpl.stats.intellect > tpl.stats.vitality ? 'warden' : 'general';
    case 'scholar': return 'scholar';
    case 'merchant':
    case 'sailor': return 'merchant';
    case 'architect':
    case 'smith': return 'artisan';
    case 'healer': return 'oracle';
    case 'farmer':
    default: return 'pioneer';
  }
}

function scoreFaceForProfile(
  face: ModularFaceMeta,
  gender: 'm' | 'f',
  region: RegionKey,
  role: PixelArchetypeKey,
  ageBracket: string | undefined,
  seed: number
): number {
  let score = 0;
  score += face.gender === gender ? 140 : -260;

  if (face.region === region) score += 48;
  else if (
    (region === 'indus' && face.region === 'near_east') ||
    (region === 'near_east' && face.region === 'mediterranean') ||
    (region === 'mesoamerica' && face.region === 'near_east') ||
    (region === 'sub_saharan' && face.region === 'near_east')
  ) {
    score += 14;
  }

  const roleIdx = face.roles.indexOf(role);
  if (roleIdx === 0) score += 28;
  else if (roleIdx > 0) score += 16;

  if (
    (ageBracket === 'elder' || ageBracket === 'venerable') &&
    (face.id === 'med_sage' ||
      face.id === 'elder_sage' ||
      face.id === 'silver_diplomat' ||
      face.id === 'grizzled_captain' ||
      face.id === 'african_griot' ||
      face.id === 'renaissance_sculptor')
  ) {
    score += 18;
  } else if (
    ageBracket === 'youth' &&
    (face.id === 'scout_boy' ||
      face.id === 'bob_explorer_f' ||
      face.id === 'ea_poet_f' ||
      face.id === 'prodigy_inventor_f')
  ) {
    score += 16;
  }

  const jitter = hashString(`${seed}|face|${face.id}`) % 29;
  return score + jitter;
}

function scoreFaceForCard(face: ModularFaceMeta, card: PersonCard, role: PixelArchetypeKey, seed: number): number {
  const gender = card.avatar?.gender || 'm';
  return scoreFaceForProfile(face, gender, card.region, role, card.avatar?.ageBracket, seed);
}

function scoreBodyForProfile(
  body: ModularBodyMeta,
  gender: 'm' | 'f',
  region: RegionKey,
  role: PixelArchetypeKey,
  seed: number
): number {
  let score = 0;
  if (body.gender === gender) score += 42;
  else if (body.gender === 'any') score += 24;
  else score -= 240;

  if (body.region === region) score += 32;
  else if (
    (region === 'indus' && body.region === 'near_east') ||
    (region === 'east_asia' && body.id === 'herbalist_healer') ||
    (region === 'sub_saharan' && body.region === 'near_east')
  ) {
    score += 12;
  }

  const roleIdx = body.roles.indexOf(role);
  if (roleIdx === 0) score += 44;
  else if (roleIdx > 0) score += 24;

  const jitter = hashString(`${seed}|body|${body.id}`) % 27;
  return score + jitter;
}

function scoreBodyForCard(body: ModularBodyMeta, card: PersonCard, role: PixelArchetypeKey, seed: number): number {
  const gender = card.avatar?.gender || 'm';
  return scoreBodyForProfile(body, gender, card.region, role, seed);
}

function isBodyGenderCompatible(body: ModularBodyMeta, gender: 'm' | 'f'): boolean {
  return body.gender === 'any' || body.gender === gender;
}

function getHeadgearCandidatesForProfile(
  region: RegionKey,
  role: PixelArchetypeKey,
  rarity: Rarity,
  face: ModularFaceMeta,
  seed: number
): HeadgearId[] {
  let primary: HeadgearId[];

  if (face.hasHairOrnaments) {
    const ornamentPool: HeadgearId[] =
      rarity === 'SS'
        ? ['royal_halo', 'jeweled_tiara', 'starlight_diadem', 'imperial_medallion', 'shoulder_clasp', 'gilded_spectacles', 'baroque_ribbon', 'none']
        : role === 'emperor'
        ? ['jeweled_tiara', 'imperial_medallion', 'royal_halo', 'shoulder_clasp', 'starlight_diadem', 'baroque_ribbon', 'none']
        : role === 'oracle'
        ? ['starlight_diadem', 'floral_wreath', 'imperial_medallion', 'jade_hairpin', 'royal_halo', 'shoulder_clasp', 'none']
        : ['shoulder_clasp', 'imperial_medallion', 'jeweled_tiara', 'starlight_diadem', 'gilded_spectacles', 'floral_wreath', 'baroque_ribbon', 'none'];
    primary = ornamentPool;
  } else if (region === 'east_asia') {
    const eaMap: Record<PixelArchetypeKey, HeadgearId[]> = {
      emperor: ['mian_crown', 'scholar_cap', 'imperial_medallion', 'royal_halo', 'samurai_kabuto', 'imperial_crown'],
      general: ['samurai_kabuto', 'war_circlet', 'mian_crown', 'shoulder_clasp', 'imperial_medallion', 'plumed_helm'],
      scholar: ['scholar_cap', 'round_glasses', 'gilded_spectacles', 'imperial_medallion', 'none', 'jade_hairpin'],
      merchant: ['scholar_cap', 'feathered_hat', 'shoulder_clasp', 'imperial_medallion', 'monocle', 'none'],
      artisan: ['brass_goggles', 'scholar_cap', 'gilded_spectacles', 'shoulder_clasp', 'none', 'round_glasses'],
      oracle: ['jade_hairpin', 'floral_wreath', 'starlight_diadem', 'royal_halo', 'baroque_ribbon', 'none'],
      warden: ['war_circlet', 'samurai_kabuto', 'shoulder_clasp', 'floral_wreath', 'none', 'viking_winged_circlet'],
      pioneer: ['floral_wreath', 'round_glasses', 'shoulder_clasp', 'none', 'scholar_cap', 'jade_hairpin'],
    };
    primary = eaMap[role];
  } else if (region === 'near_east' || region === 'indus') {
    const neMap: Record<PixelArchetypeKey, HeadgearId[]> = {
      emperor: ['ottoman_plume', 'turban_jewel', 'pharaoh_nemes', 'imperial_crown', 'imperial_medallion', 'royal_halo'],
      general: ['desert_keffiyeh', 'ottoman_plume', 'war_circlet', 'turban_jewel', 'shoulder_clasp', 'plumed_helm'],
      scholar: ['turban_jewel', 'gilded_spectacles', 'round_glasses', 'starlight_diadem', 'ottoman_plume', 'none'],
      merchant: ['desert_keffiyeh', 'turban_jewel', 'ottoman_plume', 'shoulder_clasp', 'imperial_medallion', 'monocle'],
      artisan: ['turban_jewel', 'brass_goggles', 'gilded_spectacles', 'shoulder_clasp', 'none', 'round_glasses'],
      oracle: ['starlight_diadem', 'floral_wreath', 'royal_halo', 'pharaoh_nemes', 'turban_jewel', 'jeweled_tiara'],
      warden: ['desert_keffiyeh', 'war_circlet', 'shoulder_clasp', 'turban_jewel', 'none', 'floral_wreath'],
      pioneer: ['desert_keffiyeh', 'floral_wreath', 'shoulder_clasp', 'none', 'turban_jewel', 'round_glasses'],
    };
    primary = neMap[role];
  } else if (region === 'mesoamerica' || region === 'sub_saharan') {
    const amMap: Record<PixelArchetypeKey, HeadgearId[]> = {
      emperor: ['mayan_jade_headdress', 'sun_plume_crown', 'imperial_crown', 'royal_halo', 'imperial_medallion', 'jeweled_tiara'],
      general: ['sun_plume_crown', 'mayan_jade_headdress', 'war_circlet', 'shoulder_clasp', 'viking_winged_circlet', 'plumed_helm'],
      scholar: ['mayan_jade_headdress', 'starlight_diadem', 'floral_wreath', 'gilded_spectacles', 'imperial_medallion', 'none'],
      merchant: ['sun_plume_crown', 'imperial_medallion', 'shoulder_clasp', 'mayan_jade_headdress', 'feathered_hat', 'none'],
      artisan: ['brass_goggles', 'mayan_jade_headdress', 'shoulder_clasp', 'gilded_spectacles', 'none', 'round_glasses'],
      oracle: ['mayan_jade_headdress', 'sun_plume_crown', 'starlight_diadem', 'royal_halo', 'floral_wreath', 'none'],
      warden: ['war_circlet', 'sun_plume_crown', 'floral_wreath', 'shoulder_clasp', 'viking_winged_circlet', 'none'],
      pioneer: ['floral_wreath', 'shoulder_clasp', 'mayan_jade_headdress', 'none', 'sun_plume_crown', 'round_glasses'],
    };
    primary = amMap[role];
  } else {
    // Mediterranean / European
    const medMap: Record<PixelArchetypeKey, HeadgearId[]> = {
      emperor: ['golden_laurel', 'imperial_crown', 'jeweled_tiara', 'tricorne_hat', 'imperial_medallion', 'baroque_ribbon'],
      general: ['plumed_helm', 'viking_winged_circlet', 'war_circlet', 'tricorne_hat', 'golden_laurel', 'shoulder_clasp'],
      scholar: ['gilded_spectacles', 'round_glasses', 'golden_laurel', 'monocle', 'starlight_diadem', 'baroque_ribbon'],
      merchant: ['feathered_hat', 'monocle', 'tricorne_hat', 'imperial_medallion', 'shoulder_clasp', 'gilded_spectacles'],
      artisan: ['brass_goggles', 'feathered_hat', 'gilded_spectacles', 'round_glasses', 'baroque_ribbon', 'none'],
      oracle: ['baroque_ribbon', 'starlight_diadem', 'floral_wreath', 'royal_halo', 'jeweled_tiara', 'golden_laurel'],
      warden: ['viking_winged_circlet', 'feathered_hat', 'war_circlet', 'floral_wreath', 'shoulder_clasp', 'none'],
      pioneer: ['floral_wreath', 'feathered_hat', 'shoulder_clasp', 'baroque_ribbon', 'none', 'round_glasses'],
    };
    primary = medMap[role];
  }

  // Rotate primary pool deterministically by unsigned seed, then append all remaining headgear ids as clean fallbacks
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

function pickHeadgearForCard(
  card: PersonCard,
  role: PixelArchetypeKey,
  face: ModularFaceMeta,
  seed: number
): HeadgearId {
  return getHeadgearCandidatesForProfile(card.region, role, card.rarity, face, seed)[0] ?? 'none';
}

// ============================================================================
// 3b. Global Bijective Appearance Table (500 / 500 ZERO-Collision Historical Figures)
// ============================================================================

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

  // Priority order:
  // 1) Curated presets (SS before S) so iconic legends always lock in their signature faces & outfits first
  // 2) Remaining SS legends
  // 3) Remaining S luminaries
  const indexed = HISTORICAL_FIGURES.map((tpl, idx) => ({
    tpl,
    idx,
    hasPreset: Boolean(HERO_PAPERDOLL_PRESETS[tpl.id.toLowerCase()]),
  }));

  indexed.sort((a, b) => {
    if (a.hasPreset !== b.hasPreset) return a.hasPreset ? -1 : 1;
    if (a.tpl.rarity !== b.tpl.rarity) return a.tpl.rarity === 'SS' ? -1 : 1;
    return a.idx - b.idx;
  });

  const faceScores = new Float64Array(MODULAR_FACES.length);
  const bodyScores = new Float64Array(MODULAR_BODIES.length);

  for (const { tpl } of indexed) {
    const heroKey = tpl.id.toLowerCase();
    const role = resolveArchetypeForHeroTemplate(tpl);
    const seed = hashString(`${tpl.id}|${tpl.region}|${tpl.name.en}`);
    const ageBracket = tpl.lifespan >= 72 ? 'elder' : tpl.peakEnd <= 35 ? 'youth' : 'adult';
    const preset = HERO_PAPERDOLL_PRESETS[heroKey];

    let chosenFaceIdx = -1;
    let chosenBodyIdx = -1;
    let presetFaceId = '';
    let presetBodyId = '';

    if (preset) {
      presetFaceId = preset[0];
      presetBodyId = preset[1];
      const pf = FACE_BY_ID.get(presetFaceId);
      const pb = BODY_BY_ID.get(presetBodyId);
      if (
        pf &&
        pb &&
        pf.gender === tpl.gender &&
        isBodyGenderCompatible(pb, tpl.gender) &&
        !usedPairs.has(`${pf.index}:${pb.index}`)
      ) {
        chosenFaceIdx = pf.index;
        chosenBodyIdx = pb.index;
      }
    }

    if (chosenFaceIdx < 0 || chosenBodyIdx < 0) {
      for (let fi = 0; fi < MODULAR_FACES.length; fi++) {
        faceScores[fi] = scoreFaceForProfile(MODULAR_FACES[fi], tpl.gender, tpl.region, role, ageBracket, seed);
      }
      for (let bi = 0; bi < MODULAR_BODIES.length; bi++) {
        bodyScores[bi] = scoreBodyForProfile(MODULAR_BODIES[bi], tpl.gender, tpl.region, role, seed);
      }

      let bestScore = -Infinity;
      for (let fi = 0; fi < MODULAR_FACES.length; fi++) {
        const f = MODULAR_FACES[fi];
        if (f.gender !== tpl.gender) continue;
        const fBonus = presetFaceId && f.id === presetFaceId ? 58 : 0;
        const fLoad = faceUseCount[fi] * 1.45;
        for (let bi = 0; bi < MODULAR_BODIES.length; bi++) {
          const b = MODULAR_BODIES[bi];
          if (!isBodyGenderCompatible(b, tpl.gender)) continue;
          const pairKey = `${fi}:${bi}`;
          if (usedPairs.has(pairKey)) continue;
          const bBonus = presetBodyId && b.id === presetBodyId ? 48 : 0;
          const bLoad = bodyUseCount[bi] * 1.45;
          const pairJitter = hashString(`${seed}|p|${fi}|${bi}`) % 17;
          const total = faceScores[fi] + bodyScores[bi] + fBonus + bBonus - fLoad - bLoad + pairJitter;
          if (total > bestScore) {
            bestScore = total;
            chosenFaceIdx = fi;
            chosenBodyIdx = bi;
          }
        }
      }

      // Defensive fallback if gender-compatible pool were ever exhausted (> 1,152 heroes)
      if (chosenFaceIdx < 0 || chosenBodyIdx < 0) {
        outer: for (let fi = 0; fi < MODULAR_FACES.length; fi++) {
          for (let bi = 0; bi < MODULAR_BODIES.length; bi++) {
            if (!usedPairs.has(`${fi}:${bi}`)) {
              chosenFaceIdx = fi;
              chosenBodyIdx = bi;
              break outer;
            }
          }
        }
      }
    }

    if (chosenFaceIdx < 0) chosenFaceIdx = 0;
    if (chosenBodyIdx < 0) chosenBodyIdx = 0;

    const faceMeta = MODULAR_FACES[chosenFaceIdx];
    let headgear: HeadgearId;
    if (preset?.[2] && isHeadgearId(preset[2])) {
      headgear = preset[2];
    } else {
      const candidates = getHeadgearCandidatesForProfile(tpl.region, role, tpl.rarity, faceMeta, seed);
      // Prefer a culturally-appropriate headgear with lowest repetition on this face
      let bestHg = candidates[0] ?? 'none';
      let bestHgScore = -Infinity;
      const topLimit = Math.min(candidates.length, 6);
      for (let k = 0; k < topLimit; k++) {
        const hg = candidates[k];
        const freq = faceHeadgearUse.get(`${chosenFaceIdx}:${hg}`) ?? 0;
        const sc = (topLimit - k) * 3 - freq * 4;
        if (sc > bestHgScore) {
          bestHgScore = sc;
          bestHg = hg;
        }
      }
      headgear = bestHg;
    }

    const harmonyIdx =
      preset?.[3] !== undefined
        ? preset[3] % OCTOPATH_HARMONIES.length
        : seed % 5 === 0
        ? 0
        : seed % OCTOPATH_HARMONIES.length;

    const doll: ResolvedPaperDoll = {
      faceIdx: chosenFaceIdx,
      bodyIdx: chosenBodyIdx,
      headgear,
      harmonyIdx,
    };

    const pairKey = getAppearancePairKey(doll);
    const comboKey = getAppearanceComboKey(doll);
    byId.set(heroKey, doll);
    usedPairs.add(pairKey);
    usedCombos.add(comboKey);
    faceUseCount[chosenFaceIdx]++;
    bodyUseCount[chosenBodyIdx]++;
    faceHeadgearUse.set(`${chosenFaceIdx}:${headgear}`, (faceHeadgearUse.get(`${chosenFaceIdx}:${headgear}`) ?? 0) + 1);
  }

  return {
    byId,
    usedPairs,
    usedCombos,
    sourceLength: HISTORICAL_FIGURES.length,
  };
}

function getHistoricalRegistry(): HistoricalAppearanceRegistry {
  if (!cachedHistoricalRegistry || cachedHistoricalRegistry.sourceLength !== HISTORICAL_FIGURES.length) {
    cachedHistoricalRegistry = buildHistoricalAppearanceRegistry();
  }
  return cachedHistoricalRegistry;
}

/** Exposes the deterministic Global Bijective Appearance Table (1-to-1 unique `(faceIdx, bodyIdx)` per historical figure). */
export function getHistoricalAppearanceTable(): ReadonlyMap<string, ResolvedPaperDoll> {
  return getHistoricalRegistry().byId;
}

/** Exposes the Set of all `(faceIdx:bodyIdx)` pairs reserved by historical figures. */
export function getUsedHistoricalPairKeys(): ReadonlySet<string> {
  return getHistoricalRegistry().usedPairs;
}

/** Exposes the Set of all `(faceIdx:bodyIdx:headgear)` combos reserved by historical figures. */
export function getUsedHistoricalComboKeys(): ReadonlySet<string> {
  return getHistoricalRegistry().usedCombos;
}

function normalizePersistedAppearance(
  raw: { faceIdx: number; bodyIdx: number; headgear: string; harmonyIdx: number } | undefined | null
): ResolvedPaperDoll | null {
  if (!raw) return null;
  if (
    typeof raw.faceIdx !== 'number' ||
    typeof raw.bodyIdx !== 'number' ||
    !Number.isInteger(raw.faceIdx) ||
    !Number.isInteger(raw.bodyIdx) ||
    raw.faceIdx < 0 ||
    raw.faceIdx >= MODULAR_FACES.length ||
    raw.bodyIdx < 0 ||
    raw.bodyIdx >= MODULAR_BODIES.length
  ) {
    return null;
  }
  const headgear: HeadgearId = isHeadgearId(raw.headgear) ? raw.headgear : 'none';
  const harmonyIdx =
    typeof raw.harmonyIdx === 'number' && Number.isFinite(raw.harmonyIdx)
      ? ((Math.floor(raw.harmonyIdx) % OCTOPATH_HARMONIES.length) + OCTOPATH_HARMONIES.length) % OCTOPATH_HARMONIES.length
      : 0;
  return {
    faceIdx: raw.faceIdx,
    bodyIdx: raw.bodyIdx,
    headgear,
    harmonyIdx,
  };
}

function resolveCanonicalBasePaperDoll(card: PersonCard): ResolvedPaperDoll {
  const heroId = (card.templateId || card.avatar?.heroIconId || '').toLowerCase();
  if (heroId) {
    const regEntry = getHistoricalRegistry().byId.get(heroId);
    if (regEntry) return { ...regEntry };
  }

  const role = resolveHeroArchetype(card);
  const seed = getHeroSeed(card);
  const gender = card.avatar?.gender || 'm';

  let bestFace = MODULAR_FACES[0];
  let bestFaceScore = -Infinity;
  for (const f of MODULAR_FACES) {
    if (f.gender !== gender) continue;
    const sc = scoreFaceForCard(f, card, role, seed);
    if (sc > bestFaceScore) {
      bestFaceScore = sc;
      bestFace = f;
    }
  }

  let bestBody = MODULAR_BODIES[0];
  let bestBodyScore = -Infinity;
  for (const b of MODULAR_BODIES) {
    if (!isBodyGenderCompatible(b, gender)) continue;
    const sc = scoreBodyForCard(b, card, role, seed);
    if (sc > bestBodyScore) {
      bestBodyScore = sc;
      bestBody = b;
    }
  }

  const headgear = pickHeadgearForCard(card, role, bestFace, seed);
  const harmonyIdx = seed % 5 === 0 ? 0 : seed % OCTOPATH_HARMONIES.length;
  return { faceIdx: bestFace.index, bodyIdx: bestBody.index, headgear, harmonyIdx };
}

export function resolvePaperDoll(card: PersonCard): ResolvedPaperDoll {
  const persisted = normalizePersistedAppearance(card.appearance);
  if (persisted) return persisted;

  if (card.uid && packVarietyOverrides.has(card.uid)) {
    return packVarietyOverrides.get(card.uid)!;
  }

  return resolveCanonicalBasePaperDoll(card);
}

/**
 * Collects all occupied `(faceIdx:bodyIdx:headgear)` combos and `(faceIdx:bodyIdx)` pairs
 * across the Global 500-Hero Historical Table + all existing roster/spirit cards.
 */
export function collectOccupiedAppearanceKeys(
  existingCards?: readonly PersonCard[] | null,
  excludeUids?: ReadonlySet<string>
): { occupiedCombos: Set<string>; occupiedPairs: Set<string> } {
  const reg = getHistoricalRegistry();
  const occupiedCombos = new Set<string>(reg.usedCombos);
  const occupiedPairs = new Set<string>(reg.usedPairs);

  if (existingCards) {
    for (const c of existingCards) {
      if (!c) continue;
      if (excludeUids && c.uid && excludeUids.has(c.uid)) continue;
      const d = resolvePaperDoll(c);
      occupiedCombos.add(getAppearanceComboKey(d));
      occupiedPairs.add(getAppearancePairKey(d));
    }
  }
  return { occupiedCombos, occupiedPairs };
}

/**
 * Assigns and persists a globally unique, gender-matched, culturally-fitting appearance
 * onto `card.appearance`, guaranteeing procedural citizens NEVER collide with any existing
 * roster member, eternal spirit, or any of the 500 historical figures!
 */
export function assignUniqueCardAppearance(
  card: PersonCard,
  existingCards?: readonly PersonCard[] | null,
  sharedOccupied?: { occupiedCombos: Set<string>; occupiedPairs: Set<string> }
): ResolvedPaperDoll {
  const heroId = (card.templateId || card.avatar?.heroIconId || '').toLowerCase();
  if (heroId) {
    const regEntry = getHistoricalRegistry().byId.get(heroId);
    if (regEntry) {
      const doll = { ...regEntry };
      card.appearance = doll;
      if (sharedOccupied) {
        sharedOccupied.occupiedCombos.add(getAppearanceComboKey(doll));
        sharedOccupied.occupiedPairs.add(getAppearancePairKey(doll));
      }
      return doll;
    }
  }

  const occupied = sharedOccupied ?? collectOccupiedAppearanceKeys(existingCards, card.uid ? new Set([card.uid]) : undefined);
  const role = resolveHeroArchetype(card);
  const seed = getHeroSeed(card);
  const gender = card.avatar?.gender || 'm';

  const rankedFaces = MODULAR_FACES.filter((f) => f.gender === gender).sort(
    (a, b) => scoreFaceForCard(b, card, role, seed) - scoreFaceForCard(a, card, role, seed)
  );
  const rankedBodies = MODULAR_BODIES.filter((b) => isBodyGenderCompatible(b, gender)).sort(
    (a, b) => scoreBodyForCard(b, card, role, seed) - scoreBodyForCard(a, card, role, seed)
  );

  // Pass 1: Prefer a completely fresh (faceIdx, bodyIdx) pair unused by all 500 heroes & roster!
  for (const f of rankedFaces) {
    const hgCandidates = getHeadgearCandidatesForProfile(card.region, role, card.rarity, f, seed);
    for (const b of rankedBodies) {
      const pairKey = `${f.index}:${b.index}`;
      if (occupied.occupiedPairs.has(pairKey)) continue;
      for (const hg of hgCandidates) {
        const comboKey = `${pairKey}:${hg}`;
        if (!occupied.occupiedCombos.has(comboKey)) {
          const doll: ResolvedPaperDoll = {
            faceIdx: f.index,
            bodyIdx: b.index,
            headgear: hg,
            harmonyIdx: seed % 5 === 0 ? 0 : seed % OCTOPATH_HARMONIES.length,
          };
          card.appearance = doll;
          occupied.occupiedPairs.add(pairKey);
          occupied.occupiedCombos.add(comboKey);
          return doll;
        }
      }
    }
  }

  // Pass 2: Any unused (faceIdx, bodyIdx, headgear) triple (32,000+ gender-valid triples!)
  for (const f of rankedFaces) {
    const hgCandidates = getHeadgearCandidatesForProfile(card.region, role, card.rarity, f, seed);
    for (const b of rankedBodies) {
      for (const hg of hgCandidates) {
        const comboKey = `${f.index}:${b.index}:${hg}`;
        if (!occupied.occupiedCombos.has(comboKey)) {
          const doll: ResolvedPaperDoll = {
            faceIdx: f.index,
            bodyIdx: b.index,
            headgear: hg,
            harmonyIdx: seed % OCTOPATH_HARMONIES.length,
          };
          card.appearance = doll;
          occupied.occupiedPairs.add(`${f.index}:${b.index}`);
          occupied.occupiedCombos.add(comboKey);
          return doll;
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
  const faces = new Set<number>();
  const bodies = new Set<number>();
  const headgears = new Set<string>();
  for (const card of cards) {
    const persisted = normalizePersistedAppearance(card.appearance);
    if (!persisted) return false;
    const gender = card.avatar?.gender || MODULAR_FACES[persisted.faceIdx]?.gender || 'm';
    const faceMeta = MODULAR_FACES[persisted.faceIdx];
    const bodyMeta = MODULAR_BODIES[persisted.bodyIdx];
    if (!faceMeta || !bodyMeta) return false;
    if (faceMeta.gender !== gender || !isBodyGenderCompatible(bodyMeta, gender)) return false;
    if (faces.has(persisted.faceIdx) || bodies.has(persisted.bodyIdx) || headgears.has(persisted.headgear)) {
      return false;
    }
    faces.add(persisted.faceIdx);
    bodies.add(persisted.bodyIdx);
    headgears.add(persisted.headgear);
  }
  return true;
}

/**
 * Rule C — Strict Same-Pack Triple Anti-Duplication:
 * Guarantees that ALL cards pulled together in a pack (e.g. 5 displayed cards in `lastPull`) have:
 *  - 5 / 5 completely unique `faceIdx` (ZERO duplicate faces!)
 *  - 5 / 5 completely unique `bodyIdx` (ZERO duplicate outfits!)
 *  - 5 / 5 completely unique `headgear` (ZERO duplicate headgear!)
 *  - Strict gender compatibility on every swap (never mixes male/female faces with mismatched gendered outfits!)
 *  - Procedural citizens avoid colliding with the 500 historical table AND any existing roster/spirit combos!
 *  - Persists resolved `appearance` directly onto each `PersonCard` so the card keeps the EXACT SAME look
 *    across Pack Reveal, Council, Dossier, and Battle Cut-In!
 */
export function assignPackVisualVariety(
  cards: readonly PersonCard[] | null | undefined,
  existingCards?: readonly PersonCard[] | null
): void {
  if (!cards || cards.length === 0) return;

  // Idempotent fast-path: if every card already has persisted, gender-valid, triple-unique appearance, keep it untouched!
  if (packAlreadySatisfiesTripleUniqueness(cards)) {
    for (const card of cards) {
      const persisted = normalizePersistedAppearance(card.appearance);
      if (persisted && card.uid) {
        packVarietyOverrides.set(card.uid, persisted);
      }
    }
    return;
  }

  const batchUids = new Set<string>(cards.map((c) => c?.uid).filter((u): u is string => Boolean(u)));
  const { occupiedCombos, occupiedPairs } = collectOccupiedAppearanceKeys(existingCards, batchUids);

  // Sort copy by rarity desc (brand-new SS/S historical legends get first pick of their canonical look!)
  const ordered = [...cards].sort((a, b) => {
    const rDiff = RARITY_PRIORITY[b.rarity] - RARITY_PRIORITY[a.rarity];
    if (rDiff !== 0) return rDiff;
    const aDup = a.isDuplicateShard ? 1 : 0;
    const bDup = b.isDuplicateShard ? 1 : 0;
    return aDup - bDup;
  });

  const usedFaces = new Set<number>();
  const usedBodies = new Set<number>();
  const usedHeadgears = new Set<string>();
  const usedHarmonies = new Set<number>();

  for (let i = 0; i < ordered.length; i++) {
    const card = ordered[i];
    if (!card) continue;

    if (card.uid) packVarietyOverrides.delete(card.uid);

    const base = resolveCanonicalBasePaperDoll(card);
    const role = resolveHeroArchetype(card);
    const seed = (getHeroSeed(card) ^ Math.imul(i + 1, 2654435761)) >>> 0;
    const gender: 'm' | 'f' = card.avatar?.gender || MODULAR_FACES[base.faceIdx]?.gender || 'm';
    const isHistorical = card.kind === 'hero' && Boolean(card.templateId || card.avatar?.heroIconId);

    // 1. Face selection (strictly unique in pack + strict gender match)
    let faceIdx = base.faceIdx;
    const baseFaceMeta = MODULAR_FACES[faceIdx];
    const faceNeedsSwap =
      !baseFaceMeta || baseFaceMeta.gender !== gender || usedFaces.has(faceIdx);

    if (faceNeedsSwap) {
      const sameGenderFaces = MODULAR_FACES.filter((f) => f.gender === gender && !usedFaces.has(f.index)).sort(
        (a, b) => scoreFaceForCard(b, card, role, seed) - scoreFaceForCard(a, card, role, seed)
      );
      if (sameGenderFaces.length > 0) {
        faceIdx = sameGenderFaces[0].index;
      } else {
        const anyUnusedFace = MODULAR_FACES.find((f) => !usedFaces.has(f.index));
        if (anyUnusedFace) faceIdx = anyUnusedFace.index;
      }
    }

    // 2. Body selection (strictly unique in pack + strict gender compatibility + prefer pair-fresh for citizens)
    let bodyIdx = base.bodyIdx;
    const baseBodyMeta = MODULAR_BODIES[bodyIdx];
    const bodyNeedsSwap =
      !baseBodyMeta ||
      !isBodyGenderCompatible(baseBodyMeta, gender) ||
      usedBodies.has(bodyIdx) ||
      (!isHistorical && occupiedPairs.has(`${faceIdx}:${bodyIdx}`));

    if (bodyNeedsSwap) {
      const eligibleBodies = MODULAR_BODIES.filter(
        (b) => isBodyGenderCompatible(b, gender) && !usedBodies.has(b.index)
      ).sort((a, b) => {
        const aFresh = !isHistorical && !occupiedPairs.has(`${faceIdx}:${a.index}`) ? 120 : 0;
        const bFresh = !isHistorical && !occupiedPairs.has(`${faceIdx}:${b.index}`) ? 120 : 0;
        return scoreBodyForCard(b, card, role, seed) + bFresh - (scoreBodyForCard(a, card, role, seed) + aFresh);
      });
      if (eligibleBodies.length > 0) {
        bodyIdx = eligibleBodies[0].index;
      } else {
        const anyUnusedBody = MODULAR_BODIES.find((b) => !usedBodies.has(b.index));
        if (anyUnusedBody) bodyIdx = anyUnusedBody.index;
      }
    }

    // 3. Headgear selection (strictly unique in pack + avoid occupiedCombos for citizens/swapped cards)
    const faceMeta = MODULAR_FACES[faceIdx] ?? MODULAR_FACES[0];
    const hgCandidates = getHeadgearCandidatesForProfile(card.region, role, card.rarity, faceMeta, seed);
    const orderedHg: HeadgearId[] = [];
    if (isHistorical && faceIdx === base.faceIdx && bodyIdx === base.bodyIdx && !orderedHg.includes(base.headgear)) {
      orderedHg.push(base.headgear);
    }
    for (const hg of hgCandidates) {
      if (hg && !orderedHg.includes(hg)) orderedHg.push(hg);
    }
    for (const hg of MODULAR_HEADGEAR_IDS) {
      if (!orderedHg.includes(hg)) orderedHg.push(hg);
    }

    let headgear: HeadgearId = orderedHg[0] ?? 'none';
    let pickedHg = false;

    // Pass A: Strictly unused in pack AND combo-fresh (for non-canonical or citizen cards)
    for (const hg of orderedHg) {
      if (usedHeadgears.has(hg)) continue;
      const comboKey = `${faceIdx}:${bodyIdx}:${hg}`;
      const isCanonicalHistorical =
        isHistorical && faceIdx === base.faceIdx && bodyIdx === base.bodyIdx && hg === base.headgear;
      if (isCanonicalHistorical || !occupiedCombos.has(comboKey)) {
        headgear = hg;
        pickedHg = true;
        break;
      }
    }

    // Pass B: Guarantee same-pack headgear uniqueness even if combo space is crowded
    if (!pickedHg) {
      const firstUnusedHg = orderedHg.find((hg) => !usedHeadgears.has(hg));
      if (firstUnusedHg) headgear = firstUnusedHg;
    }

    // 4. Harmony selection
    let harmonyIdx = base.harmonyIdx;
    if (usedHarmonies.has(harmonyIdx)) {
      for (let step = 1; step <= OCTOPATH_HARMONIES.length; step++) {
        const cand = (harmonyIdx + step) % OCTOPATH_HARMONIES.length;
        if (!usedHarmonies.has(cand)) {
          harmonyIdx = cand;
          break;
        }
      }
    }

    usedFaces.add(faceIdx);
    usedBodies.add(bodyIdx);
    usedHeadgears.add(headgear);
    usedHarmonies.add(harmonyIdx);

    const doll: ResolvedPaperDoll = { faceIdx, bodyIdx, headgear, harmonyIdx };
    occupiedPairs.add(getAppearancePairKey(doll));
    occupiedCombos.add(getAppearanceComboKey(doll));

    // Persist directly onto the PersonCard so look NEVER drifts across Pack, Council, Dossier, or Battle!
    card.appearance = doll;
    if (card.uid) {
      packVarietyOverrides.set(card.uid, doll);
    }
  }

  // Cap override map size to keep memory bounded across long sessions
  while (packVarietyOverrides.size > 256) {
    const oldest = packVarietyOverrides.keys().next().value;
    if (oldest !== undefined) packVarietyOverrides.delete(oldest);
    else break;
  }
}

// ============================================================================
// 4. Atlas Lookup Helpers & Legacy Compatibility
// ============================================================================

export function lookupFacesAtlas(
  images: Record<string, HTMLImageElement> | null | undefined
): HTMLImageElement | null {
  if (!images) return null;
  for (const key of ['pixel_faces_atlas', 'faces_atlas']) {
    const img = images[key];
    if (isDrawableImage(img)) return img;
  }
  return null;
}

export function lookupBodiesAtlas(
  images: Record<string, HTMLImageElement> | null | undefined
): HTMLImageElement | null {
  if (!images) return null;
  for (const key of ['pixel_bodies_atlas', 'bodies_atlas']) {
    const img = images[key];
    if (isDrawableImage(img)) return img;
  }
  return null;
}

export function lookupArchetypeImage(
  archetype: PixelArchetypeKey,
  images: Record<string, HTMLImageElement> | null | undefined
): HTMLImageElement | null {
  if (!images) return null;
  // Prefer modular atlases first!
  const faces = lookupFacesAtlas(images);
  const bodies = lookupBodiesAtlas(images);
  if (faces && bodies) return bodies;

  for (const key of [`pixel_archetype_${archetype}`, `archetype_${archetype}`, `pixel_${archetype}`, archetype]) {
    const img = images[key];
    if (isDrawableImage(img)) return img;
  }
  return null;
}

export function hasPixelArchetypeImage(
  card: PersonCard,
  images: Record<string, HTMLImageElement> | null | undefined
): boolean {
  if (lookupFacesAtlas(images) && lookupBodiesAtlas(images)) return true;
  return lookupArchetypeImage(resolveHeroArchetype(card), images) !== null;
}

// ============================================================================
// 5. Curated Octopath Harmonies & Garment-Only Safe Body Tinting
// ============================================================================

interface OctopathHarmony {
  targetHue: number;
  hueBlend: number;
  satScale: number;
  lumBias: number;
  accentRgb: [number, number, number];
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
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  else if (max === gn) h = ((bn - rn) / d + 2) * 60;
  else h = ((rn - gn) / d + 4) * 60;
  return [h, s, l];
}

function hueToRgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s <= 0.001) {
    const v = Math.round(Math.max(0, Math.min(1, l)) * 255);
    return [v, v, v];
  }
  const hn = (((h % 360) + 360) % 360) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(Math.max(0, Math.min(1, hueToRgb(p, q, hn + 1 / 3))) * 255),
    Math.round(Math.max(0, Math.min(1, hueToRgb(p, q, hn))) * 255),
    Math.round(Math.max(0, Math.min(1, hueToRgb(p, q, hn - 1 / 3))) * 255),
  ];
}

function lerpAngleDeg(from: number, to: number, t: number): number {
  const diff = ((to - from + 540) % 360) - 180;
  return (from + diff * t + 360) % 360;
}

/**
 * Safely shifts ONLY cool-jewel / deep-crimson cloth pixels on a headless body cell
 * (NEVER touches faces, skin, leather, wood, bronze, gold, or dark-sepia outlines!).
 */
function buildTintedBodyCell(
  bodiesAtlas: HTMLImageElement,
  body: ModularBodyMeta,
  harmonyIdx: number
): HTMLCanvasElement {
  const S = BODIES_ATLAS_CELL;
  const c = create2DCanvas(S, S);
  const ctx = get2DContext(c);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(bodiesAtlas, body.sx, body.sy, S, S, 0, 0, S, S);

  const harmony = OCTOPATH_HARMONIES[harmonyIdx % OCTOPATH_HARMONIES.length];
  if (harmony.targetHue < 0) return c;

  try {
    const imgData = ctx.getImageData(0, 0, S, S);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const [hue, sat, lum] = rgbToHsl(r, g, b);
      if (lum < 0.20 || lum > 0.84 || sat < 0.16) continue;

      const isCoolCloth = hue >= 92 && hue <= 326 && sat >= 0.20;
      const isDeepCrimsonCloth =
        (hue >= 326 || hue <= 12) &&
        sat >= 0.36 &&
        r >= 82 &&
        r - g >= 34 &&
        g < r * 0.55 &&
        b < r * 0.66;

      if (isCoolCloth || isDeepCrimsonCloth) {
        const nh = lerpAngleDeg(hue, harmony.targetHue, harmony.hueBlend);
        const ns = Math.max(0.16, Math.min(0.76, sat * harmony.satScale));
        const nl = Math.max(0.18, Math.min(0.78, lum + harmony.lumBias));
        const [nr, ng, nb] = hslToRgb(nh, ns, nl);
        data[i] = nr;
        data[i + 1] = ng;
        data[i + 2] = nb;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Host blocked getImageData: keep crisp native colors
  }
  return c;
}

/** Applies warm Octopath top-right sunlit 1px rim-light glint on a composited 128×144 hero canvas. */
function applySunlitRimLight(canvas: HTMLCanvasElement, rarity: Rarity): void {
  const boost = rarity === 'SS' ? 0.24 : rarity === 'S' ? 0.18 : 0.11;
  try {
    const ctx = get2DContext(canvas);
    const w = canvas.width;
    const h = canvas.height;
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const rimR = rarity === 'S' ? 236 : 255;
    const rimG = rarity === 'S' ? 210 : 242;
    const rimB = rarity === 'S' ? 255 : 196;

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const o = (y * w + x) * 4;
        if (data[o + 3] < 128) continue;
        const lum = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
        if (lum < 48) continue;
        const trA = data[((y - 1) * w + (x + 1)) * 4 + 3];
        const rA = data[(y * w + (x + 1)) * 4 + 3];
        if (trA < 128 && rA < 128) {
          data[o] = Math.min(255, Math.round(data[o] + (rimR - data[o]) * boost));
          data[o + 1] = Math.min(255, Math.round(data[o + 1] + (rimG - data[o + 1]) * boost));
          data[o + 2] = Math.min(255, Math.round(data[o + 2] + (rimB - data[o + 2]) * boost));
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // ignore if getImageData unavailable
  }
}

// ============================================================================
// 6. 28 Crisp Integer-Pixel Modular Headgear, Eyewear & Ornament Overlays
// ============================================================================

const PIXEL_PALETTE: Record<string, string> = {
  o: '#231715', // Octopath dark-sepia outline
  g: '#f5b82e', // rich antique gold
  h: '#fff4b8', // bright gold highlight
  s: '#9a5b13', // shadow gold
  v: '#c084fc', // royal amethyst
  l: '#f3e8ff', // pale starlight
  p: '#6b21a8', // deep violet
  c: '#dc2626', // imperial crimson
  r: '#fca5a5', // crimson highlight
  m: '#7f1d1d', // dark crimson shadow
  t: '#22d3ee', // scholar cyan
  b: '#cbd5e1', // steel silver
  d: '#64748b', // steel shadow
  e: '#34d399', // emerald / jade
  f: '#065f46', // deep jade shadow
  w: '#fef3c7', // parchment / ivory
  n: '#1e293b', // navy / slate
  k: '#334155', // mid navy
  u: '#92400e', // leather / bronze
  y: '#d97706', // amber lens
  a: '#fb7185', // blossom pink
};

function stampPixelSprite(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  ox: number,
  oy: number
): void {
  const rx = Math.round(ox);
  const ry = Math.round(oy);
  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '.' || ch === ' ') continue;
      const color = PIXEL_PALETTE[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(rx + c, ry + r, 1, 1);
    }
  }
}

interface HeadgearSpriteDef {
  anchor: 'crown' | 'forehead' | 'eyes' | 'collar' | 'halo';
  dy: number;
  rows: readonly string[];
}

const HEADGEAR_SPRITES: Record<Exclude<HeadgearId, 'none'>, HeadgearSpriteDef> = {
  golden_laurel: {
    anchor: 'forehead',
    dy: -1,
    rows: [
      '....oo.........oo....',
      '..oohgo.......oghho..',
      '.ohggso.......osgggo.',
      'oohgso.........osghoo',
      '.oogo..oo...oo..ogoo.',
      '..oo..ohgo.ogho..oo..',
      '.......ooooooo.......',
    ],
  },
  imperial_crown: {
    anchor: 'crown',
    dy: -5,
    rows: [
      '........oho........',
      '..o....ohgho....o..',
      '.oho..oogcgoo..oho.',
      '.ogooooogggooooogo.',
      '.ogcggggghgggggcgo.',
      '..ohgggggggggggho..',
      '..osgggogggogggso..',
      '..ooooooooooooooo..',
    ],
  },
  mian_crown: {
    anchor: 'crown',
    dy: -4,
    rows: [
      '.ooooooooooooooooooooo.',
      'ohgggggggggggggggggggho',
      'onnnnnnnnnnnnnnnnnnnnno',
      '.oo.e.ooogggggooo.e.oo.',
      '..w...oohggggghoo...w..',
      '..e...ooossssssoo...e..',
      '..w.....ooooooo.....w..',
    ],
  },
  plumed_helm: {
    anchor: 'crown',
    dy: -6,
    rows: [
      '......ooooooo......',
      '....oorrcccccoo....',
      '...orccrccccccoo...',
      '...occcmmccccmmo...',
      '....ooogggggooo....',
      '...oohggggggghoo...',
      '..oogggggggggggoo..',
      '..oosssgggggsssoo..',
      '...ooooooooooooo...',
    ],
  },
  scholar_cap: {
    anchor: 'crown',
    dy: -4,
    rows: [
      '.......ooooooo.......',
      '......onknnnnko......',
      '.....onnnngnnnno.....',
      'oooooonnnghgnooooooo.',
      'onknnnnnngggnnnnnnkno',
      'oooooonnnnnnnnnooooo.',
      '......ooooooooo......',
    ],
  },
  feathered_hat: {
    anchor: 'crown',
    dy: -5,
    rows: [
      '.............ooo...',
      '............owwwo..',
      '.....oooooooowwo...',
      '...oomcccccmowoo...',
      '..omcccrccccmoo....',
      '.oomccccccccccoo...',
      'oohgggggggggggghoo.',
      '.oooooooooooooooo..',
    ],
  },
  jeweled_tiara: {
    anchor: 'crown',
    dy: -3,
    rows: [
      '.......ooo.......',
      '.....oohlhoo.....',
      '...oohgvgghoo....',
      '..ohggvplvgggo...',
      '..osggggggggso...',
      '...oooooooooo....',
    ],
  },
  jade_hairpin: {
    anchor: 'crown',
    dy: -2,
    rows: [
      '............oooo...',
      '...........oeehho..',
      '....oooooooeefeeo..',
      '...ohggggggeeoo....',
      '....oooooo.o.g.....',
      '.............e.....',
    ],
  },
  brass_goggles: {
    anchor: 'forehead',
    dy: 0,
    rows: [
      '..oooooo...oooooo..',
      '.ouhggguo.ouhggguo.',
      'ougtwwtguoougtwwtgu',
      'ougyttgyuoougyttgyu',
      '.ougggguo.ougggguo.',
      '..oooooo...oooooo..',
    ],
  },
  royal_halo: {
    anchor: 'halo',
    dy: 0,
    rows: [
      '........ooooooo........',
      '.....ooohhhhhhhooo.....',
      '...oohgsoooooosghoo....',
      '..ohgso.........osgho..',
      '.ohgo.............ogho.',
      '.ogo...............ogo.',
    ],
  },
  desert_keffiyeh: {
    anchor: 'crown',
    dy: -4,
    rows: [
      '....ooooooooooooo....',
      '..oowwwwwwwwwwwwwoo..',
      '.oohggggggggggggghoo.',
      '.oonnnnnnnnnnnnnnnoo.',
      '.oohggggggggggggghoo.',
      '..oo.............oo..',
    ],
  },
  starlight_diadem: {
    anchor: 'forehead',
    dy: -2,
    rows: [
      '........o........',
      '.......olo.......',
      '..oo..olvlo..oo..',
      '.obboobvvvboobbo.',
      '..oobbdpppdbboo..',
      '....ooooooooo....',
    ],
  },
  round_glasses: {
    anchor: 'eyes',
    dy: -2,
    rows: [
      '.ggggg...ggggg.',
      'g.....ggg.....g',
      'g..h.......h..g',
      'g.............g',
      '.ggggg...ggggg.',
    ],
  },
  monocle: {
    anchor: 'eyes',
    dy: -2,
    rows: [
      '.........ggggg.',
      '........g.....g',
      '........g..h..g',
      '........g.....g',
      '.........gggggg',
      '..............g',
      '.............g.',
    ],
  },
  tricorne_hat: {
    anchor: 'crown',
    dy: -4,
    rows: [
      '.......ooooooo.......',
      '.....oonknnnnkoo.....',
      '...oonnnngggnnnnoo...',
      '.oonnnnnngcgnnnnnnoo.',
      'oohggggggggggggggghoo',
      'onnnnnnnnnnnnnnnnnnno',
      '.ooooooooooooooooooo.',
    ],
  },
  pharaoh_nemes: {
    anchor: 'forehead',
    dy: -4,
    rows: [
      '.......ooo.......',
      '......ohgho......',
      '....ooogcgooo....',
      '..oohgttggttghoo.',
      '.oogttggggggttgoo',
      '..ooooooooooooo..',
    ],
  },
  sun_plume_crown: {
    anchor: 'crown',
    dy: -5,
    rows: [
      '..o....o.o....o..',
      '.oeo..oohho..oeo.',
      '.oeooohggghoooeo.',
      '..ooohggcgghooo..',
      '..oohggggggghoo..',
      '..oosgggsgggsso..',
      '...ooooooooooo...',
    ],
  },
  floral_wreath: {
    anchor: 'forehead',
    dy: -2,
    rows: [
      '...ooo.....ooo...',
      '..oeeao...oaeeo..',
      '.oefaeeo.oeeafeo.',
      '.oeeoeeaoaeeoeeo.',
      '..oo..ooooo..oo..',
    ],
  },
  war_circlet: {
    anchor: 'forehead',
    dy: 0,
    rows: [
      '......ooooo......',
      '..oooobhgbboooo..',
      '.obddbggcggbddbo.',
      '..oooobddbbbooo..',
      '......ooooo......',
    ],
  },
  turban_jewel: {
    anchor: 'crown',
    dy: -5,
    rows: [
      '......ooooooo......',
      '....oowwwhwwwoo....',
      '...owwwwohoowwwo...',
      '..owwwwohchhowwwo..',
      '..owggwogggowggwo..',
      '..oowwwwwwwwwwwwo..',
      '...ooooooooooooo...',
    ],
  },
  shoulder_clasp: {
    anchor: 'collar',
    dy: 2,
    rows: [
      '..ooo...ooo..',
      '.ohgho.ohgho.',
      '.ogcgooogcgo.',
      '..ooohghooo..',
      '.....ooo.....',
    ],
  },
  samurai_kabuto: {
    anchor: 'crown',
    dy: -6,
    rows: [
      '.oo...........oo.',
      'ohgo.........ogho',
      '.oggo..ooo..oggo.',
      '..oggoohghooggo..',
      '...ooomcccmmoo...',
      '..oomcccccccmmo..',
      '..omccgggggccmo..',
      '..oonnnnnnnnnoo..',
      '...ooooooooooo...',
    ],
  },
  ottoman_plume: {
    anchor: 'crown',
    dy: -6,
    rows: [
      '.......ooo.......',
      '......owhwo......',
      '......owwwo......',
      '....oooghgooo....',
      '..ooeeefgfeeeoo..',
      '.oeehgggcgggheeo.',
      '.oeeefgggggfeeeo.',
      '..oohggggggghoo..',
      '...ooooooooooo...',
    ],
  },
  baroque_ribbon: {
    anchor: 'crown',
    dy: -4,
    rows: [
      '..oooo.....oooo..',
      '.orccro.o.orccro.',
      '.occccohgocccco..',
      '..omccogcgccmo...',
      '...ooohghooo.....',
      '.....o...o.......',
    ],
  },
  mayan_jade_headdress: {
    anchor: 'crown',
    dy: -6,
    rows: [
      '.o..o...o...o..o.',
      'oeooeo.oho.oeooeo',
      '.oeefoohghoofeeo.',
      '..ooeehggghheeoo.',
      '..oohggeeegghoo..',
      '..oosgggegggsso..',
      '...ooooooooooo...',
    ],
  },
  viking_winged_circlet: {
    anchor: 'forehead',
    dy: -3,
    rows: [
      '.oo...........oo.',
      'obbo.........obbo',
      'obdbo..ooo..obdbo',
      '.obbboohghoobbbo.',
      '..ooddgggggddoo..',
      '....ooooooooo....',
    ],
  },
  gilded_spectacles: {
    anchor: 'eyes',
    dy: -2,
    rows: [
      '.ohgho...ohgho.',
      'ogthtgohgothtgo',
      'ogtttgg.ggtttgo',
      '.ogggo...ogggo.',
      '..ooo.....ooo..',
    ],
  },
  imperial_medallion: {
    anchor: 'collar',
    dy: 2,
    rows: [
      '..ooo.....ooo..',
      '.ohgso...osgho.',
      '..oohgo.oghoo..',
      '....ohgcgho....',
      '....ogcrcgo....',
      '.....ohgho.....',
      '......ooo......',
    ],
  },
};

function drawModularHeadgear(
  ctx: CanvasRenderingContext2D,
  headgear: HeadgearId,
  faceOriginX: number,
  faceOriginY: number,
  face: ModularFaceMeta,
  collarWorldX: number,
  collarWorldY: number
): void {
  if (headgear === 'none') return;
  const def = HEADGEAR_SPRITES[headgear];
  if (!def) return;
  const sw = def.rows[0]?.length ?? 0;
  const cx = faceOriginX + face.centerX;

  let ox = Math.round(cx - sw / 2);
  let oy = faceOriginY + face.topY + def.dy;

  if (def.anchor === 'forehead') {
    oy = faceOriginY + face.topY + Math.round((face.eyeY - face.topY) * 0.42) + def.dy;
  } else if (def.anchor === 'eyes') {
    oy = faceOriginY + face.eyeY + def.dy;
  } else if (def.anchor === 'collar') {
    ox = Math.round(collarWorldX - sw / 2);
    oy = Math.round(collarWorldY + def.dy);
  } else if (def.anchor === 'halo') {
    oy = Math.max(1, faceOriginY + face.topY - 7);
  }

  stampPixelSprite(ctx, def.rows, ox, oy);
}

// ============================================================================
// 7. True 128×144 Modular Paper-Doll Compositor
// ============================================================================

interface CompositedHeroSprite {
  canvas: HTMLCanvasElement;
  headCenterX: number;
  headTopY: number;
  collarY: number;
}

/**
 * Composites `bodies_atlas` cell + `faces_atlas` cell + modular pixel headgear
 * onto a crisp 128×144 integer-pixel canvas (`imageSmoothingEnabled = false`).
 */
export function buildModularHeroSprite(
  card: PersonCard,
  images: Record<string, HTMLImageElement> | null | undefined
): CompositedHeroSprite | null {
  const facesAtlas = lookupFacesAtlas(images);
  const bodiesAtlas = lookupBodiesAtlas(images);
  if (!facesAtlas || !bodiesAtlas) return null;

  const doll = resolvePaperDoll(card);
  const face = MODULAR_FACES[doll.faceIdx] ?? MODULAR_FACES[0];
  const body = MODULAR_BODIES[doll.bodyIdx] ?? MODULAR_BODIES[0];

  const W = 128;
  const H = 144;
  const out = create2DCanvas(W, H);
  const ctx = get2DContext(out);
  ctx.imageSmoothingEnabled = false;

  // Position body centered so its collarX aligns to W/2 = 64 and boots sit near y = 140
  const bodyOx = Math.round(W / 2 - body.collarX);
  const bodyOy = 30;
  const collarWorldX = bodyOx + body.collarX;
  const collarWorldY = bodyOy + body.collarY;

  // Align face strictly so (face.centerX, face.chinY) lands on (collarWorldX, collarWorldY + 2)
  const faceOx = Math.round(collarWorldX - face.centerX);
  const faceOy = Math.round(collarWorldY - face.chinY + 2);

  // 1. Halo draws behind head if selected
  if (doll.headgear === 'royal_halo') {
    drawModularHeadgear(ctx, 'royal_halo', faceOx, faceOy, face, collarWorldX, collarWorldY);
  }

  // 2. Body (optionally garment-tinted on cloth pixels only, never touching skin/gold/outlines)
  const bodyCell = buildTintedBodyCell(bodiesAtlas, body, doll.harmonyIdx);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(bodyCell, bodyOx, bodyOy);

  // 3. Face from 4×9 faces_atlas.png (1:1 crisp integer pixel blit!)
  ctx.drawImage(
    facesAtlas,
    face.sx,
    face.sy,
    FACES_ATLAS_CELL,
    FACES_ATLAS_CELL,
    faceOx,
    faceOy,
    FACES_ATLAS_CELL,
    FACES_ATLAS_CELL
  );

  // 4. Modular pixel headgear / eyewear / collar ornament on top
  if (doll.headgear !== 'royal_halo') {
    drawModularHeadgear(ctx, doll.headgear, faceOx, faceOy, face, collarWorldX, collarWorldY);
  }

  // 5. Warm top-right Octopath sunlit rim-light across combined silhouette
  applySunlitRimLight(out, card.rarity);

  return {
    canvas: out,
    headCenterX: collarWorldX,
    headTopY: Math.max(0, faceOy + face.topY),
    collarY: collarWorldY,
  };
}

// ============================================================================
// 8. True Integer-Grid Octopath Architectural Backdrops (Bayer 4×4 Dithered!)
// ============================================================================

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function fillDitheredVerticalBand(
  ctx: CanvasRenderingContext2D,
  w: number,
  y0: number,
  y1: number,
  stops: readonly [number, number, number][]
): void {
  const span = Math.max(1, y1 - y0);
  const segs = stops.length - 1;
  for (let y = y0; y < y1; y++) {
    const t = ((y - y0) / span) * segs;
    const idx = Math.min(segs - 1, Math.floor(t));
    const frac = t - idx;
    const c0 = stops[idx];
    const c1 = stops[idx + 1];
    const hex0 = `rgb(${c0[0]},${c0[1]},${c0[2]})`;
    const hex1 = `rgb(${c1[0]},${c1[1]},${c1[2]})`;
    const rowB = BAYER4[y & 3];

    if (frac <= 0.04) {
      ctx.fillStyle = hex0;
      ctx.fillRect(0, y, w, 1);
      continue;
    }
    if (frac >= 0.96) {
      ctx.fillStyle = hex1;
      ctx.fillRect(0, y, w, 1);
      continue;
    }
    const thresh = Math.floor(frac * 16);
    for (let x = 0; x < w; x++) {
      ctx.fillStyle = rowB[x & 3] < thresh ? hex1 : hex0;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function drawPixelSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  coreColor: string,
  armColor: string,
  big: boolean
): void {
  ctx.fillStyle = armColor;
  ctx.fillRect(x - 1, y, 3, 1);
  ctx.fillRect(x, y - 1, 1, 3);
  if (big) {
    ctx.fillRect(x - 2, y, 1, 1);
    ctx.fillRect(x + 2, y, 1, 1);
    ctx.fillRect(x, y - 2, 1, 1);
    ctx.fillRect(x, y + 2, 1, 1);
  }
  ctx.fillStyle = coreColor;
  ctx.fillRect(x, y, 1, 1);
}

function drawOctopathPixelBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rarity: Rarity,
  seed: number,
  fullBody: boolean
): void {
  if (rarity === 'C') {
    fillDitheredVerticalBand(ctx, w, 0, h, [
      [212, 186, 146],
      [235, 214, 176],
      [246, 232, 200],
      [204, 182, 144],
    ]);
    const hillY = fullBody ? h - 42 : h - 22;
    ctx.fillStyle = '#9ca87a';
    for (let x = 0; x < w; x++) {
      const wave = Math.round(Math.sin((x + (seed % 23)) * 0.08) * 3 + Math.cos(x * 0.04) * 2);
      ctx.fillRect(x, hillY + wave, 1, h - (hillY + wave));
    }
    const wallY = fullBody ? h - 28 : h - 14;
    ctx.fillStyle = '#8d7458';
    ctx.fillRect(0, wallY, w, h - wallY);
    ctx.fillStyle = '#d9c5a0';
    ctx.fillRect(0, wallY, w, 2);
    ctx.fillStyle = '#6b5540';
    ctx.fillRect(0, wallY + 2, w, 1);
    ctx.fillStyle = '#745e47';
    for (let by = wallY + 4; by < h; by += 6) {
      ctx.fillRect(0, by, w, 1);
      const shift = ((by / 6) & 1) * 6;
      for (let bx = shift; bx < w; bx += 12) ctx.fillRect(bx, by - 4, 1, 5);
    }
    ctx.fillStyle = '#fffbeb';
    for (let i = 0; i < 6; i++) {
      const sx = w - 6 - ((seed + i * 17) % Math.floor(w * 0.65));
      const sy = 5 + ((seed + i * 11) % Math.floor(h * 0.45));
      ctx.fillRect(sx, sy, 1, 1);
    }
  } else if (rarity === 'B') {
    fillDitheredVerticalBand(ctx, w, 0, h, [
      [56, 118, 178],
      [96, 166, 218],
      [158, 212, 238],
      [94, 152, 194],
    ]);
    const seaY = fullBody ? h - 38 : h - 20;
    ctx.fillStyle = '#3b82b6';
    ctx.fillRect(0, seaY, w, h - seaY);
    ctx.fillStyle = '#bae6fd';
    for (let i = 0; i < 12; i++) {
      const rx = (seed * 3 + i * 19) % (w - 6);
      const ry = seaY + 2 + (i % 5) * 3;
      if (ry < h) ctx.fillRect(rx, ry, 3 + (i % 3), 1);
    }
    const colW = fullBody ? 10 : 7;
    for (const cx of [0, w - colW]) {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(cx, 0, colW, h);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(cx + (cx === 0 ? colW - 2 : 1), 0, 1, h);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(cx + (cx === 0 ? colW - 1 : 0), 0, 1, h);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(cx, 12, colW, 2);
      ctx.fillRect(cx, h - 18, colW, 2);
    }
    if (fullBody) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, h - 16, w, 16);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, h - 16, w, 2);
    }
  } else if (rarity === 'A') {
    fillDitheredVerticalBand(ctx, w, 0, h, [
      [11, 38, 52],
      [18, 62, 78],
      [25, 86, 102],
      [14, 44, 56],
    ]);
    const bookColors = ['#b45309', '#991b1b', '#0f766e', '#d97706', '#e2e8f0', '#6d28d9'];
    for (let sy = 10; sy < h - 16; sy += 14) {
      ctx.fillStyle = '#1b1412';
      ctx.fillRect(4, sy + 7, w - 8, 2);
      ctx.fillStyle = '#4a3525';
      ctx.fillRect(4, sy + 6, w - 8, 1);
      for (let bx = 6; bx < w - 8; bx += 3) {
        if ((bx + sy + seed) % 7 === 0) continue;
        const bh = 4 + ((bx * 3 + sy) % 3);
        ctx.fillStyle = bookColors[(bx + sy + seed) % bookColors.length];
        ctx.fillRect(bx, sy + 6 - bh, 2, bh);
        if ((bx + sy) % 4 === 0) {
          ctx.fillStyle = '#fde68a';
          ctx.fillRect(bx, sy + 6 - bh + 1, 2, 1);
        }
      }
    }
    for (let y = 0; y < Math.min(46, h); y++) {
      for (let x = Math.max(0, w - 46); x < w; x++) {
        const dist = Math.hypot(x - (w - 8), y - 8);
        if (dist < 32) {
          const inten = (1 - dist / 32) * 0.55;
          if (BAYER4[y & 3][x & 3] < Math.floor(inten * 16)) {
            ctx.fillStyle = dist < 12 ? '#fde68a' : '#2dd4bf';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
    if (fullBody) {
      ctx.fillStyle = '#172a34';
      ctx.fillRect(0, h - 16, w, 16);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(0, h - 16, w, 1);
    }
  } else if (rarity === 'S') {
    fillDitheredVerticalBand(ctx, w, 0, h, [
      [26, 12, 54],
      [48, 22, 92],
      [76, 36, 134],
      [34, 16, 68],
    ]);
    const cx = Math.floor(w / 2);
    const glassBot = fullBody ? h - 22 : h - 6;
    for (let y = 4; y < glassBot; y++) {
      for (let x = 8; x < w - 8; x++) {
        const dx = Math.abs(x - cx);
        if (y < 4 + (dx * dx / (w * 0.42)) * 0.35) continue;
        const diagA = (x + y) % 10;
        const diagB = (x - y + 256) % 10;
        if (diagA === 0 || diagB === 0) {
          ctx.fillStyle = '#1e1036';
          ctx.fillRect(x, y, 1, 1);
        } else if ((x + y) % 20 < 10 && ((x + y) & 1) === 0 && BAYER4[y & 3][x & 3] < 4) {
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    for (let i = 0; i < 8; i++) {
      const sx = 8 + ((seed * 5 + i * 23) % (w - 16));
      const sy = 6 + ((seed * 3 + i * 13) % Math.floor(h * 0.58));
      drawPixelSparkle(ctx, sx, sy, '#faf5ff', '#c084fc', i % 3 === 0);
    }
    if (fullBody) {
      ctx.fillStyle = '#241042';
      ctx.fillRect(0, h - 18, w, 18);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(0, h - 18, w, 1);
      ctx.fillStyle = '#e9d5ff';
      ctx.fillRect(8, h - 16, w - 16, 1);
    }
  } else {
    // SS: Imperial Obsidian-Gold Sunlit Colonnade
    fillDitheredVerticalBand(ctx, w, 0, h, [
      [22, 16, 12],
      [46, 30, 16],
      [78, 50, 20],
      [30, 20, 14],
    ]);
    const colW = fullBody ? 12 : 8;
    for (const cx of [0, w - colW]) {
      ctx.fillStyle = '#3b2818';
      ctx.fillRect(cx, 0, colW, h);
      ctx.fillStyle = '#855826';
      ctx.fillRect(cx + 2, 0, 2, h);
      ctx.fillStyle = '#d99a2e';
      ctx.fillRect(cx + (cx === 0 ? colW - 2 : 1), 0, 1, h);
      ctx.fillStyle = '#1c120b';
      ctx.fillRect(cx + (cx === 0 ? colW - 1 : 0), 0, 1, h);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(cx, 8, colW, 2);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(cx, 8, colW, 1);
    }
    for (let y = 0; y < h; y++) {
      for (let x = colW; x < w - colW; x++) {
        const diag = x + y * 0.72;
        const best = Math.min(Math.abs(diag - w * 0.86), Math.abs(diag - w * 1.18), Math.abs(diag - w * 0.56));
        if (best < 10) {
          const strength = (1 - best / 10) * (1 - y / (h * 1.25)) * 0.65;
          if (BAYER4[y & 3][x & 3] < Math.floor(strength * 16)) {
            ctx.fillStyle = best < 3.5 ? '#fef3c7' : '#f59e0b';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
    const haloCx = Math.floor(w / 2);
    const haloCy = fullBody ? 38 : 30;
    const haloR = fullBody ? 24 : 21;
    for (let y = haloCy - haloR; y <= haloCy + haloR; y++) {
      for (let x = haloCx - haloR; x <= haloCx + haloR; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const d = Math.hypot(x - haloCx, y - haloCy);
        if (d >= haloR - 1.5 && d <= haloR + 0.6 && ((x + y) & 1) === 0) {
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    for (let i = 0; i < 11; i++) {
      const sx = colW + 2 + ((seed * 7 + i * 29) % (w - colW * 2 - 4));
      const sy = 5 + ((seed * 5 + i * 17) % Math.floor(h * 0.72));
      drawPixelSparkle(ctx, sx, sy, '#fffbeb', '#f59e0b', i % 3 === 0);
    }
    if (fullBody) {
      ctx.fillStyle = '#241812';
      ctx.fillRect(0, h - 18, w, 18);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, h - 18, w, 2);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(0, h - 18, w, 1);
    }
  }
}

// ============================================================================
// 9. Rarity Crests, Relic Micro-Badges & Pure Pixel Silhouette Fallback
// ============================================================================

const SS_CROWN_CREST: readonly string[] = [
  '......oho......',
  '..o..ohgho..o..',
  '.oho.ogcgo.oho.',
  '.ogooogggooogo.',
  '..ohgggggggho..',
  '..osgggggggso..',
  '...ooooooooo...',
];

const S_STAR_CREST: readonly string[] = [
  '.....o.....',
  '....olo....',
  '..o.ovvo.o.',
  '.olovlvvolo',
  '..o.ovpo.o.',
  '....opo....',
  '.....o.....',
];

const RELIC_BADGES: Record<PixelArchetypeKey, readonly string[]> = {
  emperor: ['...ooo...','..ohgho..','.ogocogo.','.oggggso.','..ogsso..','...ogo...','...ogo...','..ohgho..','...ooo...'],
  general: ['......oo.','.....obbo','....obdbo','...obdbo.','.ooobdo..','.ohgho...','..ogo....','.ogso....','.ooo.....'],
  scholar: ['..ooooo..','.owwwwwo.','.owtwwwo.','.owwwtwo.','.owttwwo.','.owwwwwo.','..ogggo..','...oso...','.........'],
  merchant: ['..ooooo..','.ohgggho.','.oghhhgo.','.oghggho.','.oggggso.','.ogsssso.','..ooooo..','.........','.........'],
  artisan: ['...ooo...','..ogggo..','.ogohogo.','.ogooo.o.','..oggso..','...oso...','...oso...','..osss...','..oooo...'],
  oracle: ['...ooo...','..ogggo..','.oghlhgo.','.oglhlgo.','.oghlhgo.','..ogggo..','...oso...','..ooooo..','.........'],
  warden: ['....ooo..','...oeeeo.','..oeegeo.','.oeeggeo.','.oeegeo..','..oeeo...','...oo....','.........','.........'],
  pioneer: ['....oo...','...ohgo..','..ohghgo.','..oghgso.','..ohghgo.','...ogso..','...ogo...','...oso...','...ooo...'],
};

function drawPixelFallbackHero(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  harmony: OctopathHarmony,
  fullBody: boolean
): void {
  const cx = Math.floor(w / 2);
  const [ar, ag, ab] = harmony.accentRgb;
  const cloakMain = `rgb(${Math.round(ar * 0.62)},${Math.round(ag * 0.62)},${Math.round(ab * 0.62)})`;
  const cloakHi = `rgb(${Math.min(255, Math.round(ar * 0.92))},${Math.min(255, Math.round(ag * 0.92))},${Math.min(255, Math.round(ab * 0.92))})`;
  const topY = fullBody ? 24 : 16;
  ctx.fillStyle = '#231715';
  ctx.fillRect(cx - 11, topY - 1, 22, 24);
  ctx.fillStyle = '#5c4033';
  ctx.fillRect(cx - 10, topY, 20, 8);
  ctx.fillStyle = '#e6b88a';
  ctx.fillRect(cx - 9, topY + 7, 18, 15);
  ctx.fillStyle = '#c48d60';
  ctx.fillRect(cx - 9, topY + 18, 18, 4);
  ctx.fillStyle = '#231715';
  ctx.fillRect(cx - 5, topY + 12, 2, 3);
  ctx.fillRect(cx + 3, topY + 12, 2, 3);
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(cx - 5, topY + 12, 1, 1);
  ctx.fillRect(cx + 3, topY + 12, 1, 1);

  const bodyY = topY + 23;
  const bodyH = fullBody ? h - bodyY - 16 : h - bodyY;
  ctx.fillStyle = '#231715';
  ctx.fillRect(cx - 21, bodyY, 42, bodyH);
  ctx.fillStyle = cloakMain;
  ctx.fillRect(cx - 20, bodyY + 1, 40, bodyH - 2);
  ctx.fillStyle = cloakHi;
  ctx.fillRect(cx + 2, bodyY + 1, 16, Math.min(22, bodyH - 4));
  ctx.fillStyle = '#f5b82e';
  ctx.fillRect(cx - 10, bodyY + 1, 20, 3);
}

// ============================================================================
// 10. LRU Portrait Cache & Public API
// ============================================================================

const PORTRAIT_CACHE_MAX = 160;
const portraitCache = new Map<string, HTMLCanvasElement>();

function cacheGet(key: string): HTMLCanvasElement | undefined {
  const hit = portraitCache.get(key);
  if (hit) {
    portraitCache.delete(key);
    portraitCache.set(key, hit);
  }
  return hit;
}

function cacheSet(key: string, canvas: HTMLCanvasElement): void {
  if (portraitCache.has(key)) portraitCache.delete(key);
  portraitCache.set(key, canvas);
  while (portraitCache.size > PORTRAIT_CACHE_MAX) {
    const oldest = portraitCache.keys().next().value;
    if (oldest !== undefined) portraitCache.delete(oldest);
    else break;
  }
}

export function clearPixelPortraitCache(): void {
  portraitCache.clear();
}

/**
 * Renders a crisp Octopath HD-2D integer-grid modular portrait headshot (default `192×192`,
 * exact 2× nearest-neighbor upscale from a `96×96` true pixel-art composition).
 */
export function renderPixelHeadshotCanvas(
  card: PersonCard,
  images: Record<string, HTMLImageElement> | null | undefined,
  size = 192
): HTMLCanvasElement {
  const outSize = Math.max(48, Math.round(size));
  const archetype = resolveHeroArchetype(card);
  const doll = resolvePaperDoll(card);
  const hasModular = Boolean(lookupFacesAtlas(images) && lookupBodiesAtlas(images));
  const seed = getHeroSeed(card);
  const cacheKey = `v6hs|${card.uid}|${card.templateId || ''}|${card.rarity}|${doll.faceIdx}|${doll.bodyIdx}|${doll.headgear}|${doll.harmonyIdx}|${hasModular ? 1 : 0}|${outSize}`;

  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const BUF = 96;
  const buf = create2DCanvas(BUF, BUF);
  const bctx = get2DContext(buf);
  bctx.imageSmoothingEnabled = false;

  // 1. Octopath pixel architectural backdrop
  drawOctopathPixelBackdrop(bctx, BUF, BUF, card.rarity, seed, false);

  // 2. Crisp 1:1 modular paper-doll hero (crown/hat + expressive face + ornate shoulders + upper relic)
  const hero = buildModularHeroSprite(card, images);
  if (hero) {
    const cropSize = 92;
    const sx = Math.max(0, Math.min(hero.canvas.width - cropSize, Math.round(hero.headCenterX - cropSize / 2)));
    const sy = Math.max(0, Math.min(hero.canvas.height - cropSize, Math.round(hero.headTopY - 12)));
    bctx.imageSmoothingEnabled = false;
    bctx.drawImage(hero.canvas, sx, sy, cropSize, cropSize, 2, 4, cropSize, cropSize);
  } else {
    drawPixelFallbackHero(bctx, BUF, BUF, OCTOPATH_HARMONIES[doll.harmonyIdx % OCTOPATH_HARMONIES.length], false);
  }

  // 3. Rarity crest (top-center) & vocation micro-relic badge (bottom-right)
  if (card.rarity === 'SS') {
    stampPixelSprite(bctx, SS_CROWN_CREST, Math.floor((BUF - 15) / 2), 1);
  } else if (card.rarity === 'S') {
    stampPixelSprite(bctx, S_STAR_CREST, Math.floor((BUF - 11) / 2), 1);
  }

  const badge = RELIC_BADGES[archetype];
  if (badge) {
    bctx.fillStyle = 'rgba(20, 14, 12, 0.76)';
    bctx.fillRect(BUF - 13, BUF - 13, 11, 11);
    bctx.fillStyle = card.rarity === 'SS' ? '#f5b82e' : card.rarity === 'S' ? '#c084fc' : '#94a3b8';
    bctx.fillRect(BUF - 13, BUF - 13, 11, 1);
    bctx.fillRect(BUF - 13, BUF - 3, 11, 1);
    bctx.fillRect(BUF - 13, BUF - 13, 1, 11);
    bctx.fillRect(BUF - 3, BUF - 13, 1, 11);
    stampPixelSprite(bctx, badge, BUF - 12, BUF - 12);
  }

  const out = create2DCanvas(outSize, outSize);
  const octx = get2DContext(out);
  octx.imageSmoothingEnabled = false;
  octx.drawImage(buf, 0, 0, BUF, BUF, 0, 0, outSize, outSize);

  cacheSet(cacheKey, out);
  return out;
}

/**
 * Renders a crisp Octopath HD-2D integer-grid modular full-body portrait (default `224×280`,
 * clean nearest-neighbor upscale from a `128×160` true pixel-art composition).
 */
export function renderPixelFullBodyCanvas(
  card: PersonCard,
  images: Record<string, HTMLImageElement> | null | undefined,
  w = 224,
  h = 280
): HTMLCanvasElement {
  const outW = Math.max(64, Math.round(w));
  const outH = Math.max(80, Math.round(h));
  const archetype = resolveHeroArchetype(card);
  const doll = resolvePaperDoll(card);
  const hasModular = Boolean(lookupFacesAtlas(images) && lookupBodiesAtlas(images));
  const seed = getHeroSeed(card);
  const cacheKey = `v6fb|${card.uid}|${card.templateId || ''}|${card.rarity}|${doll.faceIdx}|${doll.bodyIdx}|${doll.headgear}|${doll.harmonyIdx}|${hasModular ? 1 : 0}|${outW}x${outH}`;

  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const BUF_W = 128;
  const BUF_H = 160;
  const buf = create2DCanvas(BUF_W, BUF_H);
  const bctx = get2DContext(buf);
  bctx.imageSmoothingEnabled = false;

  // 1. Octopath full-body architectural pixel backdrop
  drawOctopathPixelBackdrop(bctx, BUF_W, BUF_H, card.rarity, seed, true);

  // 2. Dithered warm pixel ground shadow beneath the hero's boots
  const shCx = 64;
  const shCy = 148;
  for (let sy = shCy - 4; sy <= shCy + 4; sy++) {
    for (let sx = shCx - 30; sx <= shCx + 30; sx++) {
      const nx = (sx - shCx) / 30;
      const ny = (sy - shCy) / 4;
      const d = nx * nx + ny * ny;
      if (d <= 1 && (d < 0.55 || ((sx + sy) & 1) === 0)) {
        bctx.fillStyle = 'rgba(18, 12, 10, 0.55)';
        bctx.fillRect(sx, sy, 1, 1);
      }
    }
  }

  // 3. 1:1 pixel-aligned modular paper-doll sprite
  const hero = buildModularHeroSprite(card, images);
  if (hero) {
    const dx = Math.floor((BUF_W - hero.canvas.width) / 2);
    const dy = BUF_H - hero.canvas.height - 8;
    bctx.imageSmoothingEnabled = false;
    bctx.drawImage(hero.canvas, dx, dy);
  } else {
    drawPixelFallbackHero(bctx, BUF_W, BUF_H, OCTOPATH_HARMONIES[doll.harmonyIdx % OCTOPATH_HARMONIES.length], true);
  }

  // 4. Rarity crown/star crest & vocation micro-relic badge
  if (card.rarity === 'SS') {
    stampPixelSprite(bctx, SS_CROWN_CREST, Math.floor((BUF_W - 15) / 2), 2);
  } else if (card.rarity === 'S') {
    stampPixelSprite(bctx, S_STAR_CREST, Math.floor((BUF_W - 11) / 2), 2);
  }

  const badge = RELIC_BADGES[archetype];
  if (badge) {
    bctx.fillStyle = 'rgba(20, 14, 12, 0.78)';
    bctx.fillRect(BUF_W - 15, BUF_H - 15, 12, 12);
    bctx.fillStyle = card.rarity === 'SS' ? '#f5b82e' : card.rarity === 'S' ? '#c084fc' : '#94a3b8';
    bctx.fillRect(BUF_W - 15, BUF_H - 15, 12, 1);
    bctx.fillRect(BUF_W - 15, BUF_H - 4, 12, 1);
    bctx.fillRect(BUF_W - 15, BUF_H - 15, 1, 12);
    bctx.fillRect(BUF_W - 4, BUF_H - 15, 1, 12);
    stampPixelSprite(bctx, badge, BUF_W - 13, BUF_H - 13);
  }

  const out = create2DCanvas(outW, outH);
  const octx = get2DContext(out);
  octx.imageSmoothingEnabled = false;
  octx.drawImage(buf, 0, 0, BUF_W, BUF_H, 0, 0, outW, outH);

  cacheSet(cacheKey, out);
  return out;
}
