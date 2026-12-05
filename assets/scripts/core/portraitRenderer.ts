import { canvasRoundRect, create2DCanvas, get2DContext } from './canvas2d';
import { STAT_META } from './gameData';
import { getAgeMultiplier } from './gameEngine';
import { t, tr } from './i18n';
import { Lang, OccupationKey, PersonCard, Rarity, RegionKey, StatKey } from './types';

export const HEADSHOT_SIZE = 240;
export const FULLBODY_W = 280;
export const FULLBODY_H = 380;

const headshotCache = new Map<string, string>();
const fullbodyCache = new Map<string, string>();

/**
 * Deterministic visual fingerprint key.
 * Strictly ignores currentAge / ageBracket / isAscendedSpirit / isDuplicateShard
 * so both headshot & full-body illustrations NEVER drift after being drawn!
 */
export function getStablePortraitKey(card: PersonCard): string {
  if (card.templateId) {
    return `lego_hero_${card.templateId}_${card.rarity}`;
  }
  return `lego_rand_${card.avatar.seed}_${card.avatar.region}_${card.avatar.gender}_${card.avatar.occupation}_${card.rarity}`;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Orthogonal deterministic channel mixer so every LEGO layer picks independently without correlation! */
function ch(seed: number, channel: number, mod: number): number {
  let x = (seed ^ Math.imul(channel + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return x % mod;
}

type PropKey =
  | 'sword' | 'spear_shield' | 'scroll' | 'flask' | 'astrolabe' | 'banner'
  | 'compass' | 'blueprint' | 'hammer' | 'staff' | 'wheat' | 'coin_pouch'
  | 'lute' | 'tome' | 'scepter' | 'bow';

type HeadgearKey =
  | 'none' | 'laurel' | 'spartan_helm' | 'crown_imperial' | 'egypt_crown' | 'knight_halo'
  | 'winged_official' | 'turban' | 'hood' | 'beret' | 'bandana' | 'bamboo_hat'
  | 'feathered_hat' | 'kettle_helm' | 'floral_crown' | 'tricorn' | 'fur_cap' | 'circlet';

type OutfitStyle =
  | 'hanfu' | 'toga' | 'plate_armor' | 'imperial_mantle' | 'doublet_ruff'
  | 'scholar_coat' | 'steppe_vest' | 'merchant_brocade' | 'herbal_shawl' | 'lamellar';

interface LegoAvatarRecipe {
  bgTop: string;
  bgBot: string;
  halo: string;
  backdropMotif: number; // 0..7
  faceShape: number; // 0..5
  skin: string;
  skinShade: string;
  eyeStyle: number; // 0..9
  irisCol: string;
  browStyle: number; // 0..7
  faceAccent: number; // 0..7 (none, blush, freckles, tilaka, scar, beauty mark, gold earrings, jade earrings)
  mouthStyle: number; // 0..8
  hairStyle: number; // 0..13
  hair: string;
  hairHi: string;
  beardStyle: number; // 0..9
  headgear: HeadgearKey;
  outfitStyle: OutfitStyle;
  collarAcc: number; // 0..7 (none, jade, torque, scarf, pearls, fur, gorget, brooch)
  robeMain: string;
  robeShade: string;
  robeTrim: string;
  cape: string;
  accent: string;
  prop: PropKey;
  gender: 'm' | 'f';
}

const REGION_SKINS: Record<RegionKey, [string, string][]> = {
  mediterranean: [
    ['#f5d2b0', '#daa980'],
    ['#ecc096', '#cc986e'],
    ['#f7dcc0', '#ddb692'],
  ],
  near_east: [
    ['#e0ac7e', '#bc8559'],
    ['#d49b6c', '#af7448'],
    ['#e8ba90', '#c79266'],
  ],
  east_asia: [
    ['#f8dac0', '#deb591'],
    ['#f3cca6', '#d4a67e'],
    ['#fbe3cc', '#e3c0a0'],
  ],
  indus: [
    ['#c88d60', '#a06a41'],
    ['#b97c50', '#915c36'],
    ['#d49c70', '#ad774e'],
  ],
  mesoamerica: [
    ['#d59a6d', '#ae754b'],
    ['#c6895c', '#9d653e'],
    ['#dfa67a', '#b98056'],
  ],
  sub_saharan: [
    ['#8d593b', '#663d25'],
    ['#78492e', '#54301b'],
    ['#9d6847', '#75492e'],
  ],
};

const RARITY_BG: Record<Rarity, [string, string, string]> = {
  C: ['#f5f0e4', '#dfd3bc', 'rgba(180, 150, 105, 0.28)'],
  B: ['#e0f2fe', '#bae6fd', 'rgba(56, 189, 248, 0.34)'],
  A: ['#0a3346', '#162044', 'rgba(34, 211, 238, 0.48)'],
  S: ['#331656', '#140b26', 'rgba(192, 132, 252, 0.52)'],
  SS: ['#4d2c08', '#170e06', 'rgba(251, 191, 36, 0.65)'],
};

const HAIR_COLORS: [string, string][] = [
  ['#1d1612', '#3f3028'],
  ['#3b2519', '#613e2a'],
  ['#5d3a24', '#855537'],
  ['#7d4e2d', '#a66b41'],
  ['#9b6b3a', '#c48d52'],
  ['#c99c4e', '#e8bf72'],
  ['#8c3820', '#b85032'],
  ['#161b26', '#333d54'],
  ['#4a5568', '#718096'],
  ['#94a3b8', '#cbd5e1'],
  ['#d6d3d1', '#f5f5f4'],
  ['#2b1e24', '#4d3640'],
  ['#614331', '#876049'],
  ['#2d241c', '#524234'],
];

const IRIS_COLORS = ['#1a1614', '#3b2416', '#1e40af', '#047857', '#92400e', '#581c87', '#334155', '#0e7490'];

const ROBE_PALETTES: [string, string, string, string][] = [
  ['#881b1b', '#5e1111', '#fbbf24', '#450a0a'],
  ['#1e3a8a', '#13255c', '#fde047', '#0f1d47'],
  ['#581c87', '#3b115c', '#f59e0b', '#270b3d'],
  ['#0f766e', '#0a524c', '#fef08a', '#134e4a'],
  ['#9a3412', '#6c240b', '#fbbf24', '#431407'],
  ['#1e293b', '#0f172a', '#38bdf8', '#020617'],
  ['#831843', '#570f2c', '#fbcfe8', '#4c0519'],
  ['#365314', '#23380c', '#bef264', '#1a2e05'],
  ['#78350f', '#522308', '#fcd34d', '#451a03'],
  ['#3730a3', '#231e6e', '#a5b4fc', '#1e1b4b'],
  ['#0369a1', '#07486e', '#e0f2fe', '#082f49'],
  ['#15803d', '#0e592a', '#bbf7d0', '#052e16'],
  ['#b45309', '#7c3706', '#fef3c7', '#451a03'],
  ['#475569', '#334155', '#e2e8f0', '#1e293b'],
  ['#7f1d1d', '#541212', '#fca5a5', '#3b0a0a'],
  ['#f5f0e4', '#d8d0be', '#ca8a04', '#7c2d12'],
  ['#164e63', '#0e3645', '#67e8f9', '#083344'],
  ['#4c1d95', '#321263', '#ddd6fe', '#1e1042'],
];

const HERO_SIGNATURE_RECIPES: Record<string, Partial<LegoAvatarRecipe>> = {
  caesar: { robeMain: '#f8f5ee', robeShade: '#ddd6c7', robeTrim: '#d97706', cape: '#b91c1c', outfitStyle: 'toga', headgear: 'laurel', prop: 'sword', beardStyle: 0, hairStyle: 3, eyeStyle: 1 },
  leonidas: { robeMain: '#92400e', robeShade: '#6b2c08', robeTrim: '#fbbf24', cape: '#dc2626', outfitStyle: 'plate_armor', headgear: 'spartan_helm', prop: 'spear_shield', beardStyle: 1, eyeStyle: 1, faceShape: 4 },
  archimedes: { robeMain: '#ebe5d8', robeShade: '#cbc3b2', robeTrim: '#2563eb', cape: '#1d4ed8', outfitStyle: 'toga', hair: '#cbd5e1', hairHi: '#f8fafc', headgear: 'none', prop: 'astrolabe', beardStyle: 3, eyeStyle: 3 },
  curie: { robeMain: '#1e293b', robeShade: '#0f172a', robeTrim: '#38bdf8', cape: '#0f172a', outfitStyle: 'scholar_coat', hair: '#6b4c35', hairHi: '#916a4c', headgear: 'none', prop: 'flask', beardStyle: 0, hairStyle: 11, eyeStyle: 0 },
  aristotle: { robeMain: '#f5f0e4', robeShade: '#d8d0be', robeTrim: '#ca8a04', cape: '#6d28d9', outfitStyle: 'toga', hair: '#94a3b8', hairHi: '#cbd5e1', headgear: 'laurel', prop: 'scroll', beardStyle: 3, eyeStyle: 5 },
  cleopatra: { robeMain: '#fefce8', robeShade: '#e8e2be', robeTrim: '#eab308', cape: '#0e7490', outfitStyle: 'imperial_mantle', hair: '#18181b', hairHi: '#3f3f46', headgear: 'egypt_crown', prop: 'scepter', beardStyle: 0, collarAcc: 2, faceAccent: 6, eyeStyle: 5 },
  davinci: { robeMain: '#7c2d12', robeShade: '#541d0b', robeTrim: '#f59e0b', cape: '#431407', outfitStyle: 'doublet_ruff', hair: '#d6d3d1', hairHi: '#ffffff', headgear: 'beret', prop: 'blueprint', beardStyle: 3, eyeStyle: 3 },
  qinshihuang: { robeMain: '#18181b', robeShade: '#09090b', robeTrim: '#f59e0b', cape: '#991b1b', outfitStyle: 'imperial_mantle', headgear: 'crown_imperial', prop: 'sword', beardStyle: 5, eyeStyle: 1, faceShape: 1 },
  newton: { robeMain: '#312e81', robeShade: '#1e1b4b', robeTrim: '#cbd5e1', cape: '#1e1b4b', outfitStyle: 'doublet_ruff', hair: '#e2e8f0', hairHi: '#ffffff', headgear: 'none', prop: 'astrolabe', beardStyle: 0, hairStyle: 4, eyeStyle: 3 },
  hannibal: { robeMain: '#7f1d1d', robeShade: '#521212', robeTrim: '#fbbf24', cape: '#450a0a', outfitStyle: 'plate_armor', headgear: 'spartan_helm', prop: 'sword', beardStyle: 1, faceAccent: 4, eyeStyle: 1 },
  joan: { robeMain: '#cbd5e1', robeShade: '#94a3b8', robeTrim: '#fbbf24', cape: '#2563eb', outfitStyle: 'plate_armor', hair: '#5c3a21', hairHi: '#855533', headgear: 'knight_halo', prop: 'banner', beardStyle: 0, hairStyle: 5, eyeStyle: 4 },
  suntzu: { robeMain: '#334155', robeShade: '#1e293b', robeTrim: '#f59e0b', cape: '#991b1b', outfitStyle: 'hanfu', headgear: 'circlet', prop: 'scroll', beardStyle: 8, eyeStyle: 3 },
  zhenghe: { robeMain: '#991b1b', robeShade: '#691212', robeTrim: '#fbbf24', cape: '#1e3a8a', outfitStyle: 'imperial_mantle', headgear: 'tricorn', prop: 'compass', beardStyle: 0, collarAcc: 1, eyeStyle: 1 },
  sushi: { robeMain: '#0f766e', robeShade: '#0a524c', robeTrim: '#fef08a', cape: '#134e4a', outfitStyle: 'hanfu', headgear: 'winged_official', prop: 'scroll', beardStyle: 2, eyeStyle: 2, mouthStyle: 3 },
  liuhui: { robeMain: '#1e3a5f', robeShade: '#132640', robeTrim: '#67e8f9', cape: '#0f172a', outfitStyle: 'hanfu', headgear: 'circlet', prop: 'blueprint', beardStyle: 8, eyeStyle: 6 },
  yuanlongping: { robeMain: '#365314', robeShade: '#23380c', robeTrim: '#fde047', cape: '#1a2e05', outfitStyle: 'scholar_coat', headgear: 'bamboo_hat', prop: 'wheat', beardStyle: 0, eyeStyle: 2, mouthStyle: 0 },
  einstein: { robeMain: '#475569', robeShade: '#334155', robeTrim: '#cbd5e1', cape: '#1e293b', outfitStyle: 'scholar_coat', hair: '#e2e8f0', hairHi: '#ffffff', hairStyle: 9, headgear: 'none', prop: 'tome', beardStyle: 4, eyeStyle: 9 },
  zhugeliang: { robeMain: '#f8fafc', robeShade: '#dbe3ec', robeTrim: '#0284c7', cape: '#1e3a8a', outfitStyle: 'hanfu', headgear: 'circlet', prop: 'scroll', beardStyle: 2, eyeStyle: 3, collarAcc: 1 },
  guanyu: { robeMain: '#15803d', robeShade: '#0e592a', robeTrim: '#fbbf24', cape: '#991b1b', outfitStyle: 'lamellar', headgear: 'bandana', prop: 'spear_shield', beardStyle: 3, faceShape: 1, eyeStyle: 1 },
  libai: { robeMain: '#f5f0e4', robeShade: '#dcd4c0', robeTrim: '#38bdf8', cape: '#0369a1', outfitStyle: 'hanfu', headgear: 'none', hairStyle: 1, prop: 'sword', beardStyle: 8, mouthStyle: 3 },
  mozart: { robeMain: '#831843', robeShade: '#570f2c', robeTrim: '#fde047', cape: '#4c0519', outfitStyle: 'doublet_ruff', hair: '#f1f5f9', hairHi: '#ffffff', hairStyle: 6, headgear: 'none', prop: 'lute', beardStyle: 0 },
  beethoven: { robeMain: '#1e293b', robeShade: '#0f172a', robeTrim: '#f59e0b', cape: '#7f1d1d', outfitStyle: 'doublet_ruff', hair: '#64748b', hairHi: '#94a3b8', hairStyle: 9, headgear: 'none', prop: 'lute', beardStyle: 0, browStyle: 6 },
  mansamusa: { robeMain: '#d97706', robeShade: '#a15605', robeTrim: '#fef08a', cape: '#78350f', outfitStyle: 'imperial_mantle', headgear: 'crown_imperial', prop: 'coin_pouch', beardStyle: 1, collarAcc: 2 },
  ibnsina: { robeMain: '#0f766e', robeShade: '#0b524c', robeTrim: '#fbbf24', cape: '#134e4a', outfitStyle: 'merchant_brocade', headgear: 'turban', prop: 'flask', beardStyle: 1 },
  marcopolo: { robeMain: '#1e40af', robeShade: '#162d7a', robeTrim: '#f59e0b', cape: '#9a3412', outfitStyle: 'merchant_brocade', headgear: 'feathered_hat', prop: 'compass', beardStyle: 2 },
};

const OCC_PROPS: Record<OccupationKey, PropKey[]> = {
  farmer: ['wheat', 'staff', 'hammer'],
  smith: ['hammer', 'sword', 'blueprint'],
  sailor: ['compass', 'sword', 'banner'],
  scholar: ['scroll', 'tome', 'astrolabe', 'blueprint', 'lute'],
  hoplite: ['spear_shield', 'sword', 'bow', 'banner'],
  healer: ['flask', 'staff', 'tome', 'scroll'],
  merchant: ['coin_pouch', 'compass', 'scroll', 'lute'],
  architect: ['blueprint', 'astrolabe', 'hammer', 'tome'],
  monarch: ['scepter', 'sword', 'banner', 'scroll'],
};

const OCC_OUTFITS: Record<OccupationKey, OutfitStyle[]> = {
  farmer: ['herbal_shawl', 'steppe_vest', 'hanfu'],
  smith: ['steppe_vest', 'lamellar', 'herbal_shawl'],
  sailor: ['doublet_ruff', 'merchant_brocade', 'steppe_vest'],
  scholar: ['hanfu', 'scholar_coat', 'toga', 'doublet_ruff'],
  hoplite: ['plate_armor', 'lamellar', 'steppe_vest'],
  healer: ['herbal_shawl', 'toga', 'scholar_coat', 'hanfu'],
  merchant: ['merchant_brocade', 'doublet_ruff', 'hanfu'],
  architect: ['scholar_coat', 'doublet_ruff', 'toga'],
  monarch: ['imperial_mantle', 'plate_armor', 'hanfu', 'toga'],
};

function pickHeadgear(seed: number, occ: OccupationKey, region: RegionKey, gender: 'm' | 'f', rarity: Rarity): HeadgearKey {
  const roll = ch(seed, 17, 100);
  if (occ === 'monarch') {
    const pool: HeadgearKey[] =
      region === 'east_asia'
        ? ['crown_imperial', 'circlet', 'winged_official']
        : region === 'near_east'
        ? ['turban', 'crown_imperial', 'egypt_crown']
        : ['crown_imperial', 'laurel', 'circlet'];
    return pool[ch(seed, 18, pool.length)];
  }
  if (occ === 'hoplite') {
    const pool: HeadgearKey[] = ['spartan_helm', 'kettle_helm', 'knight_halo', 'fur_cap', 'bandana', 'none'];
    return pool[ch(seed, 18, pool.length)];
  }
  if (occ === 'scholar') {
    const pool: HeadgearKey[] =
      region === 'east_asia'
        ? ['winged_official', 'circlet', 'none', 'bamboo_hat']
        : ['beret', 'laurel', 'none', 'circlet', 'turban'];
    return pool[ch(seed, 18, pool.length)];
  }
  if (occ === 'sailor') {
    const pool: HeadgearKey[] = ['tricorn', 'bandana', 'feathered_hat', 'bamboo_hat', 'none'];
    return pool[ch(seed, 18, pool.length)];
  }
  if (occ === 'merchant') {
    const pool: HeadgearKey[] = ['turban', 'feathered_hat', 'beret', 'fur_cap', 'none'];
    return pool[ch(seed, 18, pool.length)];
  }
  if (occ === 'healer') {
    const pool: HeadgearKey[] = gender === 'f' ? ['floral_crown', 'hood', 'circlet', 'none'] : ['hood', 'laurel', 'none', 'turban'];
    return pool[ch(seed, 18, pool.length)];
  }
  if (occ === 'farmer') {
    const pool: HeadgearKey[] = ['bamboo_hat', 'bandana', 'floral_crown', 'none', 'hood'];
    return pool[ch(seed, 18, pool.length)];
  }
  if (occ === 'architect') {
    const pool: HeadgearKey[] = ['beret', 'circlet', 'bandana', 'none', 'feathered_hat'];
    return pool[ch(seed, 18, pool.length)];
  }
  // smith & fallback
  const all: HeadgearKey[] = ['none', 'bandana', 'beret', 'fur_cap', 'hood', 'kettle_helm', 'floral_crown', 'bamboo_hat'];
  if (rarity === 'C' && roll < 38) return 'none';
  return all[ch(seed, 19, all.length)];
}

function resolveLegoRecipe(card: PersonCard): LegoAvatarRecipe {
  const seed = card.templateId ? hashStr(card.templateId) : hashStr(`${card.avatar.seed}_${card.name.en}_${card.avatar.occupation}`);
  const [bgTop, bgBot, halo] = RARITY_BG[card.rarity];
  const regSkins = REGION_SKINS[card.avatar.region];
  const [skin, skinShade] = regSkins[ch(seed, 1, regSkins.length)];
  const [hair, hairHi] = HAIR_COLORS[ch(seed, 2, HAIR_COLORS.length)];
  const [robeMain, robeShade, robeTrim, cape] = ROBE_PALETTES[ch(seed, 3, ROBE_PALETTES.length)];
  const occOutfits = OCC_OUTFITS[card.avatar.occupation];
  const occProps = OCC_PROPS[card.avatar.occupation];
  const gender = card.avatar.gender;

  // Male beard style (0 = clean ~48% of males, 1..9 = 9 rich facial hair shapes)
  const beardRoll = ch(seed, 11, 100);
  const beardStyle = gender === 'f' ? 0 : beardRoll < 46 ? 0 : 1 + ch(seed, 12, 9);

  const base: LegoAvatarRecipe = {
    bgTop,
    bgBot,
    halo,
    backdropMotif: ch(seed, 0, 8),
    faceShape: ch(seed, 4, 6),
    skin,
    skinShade,
    eyeStyle: ch(seed, 5, 10),
    irisCol: IRIS_COLORS[ch(seed, 6, IRIS_COLORS.length)],
    browStyle: ch(seed, 7, 8),
    faceAccent: ch(seed, 8, 100) < 42 ? 0 : 1 + ch(seed, 9, 7),
    mouthStyle: ch(seed, 10, 9),
    hairStyle: ch(seed, 13, 14),
    hair,
    hairHi,
    beardStyle,
    headgear: pickHeadgear(seed, card.avatar.occupation, card.avatar.region, gender, card.rarity),
    outfitStyle: occOutfits[ch(seed, 14, occOutfits.length)],
    collarAcc: ch(seed, 15, 100) < 35 ? 0 : 1 + ch(seed, 16, 7),
    robeMain,
    robeShade,
    robeTrim,
    cape,
    accent: card.rarity === 'SS' ? '#fde047' : card.rarity === 'S' ? '#d8b4fe' : card.rarity === 'A' ? '#67e8f9' : '#f59e0b',
    prop: occProps[ch(seed, 20, occProps.length)],
    gender,
  };

  if (card.templateId && HERO_SIGNATURE_RECIPES[card.templateId]) {
    return { ...base, ...HERO_SIGNATURE_RECIPES[card.templateId] };
  }
  return base;
}

/**
 * MODE 1 (Raw Canvas): Crisp High-DPI Close-Up Bust Headshot (default 180x180 Retina).
 * Works identically on both Web Browsers and TikTok Minis Native via `create2DCanvas`.
 */
export function renderHeadshotCanvas(card: PersonCard, size = 180): HTMLCanvasElement {
  const s = Math.max(32, Math.round(size));
  const canvas = create2DCanvas(s, s);
  const ctx = get2DContext(canvas);
  const rec = resolveLegoRecipe(card);
  const scale = s / HEADSHOT_SIZE;

  ctx.save();
  ctx.scale(scale, scale);
  drawBackdrop(ctx, HEADSHOT_SIZE, HEADSHOT_SIZE, card.rarity, rec, HEADSHOT_SIZE / 2, 108);

  ctx.save();
  ctx.translate(HEADSHOT_SIZE / 2, 24);
  ctx.scale(2.15, 2.15);
  drawLegoCharacter(ctx, rec, card.rarity, true);
  ctx.restore();
  ctx.restore();

  return canvas;
}

/** MODE 1 (Data URL): Crisp High-DPI Close-Up Bust Headshot (240x240) — backward-compatible for preview */
export function getHeadshotPortraitUrl(card: PersonCard): string {
  const key = getStablePortraitKey(card);
  const cached = headshotCache.get(key);
  if (cached) return cached;

  const canvas = renderHeadshotCanvas(card, HEADSHOT_SIZE);
  const url = canvas.toDataURL('image/png');
  headshotCache.set(key, url);
  return url;
}

/**
 * MODE 2 (Raw Canvas): Crisp High-DPI Full-Body Standing Illustration (default 220x300).
 * Works identically on both Web Browsers and TikTok Minis Native via `create2DCanvas`.
 */
export function renderFullBodyCanvas(card: PersonCard, w = 220, h = 300): HTMLCanvasElement {
  const cw = Math.max(48, Math.round(w));
  const chPx = Math.max(64, Math.round(h));
  const canvas = create2DCanvas(cw, chPx);
  const ctx = get2DContext(canvas);
  const rec = resolveLegoRecipe(card);

  const sx = cw / FULLBODY_W;
  const sy = chPx / FULLBODY_H;
  const uniformScale = Math.min(sx, sy);

  drawBackdrop(ctx, cw, chPx, card.rarity, rec, cw / 2, 130 * sy);

  ctx.fillStyle = 'rgba(10, 14, 24, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cw / 2, 344 * sy, 72 * uniformScale, 16 * uniformScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cw / 2, 22 * sy);
  ctx.scale(2.25 * uniformScale, 2.25 * uniformScale);
  drawLegoCharacter(ctx, rec, card.rarity, false);
  ctx.restore();

  return canvas;
}

/** MODE 2 (Data URL): Crisp High-DPI Full-Body Standing Illustration (280x380) — backward-compatible for preview */
export function getFullBodyPortraitUrl(card: PersonCard): string {
  const key = getStablePortraitKey(card);
  const cached = fullbodyCache.get(key);
  if (cached) return cached;

  const canvas = renderFullBodyCanvas(card, FULLBODY_W, FULLBODY_H);
  const url = canvas.toDataURL('image/png');
  fullbodyCache.set(key, url);
  return url;
}

const RADAR_STAT_KEYS: readonly StatKey[] = ['leadership', 'might', 'intellect', 'craft', 'commerce', 'vitality'];

function tracePolygon(ctx: CanvasRenderingContext2D, pts: [number, number][]): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

/**
 * Compact Mini 6-Stat Hexagonal Radar Canvas for TCG cards (default 120x120 Retina):
 * Bright rarity-tinted Peak polygon + inner muted dashed Current-age polygon + 6 short labels.
 */
export function renderMiniRadarCanvas(card: PersonCard, size = 120, lang?: Lang): HTMLCanvasElement {
  const sPx = Math.max(48, Math.round(size));
  const canvas = create2DCanvas(sPx, sPx);
  const ctx = get2DContext(canvas);

  const scale = sPx / 60;
  const cx = sPx / 2;
  const cy = sPx / 2;
  const r = 19 * scale;
  const pt = (i: number, frac: number): [number, number] => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    return [cx + Math.cos(a) * r * frac, cy + Math.sin(a) * r * frac];
  };

  const isDark = card.rarity === 'A' || card.rarity === 'S' || card.rarity === 'SS';
  const gridCol = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(100,116,139,0.26)';
  const fillCol =
    card.rarity === 'SS'
      ? 'rgba(251, 191, 36, 0.55)'
      : card.rarity === 'S'
      ? 'rgba(192, 132, 252, 0.52)'
      : card.rarity === 'A'
      ? 'rgba(34, 211, 238, 0.5)'
      : card.rarity === 'B'
      ? 'rgba(59, 130, 246, 0.42)'
      : 'rgba(180, 120, 40, 0.38)';
  const strokeCol =
    card.rarity === 'SS'
      ? '#fde047'
      : card.rarity === 'S'
      ? '#d8b4fe'
      : card.rarity === 'A'
      ? '#67e8f9'
      : card.rarity === 'B'
      ? '#2563eb'
      : '#b45309';
  const lblCol = isDark ? 'rgba(255,255,255,0.82)' : '#475569';
  const curStroke = isDark ? 'rgba(203,213,225,0.58)' : 'rgba(100,116,139,0.58)';
  const curFill = isDark ? 'rgba(203,213,225,0.22)' : 'rgba(148,163,184,0.24)';

  // Outer & mid hexagonal guide rings
  ctx.strokeStyle = gridCol;
  ctx.lineWidth = 0.9 * scale;
  tracePolygon(ctx, RADAR_STAT_KEYS.map((_, i) => pt(i, 1)));
  ctx.stroke();

  ctx.lineWidth = 0.6 * scale;
  tracePolygon(ctx, RADAR_STAT_KEYS.map((_, i) => pt(i, 0.5)));
  ctx.stroke();

  // Bright Peak polygon
  const peakPts = RADAR_STAT_KEYS.map((k, i) => pt(i, Math.min(1, Math.max(0.18, card.peakStats[k] / 100))));
  ctx.fillStyle = fillCol;
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 1.4 * scale;
  ctx.lineJoin = 'round';
  tracePolygon(ctx, peakPts);
  ctx.fill();
  ctx.stroke();

  // Inner muted dashed Current polygon
  const curPts = RADAR_STAT_KEYS.map((k, i) => pt(i, Math.min(1, Math.max(0.14, card.stats[k] / 100))));
  ctx.save();
  ctx.fillStyle = curFill;
  ctx.strokeStyle = curStroke;
  ctx.lineWidth = 0.9 * scale;
  ctx.setLineDash([1.8 * scale, 1.4 * scale]);
  tracePolygon(ctx, curPts);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 6 Short stat labels around the perimeter
  ctx.fillStyle = lblCol;
  ctx.font = `800 ${(6.2 * scale).toFixed(1)}px Inter, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  RADAR_STAT_KEYS.forEach((k, i) => {
    const [lx, ly] = pt(i, 1.32);
    ctx.fillText(t(STAT_META[k].short, lang), lx, ly);
  });

  return canvas;
}

/**
 * Full Labeled 6-Stat Hexagonal Radar Canvas for the Character Dossier (default 512x372 Retina):
 * Matches Web Preview 1:1 — bold Peak stat + muted gray `/Current` stat + 3 guide rings.
 */
export function renderFullRadarCanvas(card: PersonCard, lang: Lang, w = 512, h = 372): HTMLCanvasElement {
  const cw = Math.max(128, Math.round(w));
  const chPx = Math.max(96, Math.round(h));
  const canvas = create2DCanvas(cw, chPx);
  const ctx = get2DContext(canvas);

  const vbW = 256;
  const vbH = 186;
  const s = Math.min(cw / vbW, chPx / vbH);
  const offX = (cw - vbW * s) / 2;
  const offY = (chPx - vbH * s) / 2;

  ctx.save();
  ctx.translate(offX, offY);
  ctx.scale(s, s);

  const cx = 128;
  const cy = 94;
  const maxR = 56;
  const pointAt = (i: number, frac: number): [number, number] => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    return [cx + Math.cos(ang) * maxR * frac, cy + Math.sin(ang) * maxR * frac];
  };

  // Concentric hex guide rings
  ctx.strokeStyle = '#e4dccb';
  ctx.lineWidth = 1;
  for (const frac of [0.33, 0.66, 1]) {
    tracePolygon(ctx, RADAR_STAT_KEYS.map((_, i) => pointAt(i, frac)));
    ctx.stroke();
  }

  // Radial axes
  ctx.strokeStyle = '#ebe4d6';
  ctx.lineWidth = 1;
  RADAR_STAT_KEYS.forEach((_, i) => {
    const [ax, ay] = pointAt(i, 1);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ax, ay);
    ctx.stroke();
  });

  // Bright solid Peak polygon
  const fillCol =
    card.rarity === 'SS'
      ? 'rgba(217, 119, 6, 0.34)'
      : card.rarity === 'S'
      ? 'rgba(124, 58, 237, 0.30)'
      : card.rarity === 'A'
      ? 'rgba(8, 145, 178, 0.32)'
      : 'rgba(37, 99, 235, 0.24)';
  const strokeCol =
    card.rarity === 'SS' ? '#d97706' : card.rarity === 'S' ? '#7c3aed' : card.rarity === 'A' ? '#0891b2' : '#2563eb';

  const peakPts = RADAR_STAT_KEYS.map((k, i) => pointAt(i, Math.min(1.06, Math.max(0.12, card.peakStats[k] / 100))));
  ctx.fillStyle = fillCol;
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  tracePolygon(ctx, peakPts);
  ctx.fill();
  ctx.stroke();

  // Muted dashed Current polygon + vertex dots
  const curPts = RADAR_STAT_KEYS.map((k, i) => pointAt(i, Math.min(1.06, Math.max(0.1, card.stats[k] / 100))));
  ctx.save();
  ctx.fillStyle = 'rgba(148,163,184,0.28)';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([3, 2.5]);
  tracePolygon(ctx, curPts);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
  for (const [px, py] of curPts) {
    ctx.beginPath();
    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Two-tone labels: Bold Peak Stat + Muted Gray `/Current`
  const mainFont = '800 9.5px Inter, -apple-system, sans-serif';
  const subFont = '700 8.2px Inter, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  RADAR_STAT_KEYS.forEach((k, i) => {
    const [x, y] = pointAt(i, 1.32);
    const peakVal = card.peakStats[k];
    const curVal = card.stats[k];
    const anchor = i === 1 || i === 2 ? 'start' : i === 4 || i === 5 ? 'end' : 'middle';
    const dx = i === 1 || i === 2 ? -10 : i === 4 || i === 5 ? 10 : 0;

    const mainText = `${t(STAT_META[k].short, lang)} ${peakVal}`;
    const subText = curVal < peakVal ? `/${curVal}` : '';

    ctx.font = mainFont;
    const mainW = ctx.measureText(mainText).width;
    let subW = 0;
    if (subText) {
      ctx.font = subFont;
      subW = ctx.measureText(subText).width;
    }
    const totalW = mainW + subW;
    const baseX = anchor === 'start' ? x + dx : anchor === 'end' ? x + dx - totalW : x + dx - totalW / 2;

    ctx.font = mainFont;
    ctx.fillStyle = peakVal >= 85 ? '#b45309' : '#1e293b';
    ctx.fillText(mainText, baseX, y);

    if (subText) {
      ctx.font = subFont;
      ctx.fillStyle = 'rgba(100, 116, 139, 0.56)';
      ctx.fillText(subText, baseX + mainW, y + 0.3);
    }
  });

  ctx.restore();
  return canvas;
}

/**
 * Full Peak Age Growth Curve Canvas for the Character Dossier (default 580x152 Retina):
 * Matches Web Preview 1:1 — shaded amber Peak band, bold Peak label, smooth growth curve,
 * red current-age marker dot, and `0y` .. `${lifespan}y` baseline labels.
 */
export function renderAgeCurveCanvas(card: PersonCard, w = 580, h = 152, lang?: Lang): HTMLCanvasElement {
  const cw = Math.max(160, Math.round(w));
  const chPx = Math.max(56, Math.round(h));
  const canvas = create2DCanvas(cw, chPx);
  const ctx = get2DContext(canvas);

  const s = chPx / 76;
  const padL = 18 * s;
  const padR = 18 * s;
  const plotW = Math.max(40, cw - padL - padR);
  const maxAge = Math.max(12, card.lifespan);
  const xFor = (age: number) => padL + (Math.min(maxAge, Math.max(0, age)) / maxAge) * plotW;
  const yFor = (mul: number) => (58 - (mul - 0.3) * 52) * s;

  const pX0 = xFor(card.peakStart);
  const pX1 = xFor(card.peakEnd);
  const peakCenter = Math.max(padL + 42 * s, Math.min(cw - padR - 42 * s, (pX0 + pX1) / 2));

  // Peak label cleanly above shaded band
  ctx.fillStyle = '#b45309';
  ctx.font = `800 ${(8.5 * s).toFixed(1)}px Inter, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(tr('card.peak_curve_label', { start: card.peakStart, end: card.peakEnd }, lang), peakCenter, 11 * s);

  // Shaded golden peak band
  ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
  ctx.beginPath();
  canvasRoundRect(ctx, pX0, 16 * s, Math.max(4 * s, pX1 - pX0), 42 * s, 4 * s);
  ctx.fill();

  // Baseline axis
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = Math.max(1, 1 * s);
  ctx.beginPath();
  ctx.moveTo(padL, 58 * s);
  ctx.lineTo(cw - padR, 58 * s);
  ctx.stroke();

  // Growth curve polyline
  const step = Math.max(1, Math.floor(maxAge / 28));
  const samples: [number, number][] = [];
  for (let a = 0; a <= maxAge; a += step) {
    const m = getAgeMultiplier({ ...card, currentAge: a, isAscendedSpirit: false });
    samples.push([xFor(a), yFor(m)]);
  }
  const mEnd = getAgeMultiplier({ ...card, currentAge: maxAge, isAscendedSpirit: false });
  samples.push([xFor(maxAge), yFor(mEnd)]);

  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2.3 * s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < samples.length; i++) {
    if (i === 0) ctx.moveTo(samples[i][0], samples[i][1]);
    else ctx.lineTo(samples[i][0], samples[i][1]);
  }
  ctx.stroke();

  // Current age red marker dot with crisp white halo
  const curX = xFor(card.currentAge);
  const curY = yFor(getAgeMultiplier(card));
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.arc(curX, curY, 4.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 0y & Lifespan axis labels
  ctx.fillStyle = '#64748b';
  ctx.font = `700 ${(8.5 * s).toFixed(1)}px Inter, -apple-system, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('0y', padL, 70 * s);
  ctx.textAlign = 'right';
  ctx.fillText(`${card.lifespan}y`, cw - padR, 70 * s);

  return canvas;
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rarity: Rarity,
  rec: LegoAvatarRecipe,
  cx: number,
  cy: number
): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, rec.bgTop);
  bg.addColorStop(1, rec.bgBot);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const haloR = Math.max(w, h) * 0.54;
  const haloG = ctx.createRadialGradient(cx, cy, 10, cx, cy, haloR);
  haloG.addColorStop(0, rec.halo);
  haloG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = haloG;
  ctx.fillRect(0, 0, w, h);

  const lineCol =
    rarity === 'SS'
      ? 'rgba(254, 240, 138, 0.25)'
      : rarity === 'S'
      ? 'rgba(216, 180, 254, 0.22)'
      : rarity === 'A'
      ? 'rgba(103, 232, 249, 0.22)'
      : 'rgba(120, 96, 60, 0.14)';

  ctx.save();
  ctx.strokeStyle = lineCol;
  ctx.fillStyle = lineCol;
  ctx.lineWidth = 2.4;

  // 8 Distinct Card Backdrop Motifs!
  switch (rec.backdropMotif) {
    case 0: // Sunburst rays
      ctx.translate(cx, cy);
      for (let i = 0; i < 12; i++) {
        ctx.rotate((Math.PI * 2) / 12);
        ctx.beginPath();
        ctx.moveTo(30, 0);
        ctx.lineTo(haloR, 0);
        ctx.stroke();
      }
      break;
    case 1: // Concentric arcane astrolabe rings
      for (const r of [46, 76, 106]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    case 2: // Arched classical marble frame
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy - 8, w * 0.36, Math.PI, 0);
      ctx.lineTo(cx + w * 0.36, h);
      ctx.moveTo(cx - w * 0.36, cy - 8);
      ctx.lineTo(cx - w * 0.36, h);
      ctx.stroke();
      break;
    case 3: // Geometric diamond lattice
      for (let y = 24; y < h; y += 44) {
        for (let x = 24; x < w; x += 44) {
          ctx.beginPath();
          ctx.moveTo(x, y - 10);
          ctx.lineTo(x + 10, y);
          ctx.lineTo(x, y + 10);
          ctx.lineTo(x - 10, y);
          ctx.closePath();
          ctx.stroke();
        }
      }
      break;
    case 4: // Constellation starfield lines
      ctx.beginPath();
      ctx.moveTo(w * 0.14, h * 0.2);
      ctx.lineTo(w * 0.32, h * 0.12);
      ctx.lineTo(w * 0.78, h * 0.18);
      ctx.lineTo(w * 0.86, h * 0.44);
      ctx.stroke();
      for (const [sx, sy] of [[0.14, 0.2], [0.32, 0.12], [0.78, 0.18], [0.86, 0.44], [0.2, 0.64]]) {
        ctx.beginPath();
        ctx.arc(w * sx, h * sy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 5: // Stylized mountain silhouettes
      ctx.beginPath();
      ctx.moveTo(0, h * 0.78);
      ctx.lineTo(w * 0.28, h * 0.48);
      ctx.lineTo(w * 0.56, h * 0.72);
      ctx.lineTo(w * 0.82, h * 0.44);
      ctx.lineTo(w, h * 0.68);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      break;
    case 6: // Imperial drifting cloud bands
      for (const [bx, by, rw] of [[w * 0.22, h * 0.24, 42], [w * 0.78, h * 0.34, 48], [w * 0.24, h * 0.68, 38]]) {
        ctx.beginPath();
        canvasRoundRect(ctx, bx - rw / 2, by, rw, 12, 6);
        ctx.fill();
      }
      break;
    default: // Laurel / compass halo arc
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.38, 0, Math.PI * 2);
      ctx.stroke();
      break;
  }
  ctx.restore();

  if (rarity === 'SS' || rarity === 'S') {
    const col = rarity === 'SS' ? '#fef08a' : '#e9d5ff';
    drawStar(ctx, w * 0.14, h * 0.15, 10, col);
    drawStar(ctx, w * 0.86, h * 0.22, 8, col);
    drawStar(ctx, w * 0.16, h * 0.72, 6.5, col);
  }
}

function drawLegoCharacter(ctx: CanvasRenderingContext2D, rec: LegoAvatarRecipe, rarity: Rarity, bustOnly: boolean): void {
  const INK = '#1a1614';

  // 1. Back Cape / Mantle
  if (rarity !== 'C' || rec.outfitStyle === 'imperial_mantle' || rec.outfitStyle === 'plate_armor') {
    ctx.fillStyle = rec.cape;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-19, 60);
    ctx.quadraticCurveTo(-36, 98, -30, bustOnly ? 112 : 134);
    ctx.lineTo(30, bustOnly ? 112 : 134);
    ctx.quadraticCurveTo(36, 98, 19, 60);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 2. Boots & Legs (Full-Body Mode)
  if (!bustOnly) {
    ctx.fillStyle = '#2b2420';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    canvasRoundRect(ctx, -14, 114, 10.5, 27, 4);
    canvasRoundRect(ctx, 3.5, 114, 10.5, 27, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rec.robeTrim;
    ctx.fillRect(-13.5, 119, 9.5, 3.5);
    ctx.fillRect(4, 119, 9.5, 3.5);
  }

  // 3. LEGO Body / Garment Architecture (10 Distinct Outfits!)
  drawOutfit(ctx, rec, bustOnly, INK);

  // 4. Collar / Neck Accessory (8 Distinct Accessories!)
  drawCollarAccessory(ctx, rec, INK);

  // 5. Neck & Back Hair Silhouette
  ctx.fillStyle = rec.skinShade;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.fillRect(-5.2, 51, 10.4, 11);
  ctx.strokeRect(-5.2, 51, 10.4, 11);

  drawBackHair(ctx, rec, INK);

  // 6. LEGO Face Shape (6 Distinct Head Silhouettes!)
  drawFaceShape(ctx, rec, INK);

  // 7. LEGO Facial Accents (blush / freckles / tilaka / scar / beauty mark / earrings)
  drawFaceAccent(ctx, rec, INK);

  // 8. LEGO Eyebrows (8 Styles!) & Eyes (10 Styles!) & Nose & Mouth (9 Styles!)
  drawEyesAndBrows(ctx, rec, INK);
  drawMouth(ctx, rec, INK);

  // 9. LEGO Beards & Mustaches (10 Styles!)
  drawBeard(ctx, rec, INK);

  // 10. LEGO Front Hair / Bangs (14 Styles!)
  drawFrontHair(ctx, rec, INK);

  // 11. LEGO Headgear & Crowns (18 Iconic Global Styles!)
  drawHeadgear(ctx, rec, INK);

  // 12. LEGO Hand-Held Props (16 Props!)
  drawProp(ctx, rec, INK);
}

function drawOutfit(ctx: CanvasRenderingContext2D, rec: LegoAvatarRecipe, bustOnly: boolean, INK: string): void {
  const botY = bustOnly ? 114 : 120;
  const shoulderW = rec.outfitStyle === 'plate_armor' || rec.outfitStyle === 'imperial_mantle' ? 22 : 19;

  ctx.fillStyle = rec.robeMain;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-shoulderW, 60);
  ctx.lineTo(shoulderW, 60);
  ctx.lineTo(24, botY);
  ctx.lineTo(-24, botY);
  ctx.closePath();
  ctx.fill();

  // Cel-shaded right plane
  ctx.fillStyle = rec.robeShade;
  ctx.beginPath();
  ctx.moveTo(2, 60);
  ctx.lineTo(shoulderW, 60);
  ctx.lineTo(24, botY);
  ctx.lineTo(2, botY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Outfit-specific chest detailing!
  if (rec.outfitStyle === 'hanfu') {
    // Classic cross-collar lapel (交领右衽)
    ctx.fillStyle = rec.robeTrim;
    ctx.beginPath();
    ctx.moveTo(-12, 60);
    ctx.lineTo(14, 88);
    ctx.lineTo(9, 91);
    ctx.lineTo(-16, 63);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, 60);
    ctx.lineTo(0, 74);
    ctx.lineTo(-4, 70);
    ctx.lineTo(7, 60);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (rec.outfitStyle === 'toga') {
    // Diagonal draped toga sash
    ctx.fillStyle = rec.robeTrim;
    ctx.beginPath();
    ctx.moveTo(-18, 60);
    ctx.lineTo(-7, 60);
    ctx.lineTo(22, 102);
    ctx.lineTo(12, 106);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (rec.outfitStyle === 'plate_armor') {
    // Sculpted steel cuirass & breastplate ridge
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    canvasRoundRect(ctx, -16, 62, 32, 28, 6);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = rec.robeTrim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(0, 88);
    ctx.moveTo(-13, 74);
    ctx.lineTo(13, 74);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
  } else if (rec.outfitStyle === 'doublet_ruff') {
    // White pleated Renaissance ruff collar + buttoned front
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(0, 62, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rec.robeTrim;
    for (const by of [71, 78, 85]) {
      ctx.beginPath();
      ctx.arc(0, by, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (rec.outfitStyle === 'lamellar') {
    // Horizontal armor lames
    ctx.strokeStyle = rec.robeTrim;
    ctx.lineWidth = 1.5;
    for (const ly of [68, 75, 82]) {
      ctx.beginPath();
      ctx.moveTo(-17, ly);
      ctx.lineTo(17, ly);
      ctx.stroke();
    }
    ctx.strokeStyle = INK;
  } else if (rec.outfitStyle === 'imperial_mantle') {
    // Broad ornate gold center medallion & broad trim
    ctx.fillStyle = rec.robeTrim;
    ctx.fillRect(-5, 60, 10, 32);
    ctx.strokeRect(-5, 60, 10, 32);
    ctx.fillStyle = rec.accent;
    ctx.beginPath();
    ctx.arc(0, 74, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (rec.outfitStyle === 'scholar_coat') {
    // White shirt + V waistcoat + cravat
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-7, 60);
    ctx.lineTo(0, 79);
    ctx.lineTo(7, 60);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rec.robeTrim;
    ctx.beginPath();
    ctx.moveTo(-3, 62);
    ctx.lineTo(3, 62);
    ctx.lineTo(0, 75);
    ctx.closePath();
    ctx.fill();
  } else {
    // Standard V-trim collar
    ctx.fillStyle = rec.robeTrim;
    ctx.beginPath();
    ctx.moveTo(-12, 60);
    ctx.lineTo(0, 77);
    ctx.lineTo(12, 60);
    ctx.lineTo(6, 60);
    ctx.lineTo(0, 69);
    ctx.lineTo(-6, 60);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Belt & Buckle
  ctx.fillStyle = rec.robeTrim;
  ctx.fillRect(-20, 90, 40, 6);
  ctx.strokeRect(-20, 90, 40, 6);
  ctx.fillStyle = rec.accent;
  ctx.beginPath();
  ctx.arc(0, 93, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Arms
  ctx.strokeStyle = INK;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-shoulderW, 68);
  ctx.lineTo(-28, 94);
  ctx.moveTo(shoulderW, 68);
  ctx.lineTo(29, 89);
  ctx.stroke();
  ctx.strokeStyle = rec.robeMain;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-shoulderW, 68);
  ctx.lineTo(-28, 94);
  ctx.moveTo(shoulderW, 68);
  ctx.lineTo(29, 89);
  ctx.stroke();

  // Pauldrons (armor / imperial / lamellar get bold shoulder guards; others get sleek soft shoulders)
  if (rec.outfitStyle === 'plate_armor' || rec.outfitStyle === 'imperial_mantle' || rec.outfitStyle === 'lamellar') {
    ctx.fillStyle = rec.robeTrim;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-shoulderW, 65, 9, 6.2, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(shoulderW, 65, 9, 6.2, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Hands
  ctx.fillStyle = rec.skin;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(-28, 95, 4.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(29, 90, 4.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawCollarAccessory(ctx: CanvasRenderingContext2D, rec: LegoAvatarRecipe, INK: string): void {
  if (rec.collarAcc === 0) return;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  if (rec.collarAcc === 1) {
    // Jade pendant
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(0, 68, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (rec.collarAcc === 2) {
    // Gold royal torque collar
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 56, 11, 0.35, Math.PI - 0.35);
    ctx.stroke();
  } else if (rec.collarAcc === 3) {
    // Crimson scarf wrap
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    canvasRoundRect(ctx, -12, 57, 24, 7, 3.5);
    ctx.fill();
    ctx.stroke();
  } else if (rec.collarAcc === 4) {
    // Pearl necklace
    ctx.fillStyle = '#f8fafc';
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(i * 3.2, 62 + (3 - Math.abs(i)) * 1.1, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (rec.collarAcc === 5) {
    // Fur winter mantle trim
    ctx.fillStyle = '#e7e5e4';
    ctx.beginPath();
    ctx.ellipse(0, 61, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (rec.collarAcc === 6) {
    // Steel gorget
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(0, 58, 12, 0.2, Math.PI - 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Jeweled brooch
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(0, 62);
    ctx.lineTo(4.5, 67);
    ctx.lineTo(0, 72);
    ctx.lineTo(-4.5, 67);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawBackHair(ctx: CanvasRenderingContext2D, rec: LegoAvatarRecipe, INK: string): void {
  ctx.fillStyle = rec.hair;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  const hs = rec.hairStyle;

  if (rec.gender === 'f' || hs === 0 || hs === 4 || hs === 9) {
    // Long flowing or wavy back hair
    const hLen = hs === 0 ? 44 : hs === 5 ? 26 : 36;
    const hW = hs === 9 ? 23 : 20;
    ctx.beginPath();
    canvasRoundRect(ctx, -hW, 28, hW * 2, hLen, 14);
    ctx.fill();
    ctx.stroke();
  } else if (hs === 2) {
    // Twin side braids
    for (const sx of [-17, 17]) {
      for (const by of [44, 52, 60]) {
        ctx.beginPath();
        ctx.arc(sx, by, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  } else if (hs === 7) {
    // Twin high buns
    for (const sx of [-16, 16]) {
      ctx.beginPath();
      ctx.arc(sx, 24, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (hs === 1 || hs === 11) {
    // High imperial topknot / court chignon
    ctx.beginPath();
    ctx.arc(0, 17, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Hairpin stick
    ctx.strokeStyle = rec.robeTrim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, 17);
    ctx.lineTo(12, 17);
    ctx.stroke();
  }
}

function drawFaceShape(ctx: CanvasRenderingContext2D, rec: LegoAvatarRecipe, INK: string): void {
  ctx.fillStyle = rec.skin;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;

  // Ears
  ctx.beginPath();
  ctx.arc(-15.5, 40, 3.2, 0, Math.PI * 2);
  ctx.arc(15.5, 40, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 6 Distinct Face Shapes!
  ctx.beginPath();
  switch (rec.faceShape) {
    case 0: // Classic oval
      ctx.ellipse(0, 39, 15.2, 17.5, 0, 0, Math.PI * 2);
      break;
    case 1: // Chiseled square heroic jaw
      ctx.moveTo(-15, 29);
      ctx.quadraticCurveTo(0, 20, 15, 29);
      ctx.lineTo(15.5, 46);
      ctx.lineTo(8, 56);
      ctx.lineTo(-8, 56);
      ctx.lineTo(-15.5, 46);
      ctx.closePath();
      break;
    case 2: // Soft warm round
      ctx.ellipse(0, 40, 16.5, 16.2, 0, 0, Math.PI * 2);
      break;
    case 3: // Slender refined scholar
      ctx.moveTo(-13.8, 30);
      ctx.quadraticCurveTo(0, 20, 13.8, 30);
      ctx.quadraticCurveTo(14.5, 47, 0, 57);
      ctx.quadraticCurveTo(-14.5, 47, -13.8, 30);
      ctx.closePath();
      break;
    case 4: // Broad sturdy warrior
      canvasRoundRect(ctx, -16.5, 23, 33, 33, 12);
      break;
    default: // Wise elongated sage
      ctx.ellipse(0, 39, 14, 18.5, 0, 0, Math.PI * 2);
      break;
  }
  ctx.fill();

  // Subtle right-side cheek cel-shadow
  ctx.save();
  ctx.clip();
  ctx.fillStyle = rec.skinShade;
  ctx.globalAlpha = 0.34;
  ctx.fillRect(3, 20, 20, 40);
  ctx.restore();

  ctx.stroke();
}

function drawFaceAccent(ctx: CanvasRenderingContext2D, rec: LegoAvatarRecipe, INK: string): void {
  if (rec.faceAccent === 0) return;
  if (rec.faceAccent === 1) {
    // Rosy warm cheeks
    ctx.fillStyle = 'rgba(244, 63, 94, 0.24)';
    ctx.beginPath();
    ctx.ellipse(-9, 43, 3.6, 2, 0, 0, Math.PI * 2);
    ctx.ellipse(9, 43, 3.6, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (rec.faceAccent === 2) {
    // Cute freckles
    ctx.fillStyle = 'rgba(146, 64, 14, 0.45)';
    for (const [fx, fy] of [[-9, 42], [-7, 43.5], [-10.5, 43.5], [9, 42], [7, 43.5], [10.5, 43.5]]) {
      ctx.beginPath();
      ctx.arc(fx, fy, 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (rec.faceAccent === 3) {
    // Crimson forehead crest / tilaka
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.ellipse(0, 31.5, 1.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (rec.faceAccent === 4) {
    // Heroic cheek battle scar
    ctx.strokeStyle = 'rgba(153, 27, 27, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(5.5, 35);
    ctx.lineTo(10.5, 46);
    ctx.stroke();
  } else if (rec.faceAccent === 5) {
    // Beauty mark under eye
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(8, 43.5, 1.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (rec.faceAccent === 6) {
    // Gold hoop earrings
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-16, 43.5, 2.5, 0, Math.PI * 2);
    ctx.arc(16, 43.5, 2.5, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Emerald jade drop earrings
    ctx.fillStyle = '#10b981';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(-16, 44.5, 2.2, 0, Math.PI * 2);
    ctx.arc(16, 44.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawEyesAndBrows(ctx: CanvasRenderingContext2D, rec: LegoAvatarRecipe, INK: string): void {
  // 8 Distinct Eyebrow Styles!
  ctx.strokeStyle = rec.hair;
  ctx.lineCap = 'round';
  const bThick = rec.browStyle === 1 || rec.browStyle === 7 ? 2.4 : rec.browStyle === 5 ? 1.2 : 1.8;
  ctx.lineWidth = bThick;

  for (const dir of [-1, 1]) {
    const bx = dir * 6.4;
    ctx.beginPath();
    if (rec.browStyle === 2 || rec.browStyle === 6) {
      // Fierce / furrowed angled inward
      ctx.moveTo(bx - dir * 3.4, 33.2);
      ctx.lineTo(bx + dir * 3.2, 35.4);
    } else if (rec.browStyle === 3) {
      // High noble arch
      ctx.moveTo(bx - dir * 3.2, 34.4);
      ctx.quadraticCurveTo(bx, 31.6, bx + dir * 3.2, 34.2);
    } else if (rec.browStyle === 4) {
      // Long wise sweeping brow
      ctx.moveTo(bx - dir * 4.5, 34.5);
      ctx.quadraticCurveTo(bx, 33, bx + dir * 3.5, 34.2);
    } else {
      ctx.moveTo(bx - dir * 3.2, 34.2);
      ctx.lineTo(bx + dir * 3.2, 34.2);
    }
    ctx.stroke();
  }

  // 10 Distinct Eye Styles!
  const es = rec.eyeStyle;
  for (const dir of [-1, 1]) {
    const ex = dir * 6.2;
    const ey = 38.8;
    if (es === 2) {
      // Happy crescent smiling eyes
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(ex, ey + 1, 3.2, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else if (es === 3) {
      // Calm narrow scholarly eyes
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 3.6, 1.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rec.irisCol;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (es === 1 || es === 8) {
      // Fierce / Heroic sharp angled eyes
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(ex - dir * 3.8, ey - 1.5);
      ctx.lineTo(ex + dir * 3.4, ey - 0.3);
      ctx.lineTo(ex + dir * 2.4, ey + 2.2);
      ctx.lineTo(ex - dir * 3.2, ey + 1.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rec.irisCol;
      ctx.beginPath();
      ctx.arc(ex, ey + 0.3, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (es === 4) {
      // Wide bright sparkling eyes
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ex, ey, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rec.irisCol;
      ctx.beginPath();
      ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 0.9, ey - 0.9, 0.95, 0, Math.PI * 2);
      ctx.fill();
    } else if (es === 5) {
      // Regal heavy-lidded eyes with eyeliner
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, ey + 0.5, 3.4, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rec.irisCol;
      ctx.beginPath();
      ctx.arc(ex, ey + 0.6, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(ex - dir * 4.0, ey - 1.2);
      ctx.lineTo(ex + dir * 3.6, ey - 1.0);
      ctx.stroke();
    } else {
      // Almond expressive eyes with iris + glint
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 3.3, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rec.irisCol;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 0.7, ey - 0.7, 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Round Scholar Spectacles (eyeStyle === 6) or Golden Monocle (eyeStyle === 7)!
  if (es === 6) {
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(-6.2, 38.8, 4.7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(6.2, 38.8, 4.7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-1.5, 38.8);
    ctx.lineTo(1.5, 38.8);
    ctx.stroke();
  } else if (es === 7) {
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(6.2, 38.8, 4.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(11, 40);
    ctx.quadraticCurveTo(13, 47, 10, 53);
    ctx.stroke();
  }

  // Subtle nose bridge
  ctx.strokeStyle = rec.skinShade;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 39.5);
  ctx.lineTo(-1, 43.8);
  ctx.lineTo(1.3, 44.3);
  ctx.stroke();
}

function drawMouth(ctx: CanvasRenderingContext2D, rec: LegoAvatarRecipe, INK: string): void {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  const m = rec.mouthStyle;

  if (m === 0 || m === 4) {
    // Warm smile
    ctx.beginPath();
    ctx.arc(0, 46.8, 4.2, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  } else if (m === 1) {
    // Confident half-smirk
    ctx.beginPath();
    ctx.moveTo(-3.5, 48.8);
    ctx.quadraticCurveTo(1, 49.4, 4.8, 46.8);
    ctx.stroke();
  } else if (m === 2 || m === 8) {
    // Stoic firm horizontal line
    ctx.beginPath();
    ctx.moveTo(-3.8, 48.4);
    ctx.lineTo(3.8, 48.4);
    ctx.stroke();
  } else if (m === 3) {
    // Joyful open laugh
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.arc(0, 47.2, 4.4, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-3.4, 47.4, 6.8, 1.5);
  } else if (m === 5) {
    // Fierce determined grit
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    canvasRoundRect(ctx, -4.2, 47, 8.4, 3.2, 1.2);
    ctx.fill();
    ctx.stroke();
  } else if (m === 6) {
    // Refined rosy lips
    ctx.fillStyle = '#be123c';
    ctx.beginPath();
    ctx.ellipse(0, 48.2, 3.8, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Gentle small thoughtful curve
    ctx.beginPath();
    ctx.arc(0, 47.4, 2.8, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }
}

function drawBeard(ctx: CanvasRenderingContext2D, rec: LegoAvatarRecipe, INK: string): void {
  const b = rec.beardStyle;
  if (b === 0) return;
  ctx.fillStyle = rec.hair;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;

  switch (b) {
    case 1: // Full royal beard
      ctx.beginPath();
      ctx.arc(0, 43, 15.2, 0.14 * Math.PI, 0.86 * Math.PI);
      ctx.quadraticCurveTo(0, 62, -14, 47);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 2: // Trimmed goatee + mustache
      ctx.beginPath();
      ctx.moveTo(-5, 51);
      ctx.lineTo(5, 51);
      ctx.lineTo(0, 59);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-3, 46.8, 3.8, 1.4, -0.15, 0, Math.PI * 2);
      ctx.ellipse(3, 46.8, 3.8, 1.4, 0.15, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 3: // Long flowing sage beard
      ctx.beginPath();
      ctx.moveTo(-13, 45);
      ctx.quadraticCurveTo(-11, 66, 0, 72);
      ctx.quadraticCurveTo(11, 66, 13, 45);
      ctx.quadraticCurveTo(0, 52, -13, 45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 4: // Bushy handlebar mustache (Einstein / Cavalier)
      ctx.beginPath();
      ctx.moveTo(-8.5, 47.6);
      ctx.quadraticCurveTo(-4, 44.6, 0, 46.6);
      ctx.quadraticCurveTo(4, 44.6, 8.5, 47.6);
      ctx.quadraticCurveTo(4, 49.6, 0, 48.2);
      ctx.quadraticCurveTo(-4, 49.6, -8.5, 47.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 5: // Forked general beard
      ctx.beginPath();
      ctx.moveTo(-11, 48);
      ctx.lineTo(-6, 63);
      ctx.lineTo(0, 56);
      ctx.lineTo(6, 63);
      ctx.lineTo(11, 48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 6: // Chin curtain
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = rec.hair;
      ctx.beginPath();
      ctx.arc(0, 40.5, 14.8, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
      break;
    case 7: // Rugged stubble shadow
      ctx.fillStyle = 'rgba(40, 30, 22, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 42, 14.8, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.closePath();
      ctx.fill();
      break;
    case 8: // Scholarly East Asian twin-whiskers (八字须 + 长须)
      ctx.strokeStyle = rec.hair;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-2, 46.6);
      ctx.quadraticCurveTo(-8, 47.5, -10, 53);
      ctx.moveTo(2, 46.6);
      ctx.quadraticCurveTo(8, 47.5, 10, 53);
      ctx.moveTo(0, 52);
      ctx.lineTo(0, 62);
      ctx.stroke();
      break;
    default: // Braided warrior beard
      ctx.beginPath();
      ctx.moveTo(-9, 49);
      ctx.lineTo(9, 49);
      ctx.lineTo(4, 65);
      ctx.lineTo(-4, 65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = rec.robeTrim;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-5, 57);
      ctx.lineTo(5, 57);
      ctx.stroke();
      break;
  }
}

function drawFrontHair(ctx: CanvasRenderingContext2D, rec: LegoAvatarRecipe, INK: string): void {
  if (rec.hairStyle === 12 && rec.headgear === 'none') return; // Shaved monk/warrior!
  ctx.fillStyle = rec.hair;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  const hs = rec.hairStyle;

  if (hs === 3 || hs === 10) {
    // Curly / coiled crown of hair
    for (const [cx, cy, r] of [[-12, 26, 6], [-5, 22, 6.5], [3, 22, 6.5], [11, 26, 6]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (hs === 9) {
    // Wild Einstein / Beethoven spiky mane!
    ctx.beginPath();
    ctx.moveTo(-18, 36);
    ctx.lineTo(-22, 26);
    ctx.lineTo(-14, 23);
    ctx.lineTo(-10, 15);
    ctx.lineTo(-2, 20);
    ctx.lineTo(5, 14);
    ctx.lineTo(12, 22);
    ctx.lineTo(22, 25);
    ctx.lineTo(18, 36);
    ctx.quadraticCurveTo(0, 26, -18, 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hs === 6 || hs === 8) {
    // Side-parted swept aristocratic bangs
    ctx.beginPath();
    ctx.moveTo(-16, 35);
    ctx.quadraticCurveTo(-15, 18, 2, 19);
    ctx.quadraticCurveTo(16, 20, 16, 35);
    ctx.quadraticCurveTo(6, 26, -4, 30);
    ctx.quadraticCurveTo(-12, 31, -16, 35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Sculpted classic crown hair + subtle highlight
    ctx.beginPath();
    ctx.arc(0, 33, 16.4, Math.PI * 1.04, -0.04 * Math.PI);
    ctx.quadraticCurveTo(11, 27, 0, 29);
    ctx.quadraticCurveTo(-11, 27, -16.2, 33);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = rec.hairHi;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 32, 12.5, Math.PI * 1.22, Math.PI * 1.68);
    ctx.stroke();
  }
}

function drawHeadgear(ctx: CanvasRenderingContext2D, rec: LegoAvatarRecipe, INK: string): void {
  const hg = rec.headgear;
  if (hg === 'none') return;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;

  switch (hg) {
    case 'laurel':
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 32, 17, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.ellipse(i * 4.8, 20 + Math.abs(i) * 1.6, 3.2, 1.5, i * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'spartan_helm':
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.ellipse(0, 14, 13, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(0, 33, 17.2, Math.PI, 0);
      ctx.lineTo(17, 42);
      ctx.lineTo(11, 35);
      ctx.lineTo(2, 35);
      ctx.lineTo(2, 44);
      ctx.lineTo(-2, 44);
      ctx.lineTo(-2, 35);
      ctx.lineTo(-11, 35);
      ctx.lineTo(-17, 42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'crown_imperial':
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(-15, 25);
      ctx.lineTo(-17, 13);
      ctx.lineTo(-8, 19);
      ctx.lineTo(0, 10);
      ctx.lineTo(8, 19);
      ctx.lineTo(17, 13);
      ctx.lineTo(15, 25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 19, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'egypt_crown':
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(-16, 25);
      ctx.lineTo(-22, 54);
      ctx.lineTo(-14, 54);
      ctx.lineTo(-14, 28);
      ctx.lineTo(14, 28);
      ctx.lineTo(14, 54);
      ctx.lineTo(22, 54);
      ctx.lineTo(16, 25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-15, 22, 30, 5.5);
      ctx.strokeRect(-15, 22, 30, 5.5);
      break;
    case 'winged_official':
      // Classic Tang/Song Chinese official winged hat (乌纱帽)!
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      canvasRoundRect(ctx, -13, 15, 26, 13, 4);
      ctx.fill();
      ctx.stroke();
      // Left & right wings!
      ctx.beginPath();
      canvasRoundRect(ctx, -27, 21, 15, 4.5, 2);
      canvasRoundRect(ctx, 12, 21, 15, 4.5, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-12, 24, 24, 2.5);
      break;
    case 'bamboo_hat':
      // Wide woven conical bamboo hat (斗笠)!
      ctx.fillStyle = '#e5c17b';
      ctx.beginPath();
      ctx.moveTo(-27, 28);
      ctx.lineTo(0, 11);
      ctx.lineTo(27, 28);
      ctx.quadraticCurveTo(0, 32, -27, 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'turban':
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(0, 21, 18.5, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, 21, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'beret':
      ctx.fillStyle = rec.robeMain;
      ctx.beginPath();
      ctx.ellipse(3, 21, 18, 7.5, 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'feathered_hat':
      ctx.fillStyle = rec.cape;
      ctx.beginPath();
      ctx.ellipse(0, 23, 21, 5.5, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      canvasRoundRect(ctx, -11, 14, 22, 10, 4);
      ctx.fill();
      ctx.stroke();
      // Sweeping feather plume!
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(8, 18);
      ctx.quadraticCurveTo(24, 6, 22, 22);
      ctx.quadraticCurveTo(16, 18, 8, 18);
      ctx.fill();
      ctx.stroke();
      break;
    case 'tricorn':
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(-22, 24);
      ctx.quadraticCurveTo(0, 9, 22, 24);
      ctx.lineTo(15, 28);
      ctx.lineTo(-15, 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-18, 24);
      ctx.quadraticCurveTo(0, 13, 18, 24);
      ctx.stroke();
      break;
    case 'kettle_helm':
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(0, 27, 15, Math.PI, 0);
      ctx.lineTo(22, 28);
      ctx.lineTo(-22, 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'floral_crown':
      for (const [fx, fy, col] of [[-12, 24, '#f472b6'], [-5, 20, '#fef08a'], [3, 20, '#fb7185'], [11, 24, '#a7f3d0']] as [number, number, string][]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(fx, fy, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    case 'fur_cap':
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      canvasRoundRect(ctx, -17, 16, 34, 13, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d6d3d1';
      ctx.fillRect(-17, 23, 34, 5);
      ctx.strokeRect(-17, 23, 34, 5);
      break;
    case 'circlet':
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-15, 27);
      ctx.quadraticCurveTo(0, 24, 15, 27);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 25.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'knight_halo':
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 32, 23, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      break;
    case 'hood':
      ctx.fillStyle = rec.robeMain;
      ctx.beginPath();
      ctx.arc(0, 35, 19.5, Math.PI * 0.92, 0.08 * Math.PI);
      ctx.lineTo(15, 27);
      ctx.quadraticCurveTo(0, 22, -15, 27);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'bandana':
      ctx.fillStyle = rec.robeTrim;
      ctx.fillRect(-16, 24, 32, 5.2);
      ctx.strokeRect(-16, 24, 32, 5.2);
      break;
  }
}

function drawProp(ctx: CanvasRenderingContext2D, rec: LegoAvatarRecipe, INK: string): void {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;

  switch (rec.prop) {
    case 'sword':
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(28, 86);
      ctx.lineTo(35, 44);
      ctx.lineTo(39, 49);
      ctx.lineTo(32, 87);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(24, 83, 13, 4);
      ctx.strokeRect(24, 83, 13, 4);
      break;
    case 'spear_shield':
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(-28, 88, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(-28, 88, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(29, 114);
      ctx.lineTo(35, 34);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(35, 27);
      ctx.lineTo(39, 39);
      ctx.lineTo(31, 39);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'scroll':
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      canvasRoundRect(ctx, 21, 70, 16, 22, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d97706';
      ctx.fillRect(19, 69, 20, 3.5);
      ctx.fillRect(19, 90, 20, 3.5);
      break;
    case 'flask':
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(30, 84, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#cffafe';
      ctx.fillRect(28, 70, 4, 7);
      ctx.strokeRect(28, 70, 4, 7);
      break;
    case 'astrolabe':
    case 'compass':
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(30, 81, 10.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(20, 81);
      ctx.lineTo(40, 81);
      ctx.moveTo(30, 71);
      ctx.lineTo(30, 91);
      ctx.stroke();
      break;
    case 'banner':
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(30, 114);
      ctx.lineTo(30, 30);
      ctx.stroke();
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.moveTo(30, 32);
      ctx.lineTo(48, 39);
      ctx.lineTo(30, 49);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'blueprint':
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      canvasRoundRect(ctx, 21, 71, 17, 21, 3);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(24, 75, 11, 13);
      break;
    case 'hammer':
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(29, 95);
      ctx.lineTo(33, 66);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.fillRect(25, 62, 16, 8);
      ctx.strokeRect(25, 62, 16, 8);
      break;
    case 'lute':
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.ellipse(30, 86, 8, 10, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(32, 77);
      ctx.lineTo(37, 56);
      ctx.stroke();
      break;
    case 'tome':
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      canvasRoundRect(ctx, 21, 72, 16, 20, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(25, 76, 8, 10);
      break;
    case 'scepter':
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(29, 104);
      ctx.lineTo(33, 56);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(33, 53, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'bow':
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(24, 80, 16, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(28, 65);
      ctx.lineTo(28, 95);
      ctx.stroke();
      break;
    case 'wheat':
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2.4;
      for (const ox of [-3, 0, 3]) {
        ctx.beginPath();
        ctx.moveTo(29 + ox, 95);
        ctx.lineTo(31 + ox * 1.8, 67);
        ctx.stroke();
      }
      break;
    case 'coin_pouch':
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.arc(30, 86, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    default:
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(30, 114);
      ctx.lineTo(33, 46);
      ctx.stroke();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(33, 45, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
  }
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string): void {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.22, y - r * 0.22, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.22, y + r * 0.22, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.22, y + r * 0.22, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.22, y - r * 0.22, x, y - r);
  ctx.closePath();
  ctx.fill();
}
