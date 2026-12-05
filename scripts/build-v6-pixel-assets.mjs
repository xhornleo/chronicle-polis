#!/usr/bin/env node
/**
 * Chronicle Polis V6 — Octopath Traveler HD-2D Modular Pixel Asset Pipeline
 *
 * Slices, chroma-key cleans (#FF00FF), despills, quantizes, and packs ALL 15 studio-grade
 * Octopath Traveler HD-2D raw sprite sheets into:
 *   - assets/art/pixel/faces_atlas.png        (4×9 grid × 64×64 -> 256×576 indexed PNG)
 *   - assets/art/pixel/bodies_atlas.png       (4×9 grid × 112×112 -> 448×1008 indexed PNG)
 *   - assets/scripts/hd2d/modularPixelManifest.ts (exact per-face & per-body pixel anchors + cultural/role tags)
 *   - assets/art/pixel/capital_lv1..7.png     (224×200 crisp indexed PNGs; lv6 copied from pixel_capital_hd2d.png)
 *   - assets/art/pixel/town_*.png             (192×176 crisp indexed PNGs for all 7 towns + metropolis)
 *   - assets/art/pixel/wonder_*.png           (192×176 crisp indexed PNGs for Great Library & Hanging Gardens)
 *   - assets/art/pixel/war_stronghold_*.png   (144×132 crisp indexed PNGs for ally/red/obsidian/bronze)
 *   - assets/art/pixel/unit_*.png             (80×80 crisp indexed PNGs for shield/cavalry/archer/boss)
 *   - assets/art/pixel/battle_arena_pixel.jpg (900×506 high-quality JPEG ~95-105 KB)
 *
 * Zero external npm dependencies (Node built-in zlib + system ffmpeg/ffprobe).
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(PROJECT_ROOT, 'assets/art/pixel');
const MANIFEST_PATH = path.join(PROJECT_ROOT, 'assets/scripts/hd2d/modularPixelManifest.ts');
const RAW_DIR =
  process.env.PIXEL_RAW_DIR ||
  '/Users/apple/.gemini/antigravity/brain/865bbc88-d5f9-4351-876e-25204be5dc90';
const DEBUG_DIR = process.env.PIXEL_DEBUG_DIR || '';

// ---------------------------------------------------------------------------
// 1. Metadata Catalogs (36 Faces + 36 Headless Bodies)
// ---------------------------------------------------------------------------

const FACE_META = [
  // faces_1 (Row 0..1)
  { id: 'ea_emperor', sheet: 'faces_1', sr: 0, sc: 0, gender: 'm', region: 'east_asia', roles: ['emperor', 'general', 'scholar'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 0, scaleMul: 0.96, centerXOffset: 1 },
  { id: 'med_sage', sheet: 'faces_1', sr: 0, sc: 1, gender: 'm', region: 'mediterranean', roles: ['scholar', 'emperor', 'oracle'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 6, scaleMul: 1.04, centerXOffset: 1 },
  { id: 'med_scholar_f', sheet: 'faces_1', sr: 0, sc: 2, gender: 'f', region: 'mediterranean', roles: ['scholar', 'oracle', 'emperor', 'merchant'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.11, chinLift: 1, scaleMul: 0.96, centerXOffset: 1 },
  { id: 'med_warrior', sheet: 'faces_1', sr: 0, sc: 3, gender: 'm', region: 'mediterranean', roles: ['general', 'warden', 'emperor'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 5, scaleMul: 1.02, centerXOffset: 1 },
  { id: 'ea_empress', sheet: 'faces_1', sr: 1, sc: 0, gender: 'f', region: 'east_asia', roles: ['emperor', 'oracle', 'scholar'], hasBeard: false, hasHairOrnaments: true, neckTrimRatio: 0.08, chinLift: 1, scaleMul: 1.04, centerXOffset: 4 },
  { id: 'ne_vizier', sheet: 'faces_1', sr: 1, sc: 1, gender: 'm', region: 'near_east', roles: ['emperor', 'merchant', 'scholar', 'general'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.06, chinLift: 3, scaleMul: 0.96, centerXOffset: 1 },
  { id: 'nordic_chief', sheet: 'faces_1', sr: 1, sc: 2, gender: 'm', region: 'mediterranean', roles: ['general', 'warden', 'pioneer'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.05, chinLift: 2, scaleMul: 0.98, centerXOffset: 1 },
  { id: 'africa_queen', sheet: 'faces_1', sr: 1, sc: 3, gender: 'f', region: 'sub_saharan', roles: ['emperor', 'warden', 'oracle', 'merchant'], hasBeard: false, hasHairOrnaments: true, neckTrimRatio: 0.09, chinLift: 1, scaleMul: 0.96, centerXOffset: 1 },

  // faces_2 (Row 2..3)
  { id: 'italian_inventor', sheet: 'faces_2', sr: 0, sc: 0, gender: 'm', region: 'mediterranean', roles: ['artisan', 'scholar', 'merchant'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 2, scaleMul: 1.02 },
  { id: 'indus_healer_f', sheet: 'faces_2', sr: 0, sc: 1, gender: 'f', region: 'indus', roles: ['oracle', 'scholar', 'emperor', 'pioneer'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 3, scaleMul: 1.02 },
  { id: 'elder_sage', sheet: 'faces_2', sr: 0, sc: 2, gender: 'm', region: 'east_asia', roles: ['scholar', 'oracle', 'artisan'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 8, scaleMul: 1.06 },
  { id: 'scout_boy', sheet: 'faces_2', sr: 0, sc: 3, gender: 'm', region: 'mediterranean', roles: ['warden', 'pioneer', 'merchant'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 0, scaleMul: 0.96 },
  { id: 'inca_ruler', sheet: 'faces_2', sr: 1, sc: 0, gender: 'm', region: 'mesoamerica', roles: ['emperor', 'general', 'warden', 'pioneer'], hasBeard: false, hasHairOrnaments: true, neckTrimRatio: 0.0, chinLift: 2, scaleMul: 0.98 },
  { id: 'renaissance_lady', sheet: 'faces_2', sr: 1, sc: 1, gender: 'f', region: 'mediterranean', roles: ['emperor', 'scholar', 'oracle', 'merchant'], hasBeard: false, hasHairOrnaments: true, neckTrimRatio: 0.0, chinLift: 2, scaleMul: 1.02 },
  { id: 'grizzled_captain', sheet: 'faces_2', sr: 1, sc: 2, gender: 'm', region: 'mediterranean', roles: ['general', 'merchant', 'warden', 'emperor'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 5, scaleMul: 1.02 },
  { id: 'silver_oracle_f', sheet: 'faces_2', sr: 1, sc: 3, gender: 'f', region: 'mediterranean', roles: ['oracle', 'scholar', 'emperor'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 4, scaleMul: 1.04 },

  // faces_3 (Row 4..5)
  { id: 'victorian_scientist', sheet: 'faces_3', sr: 0, sc: 0, gender: 'm', region: 'mediterranean', roles: ['scholar', 'artisan', 'emperor', 'general'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 1, scaleMul: 0.98 },
  { id: 'desert_warrior_f', sheet: 'faces_3', sr: 0, sc: 1, gender: 'f', region: 'near_east', roles: ['general', 'warden', 'emperor'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 2, scaleMul: 1.04 },
  { id: 'master_craftsman', sheet: 'faces_3', sr: 0, sc: 2, gender: 'm', region: 'mediterranean', roles: ['artisan', 'merchant', 'pioneer'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 1, scaleMul: 0.96 },
  { id: 'ea_poet_f', sheet: 'faces_3', sr: 0, sc: 3, gender: 'f', region: 'east_asia', roles: ['oracle', 'scholar', 'pioneer', 'merchant'], hasBeard: false, hasHairOrnaments: true, neckTrimRatio: 0.0, chinLift: 2, scaleMul: 1.00 },
  { id: 'wise_monk', sheet: 'faces_3', sr: 1, sc: 0, gender: 'm', region: 'indus', roles: ['oracle', 'scholar', 'emperor', 'warden'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 1, scaleMul: 0.92 },
  { id: 'silver_diplomat', sheet: 'faces_3', sr: 1, sc: 1, gender: 'm', region: 'mediterranean', roles: ['emperor', 'scholar', 'general', 'merchant'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 5, scaleMul: 1.02 },
  { id: 'bob_explorer_f', sheet: 'faces_3', sr: 1, sc: 2, gender: 'f', region: 'mediterranean', roles: ['warden', 'scholar', 'oracle', 'pioneer'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 1, scaleMul: 0.98 },
  { id: 'egypt_pharaoh_f', sheet: 'faces_3', sr: 1, sc: 3, gender: 'f', region: 'near_east', roles: ['emperor', 'oracle', 'merchant'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 2, scaleMul: 1.00 },

  // faces_4 (Row 6..8 — 4×3 sheet = 12 new HD-2D faces)
  { id: 'steppe_khan', sheet: 'faces_4', sr: 0, sc: 0, gender: 'm', region: 'east_asia', roles: ['general', 'emperor', 'warden'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 1, scaleMul: 1.06 },
  { id: 'roman_empress', sheet: 'faces_4', sr: 0, sc: 1, gender: 'f', region: 'mediterranean', roles: ['emperor', 'oracle', 'scholar'], hasBeard: false, hasHairOrnaments: true, neckTrimRatio: 0.0, chinLift: 1, scaleMul: 1.02 },
  { id: 'samurai_strategist', sheet: 'faces_4', sr: 0, sc: 2, gender: 'm', region: 'east_asia', roles: ['general', 'emperor', 'warden'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 0, scaleMul: 0.98 },
  { id: 'elizabethan_noble_f', sheet: 'faces_4', sr: 0, sc: 3, gender: 'f', region: 'mediterranean', roles: ['emperor', 'merchant', 'scholar'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 0, scaleMul: 1.02, centerXOffset: 1 },
  { id: 'mayan_astronomer', sheet: 'faces_4', sr: 1, sc: 0, gender: 'm', region: 'mesoamerica', roles: ['scholar', 'oracle', 'emperor'], hasBeard: false, hasHairOrnaments: true, neckTrimRatio: 0.0, chinLift: 0, scaleMul: 0.96 },
  { id: 'norse_shieldmaiden', sheet: 'faces_4', sr: 1, sc: 1, gender: 'f', region: 'mediterranean', roles: ['general', 'warden', 'pioneer'], hasBeard: false, hasHairOrnaments: true, neckTrimRatio: 0.0, chinLift: 0, scaleMul: 1.04, centerXOffset: 1 },
  { id: 'ottoman_sultan', sheet: 'faces_4', sr: 1, sc: 2, gender: 'm', region: 'near_east', roles: ['emperor', 'general', 'merchant'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 4, scaleMul: 1.02 },
  { id: 'prodigy_inventor_f', sheet: 'faces_4', sr: 1, sc: 3, gender: 'f', region: 'mediterranean', roles: ['artisan', 'scholar', 'pioneer'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 0, scaleMul: 0.98 },
  { id: 'african_griot', sheet: 'faces_4', sr: 2, sc: 0, gender: 'm', region: 'sub_saharan', roles: ['oracle', 'scholar', 'emperor'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 3, scaleMul: 0.98 },
  { id: 'tang_poetess_f', sheet: 'faces_4', sr: 2, sc: 1, gender: 'f', region: 'east_asia', roles: ['oracle', 'emperor', 'scholar'], hasBeard: false, hasHairOrnaments: true, neckTrimRatio: 0.0, chinLift: 0, scaleMul: 1.04 },
  { id: 'renaissance_sculptor', sheet: 'faces_4', sr: 2, sc: 2, gender: 'm', region: 'mediterranean', roles: ['artisan', 'scholar', 'oracle'], hasBeard: true, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 5, scaleMul: 1.04 },
  { id: 'baroque_composer', sheet: 'faces_4', sr: 2, sc: 3, gender: 'm', region: 'mediterranean', roles: ['oracle', 'scholar', 'emperor'], hasBeard: false, hasHairOrnaments: false, neckTrimRatio: 0.0, chinLift: 1, scaleMul: 1.02, centerXOffset: 1 },
];

const BODY_META = [
  // bodies_1 (Row 0..1)
  { id: 'ea_dragon_robe', sheet: 'bodies_1', sr: 0, sc: 0, gender: 'any', region: 'east_asia', roles: ['emperor', 'scholar'], collarSearchBand: [0.35, 0.72] },
  { id: 'greek_hoplite', sheet: 'bodies_1', sr: 0, sc: 1, gender: 'm', region: 'mediterranean', roles: ['general', 'warden'], collarSearchBand: [0.36, 0.68] },
  { id: 'renaissance_astronomer', sheet: 'bodies_1', sr: 0, sc: 2, gender: 'any', region: 'mediterranean', roles: ['scholar', 'artisan'], collarSearchBand: [0.42, 0.76] },
  { id: 'paladin_knight', sheet: 'bodies_1', sr: 0, sc: 3, gender: 'any', region: 'mediterranean', roles: ['general', 'emperor'], collarSearchBand: [0.42, 0.74] },
  { id: 'silk_vizier', sheet: 'bodies_1', sr: 1, sc: 0, gender: 'any', region: 'near_east', roles: ['merchant', 'scholar', 'emperor'], collarSearchBand: [0.38, 0.72] },
  { id: 'egypt_pharaoh', sheet: 'bodies_1', sr: 1, sc: 1, gender: 'any', region: 'near_east', roles: ['emperor', 'oracle'], collarSearchBand: [0.40, 0.74] },
  { id: 'forest_ranger', sheet: 'bodies_1', sr: 1, sc: 2, gender: 'any', region: 'mediterranean', roles: ['warden', 'pioneer'], collarSearchBand: [0.35, 0.68] },
  { id: 'master_artisan', sheet: 'bodies_1', sr: 1, sc: 3, gender: 'any', region: 'mediterranean', roles: ['artisan', 'pioneer'], collarSearchBand: [0.38, 0.74] },

  // bodies_2 (Row 2..3)
  { id: 'persian_navigator', sheet: 'bodies_2', sr: 0, sc: 0, gender: 'any', region: 'near_east', roles: ['merchant', 'scholar', 'oracle'], collarSearchBand: [0.40, 0.76] },
  { id: 'steppe_warlord', sheet: 'bodies_2', sr: 0, sc: 1, gender: 'any', region: 'east_asia', roles: ['general', 'warden'], collarSearchBand: [0.44, 0.78] },
  { id: 'royal_empress_gown', sheet: 'bodies_2', sr: 0, sc: 2, gender: 'f', region: 'mediterranean', roles: ['emperor', 'oracle', 'scholar'], collarSearchBand: [0.38, 0.72] },
  { id: 'imperial_admiral', sheet: 'bodies_2', sr: 0, sc: 3, gender: 'any', region: 'mediterranean', roles: ['emperor', 'general', 'merchant'], collarSearchBand: [0.46, 0.80] },
  { id: 'roman_senator', sheet: 'bodies_2', sr: 1, sc: 0, gender: 'any', region: 'mediterranean', roles: ['emperor', 'scholar', 'oracle'], collarSearchBand: [0.42, 0.76] },
  { id: 'inca_sun_priest', sheet: 'bodies_2', sr: 1, sc: 1, gender: 'any', region: 'mesoamerica', roles: ['emperor', 'oracle', 'warden'], collarSearchBand: [0.44, 0.78] },
  { id: 'alchemist_scientist', sheet: 'bodies_2', sr: 1, sc: 2, gender: 'any', region: 'mediterranean', roles: ['scholar', 'artisan', 'oracle'], collarSearchBand: [0.42, 0.76] },
  { id: 'agrarian_pioneer', sheet: 'bodies_2', sr: 1, sc: 3, gender: 'any', region: 'mediterranean', roles: ['pioneer', 'merchant'], collarSearchBand: [0.44, 0.80] },

  // bodies_3 (Row 4..5)
  { id: 'imperial_sovereign', sheet: 'bodies_3', sr: 0, sc: 0, gender: 'any', region: 'mediterranean', roles: ['emperor', 'general'], collarSearchBand: [0.40, 0.74] },
  { id: 'grand_archivist', sheet: 'bodies_3', sr: 0, sc: 1, gender: 'any', region: 'mediterranean', roles: ['scholar', 'oracle'], collarSearchBand: [0.44, 0.78] },
  { id: 'ea_voyager', sheet: 'bodies_3', sr: 0, sc: 2, gender: 'any', region: 'east_asia', roles: ['merchant', 'warden', 'pioneer'], collarSearchBand: [0.42, 0.78] },
  { id: 'siege_forgemaster', sheet: 'bodies_3', sr: 0, sc: 3, gender: 'm', region: 'mediterranean', roles: ['artisan', 'general'], collarSearchBand: [0.46, 0.80] },
  { id: 'emerald_muse_gown', sheet: 'bodies_3', sr: 1, sc: 0, gender: 'f', region: 'mediterranean', roles: ['oracle', 'emperor', 'scholar'], collarSearchBand: [0.36, 0.70] },
  { id: 'herbalist_healer', sheet: 'bodies_3', sr: 1, sc: 1, gender: 'any', region: 'east_asia', roles: ['oracle', 'pioneer', 'scholar'], collarSearchBand: [0.36, 0.70] },
  { id: 'crimson_halberdier', sheet: 'bodies_3', sr: 1, sc: 2, gender: 'any', region: 'mediterranean', roles: ['general', 'warden'], collarSearchBand: [0.46, 0.80] },
  { id: 'master_architect', sheet: 'bodies_3', sr: 1, sc: 3, gender: 'any', region: 'mediterranean', roles: ['artisan', 'scholar'], collarSearchBand: [0.36, 0.70] },

  // bodies_4 (Row 6..8 — 4×3 sheet = 12 new HD-2D headless bodies)
  { id: 'samurai_armor', sheet: 'bodies_4', sr: 0, sc: 0, gender: 'any', region: 'east_asia', roles: ['general', 'warden', 'emperor'], collarSearchBand: [0.28, 0.60] },
  { id: 'ottoman_caftan', sheet: 'bodies_4', sr: 0, sc: 1, gender: 'any', region: 'near_east', roles: ['emperor', 'general', 'merchant'], collarSearchBand: [0.26, 0.56] },
  { id: 'elizabethan_ruff_gown', sheet: 'bodies_4', sr: 0, sc: 2, gender: 'f', region: 'mediterranean', roles: ['emperor', 'scholar', 'oracle'], collarSearchBand: [0.32, 0.64], collarYExtraRatio: 0.032 },
  { id: 'mayan_feathered_mantle', sheet: 'bodies_4', sr: 0, sc: 3, gender: 'm', region: 'mesoamerica', roles: ['oracle', 'emperor', 'scholar', 'general'], collarSearchBand: [0.30, 0.62] },
  { id: 'norse_chainmail', sheet: 'bodies_4', sr: 1, sc: 0, gender: 'any', region: 'mediterranean', roles: ['general', 'warden', 'pioneer'], collarSearchBand: [0.26, 0.58] },
  { id: 'baroque_composer_coat', sheet: 'bodies_4', sr: 1, sc: 1, gender: 'any', region: 'mediterranean', roles: ['oracle', 'scholar', 'artisan'], collarSearchBand: [0.28, 0.60] },
  { id: 'ming_crane_robe', sheet: 'bodies_4', sr: 1, sc: 2, gender: 'any', region: 'east_asia', roles: ['emperor', 'scholar', 'merchant'], collarSearchBand: [0.26, 0.58] },
  { id: 'sculptor_apron', sheet: 'bodies_4', sr: 1, sc: 3, gender: 'any', region: 'mediterranean', roles: ['artisan', 'pioneer', 'scholar'], collarSearchBand: [0.32, 0.68] },
  { id: 'viking_navigator_cloak', sheet: 'bodies_4', sr: 2, sc: 0, gender: 'any', region: 'mediterranean', roles: ['pioneer', 'merchant', 'warden'], collarSearchBand: [0.24, 0.58] },
  { id: 'tang_pipa_dress', sheet: 'bodies_4', sr: 2, sc: 1, gender: 'f', region: 'east_asia', roles: ['oracle', 'emperor', 'scholar'], collarSearchBand: [0.38, 0.66] },
  { id: 'victorian_engineer_coat', sheet: 'bodies_4', sr: 2, sc: 2, gender: 'any', region: 'mediterranean', roles: ['artisan', 'scholar', 'merchant'], collarSearchBand: [0.28, 0.60] },
  { id: 'greek_oracle_chiton', sheet: 'bodies_4', sr: 2, sc: 3, gender: 'm', region: 'mediterranean', roles: ['oracle', 'scholar', 'emperor'], collarSearchBand: [0.28, 0.58] },
];

const RAW_SHEETS = {
  faces_1: 'hd2d_faces_sheet_1_final_1796444612652.jpg',
  faces_2: 'hd2d_faces_sheet_2_1796444567397.jpg',
  faces_3: 'hd2d_faces_sheet_3_1796444524211.jpg',
  faces_4: 'hd2d_faces_sheet_4_1796447708137.jpg',
  bodies_1: 'hd2d_bodies_sheet_1_v3_1796444621891.jpg',
  bodies_2: 'hd2d_bodies_sheet_2_refined_1796444546912.jpg',
  bodies_3: 'hd2d_bodies_sheet_3_1796444612321.jpg',
  bodies_4: 'hd2d_bodies_sheet_4_1796447674525.jpg',
  capital_1_4: 'hd2d_capital_tiers_1_4_1796444542195.jpg',
  capital_5_7: 'hd2d_capital_tiers_5_7_1796444517745.jpg',
  towns_1: 'hd2d_towns_sheet_1_1796444520606.jpg',
  towns_2: 'hd2d_towns_sheet_2_1796444535285.jpg',
  war_strongholds: 'hd2d_war_strongholds_clean_1796444544653.jpg',
  war_units: 'hd2d_war_units_1796444519841.jpg',
  battle_arena_pixel: 'hd2d_battle_arena_pixel_1796444536617.jpg',
};

// ---------------------------------------------------------------------------
// 2. ffmpeg Decode & Pure-Node PNG Encoding + Indexed Palette Optimization
// ---------------------------------------------------------------------------

function probeDimensions(filePath) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', filePath],
    { encoding: 'utf8' }
  ).trim();
  const [wStr, hStr] = out.split('x');
  return { w: parseInt(wStr, 10), h: parseInt(hStr, 10) };
}

function decodeToRgba(filePath) {
  const { w, h } = probeDimensions(filePath);
  const raw = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', filePath, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'],
    { maxBuffer: w * h * 4 + 2 * 1024 * 1024 }
  );
  if (raw.length !== w * h * 4) {
    throw new Error(`Unexpected RGBA size for ${filePath}: ${raw.length} != ${w * h * 4}`);
  }
  return { w, h, data: new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength) };
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 1; // Sub filter
    for (let x = 0; x < stride; x++) {
      const cur = rgba[y * stride + x];
      const left = x >= 4 ? rgba[y * stride + x - 4] : 0;
      raw[rowStart + 1 + x] = (cur - left) & 0xff;
    }
  }
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function writeIndexedPng(w, h, rgba, outPath, maxColors) {
  const tmpRgbaPath = `${outPath}.rgba.tmp.png`;
  const palPath = `${outPath}.pal.tmp.png`;
  writeFileSync(tmpRgbaPath, encodeRgbaPng(w, h, rgba));
  try {
    execFileSync(
      'ffmpeg',
      [
        '-v', 'error', '-y',
        '-i', tmpRgbaPath,
        '-vf', `palettegen=max_colors=${maxColors}:reserve_transparent=1:stats_mode=single`,
        palPath,
      ],
      { stdio: 'ignore' }
    );
    execFileSync(
      'ffmpeg',
      [
        '-v', 'error', '-y',
        '-i', tmpRgbaPath,
        '-i', palPath,
        '-lavfi', 'paletteuse=dither=none:alpha_threshold=128',
        '-compression_level', '9',
        outPath,
      ],
      { stdio: 'ignore' }
    );
    if (statSync(outPath).size >= statSync(tmpRgbaPath).size) {
      writeFileSync(outPath, readFileSync(tmpRgbaPath));
    }
  } finally {
    if (existsSync(palPath)) execFileSync('rm', ['-f', palPath]);
    if (existsSync(tmpRgbaPath)) execFileSync('rm', ['-f', tmpRgbaPath]);
  }
}

// ---------------------------------------------------------------------------
// 3. Spotless #FF00FF Magenta Chroma-Key (Sakura-Safe!) + 2-Pass Edge Despill
// ---------------------------------------------------------------------------

function magentaScore(r, g, b) {
  return Math.min(r, b) - g;
}

function colorDist(r, g, b, br, bg, bb) {
  const dr = r - br;
  const dg = g - bg;
  const db = b - bb;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function isPastelPinkArt(r, g, b) {
  // Protects cherry blossom sakura petals (warm pink with high G and R > B)
  return g >= 115 && r > b + 16 && r >= 185;
}

function keyOutMagenta(w, h, data, opts = {}) {
  const protectSakura = Boolean(opts.protectSakura);
  const corners = [0, (w - 1) * 4, ((h - 1) * w) * 4, ((h - 1) * w + (w - 1)) * 4];
  let br = 0, bg = 0, bb = 0;
  for (const idx of corners) {
    br += data[idx];
    bg += data[idx + 1];
    bb += data[idx + 2];
  }
  br /= 4; bg /= 4; bb /= 4;

  const total = w * h;
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0, qTail = 0;

  const isExteriorMagenta = (idx) => {
    const o = idx * 4;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    if (protectSakura && isPastelPinkArt(r, g, b)) return false;
    const ms = magentaScore(r, g, b);
    if (ms > 85 && r > 170 && b > 170 && g < 118) return true;
    if (ms > 42 && r > 118 && b > 118 && g < (protectSakura ? 128 : 158) && colorDist(r, g, b, br, bg, bb) < 170) {
      return true;
    }
    return false;
  };

  const tryEnqueue = (x, y) => {
    const idx = y * w + x;
    if (isBg[idx]) return;
    if (isExteriorMagenta(idx)) {
      isBg[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryEnqueue(0, y);
    tryEnqueue(w - 1, y);
  }

  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) tryEnqueue(x - 1, y);
    if (x < w - 1) tryEnqueue(x + 1, y);
    if (y > 0) tryEnqueue(x, y - 1);
    if (y < h - 1) tryEnqueue(x, y + 1);
  }

  // Enclosed bright-magenta holes (between legs, bows, handles, arches)
  qHead = 0; qTail = 0;
  for (let i = 0; i < total; i++) {
    if (isBg[i]) continue;
    const o = i * 4;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    if (protectSakura && isPastelPinkArt(r, g, b)) continue;
    const ms = magentaScore(r, g, b);
    if (r > 180 && b > 180 && g < 92 && ms > 102) {
      isBg[i] = 1;
      queue[qTail++] = i;
    }
  }
  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x = idx % w;
    const y = (idx - x) / w;
    const ns = [
      x > 0 ? idx - 1 : -1,
      x < w - 1 ? idx + 1 : -1,
      y > 0 ? idx - w : -1,
      y < h - 1 ? idx + w : -1,
    ];
    for (const ni of ns) {
      if (ni < 0 || isBg[ni]) continue;
      const o = ni * 4;
      const r = data[o], g = data[o + 1], b = data[o + 2];
      if (protectSakura && isPastelPinkArt(r, g, b)) continue;
      const ms = magentaScore(r, g, b);
      if (ms > 46 && r > 125 && b > 125 && g < (protectSakura ? 120 : 148)) {
        isBg[ni] = 1;
        queue[qTail++] = ni;
      }
    }
  }

  for (let i = 0; i < total; i++) {
    if (isBg[i]) data[i * 4 + 3] = 0;
  }

  // 2-Pass Edge Erode + Despill on high-res silhouette boundary
  for (let pass = 0; pass < 2; pass++) {
    const toErase = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const o = idx * 4;
        if (data[o + 3] === 0) continue;

        let touchesBg = false;
        for (let dy = -1; dy <= 1 && !touchesBg; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            if (data[((y + dy) * w + (x + dx)) * 4 + 3] === 0) {
              touchesBg = true;
              break;
            }
          }
        }
        if (!touchesBg) continue;

        const r = data[o], g = data[o + 1], b = data[o + 2];
        if (protectSakura && isPastelPinkArt(r, g, b)) continue;
        const ms = magentaScore(r, g, b);
        if (ms > 26 && r > 98 && b > 98 && g < 135) {
          toErase.push(idx);
          continue;
        }
        if (ms > 10 && g < 145) {
          const cap = Math.min(255, g + 10);
          data[o] = Math.min(r, cap + Math.round((r - cap) * 0.25));
          data[o + 2] = Math.min(b, cap + Math.round((b - cap) * 0.25));
        }
      }
    }
    for (const idx of toErase) data[idx * 4 + 3] = 0;
  }
}

// ---------------------------------------------------------------------------
// 4. Valley-Guided Grid Slicer & Sub-Image Helpers
// ---------------------------------------------------------------------------

function findSplitCuts(w, h, data, count, vertical) {
  const dim = vertical ? w : h;
  const other = vertical ? h : w;
  const cuts = [0];
  for (let i = 1; i < count; i++) {
    const ideal = Math.round((dim * i) / count);
    const searchRad = Math.round(dim * 0.06);
    let bestPos = ideal;
    let bestScore = Infinity;
    for (let p = Math.max(1, ideal - searchRad); p <= Math.min(dim - 1, ideal + searchRad); p++) {
      let opaque = 0;
      for (let q = 0; q < other; q++) {
        const x = vertical ? p : q;
        const y = vertical ? q : p;
        if (data[(y * w + x) * 4 + 3] > 0) opaque++;
      }
      // Prefer 0 opaque pixels closest to ideal center
      const score = opaque * 1000 + Math.abs(p - ideal);
      if (score < bestScore) {
        bestScore = score;
        bestPos = p;
      }
    }
    cuts.push(bestPos);
  }
  cuts.push(dim);
  return cuts;
}

function cropRgba(w, h, data, x0, y0, x1, y1) {
  const cw = x1 - x0;
  const ch = y1 - y0;
  const out = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const srcStart = ((y0 + y) * w + x0) * 4;
    out.set(data.subarray(srcStart, srcStart + cw * 4), y * cw * 4);
  }
  return { w: cw, h: ch, data: out };
}

function computeBBox(w, h, data) {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return { minX: 0, minY: 0, maxX: 0, maxY: 0, bw: 1, bh: 1 };
  return { minX, minY, maxX, maxY, bw: maxX - minX + 1, bh: maxY - minY + 1 };
}

/**
 * Removes tiny stray disconnected speckles (<= minPixels) in a sliced cell
 * while keeping all genuine sprite components (weapons, floating particles, smoke puffs, earrings).
 */
function removeTinyDust(w, h, data, minPixels = 16) {
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (visited[i] || data[i * 4 + 3] === 0) continue;
    let qH = 0, qT = 0;
    visited[i] = 1;
    queue[qT++] = i;
    while (qH < qT) {
      const idx = queue[qH++];
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0 && !visited[idx - 1] && data[(idx - 1) * 4 + 3] > 0) { visited[idx - 1] = 1; queue[qT++] = idx - 1; }
      if (x < w - 1 && !visited[idx + 1] && data[(idx + 1) * 4 + 3] > 0) { visited[idx + 1] = 1; queue[qT++] = idx + 1; }
      if (y > 0 && !visited[idx - w] && data[(idx - w) * 4 + 3] > 0) { visited[idx - w] = 1; queue[qT++] = idx - w; }
      if (y < h - 1 && !visited[idx + w] && data[(idx + w) * 4 + 3] > 0) { visited[idx + w] = 1; queue[qT++] = idx + w; }
    }
    if (qT <= minPixels) {
      for (let k = 0; k < qT; k++) data[queue[k] * 4 + 3] = 0;
    }
  }
}

// ---------------------------------------------------------------------------
// 5. Crisp Pixel-Art Resampler + Post-Cleanup
// ---------------------------------------------------------------------------

function resampleToTarget(srcW, srcH, srcData, outW, outH, opts) {
  const {
    scale,
    srcAnchorX,
    srcAnchorY,
    dstAnchorX,
    dstAnchorY,
    protectSakura = false,
    opaqueThresh = 0.45,
  } = opts;

  const out = new Uint8Array(outW * outH * 4);

  for (let ty = 0; ty < outH; ty++) {
    const sy0f = (ty - dstAnchorY) / scale + srcAnchorY;
    const sy1f = (ty + 1 - dstAnchorY) / scale + srcAnchorY;
    const sy0 = Math.max(0, Math.floor(sy0f));
    const sy1 = Math.min(srcH, Math.ceil(sy1f));
    if (sy1 <= sy0) continue;

    for (let tx = 0; tx < outW; tx++) {
      const sx0f = (tx - dstAnchorX) / scale + srcAnchorX;
      const sx1f = (tx + 1 - dstAnchorX) / scale + srcAnchorX;
      const sx0 = Math.max(0, Math.floor(sx0f));
      const sx1 = Math.min(srcW, Math.ceil(sx1f));
      if (sx1 <= sx0) continue;

      let totalCount = 0;
      let opaqueCount = 0;
      let darkCount = 0;
      const opaqueSamples = [];
      const darkSamples = [];

      const cx = (sx0f + sx1f) * 0.5;
      const cy = (sy0f + sy1f) * 0.5;

      for (let sy = sy0; sy < sy1; sy++) {
        for (let sx = sx0; sx < sx1; sx++) {
          totalCount++;
          const o = (sy * srcW + sx) * 4;
          if (srcData[o + 3] === 0) continue;
          opaqueCount++;
          const r = srcData[o], g = srcData[o + 1], b = srcData[o + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const dist2 = (sx + 0.5 - cx) ** 2 + (sy + 0.5 - cy) ** 2;
          const entry = { r, g, b, lum, dist2 };
          opaqueSamples.push(entry);
          if (lum < 60) {
            darkCount++;
            darkSamples.push(entry);
          }
        }
      }

      if (totalCount === 0 || opaqueCount / totalCount < opaqueThresh) continue;

      const pool = darkCount / opaqueCount >= 0.36 && darkSamples.length > 0 ? darkSamples : opaqueSamples;
      pool.sort((a, b) => a.dist2 - b.dist2);
      const topK = pool.slice(0, Math.max(1, Math.min(pool.length, 9)));
      topK.sort((a, b) => a.lum - b.lum);
      const chosen = topK[Math.floor(topK.length / 2)];

      const dstO = (ty * outW + tx) * 4;
      out[dstO] = chosen.r;
      out[dstO + 1] = chosen.g;
      out[dstO + 2] = chosen.b;
      out[dstO + 3] = 255;
    }
  }

  postCleanSprite(outW, outH, out, protectSakura);
  return out;
}

function postCleanSprite(w, h, data, protectSakura = false) {
  const eraseList = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (data[o + 3] === 0) continue;

      let opaqueNeighbors = 0;
      let touchesTrans = false;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) {
            touchesTrans = true;
            continue;
          }
          if (data[(ny * w + nx) * 4 + 3] > 0) opaqueNeighbors++;
          else touchesTrans = true;
        }
      }
      if (opaqueNeighbors <= 1) {
        eraseList.push(o);
        continue;
      }

      if (touchesTrans) {
        const r = data[o], g = data[o + 1], b = data[o + 2];
        if (protectSakura && isPastelPinkArt(r, g, b)) continue;
        const ms = magentaScore(r, g, b);
        if (ms > 18 && r > 120 && b > 120 && g < 135) {
          const lum = Math.min(54, Math.round(0.299 * r + 0.587 * g + 0.114 * b));
          data[o] = Math.min(255, Math.round(lum * 1.12));
          data[o + 1] = Math.round(lum * 0.85);
          data[o + 2] = Math.round(lum * 0.80);
        } else if (ms > 10 && g < 140) {
          const cap = Math.min(255, g + 10);
          data[o] = Math.min(r, cap);
          data[o + 2] = Math.min(b, cap);
        }
      }
    }
  }
  for (const o of eraseList) data[o + 3] = 0;
}

function quantizeBoxedSprite(srcW, srcH, srcData, outW, outH, opts = {}) {
  const { padX = 4, padTop = 4, padBot = 4, alignBottom = false, protectSakura = false } = opts;
  const bbox = computeBBox(srcW, srcH, srcData);
  const availW = outW - padX * 2;
  const availH = outH - padTop - padBot;
  const scale = Math.min(availW / bbox.bw, availH / bbox.bh);
  const drawW = bbox.bw * scale;
  const drawH = bbox.bh * scale;
  const dstAnchorX = Math.floor((outW - drawW) / 2);
  const dstAnchorY = alignBottom ? Math.floor(outH - padBot - drawH) : Math.floor((outH - drawH) / 2);
  return resampleToTarget(srcW, srcH, srcData, outW, outH, {
    scale,
    srcAnchorX: bbox.minX,
    srcAnchorY: bbox.minY,
    dstAnchorX,
    dstAnchorY,
    protectSakura,
  });
}

function auditSprite(w, h, data, protectSakura = false) {
  let opaque = 0;
  let fringeCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (data[o + 3] === 0) continue;
      opaque++;
      let isEdge = false;
      for (let dy = -1; dy <= 1 && !isEdge; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || data[(ny * w + nx) * 4 + 3] === 0) {
            isEdge = true;
            break;
          }
        }
      }
      if (isEdge) {
        const r = data[o], g = data[o + 1], b = data[o + 2];
        if (protectSakura && isPastelPinkArt(r, g, b)) continue;
        if (magentaScore(r, g, b) > 22 && r > 120 && b > 120 && g < 135) fringeCount++;
      }
    }
  }
  return { opaque, fringeCount };
}

function blitIntoAtlas(atlasW, atlasData, cellW, cellH, cellData, col, row) {
  const ox = col * cellW;
  const oy = row * cellH;
  for (let y = 0; y < cellH; y++) {
    const srcOff = y * cellW * 4;
    const dstOff = ((oy + y) * atlasW + ox) * 4;
    atlasData.set(cellData.subarray(srcOff, srcOff + cellW * 4), dstOff);
  }
}

// ---------------------------------------------------------------------------
// 6. Auto-Detection of Face Geometry & Body Collar Anchors
// ---------------------------------------------------------------------------

/**
 * Finds the exact visual horizontal center of a face (skin+eyes mass, NOT skewed by hairpins or side locks)
 * and trims tiny residual neck stubs cleanly if neckTrimRatio > 0.
 */
function preprocessRawFace(cell, meta) {
  const { w, h, data } = cell;
  removeTinyDust(w, h, data, 24);
  const bbox = computeBBox(w, h, data);

  // Trim bottom residual neck stub on faces_1 cells that had neck stubs
  if (meta.neckTrimRatio > 0) {
    const cutY = Math.floor(bbox.maxY - bbox.bh * meta.neckTrimRatio);
    for (let y = cutY + 1; y <= bbox.maxY; y++) {
      for (let x = bbox.minX; x <= bbox.maxX; x++) {
        data[(y * w + x) * 4 + 3] = 0;
      }
    }
    // Add crisp 2px dark-sepia chin outline along the clean trim edge
    for (let x = bbox.minX; x <= bbox.maxX; x++) {
      const o = (cutY * w + x) * 4;
      if (data[o + 3] > 0) {
        const r = data[o], g = data[o + 1], b = data[o + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum > 70) {
          data[o] = 44; data[o + 1] = 28; data[o + 2] = 24;
          if (cutY > 0 && data[((cutY - 1) * w + x) * 4 + 3] > 0) {
            const o2 = ((cutY - 1) * w + x) * 4;
            data[o2] = Math.round(data[o2] * 0.72);
            data[o2 + 1] = Math.round(data[o2 + 1] * 0.68);
            data[o2 + 2] = Math.round(data[o2 + 2] * 0.66);
          }
        }
      }
    }
  }

  const trimmedBBox = computeBBox(w, h, data);

  // Measure face-core horizontal center using lower-middle strip (y = 45%..85% of head height)
  // This ignores asymmetric hairpins/side-buns at top-left!
  let sumX = 0, cnt = 0;
  const yStart = Math.floor(trimmedBBox.minY + trimmedBBox.bh * 0.42);
  const yEnd = Math.floor(trimmedBBox.minY + trimmedBBox.bh * 0.88);
  for (let y = yStart; y <= yEnd; y++) {
    let rowMin = w, rowMax = -1;
    for (let x = trimmedBBox.minX; x <= trimmedBBox.maxX; x++) {
      if (data[(y * w + x) * 4 + 3] > 0) {
        if (x < rowMin) rowMin = x;
        if (x > rowMax) rowMax = x;
      }
    }
    if (rowMax >= rowMin) {
      sumX += (rowMin + rowMax) * 0.5;
      cnt++;
    }
  }
  const faceCenterX = cnt > 0 ? sumX / cnt : (trimmedBBox.minX + trimmedBBox.maxX) * 0.5;
  return { bbox: trimmedBBox, faceCenterX };
}

/**
 * Measures packed 64×64 face cell metrics for exact modular composition & headgear placement.
 */
function measurePackedFace(w, h, data, meta) {
  const bbox = computeBBox(w, h, data);
  // Center X of lower-middle jaw/cheeks
  let sumX = 0, cnt = 0;
  const yA = Math.floor(bbox.minY + bbox.bh * 0.45);
  const yB = Math.floor(bbox.minY + bbox.bh * 0.85);
  for (let y = yA; y <= yB; y++) {
    let rMin = w, rMax = -1;
    for (let x = bbox.minX; x <= bbox.maxX; x++) {
      if (data[(y * w + x) * 4 + 3] > 0) {
        if (x < rMin) rMin = x;
        if (x > rMax) rMax = x;
      }
    }
    if (rMax >= rMin) {
      sumX += (rMin + rMax) * 0.5;
      cnt++;
    }
  }
  const centerX = Math.round(cnt > 0 ? sumX / cnt : (bbox.minX + bbox.maxX) * 0.5) + (meta.centerXOffset ?? 0);

  // Measure actual bottom-most opaque pixel within ±5px of centerX
  let bottomCenterY = bbox.maxY;
  for (let y = bbox.maxY; y >= bbox.minY; y--) {
    let hit = false;
    for (let x = Math.max(0, centerX - 4); x <= Math.min(w - 1, centerX + 4); x++) {
      if (data[(y * w + x) * 4 + 3] > 0) { hit = true; break; }
    }
    if (hit) { bottomCenterY = y; break; }
  }

  // Measure top-most opaque pixel within ±6px of centerX (exact crown of head for hats/crowns!)
  let topY = bbox.minY;
  for (let y = bbox.minY; y <= bbox.maxY; y++) {
    let hit = false;
    for (let x = Math.max(0, centerX - 6); x <= Math.min(w - 1, centerX + 6); x++) {
      if (data[(y * w + x) * 4 + 3] > 0) { hit = true; break; }
    }
    if (hit) { topY = y; break; }
  }

  // Measure forehead/head width at ~30% down from topY to bottomCenterY
  const headSampleY = Math.min(h - 1, Math.round(topY + (bottomCenterY - topY) * 0.34));
  let hMin = w, hMax = -1;
  for (let x = 0; x < w; x++) {
    if (data[(headSampleY * w + x) * 4 + 3] > 0) {
      if (x < hMin) hMin = x;
      if (x > hMax) hMax = x;
    }
  }
  const headW = hMax >= hMin ? hMax - hMin + 1 : 28;
  const chinY = Math.max(topY + 18, bottomCenterY - meta.chinLift);
  const eyeY = Math.round(topY + (chinY - topY) * 0.52);

  return { centerX, chinY, bottomY: bottomCenterY, topY, headW, eyeY };
}

/**
 * Auto-detects the exact headless collar top-center (collarX, collarY) on a raw body cell!
 * Ignores tall held weapons (spears, crooks, staves, halberds, scepters) on the flanks by
 * restricting collar search to the central torso column band.
 */
function detectRawBodyCollar(cell, meta) {
  const { w, h, data } = cell;
  removeTinyDust(w, h, data, 56);
  const bbox = computeBBox(w, h, data);

  const bandX0 = Math.floor(bbox.minX + bbox.bw * meta.collarSearchBand[0]);
  const bandX1 = Math.floor(bbox.minX + bbox.bw * meta.collarSearchBand[1]);

  // Step 1: Find the highest opaque row in the central torso band that has a solid collar span (>= 8% of bbox width)
  const minCollarSpan = Math.max(12, Math.floor(bbox.bw * 0.08));
  let collarTopY = bbox.minY;
  let collarMinX = bandX0;
  let collarMaxX = bandX1;

  for (let y = bbox.minY; y <= Math.floor(bbox.minY + bbox.bh * 0.45); y++) {
    // Find longest contiguous or near-contiguous opaque run within [bandX0..bandX1]
    let runStart = -1, runEnd = -1, bestStart = -1, bestEnd = -1;
    let gap = 0;
    for (let x = bandX0; x <= bandX1; x++) {
      if (data[(y * w + x) * 4 + 3] > 0) {
        if (runStart < 0) runStart = x;
        runEnd = x;
        gap = 0;
      } else if (runStart >= 0) {
        gap++;
        if (gap > 6) {
          if (runEnd - runStart > bestEnd - bestStart) {
            bestStart = runStart; bestEnd = runEnd;
          }
          runStart = -1; runEnd = -1; gap = 0;
        }
      }
    }
    if (runStart >= 0 && runEnd - runStart > bestEnd - bestStart) {
      bestStart = runStart; bestEnd = runEnd;
    }

    if (bestEnd - bestStart + 1 >= minCollarSpan) {
      collarTopY = y;
      collarMinX = bestStart;
      collarMaxX = bestEnd;
      break;
    }
  }

  // Refine collarX by averaging the center of the collar opening over the next 14px down
  let cxSum = 0, cxCnt = 0;
  for (let y = collarTopY; y <= Math.min(h - 1, collarTopY + Math.round(bbox.bh * 0.045)); y++) {
    let rMin = bandX1, rMax = bandX0;
    for (let x = Math.max(bandX0, collarMinX - 18); x <= Math.min(bandX1, collarMaxX + 18); x++) {
      if (data[(y * w + x) * 4 + 3] > 0) {
        if (x < rMin) rMin = x;
        if (x > rMax) rMax = x;
      }
    }
    if (rMax >= rMin) {
      cxSum += (rMin + rMax) * 0.5;
      cxCnt++;
    }
  }
  const collarX = cxCnt > 0 ? cxSum / cxCnt : (collarMinX + collarMaxX) * 0.5;

  // Collar cavity center sits ~2.5% of body height below the very top lip of the back collar rim
  const collarY = collarTopY + bbox.bh * (0.028 + (meta.collarYExtraRatio ?? 0));
  const torsoHeight = Math.max(1, bbox.maxY - collarTopY);

  return { bbox, collarX, collarY, collarTopY, torsoHeight };
}

// ---------------------------------------------------------------------------
// 7. Debug Contact Sheet & Anchor Crosshair Helper
// ---------------------------------------------------------------------------

function drawCrosshair(w, h, data, cx, cy, r, g, b) {
  for (let d = -4; d <= 4; d++) {
    const pts = [[cx + d, cy], [cx, cy + d]];
    for (const [x, y] of pts) {
      if (x >= 0 && y >= 0 && x < w && y < h) {
        const o = (y * w + x) * 4;
        data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
      }
    }
  }
}

function alphaBlit(dstW, dstH, dst, srcW, srcH, src, ox, oy) {
  for (let y = 0; y < srcH; y++) {
    const dy = oy + y;
    if (dy < 0 || dy >= dstH) continue;
    for (let x = 0; x < srcW; x++) {
      const dx = ox + x;
      if (dx < 0 || dx >= dstW) continue;
      const so = (y * srcW + x) * 4;
      if (src[so + 3] < 128) continue;
      const doff = (dy * dstW + dx) * 4;
      dst[doff] = src[so];
      dst[doff + 1] = src[so + 1];
      dst[doff + 2] = src[so + 2];
      dst[doff + 3] = 255;
    }
  }
}

// ---------------------------------------------------------------------------
// 8. Main Pipeline Execution
// ---------------------------------------------------------------------------

function loadRawSheet(key) {
  const fullPath = path.join(RAW_DIR, RAW_SHEETS[key]);
  if (!existsSync(fullPath)) {
    throw new Error(`Missing raw sheet [${key}]: ${fullPath}`);
  }
  return decodeToRgba(fullPath);
}

function sliceGridSheet(sheetKey, cols, rows, keyOpts = {}) {
  const { w, h, data } = loadRawSheet(sheetKey);
  keyOutMagenta(w, h, data, keyOpts);
  const xCuts = findSplitCuts(w, h, data, cols, true);
  const yCuts = findSplitCuts(w, h, data, rows, false);
  const cells = [];
  for (let r = 0; r < rows; r++) {
    const rowArr = [];
    for (let c = 0; c < cols; c++) {
      rowArr.push(cropRgba(w, h, data, xCuts[c], yCuts[r], xCuts[c + 1], yCuts[r + 1]));
    }
    cells.push(rowArr);
  }
  return cells;
}

function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  if (DEBUG_DIR) mkdirSync(DEBUG_DIR, { recursive: true });

  let totalBytes = 0;
  let totalFringe = 0;

  // =========================================================================
  // A. Build 36-Face Atlas (4×9 grid × 64×64 -> 256×576)
  // =========================================================================
  console.log('[v6-pixel] Slicing & packing 36 Faces -> faces_atlas.png (256x576)...');
  const faceSheets = {
    faces_1: sliceGridSheet('faces_1', 4, 2),
    faces_2: sliceGridSheet('faces_2', 4, 2),
    faces_3: sliceGridSheet('faces_3', 4, 2),
    faces_4: sliceGridSheet('faces_4', 4, 3),
  };

  const FACE_CELL = 64;
  const FACES_COLS = 4;
  const FACES_ROWS = 9;
  const facesAtlasW = FACES_COLS * FACE_CELL;
  const facesAtlasH = FACES_ROWS * FACE_CELL;
  const facesAtlas = new Uint8Array(facesAtlasW * facesAtlasH * 4);
  const packedFaceCells = [];
  const faceManifest = [];

  for (let i = 0; i < FACE_META.length; i++) {
    const meta = FACE_META[i];
    const rawCell = faceSheets[meta.sheet][meta.sr][meta.sc];
    const { bbox, faceCenterX } = preprocessRawFace(rawCell, meta);

    // Target clean heroic Octopath head height (~39..45px inside 64x64 cell) so 1:1 with 112x112 bodies!
    const targetH = 44 * meta.scaleMul;
    let scale = targetH / bbox.bh;
    // Clamp strictly so hairpins / wide hair never clip cell edges (keep >= 2px margin)
    const maxScaleW = 58 / bbox.bw;
    const maxScaleH = 56 / bbox.bh;
    scale = Math.min(scale, maxScaleW, maxScaleH);

    // Target chin alignment: clean-shaven faces land chin at y=56; bearded faces let beard hang down to y=60..61
    const dstBottomY = Math.min(61, 56 + Math.min(5, Math.round(meta.chinLift * 0.7)));
    const dstCenterX = 32;

    const packed = resampleToTarget(rawCell.w, rawCell.h, rawCell.data, FACE_CELL, FACE_CELL, {
      scale,
      srcAnchorX: faceCenterX,
      srcAnchorY: bbox.maxY,
      dstAnchorX: dstCenterX,
      dstAnchorY: dstBottomY,
    });

    const audit = auditSprite(FACE_CELL, FACE_CELL, packed);
    totalFringe += audit.fringeCount;

    const metrics = measurePackedFace(FACE_CELL, FACE_CELL, packed, meta);
    const col = i % FACES_COLS;
    const row = Math.floor(i / FACES_COLS);
    blitIntoAtlas(facesAtlasW, facesAtlas, FACE_CELL, FACE_CELL, packed, col, row);
    packedFaceCells.push(packed);

    faceManifest.push({
      index: i,
      id: meta.id,
      col,
      row,
      sx: col * FACE_CELL,
      sy: row * FACE_CELL,
      centerX: metrics.centerX,
      chinY: metrics.chinY,
      bottomY: metrics.bottomY,
      topY: metrics.topY,
      headW: metrics.headW,
      eyeY: metrics.eyeY,
      gender: meta.gender,
      region: meta.region,
      roles: meta.roles,
      hasBeard: meta.hasBeard,
      hasHairOrnaments: meta.hasHairOrnaments,
    });
  }

  const facesOutPath = path.join(OUT_DIR, 'faces_atlas.png');
  writeIndexedPng(facesAtlasW, facesAtlasH, facesAtlas, facesOutPath, 192);
  const facesSize = statSync(facesOutPath).size;
  totalBytes += facesSize;
  console.log(`[v6-pixel] faces_atlas.png -> ${facesAtlasW}x${facesAtlasH} | ${(facesSize / 1024).toFixed(1)} KB | fringe=${totalFringe}`);

  // =========================================================================
  // B. Build 36-Body Atlas (4×9 grid × 112×112 -> 448×1008)
  // =========================================================================
  console.log('[v6-pixel] Slicing & packing 36 Headless Bodies -> bodies_atlas.png (448x1008)...');
  const bodySheets = {
    bodies_1: sliceGridSheet('bodies_1', 4, 2),
    bodies_2: sliceGridSheet('bodies_2', 4, 2),
    bodies_3: sliceGridSheet('bodies_3', 4, 2),
    bodies_4: sliceGridSheet('bodies_4', 4, 3),
  };

  const BODY_CELL = 112;
  const BODIES_COLS = 4;
  const BODIES_ROWS = 9;
  const bodiesAtlasW = BODIES_COLS * BODY_CELL;
  const bodiesAtlasH = BODIES_ROWS * BODY_CELL;
  const bodiesAtlas = new Uint8Array(bodiesAtlasW * bodiesAtlasH * 4);
  const packedBodyCells = [];
  const bodyManifest = [];
  let bodyFringe = 0;

  for (let i = 0; i < BODY_META.length; i++) {
    const meta = BODY_META[i];
    const rawCell = bodySheets[meta.sheet][meta.sr][meta.sc];
    const { bbox, collarX, collarY, torsoHeight } = detectRawBodyCollar(rawCell, meta);

    // Uniform heroic body scale: collar-to-boots = 84px (clamped only if tall weapon or wide pose hits cell border)
    let scale = 84 / torsoHeight;
    const maxScaleH = 106 / bbox.bh;
    const maxScaleW = 104 / bbox.bw;
    scale = Math.min(scale, maxScaleH, maxScaleW);

    // Center body horizontally by collarX (clamped so full sprite stays inside [3..108])
    const leftExtent = (collarX - bbox.minX) * scale;
    const rightExtent = (bbox.maxX - collarX) * scale;
    let dstCollarX = 56;
    if (dstCollarX - leftExtent < 3) dstCollarX = Math.ceil(3 + leftExtent);
    if (dstCollarX + rightExtent > BODY_CELL - 4) dstCollarX = Math.floor(BODY_CELL - 4 - rightExtent);

    // Align boots consistently to y = 108 (3px bottom pad)
    const dstBottomY = 108;
    const dstCollarY = Math.round(dstBottomY - (bbox.maxY - collarY) * scale);

    const packed = resampleToTarget(rawCell.w, rawCell.h, rawCell.data, BODY_CELL, BODY_CELL, {
      scale,
      srcAnchorX: collarX,
      srcAnchorY: bbox.maxY,
      dstAnchorX: dstCollarX,
      dstAnchorY: dstBottomY,
    });

    const audit = auditSprite(BODY_CELL, BODY_CELL, packed);
    bodyFringe += audit.fringeCount;
    totalFringe += audit.fringeCount;

    const col = i % BODIES_COLS;
    const row = Math.floor(i / BODIES_COLS);
    blitIntoAtlas(bodiesAtlasW, bodiesAtlas, BODY_CELL, BODY_CELL, packed, col, row);
    packedBodyCells.push(packed);

    bodyManifest.push({
      index: i,
      id: meta.id,
      col,
      row,
      sx: col * BODY_CELL,
      sy: row * BODY_CELL,
      collarX: Math.round(dstCollarX),
      collarY: Math.round(dstCollarY),
      gender: meta.gender,
      region: meta.region,
      roles: meta.roles,
    });
  }

  const bodiesOutPath = path.join(OUT_DIR, 'bodies_atlas.png');
  writeIndexedPng(bodiesAtlasW, bodiesAtlasH, bodiesAtlas, bodiesOutPath, 224);
  const bodiesSize = statSync(bodiesOutPath).size;
  totalBytes += bodiesSize;
  console.log(`[v6-pixel] bodies_atlas.png -> ${bodiesAtlasW}x${bodiesAtlasH} | ${(bodiesSize / 1024).toFixed(1)} KB | fringe=${bodyFringe}`);

  // =========================================================================
  // C. Emit assets/scripts/hd2d/modularPixelManifest.ts
  // =========================================================================
  const manifestSrc = `// Auto-generated by scripts/build-v6-pixel-assets.mjs — DO NOT EDIT BY HAND.
import { RegionKey } from '../core/types';

export type ModularRoleKey =
  | 'emperor'
  | 'general'
  | 'scholar'
  | 'merchant'
  | 'artisan'
  | 'oracle'
  | 'warden'
  | 'pioneer';

export interface ModularFaceMeta {
  readonly index: number;
  readonly id: string;
  readonly col: number;
  readonly row: number;
  readonly sx: number;
  readonly sy: number;
  /** Horizontal center of the face inside the 64×64 cell. */
  readonly centerX: number;
  /** Exact chin/jawline Y anchor inside the 64×64 cell (beards drape naturally below this). */
  readonly chinY: number;
  /** Lowest opaque pixel Y (bottom of chin or beard). */
  readonly bottomY: number;
  /** Highest crown/hair Y at centerX (anchor for pixel headgear). */
  readonly topY: number;
  /** Forehead/head pixel width (for sizing crowns, laurels, glasses). */
  readonly headW: number;
  /** Eye-line Y inside the 64×64 cell (anchor for glasses/monocle/goggles). */
  readonly eyeY: number;
  readonly gender: 'm' | 'f';
  readonly region: RegionKey;
  readonly roles: readonly ModularRoleKey[];
  readonly hasBeard: boolean;
  readonly hasHairOrnaments: boolean;
}

export interface ModularBodyMeta {
  readonly index: number;
  readonly id: string;
  readonly col: number;
  readonly row: number;
  readonly sx: number;
  readonly sy: number;
  /** Exact top-center collar socket X inside the 112×112 cell. */
  readonly collarX: number;
  /** Exact top-center collar socket Y inside the 112×112 cell. */
  readonly collarY: number;
  readonly gender: 'm' | 'f' | 'any';
  readonly region: RegionKey;
  readonly roles: readonly ModularRoleKey[];
}

export const FACES_ATLAS_CELL = ${FACE_CELL} as const;
export const BODIES_ATLAS_CELL = ${BODY_CELL} as const;

export const MODULAR_FACES: readonly ModularFaceMeta[] = ${JSON.stringify(faceManifest, null, 2)} as const;

export const MODULAR_BODIES: readonly ModularBodyMeta[] = ${JSON.stringify(bodyManifest, null, 2)} as const;
`;
  writeFileSync(MANIFEST_PATH, manifestSrc, 'utf8');
  console.log(`[v6-pixel] Wrote ${path.relative(PROJECT_ROOT, MANIFEST_PATH)} (${faceManifest.length} faces × ${bodyManifest.length} bodies)`);

  // =========================================================================
  // D. Slice & Quantize 7 Capital Tiers + 2 Wonders
  // =========================================================================
  const cap14 = sliceGridSheet('capital_1_4', 2, 2);
  const cap57 = sliceGridSheet('capital_5_7', 2, 2);

  const cityJobs = [
    { name: 'capital_lv1', cell: cap14[0][0], w: 224, h: 200, maxColors: 144 },
    { name: 'capital_lv2', cell: cap14[0][1], w: 224, h: 200, maxColors: 144 },
    { name: 'capital_lv3', cell: cap14[1][0], w: 224, h: 200, maxColors: 144 },
    { name: 'capital_lv4', cell: cap14[1][1], w: 224, h: 200, maxColors: 160 },
    { name: 'capital_lv5', cell: cap57[0][0], w: 224, h: 200, maxColors: 160 },
    { name: 'capital_lv7', cell: cap57[0][1], w: 224, h: 200, maxColors: 160 },
    { name: 'wonder_library', cell: cap57[1][0], w: 192, h: 176, maxColors: 128 },
    { name: 'wonder_gardens', cell: cap57[1][1], w: 192, h: 176, maxColors: 144 },
  ];

  // Copy existing beloved pixel_capital_hd2d.png -> capital_lv6.png
  const existingCap6 = path.join(OUT_DIR, 'pixel_capital_hd2d.png');
  const cap6Out = path.join(OUT_DIR, 'capital_lv6.png');
  if (existsSync(existingCap6)) {
    copyFileSync(existingCap6, cap6Out);
    const sz = statSync(cap6Out).size;
    totalBytes += sz;
    console.log(`[v6-pixel] capital_lv6.png (copied pixel_capital_hd2d.png) | ${(sz / 1024).toFixed(1)} KB`);
  } else {
    throw new Error(`Missing existing pixel_capital_hd2d.png at ${existingCap6}`);
  }

  // =========================================================================
  // E. Slice & Quantize All 7 Satellite Towns + Metropolis
  // =========================================================================
  const towns1 = sliceGridSheet('towns_1', 2, 2);
  // towns_2 BL is Sakura Sanctuary -> enable sakura protection!
  const towns2Raw = loadRawSheet('towns_2');
  // Key towns_2 with sakura protection so pink cherry blossoms stay 100% vibrant!
  keyOutMagenta(towns2Raw.w, towns2Raw.h, towns2Raw.data, { protectSakura: true });
  const t2x = findSplitCuts(towns2Raw.w, towns2Raw.h, towns2Raw.data, 2, true);
  const t2y = findSplitCuts(towns2Raw.w, towns2Raw.h, towns2Raw.data, 2, false);
  const towns2 = [
    [
      cropRgba(towns2Raw.w, towns2Raw.h, towns2Raw.data, t2x[0], t2y[0], t2x[1], t2y[1]),
      cropRgba(towns2Raw.w, towns2Raw.h, towns2Raw.data, t2x[1], t2y[0], t2x[2], t2y[1]),
    ],
    [
      cropRgba(towns2Raw.w, towns2Raw.h, towns2Raw.data, t2x[0], t2y[1], t2x[1], t2y[2]),
      cropRgba(towns2Raw.w, towns2Raw.h, towns2Raw.data, t2x[1], t2y[1], t2x[2], t2y[2]),
    ],
  ];

  cityJobs.push(
    { name: 'town_granary', cell: towns1[0][0], w: 192, h: 176, maxColors: 144 },
    { name: 'town_academy', cell: towns1[0][1], w: 192, h: 176, maxColors: 144 },
    { name: 'town_fortress', cell: towns1[1][0], w: 192, h: 176, maxColors: 144 },
    { name: 'town_port', cell: towns1[1][1], w: 192, h: 176, maxColors: 144 },
    { name: 'town_market', cell: towns2[0][0], w: 192, h: 176, maxColors: 144 },
    { name: 'town_foundry', cell: towns2[0][1], w: 192, h: 176, maxColors: 144 },
    { name: 'town_sanctuary', cell: towns2[1][0], w: 192, h: 176, maxColors: 144, protectSakura: true },
    { name: 'town_metropolis', cell: towns2[1][1], w: 192, h: 176, maxColors: 144 },
  );

  // =========================================================================
  // F. Slice & Quantize War Strongholds (144×132) & War Units (80×80)
  // =========================================================================
  const strongholds = sliceGridSheet('war_strongholds', 2, 2);
  const warUnits = sliceGridSheet('war_units', 2, 2);

  cityJobs.push(
    { name: 'war_stronghold_ally', cell: strongholds[0][0], w: 144, h: 132, maxColors: 128 },
    { name: 'war_stronghold_red', cell: strongholds[0][1], w: 144, h: 132, maxColors: 128 },
    { name: 'war_stronghold_obsidian', cell: strongholds[1][0], w: 144, h: 132, maxColors: 128 },
    { name: 'war_stronghold_bronze', cell: strongholds[1][1], w: 144, h: 132, maxColors: 128 },
    { name: 'unit_shield', cell: warUnits[0][0], w: 80, h: 80, maxColors: 112, alignBottom: true, padX: 3, padTop: 3, padBot: 3 },
    { name: 'unit_cavalry', cell: warUnits[0][1], w: 80, h: 80, maxColors: 112, alignBottom: true, padX: 3, padTop: 3, padBot: 3 },
    { name: 'unit_archer', cell: warUnits[1][0], w: 80, h: 80, maxColors: 112, alignBottom: true, padX: 3, padTop: 3, padBot: 3 },
    { name: 'unit_boss', cell: warUnits[1][1], w: 80, h: 80, maxColors: 112, alignBottom: true, padX: 3, padTop: 3, padBot: 3 },
  );

  for (const job of cityJobs) {
    removeTinyDust(job.cell.w, job.cell.h, job.cell.data, 18);
    const out = quantizeBoxedSprite(job.cell.w, job.cell.h, job.cell.data, job.w, job.h, {
      padX: job.padX ?? 4,
      padTop: job.padTop ?? 4,
      padBot: job.padBot ?? 4,
      alignBottom: Boolean(job.alignBottom),
      protectSakura: Boolean(job.protectSakura),
    });
    const audit = auditSprite(job.w, job.h, out, Boolean(job.protectSakura));
    totalFringe += audit.fringeCount;
    const outPath = path.join(OUT_DIR, `${job.name}.png`);
    writeIndexedPng(job.w, job.h, out, outPath, job.maxColors);
    const sz = statSync(outPath).size;
    totalBytes += sz;
    console.log(
      `[v6-pixel] ${job.name}.png -> ${job.w}x${job.h} | ${(sz / 1024).toFixed(1)} KB | opaque=${audit.opaque}px | fringe=${audit.fringeCount}`
    );
  }

  // =========================================================================
  // G. Encode High-Quality Pixel Battle Arena JPEG (900×506, ~95-105 KB)
  // =========================================================================
  const arenaSrc = path.join(RAW_DIR, RAW_SHEETS.battle_arena_pixel);
  const arenaDst = path.join(OUT_DIR, 'battle_arena_pixel.jpg');
  execFileSync(
    'ffmpeg',
    [
      '-v', 'error', '-y',
      '-i', arenaSrc,
      '-vf', 'scale=900:506:flags=lanczos',
      '-q:v', '4',
      arenaDst,
    ],
    { stdio: 'ignore' }
  );
  const arenaSize = statSync(arenaDst).size;
  totalBytes += arenaSize;
  console.log(`[v6-pixel] battle_arena_pixel.jpg -> 900x506 | ${(arenaSize / 1024).toFixed(1)} KB`);

  // =========================================================================
  // H. Optional Debug Overlays (Anchor Crosshairs + 12-Combo Quick Preview)
  // =========================================================================
  if (DEBUG_DIR) {
    const faceDbg = new Uint8Array(facesAtlas);
    for (const f of faceManifest) {
      drawCrosshair(facesAtlasW, facesAtlasH, faceDbg, f.sx + f.centerX, f.sy + f.chinY, 0, 255, 128);
      drawCrosshair(facesAtlasW, facesAtlasH, faceDbg, f.sx + f.centerX, f.sy + f.topY, 64, 196, 255);
    }
    writeFileSync(path.join(DEBUG_DIR, 'debug_faces_anchors.png'), encodeRgbaPng(facesAtlasW, facesAtlasH, faceDbg));

    const bodyDbg = new Uint8Array(bodiesAtlas);
    for (const b of bodyManifest) {
      drawCrosshair(bodiesAtlasW, bodiesAtlasH, bodyDbg, b.sx + b.collarX, b.sy + b.collarY, 255, 48, 64);
    }
    writeFileSync(path.join(DEBUG_DIR, 'debug_bodies_anchors.png'), encodeRgbaPng(bodiesAtlasW, bodiesAtlasH, bodyDbg));

    // Quick 12-combo paper-doll alignment contact sheet (4×3 of 128×144 sprites on warm dark backdrop)
    const pairs = [
      [0, 0],   // Qin Shi Huang: ea_emperor + ea_dragon_robe
      [21, 11], // George Washington: silver_diplomat + imperial_admiral
      [1, 12],  // Marcus Aurelius: med_sage + roman_senator
      [3, 1],   // Hannibal: med_warrior + greek_hoplite
      [23, 5],  // Cleopatra: egypt_pharaoh_f + egypt_pharaoh
      [16, 14], // Isaac Newton: victorian_scientist + alchemist_scientist
      [19, 20], // Li Qingzhao: ea_poet_f + emerald_muse_gown
      [13, 17], // Marie Curie: renaissance_lady + grand_archivist
      [5, 8],   // Marco Polo / Ibn Battuta: ne_vizier + persian_navigator
      [10, 12], // Socrates / Confucius: elder_sage + roman_senator
      [8, 23],  // Leonardo da Vinci: italian_inventor + master_architect
      [4, 10],  // Wu Zetian / Empress: ea_empress + royal_empress_gown
    ];
    const cw = 128, ch = 144, cols = 4, rows = 3;
    const sheetW = cw * cols, sheetH = ch * rows;
    const sheet = new Uint8Array(sheetW * sheetH * 4);
    for (let i = 0; i < sheetW * sheetH; i++) {
      sheet[i * 4] = 36; sheet[i * 4 + 1] = 28; sheet[i * 4 + 2] = 44; sheet[i * 4 + 3] = 255;
    }
    pairs.forEach(([fi, bi], idx) => {
      const f = faceManifest[fi];
      const b = bodyManifest[bi];
      const tile = new Uint8Array(cw * ch * 4);
      const bodyOx = Math.round(cw / 2 - b.collarX);
      const bodyOy = 30;
      alphaBlit(cw, ch, tile, BODY_CELL, BODY_CELL, packedBodyCells[bi], bodyOx, bodyOy);
      const faceOx = Math.round(bodyOx + b.collarX - f.centerX);
      const faceOy = Math.round(bodyOy + b.collarY - f.chinY + 2);
      alphaBlit(cw, ch, tile, FACE_CELL, FACE_CELL, packedFaceCells[fi], faceOx, faceOy);
      const tx = (idx % cols) * cw;
      const ty = Math.floor(idx / cols) * ch;
      alphaBlit(sheetW, sheetH, sheet, cw, ch, tile, tx, ty);
    });
    writeFileSync(path.join(DEBUG_DIR, 'debug_paperdoll_12.png'), encodeRgbaPng(sheetW, sheetH, sheet));

    // Also build 12-combo preview for all 12 brand-new faces (24..35) × 12 brand-new bodies (24..35)
    const newPairs = [
      [24, 28], // steppe_khan + norse_chainmail
      [25, 30], // roman_empress + ming_crane_robe
      [26, 24], // samurai_strategist + samurai_armor
      [27, 26], // elizabethan_noble_f + elizabethan_ruff_gown
      [28, 27], // mayan_astronomer + mayan_feathered_mantle
      [29, 32], // norse_shieldmaiden + viking_navigator_cloak
      [30, 25], // ottoman_sultan + ottoman_caftan
      [31, 34], // prodigy_inventor_f + victorian_engineer_coat
      [32, 35], // african_griot + greek_oracle_chiton
      [33, 33], // tang_poetess_f + tang_pipa_dress
      [34, 31], // renaissance_sculptor + sculptor_apron
      [35, 29], // baroque_composer + baroque_composer_coat
    ];
    const sheet2 = new Uint8Array(sheetW * sheetH * 4);
    for (let i = 0; i < sheetW * sheetH; i++) {
      sheet2[i * 4] = 36; sheet2[i * 4 + 1] = 28; sheet2[i * 4 + 2] = 44; sheet2[i * 4 + 3] = 255;
    }
    newPairs.forEach(([fi, bi], idx) => {
      const f = faceManifest[fi];
      const b = bodyManifest[bi];
      const tile = new Uint8Array(cw * ch * 4);
      const bodyOx = Math.round(cw / 2 - b.collarX);
      const bodyOy = 30;
      alphaBlit(cw, ch, tile, BODY_CELL, BODY_CELL, packedBodyCells[bi], bodyOx, bodyOy);
      const faceOx = Math.round(bodyOx + b.collarX - f.centerX);
      const faceOy = Math.round(bodyOy + b.collarY - f.chinY + 2);
      alphaBlit(cw, ch, tile, FACE_CELL, FACE_CELL, packedFaceCells[fi], faceOx, faceOy);
      const tx = (idx % cols) * cw;
      const ty = Math.floor(idx / cols) * ch;
      alphaBlit(sheetW, sheetH, sheet2, cw, ch, tile, tx, ty);
    });
    writeFileSync(path.join(DEBUG_DIR, 'debug_paperdoll_new12.png'), encodeRgbaPng(sheetW, sheetH, sheet2));
  }

  console.log(
    `[v6-pixel] COMPLETE! All V6 pixel assets built -> Total ${(totalBytes / 1024).toFixed(1)} KB | Total magenta fringe=${totalFringe}`
  );
  if (totalFringe > 0) {
    console.error(`[v6-pixel] ERROR: ${totalFringe} magenta fringe pixels detected!`);
    process.exit(1);
  }
}

main();
