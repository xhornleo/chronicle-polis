#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const buildRoot = path.join(projectRoot, 'build');
const outputName = 'tiktok-game';
const outputDir = path.join(buildRoot, outputName);
const zipPath = path.join(buildRoot, 'chronicle-polis-tiktok-preview.zip');
const logFile = path.join(buildRoot, 'tiktok-build.log');
const configFile = path.join(buildRoot, 'tiktok-build-settings.json');

const APP_ID = process.env.TIKTOK_GAME_CLIENT_KEY || 'mg26i6plfdzf63es';
const PROJECT_NAME = 'chronicle-polis';

const defaultCocosPaths = [
  process.env.COCOS_CREATOR_PATH,
  process.env.MIDASTORY_COCOS_PATH,
  '/Users/apple/Desktop/workspace/midas-theater/.tools/cocos/CocosCreator.app/Contents/MacOS/CocosCreator',
  '/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator',
  '/Applications/Cocos/Creator/3.8.5/CocosCreator.app/Contents/MacOS/CocosCreator',
].filter(Boolean);

const creatorBin = defaultCocosPaths.find((p) => existsSync(p));
if (!creatorBin) {
  console.error('[build:tt-preview] Cocos Creator 3.8 binary not found. Set COCOS_CREATOR_PATH.');
  process.exit(1);
}

const sceneMetaPath = path.join(projectRoot, 'assets/scenes/Main.scene.meta');
const sceneMeta = JSON.parse(readFileSync(sceneMetaPath, 'utf8'));
const sceneUuid = sceneMeta.uuid;
if (!sceneUuid) {
  console.error('[build:tt-preview] Missing UUID in assets/scenes/Main.scene.meta');
  process.exit(1);
}

mkdirSync(buildRoot, { recursive: true });
rmSync(outputDir, { recursive: true, force: true });
rmSync(zipPath, { force: true });

const buildConfig = {
  name: PROJECT_NAME,
  platform: 'bytedance-mini-game',
  debug: false,
  md5Cache: false,
  outputName,
  buildPath: buildRoot,
  startScene: sceneUuid,
  scenes: [{ url: 'db://assets/scenes/Main.scene', uuid: sceneUuid }],
  splashScreen: {
    totalTime: 0,
    displayRatio: 0,
    logo: { type: 'none' },
  },
  includedModules: [
    '2d',
    'audio',
    'graphics',
    'mask',
    'base',
    'gfx-webgl',
    'gfx-webgl2',
    'ui',
    'tween',
    'custom-pipeline',
  ],
  packages: {
    'bytedance-mini-game': {
      appid: APP_ID,
      orientation: 'portrait',
      startSceneAssetBundle: true,
    },
  },
};

writeFileSync(configFile, JSON.stringify(buildConfig, null, 2) + '\n', 'utf8');

console.log(`[build:tt-preview] Building TikTok Minis package via Cocos Creator: ${creatorBin}`);
console.log(`[build:tt-preview] AppID: ${APP_ID} | Output: ${outputDir}`);

const logFd = openSync(logFile, 'w');
let buildRes;
try {
  buildRes = spawnSync(creatorBin, ['--project', projectRoot, '--build', `configPath=${configFile}`], {
    cwd: projectRoot,
    stdio: ['ignore', logFd, logFd],
  });
} finally {
  closeSync(logFd);
}

const logText = existsSync(logFile) ? readFileSync(logFile, 'utf8') : '';
const gameJsPath = path.join(outputDir, 'game.js');
if (buildRes.error || ![0, 36].includes(buildRes.status) || !existsSync(gameJsPath)) {
  const errLines = logText
    .split('\n')
    .filter((line) => /error|fail|missing class/i.test(line))
    .slice(-15);
  console.error(`[build:tt-preview] Cocos build failed (exit=${buildRes.status}). Log: ${logFile}`);
  if (errLines.length) console.error(errLines.join('\n'));
  process.exit(1);
}

const missingClassLines = logText.split('\n').filter((line) => /Missing class:/i.test(line));
if (missingClassLines.length > 0) {
  console.error('[build:tt-preview] Missing class detected in Cocos build:\n' + missingClassLines.join('\n'));
  process.exit(1);
}

// Verify compiled Main.scene attaches GameBootstrap (compressed UUID e08a7gBiMxJX7DxXCWp14+n), valid UI_2D Camera, and zero MissingScript
const EXPECTED_BOOTSTRAP_CID = 'e08a7gBiMxJX7DxXCWp14+n';
const UI_2D_LAYER_BIT = 33554432;
const builtScenePath = path.join(outputDir, 'assets/main/import', sceneUuid.slice(0, 2), `${sceneUuid}.json`);
if (!existsSync(builtScenePath)) {
  console.error(`[build:tt-preview] Built Main.scene JSON not found: ${builtScenePath}`);
  process.exit(1);
}
const builtSceneText = readFileSync(builtScenePath, 'utf8');
if (builtSceneText.includes('MissingScript') || !builtSceneText.includes(EXPECTED_BOOTSTRAP_CID)) {
  console.error(
    `[build:tt-preview] Built Main.scene failed script check (expected ${EXPECTED_BOOTSTRAP_CID}, no MissingScript): ${builtScenePath}`
  );
  process.exit(1);
}
if (!builtSceneText.includes('cc.Camera')) {
  console.error(`[build:tt-preview] Built Main.scene is missing cc.Camera: ${builtScenePath}`);
  process.exit(1);
}
const sourceSceneArr = JSON.parse(readFileSync(path.join(projectRoot, 'assets/scenes/Main.scene'), 'utf8'));
const sourceCam = sourceSceneArr.find((obj) => obj && obj.__type__ === 'cc.Camera');
if (!sourceCam || (Number(sourceCam._visibility) & UI_2D_LAYER_BIT) === 0) {
  console.error(
    `[build:tt-preview] Main.scene Camera _visibility does not include UI_2D (${UI_2D_LAYER_BIT}): ${sourceCam?._visibility}`
  );
  process.exit(1);
}
console.log(
  `[build:tt-preview] Built Main.scene verified: GameBootstrap (${EXPECTED_BOOTSTRAP_CID}) + valid Camera (visibility=${sourceCam._visibility}).`
);

// 0. Strip Cocos "Made with Cocos" splash screen completely from src/settings.json & assert totalTime === 0
const builtSettingsPath = path.join(outputDir, 'src/settings.json');
if (!existsSync(builtSettingsPath)) {
  console.error(`[build:tt-preview] Built settings.json not found: ${builtSettingsPath}`);
  process.exit(1);
}
const builtSettings = JSON.parse(readFileSync(builtSettingsPath, 'utf8'));
builtSettings.splashScreen = { totalTime: 0 };
writeFileSync(builtSettingsPath, JSON.stringify(builtSettings) + '\n', 'utf8');

const verifiedSettings = JSON.parse(readFileSync(builtSettingsPath, 'utf8'));
if (!verifiedSettings.splashScreen || verifiedSettings.splashScreen.totalTime !== 0 || verifiedSettings.splashScreen.logo) {
  console.error('[build:tt-preview] ERROR: Failed to strip Cocos splashScreen from built src/settings.json');
  process.exit(1);
}
console.log('[build:tt-preview] Cocos splashScreen stripped & verified: totalTime === 0, logo removed.');

// Verify bundled 3D art SpriteFrames & audio clips in resources bundle
const resourcesConfigPath = existsSync(path.join(outputDir, 'assets/resources/config.json'))
  ? path.join(outputDir, 'assets/resources/config.json')
  : path.join(outputDir, 'subpackages/resources/config.json');
if (!existsSync(resourcesConfigPath)) {
  console.error(`[build:tt-preview] Built resources/config.json not found in assets/resources or subpackages/resources`);
  process.exit(1);
}
const resourcesConfig = JSON.parse(readFileSync(resourcesConfigPath, 'utf8'));
const resourcePaths = new Set(Object.values(resourcesConfig.paths || {}).map((entry) => entry[0]));
const requiredArtFrames = [
  'art/title_cover/spriteFrame',
  'art/continent_diorama/spriteFrame',
  'art/battle_arena/spriteFrame',
  'art/cities/city_age1/spriteFrame',
  'art/cities/town_granary/spriteFrame',
  'art/cities/town_academy/spriteFrame',
  'art/cities/town_fortress/spriteFrame',
  'art/cities/town_port/spriteFrame',
];
const missingArtFrames = requiredArtFrames.filter((k) => !resourcePaths.has(k));
if (missingArtFrames.length > 0) {
  console.error(`[build:tt-preview] ERROR: Missing art spriteFrames in resources bundle: ${missingArtFrames.join(', ')}`);
  process.exit(1);
}
const audioAssetCount = Array.from(resourcePaths).filter((k) => k.startsWith('audio/')).length;
console.log(
  `[build:tt-preview] Bundled resources verified: ${requiredArtFrames.length} required SpriteFrames + ${audioAssetCount} audio clips.`
);

// 1. Prepend strict ES5 TTMinis -> tt bootstrap shim (Android review runtimes enforce es6: false)
const es5Bootstrap =
  '(function(g){if(!g)return;' +
  'if(typeof g.globalThis==="undefined")g.globalThis=g;' +
  'var h=g.TTMinis&&g.TTMinis.game;' +
  'if(h&&(!g.tt||typeof g.tt.createCanvas!=="function"))g.tt=h;' +
  '})(typeof globalThis!=="undefined"?globalThis:typeof GameGlobal!=="undefined"?GameGlobal:this);\n';

const origGameJs = readFileSync(gameJsPath, 'utf8');
if (!origGameJs.includes('g.TTMinis&&g.TTMinis.game')) {
  writeFileSync(gameJsPath, es5Bootstrap + origGameJs, 'utf8');
}

// 2. Write TikTok Minis project.config.json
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
writeFileSync(path.join(outputDir, 'project.config.json'), JSON.stringify(projectConfig, null, 2) + '\n', 'utf8');

// 3. Measure package sizes (total <= 30 MB, main <= 4 MB) & scan compiled JS for required TikTok codeCheck APIs
function walkFiles(dir) {
  const out = [];
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

const gameJsonPath = path.join(outputDir, 'game.json');
const gameJson = existsSync(gameJsonPath) ? JSON.parse(readFileSync(gameJsonPath, 'utf8')) : {};
const subpackageEntries = (gameJson.subpackages || [])
  .filter((sp) => sp && sp.root)
  .map((sp) => ({
    name: sp.name || sp.root,
    rootDir: path.resolve(outputDir, sp.root),
    bytes: 0,
  }));

const allFiles = walkFiles(outputDir);
let totalBytes = 0;
let mainBytes = 0;
let jsCorpus = '';
for (const f of allFiles) {
  const st = statSync(f);
  totalBytes += st.size;
  const matchedSub = subpackageEntries.find((sp) => f === sp.rootDir || f.startsWith(sp.rootDir + path.sep));
  if (matchedSub) {
    matchedSub.bytes += st.size;
  } else {
    mainBytes += st.size;
  }
  if (f.endsWith('.js')) {
    jsCorpus += '\n' + readFileSync(f, 'utf8');
  }
}

const totalMB = +(totalBytes / (1024 * 1024)).toFixed(2);
const mainMB = +(mainBytes / (1024 * 1024)).toFixed(2);
const requiredApis = ['createRewardedVideoAd', 'addShortcut', 'startEntranceMission'];
const missingApis = requiredApis.filter((tok) => !jsCorpus.includes(tok));
const forbiddenAnalytics = ['dataFinder', 'mergeSdk', 'tt.reportAnalytics'];
const foundAnalytics = forbiddenAnalytics.filter((tok) => jsCorpus.includes(tok));

const subpkgSummary =
  subpackageEntries.length > 0
    ? `, subpackages=[${subpackageEntries.map((sp) => `${sp.name}:${(sp.bytes / (1024 * 1024)).toFixed(2)} MB`).join(', ')}]`
    : '';
console.log(`[build:tt-preview] Package sizes: main=${mainMB} MB (<= 4 MB)${subpkgSummary}, total=${totalMB} MB (<= 30 MB)`);
console.log(`[build:tt-preview] Required TT codeCheck APIs: ${requiredApis.map((k) => `${k}=${!missingApis.includes(k)}`).join(', ')}`);
if (missingApis.length > 0) {
  console.error(`[build:tt-preview] ERROR: Missing TT codeCheck tokens in bundle: ${missingApis.join(', ')}`);
  process.exit(1);
}
if (foundAnalytics.length > 0) {
  console.error(`[build:tt-preview] ERROR: Forbidden analytics tokens found: ${foundAnalytics.join(', ')}`);
  process.exit(1);
}
if (mainMB > 4) {
  console.error(`[build:tt-preview] ERROR: Main package exceeds 4 MB TikTok Minis budget (${mainMB} MB).`);
  process.exit(1);
}
for (const sp of subpackageEntries) {
  const spMB = +(sp.bytes / (1024 * 1024)).toFixed(2);
  if (spMB > 4) {
    console.error(`[build:tt-preview] ERROR: Subpackage '${sp.name}' exceeds 4 MB TikTok Minis budget (${spMB} MB).`);
    process.exit(1);
  }
}
if (totalMB > 30) {
  console.error(`[build:tt-preview] ERROR: Package exceeds 30 MB TikTok Minis total budget (${totalMB} MB).`);
  process.exit(1);
}

// 4. Package into clean root-level .zip for TikTok Minis Developer Portal upload
const zipRes = spawnSync('/usr/bin/zip', ['-r', '-q', zipPath, '.'], { cwd: outputDir, stdio: 'inherit' });
if (zipRes.error || zipRes.status !== 0 || !existsSync(zipPath)) {
  console.error('[build:tt-preview] Failed to create .zip archive');
  process.exit(1);
}

const zipMB = +(statSync(zipPath).size / (1024 * 1024)).toFixed(2);
console.log(`[build:tt-preview] SUCCESS! Archive ready: ${zipPath} (${zipMB} MB)`);
