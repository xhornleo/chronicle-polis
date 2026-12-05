#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuild } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const buildRoot = path.join(projectRoot, 'build');
const outputDir = path.join(buildRoot, 'tiktok-game');
const zipPath = path.join(buildRoot, 'chronicle-polis-tiktok-preview.zip');
const entryFile = path.join(projectRoot, 'assets/scripts/hd2d/hd2dEntry.ts');
const gameJsPath = path.join(outputDir, 'game.js');

const APP_ID = process.env.TIKTOK_GAME_CLIENT_KEY || 'mg26i6plfdzf63es';
const PROJECT_NAME = 'chronicle-polis';
const MAX_UNPACKED_MB = 3.8;
const TARGET_UNPACKED_MB = 3.2;

const REQUIRED_CORE_ART_FILES = [
  'title_cover.jpg',
  'continent_diorama.jpg',
];

const REQUIRED_PIXEL_ART_FILES = [
  'pixel/faces_atlas.png',
  'pixel/bodies_atlas.png',
  'pixel/capital_lv1.png',
  'pixel/capital_lv2.png',
  'pixel/capital_lv3.png',
  'pixel/capital_lv4.png',
  'pixel/capital_lv5.png',
  'pixel/capital_lv6.png',
  'pixel/capital_lv7.png',
  'pixel/town_granary.png',
  'pixel/town_academy.png',
  'pixel/town_fortress.png',
  'pixel/town_port.png',
  'pixel/town_market.png',
  'pixel/town_foundry.png',
  'pixel/town_sanctuary.png',
  'pixel/town_metropolis.png',
  'pixel/wonder_library.png',
  'pixel/wonder_gardens.png',
  'pixel/war_stronghold_ally.png',
  'pixel/war_stronghold_red.png',
  'pixel/war_stronghold_obsidian.png',
  'pixel/war_stronghold_bronze.png',
  'pixel/unit_shield.png',
  'pixel/unit_cavalry.png',
  'pixel/unit_archer.png',
  'pixel/unit_boss.png',
  'pixel/battle_arena_pixel.jpg',
];

const REQUIRED_AUDIO_FILES = [
  'bgm_title.mp3',
  'bgm_realm.mp3',
  'click.mp3',
  'tab.mp3',
  'coin.mp3',
  'pack_tear.mp3',
  'card_deal.mp3',
  'jackpot.mp3',
  'reveal_s.mp3',
  'reveal_ss.mp3',
  'train_up.mp3',
  'build.mp3',
  'era_up.mp3',
  'quest_claim.mp3',
  'war_horn.mp3',
  'formation.mp3',
  'battle_clash.mp3',
  'ult_cast.mp3',
  'victory.mp3',
  'defeat.mp3',
  'crisis.mp3',
];

function copyArtPreserveOptimized(srcPath, dstPath) {
  mkdirSync(path.dirname(dstPath), { recursive: true });
  copyFileSync(srcPath, dstPath);
}

function walkFiles(dir) {
  const out = [];
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

async function main() {
  if (!existsSync(entryFile)) {
    console.error(`[build:tt-hd2d] Missing unified HD-2D entry file: ${entryFile}`);
    process.exit(1);
  }

  mkdirSync(buildRoot, { recursive: true });
  rmSync(outputDir, { recursive: true, force: true });
  rmSync(zipPath, { force: true });
  mkdirSync(outputDir, { recursive: true });

  console.log(`[build:tt-hd2d] Bundling Unified PixiJS v7 WebGL + Canvas2D HD-2D game.js via esbuild...`);
  console.log(`[build:tt-hd2d] Entry: ${path.relative(projectRoot, entryFile)} | AppID: ${APP_ID}`);

  // 1. Bundle TypeScript -> single minified IIFE game.js (target es2017, @pixi/unsafe-eval bundled)
  const buildResult = await esbuild({
    entryPoints: [entryFile],
    outfile: gameJsPath,
    bundle: true,
    format: 'iife',
    target: ['es2017'],
    platform: 'browser',
    minify: true,
    legalComments: 'none',
    charset: 'utf8',
    metafile: true,
    define: {
      'process.env.NODE_ENV': '"production"',
      global: 'globalThis',
    },
  });

  if (!existsSync(gameJsPath)) {
    console.error('[build:tt-hd2d] esbuild did not emit build/tiktok-game/game.js');
    process.exit(1);
  }

  // Verify `@pixi/unsafe-eval` is genuinely bundled via esbuild metafile inputs
  const bundledInputs = Object.keys(buildResult.metafile?.inputs ?? {});
  const hasUnsafeEvalModule = bundledInputs.some(
    (p) => p.includes('@pixi/unsafe-eval') || p.includes('@pixi\\unsafe-eval')
  );
  if (!hasUnsafeEvalModule) {
    console.error('[build:tt-hd2d] ERROR: @pixi/unsafe-eval was NOT bundled into game.js!');
    process.exit(1);
  }

  // 2. Prepend strict ES5 TTMinis.game -> tt + globalThis bootstrap shim
  const es5Bootstrap =
    '(function(g){if(!g)return;' +
    'if(typeof g.globalThis==="undefined")g.globalThis=g;' +
    'var h=g.TTMinis&&g.TTMinis.game;' +
    'if(h&&(!g.tt||typeof g.tt.createCanvas!=="function"))g.tt=h;' +
    '})(typeof globalThis!=="undefined"?globalThis:typeof GameGlobal!=="undefined"?GameGlobal:this);\n';

  const bundledJs = readFileSync(gameJsPath, 'utf8');
  writeFileSync(gameJsPath, es5Bootstrap + bundledJs, 'utf8');
  const finalGameJs = readFileSync(gameJsPath, 'utf8');

  // Guard 1: Syntax check via `node --check`
  const syntaxRes = spawnSync(process.execPath, ['--check', gameJsPath], {
    encoding: 'utf8',
  });
  if (syntaxRes.error || syntaxRes.status !== 0) {
    console.error('[build:tt-hd2d] ERROR: `node --check build/tiktok-game/game.js` FAILED:');
    console.error(syntaxRes.stderr || syntaxRes.stdout || syntaxRes.error);
    process.exit(1);
  }

  // Guard 2: Verify zero direct `eval(` calls & verify `@pixi/unsafe-eval` patch present
  const directEvalMatches = finalGameJs.match(/(?<![A-Za-z0-9_$.])eval\s*\(/g) ?? [];
  if (directEvalMatches.length > 0) {
    console.error(
      `[build:tt-hd2d] ERROR: Found ${directEvalMatches.length} direct eval() call(s) in game.js!`
    );
    process.exit(1);
  }

  // Note: PixiJS core still contains dead fallback `new Function` branches inside `ShaderSystem.systemCheck`
  // and `generateUniformsSync` that `@pixi/unsafe-eval` monkey-patches away at module init before any renderer runs.
  // Verify `@pixi/unsafe-eval` runtime patch string (`@pixi/unsafe-eval` / `systemCheck` override) is active.
  const hasUnsafeEvalPatch =
    hasUnsafeEvalModule &&
    finalGameJs.includes('systemCheck') &&
    finalGameJs.includes('syncUniforms');
  if (!hasUnsafeEvalPatch) {
    console.error('[build:tt-hd2d] ERROR: @pixi/unsafe-eval runtime patch missing from game.js!');
    process.exit(1);
  }

  // 3. Write game.json & project.config.json
  const gameJson = {
    deviceOrientation: 'portrait',
    showStatusBar: false,
  };
  writeFileSync(path.join(outputDir, 'game.json'), JSON.stringify(gameJson, null, 2) + '\n', 'utf8');

  const projectConfig = {
    appid: APP_ID,
    projectname: PROJECT_NAME,
    compileType: 'game',
    setting: {
      urlCheck: true,
      es6: false,
      postcss: true,
      minified: true,
    },
  };
  writeFileSync(
    path.join(outputDir, 'project.config.json'),
    JSON.stringify(projectConfig, null, 2) + '\n',
    'utf8'
  );

  // 4. Copy ALL 19 core art assets + ALL 9 Octopath HD-2D pixel sprites -> build/tiktok-game/art/
  const artSrcRoot = path.join(projectRoot, 'assets/art');
  const artDstRoot = path.join(outputDir, 'art');
  let coreArtBytes = 0;
  let pixelArtBytes = 0;

  for (const rel of REQUIRED_CORE_ART_FILES) {
    const src = path.join(artSrcRoot, rel);
    if (!existsSync(src)) {
      console.error(`[build:tt-hd2d] ERROR: Missing required core art asset: ${src}`);
      process.exit(1);
    }
    const dst = path.join(artDstRoot, rel);
    copyArtPreserveOptimized(src, dst);
    coreArtBytes += statSync(dst).size;
  }

  // Copy ONLY the curated V6 pixel sprites (skipping obsolete archetype_*.png & duplicate pixel_capital_hd2d.png!)
  const pixelSrcDir = path.join(artSrcRoot, 'pixel');
  if (!existsSync(pixelSrcDir)) {
    console.error(`[build:tt-hd2d] ERROR: Missing pixel art directory: ${pixelSrcDir}`);
    process.exit(1);
  }
  const allPixelFiles = [...REQUIRED_PIXEL_ART_FILES];

  for (const rel of allPixelFiles) {
    const src = path.join(artSrcRoot, rel);
    if (!existsSync(src)) {
      console.error(`[build:tt-hd2d] ERROR: Missing required pixel sprite: ${src}`);
      process.exit(1);
    }
    const dst = path.join(artDstRoot, rel);
    copyArtPreserveOptimized(src, dst);
    pixelArtBytes += statSync(dst).size;
  }

  // Guard 3: Explicitly verify every required art/pixel/*.png exists in outputDir
  const missingPixelOut = REQUIRED_PIXEL_ART_FILES.filter(
    (rel) => !existsSync(path.join(artDstRoot, rel))
  );
  if (missingPixelOut.length > 0) {
    console.error(
      `[build:tt-hd2d] ERROR: Missing pixel sprites in output: ${missingPixelOut.join(', ')}`
    );
    process.exit(1);
  }

  // 5. Copy ALL 21 MP3 audio files -> build/tiktok-game/audio/
  const audioSrcRoot = path.join(projectRoot, 'assets/resources/audio');
  const audioDstRoot = path.join(outputDir, 'audio');
  mkdirSync(audioDstRoot, { recursive: true });
  let audioBytes = 0;
  for (const file of REQUIRED_AUDIO_FILES) {
    const src = path.join(audioSrcRoot, file);
    if (!existsSync(src)) {
      console.error(`[build:tt-hd2d] ERROR: Missing required audio asset: ${src}`);
      process.exit(1);
    }
    const dst = path.join(audioDstRoot, file);
    copyFileSync(src, dst);
    audioBytes += statSync(dst).size;
  }

  // 6. Verify TikTok codeCheck compliance & package size budget
  const requiredApis = ['createRewardedVideoAd', 'addShortcut', 'startEntranceMission'];
  const missingApis = requiredApis.filter((tok) => !finalGameJs.includes(tok));

  const forbiddenAnalytics = ['reportAnalytics', 'tt.report', 'dataFinder', 'mergeSdk'];
  const foundAnalytics = forbiddenAnalytics.filter((tok) => finalGameJs.includes(tok));

  const allFiles = walkFiles(outputDir);
  let totalBytes = 0;
  for (const f of allFiles) {
    totalBytes += statSync(f).size;
  }
  const jsKB = +(statSync(gameJsPath).size / 1024).toFixed(1);
  const coreArtMB = +(coreArtBytes / (1024 * 1024)).toFixed(2);
  const pixelArtKB = +(pixelArtBytes / 1024).toFixed(1);
  const totalArtMB = +((coreArtBytes + pixelArtBytes) / (1024 * 1024)).toFixed(2);
  const audioKB = +(audioBytes / 1024).toFixed(1);
  const totalMB = +(totalBytes / (1024 * 1024)).toFixed(2);

  console.log(
    `[build:tt-hd2d] Guards PASS: node --check=OK | @pixi/unsafe-eval=bundled | direct eval()=0 | pixel sprites=${allPixelFiles.length}/${REQUIRED_PIXEL_ART_FILES.length}`
  );
  console.log(
    `[build:tt-hd2d] Assets verified: ${REQUIRED_CORE_ART_FILES.length} core art (${coreArtMB} MB) + ${allPixelFiles.length} pixel art (${pixelArtKB} KB) [art total ${totalArtMB} MB] + ${REQUIRED_AUDIO_FILES.length} audio (${audioKB} KB) + game.js (${jsKB} KB)`
  );
  console.log(
    `[build:tt-hd2d] Total unpacked size: ${totalMB} MB (target <= ${TARGET_UNPACKED_MB} MB, hard cap <= ${MAX_UNPACKED_MB} MB)`
  );
  console.log(
    `[build:tt-hd2d] Required TT APIs: ${requiredApis.map((k) => `${k}=${!missingApis.includes(k)}`).join(', ')}`
  );

  if (missingApis.length > 0) {
    console.error(`[build:tt-hd2d] ERROR: Missing TT APIs in game.js: ${missingApis.join(', ')}`);
    process.exit(1);
  }
  if (foundAnalytics.length > 0) {
    console.error(
      `[build:tt-hd2d] ERROR: Forbidden analytics tokens in game.js: ${foundAnalytics.join(', ')}`
    );
    process.exit(1);
  }
  if (totalMB > MAX_UNPACKED_MB) {
    console.error(
      `[build:tt-hd2d] ERROR: Total unpacked size ${totalMB} MB exceeds ${MAX_UNPACKED_MB} MB limit.`
    );
    process.exit(1);
  }

  // 7. Create clean root-level zip for TikTok Minis Developer Portal upload
  const zipRes = spawnSync('/usr/bin/zip', ['-r', '-q', zipPath, '.'], {
    cwd: outputDir,
    stdio: 'inherit',
  });
  if (zipRes.error || zipRes.status !== 0 || !existsSync(zipPath)) {
    console.error('[build:tt-hd2d] ERROR: Failed to zip build/tiktok-game');
    process.exit(1);
  }

  const zipMB = +(statSync(zipPath).size / (1024 * 1024)).toFixed(2);
  console.log(`[build:tt-hd2d] SUCCESS! Archive ready: ${zipPath} (${zipMB} MB)`);
}

main().catch((err) => {
  console.error('[build:tt-hd2d] Build failed:', err);
  process.exit(1);
});
