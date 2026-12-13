import test from 'node:test';
import assert from 'node:assert/strict';
import { AGES } from '../assets/scripts/core/gameData';
import { GREAT_EMPIRES } from '../assets/scripts/core/gameData';
import { createInitialState } from '../assets/scripts/core/gameEngine';
import {
  clearSavedGame,
  commitDailyCheckIn,
  computeOfflineEarnings,
  defaultSettings,
  exportSaveCode,
  getDailyCheckInStatus,
  importSaveCode,
  loadGameEnvelope,
  sanitizeGameState,
  saveGameState,
} from '../assets/scripts/core/storageAdapter';

test('saveGameState and loadGameEnvelope round-trip', () => {
  clearSavedGame();
  const state = createInitialState();
  state.gold = 12345;
  state.science = 6789;
  state.ageIndex = 2;

  const saved = saveGameState(state);
  assert.ok(saved);
  const loaded = loadGameEnvelope(createInitialState());
  assert.ok(loaded);
  assert.equal(loaded.state.gold, 12345);
  assert.equal(loaded.state.science, 6789);
  assert.equal(loaded.state.ageIndex, 2);
  clearSavedGame();
});

test('exportSaveCode and importSaveCode handle UTF-8 round-trip and reject corruption', () => {
  const state = createInitialState();
  state.gold = 55555;
  state.ticker.push({ en: 'Chronicle', zh: '文明群星测试', es: 'Crónica' });

  const code = exportSaveCode(state);
  assert.ok(code.startsWith('CP1:'));
  const imported = importSaveCode(code, createInitialState());
  assert.ok(imported);
  assert.equal(imported.gold, 55555);
  assert.equal(importSaveCode('CP1:!!!corrupted_base64!!!', createInitialState()), null);
  assert.equal(importSaveCode('', createInitialState()), null);
  clearSavedGame();
});

test('sanitizeGameState scrubs NaN, Infinity, negatives, dangling council UIDs, and migrates v1 techs', () => {
  const fresh = createInitialState();
  const corrupted = {
    ageIndex: 999,
    gold: Number.NaN,
    science: Number.POSITIVE_INFINITY,
    culture: -500,
    population: -10,
    popCap: -5,
    soldiers: Number.NaN,
    packsAvailable: -3,
    council: {
      ...fresh.council,
      archon: 'dangling-uid-not-in-roster',
      general: 'another-ghost-uid',
    },
    unlockedTechIds: ['guild_harbor', 'steam_foundry', 'printing_press', 'cannon_armada', 'nonexistent_tech', 'guild_harbor'],
    everOwnedTemplateIds: ['newton', 'newton', 'davinci'],
    liveBattle: { finished: false } as unknown as ReturnType<typeof createInitialState>['liveBattle'],
  };

  const clean = sanitizeGameState(corrupted, fresh, 1);
  assert.equal(clean.ageIndex, AGES.length - 1);
  assert.equal(clean.gold, fresh.gold);
  assert.equal(clean.science, fresh.science);
  assert.equal(clean.culture, 0);
  assert.equal(clean.population, 0);
  assert.ok(clean.popCap >= 1);
  assert.equal(clean.soldiers, fresh.soldiers);
  assert.equal(clean.packsAvailable, 0);
  assert.equal(clean.council.archon, null, 'dangling council UID nulled');
  assert.equal(clean.council.general, null);
  assert.deepEqual(clean.unlockedTechIds, ['silk_highways', 'guild_charters', 'scholastic_abbey', 'steel_chivalry']);
  assert.deepEqual(clean.everOwnedTemplateIds, ['newton', 'davinci']);
  assert.equal(clean.liveBattle, null);
});

test('computeOfflineEarnings thresholds and 8-hour cap', () => {
  const now = 1_700_000_000_000;
  const rates = { goldPerSec: 10, sciPerSec: 5, popPerSec: 4 };
  assert.equal(computeOfflineEarnings(now - 30_000, rates, now), null, '<60s yields null');

  const short = computeOfflineEarnings(now - 600_000, rates, now);
  assert.ok(short && short.elapsedSec === 600 && short.gold > 0 && short.science > 0 && short.pop > 0);

  const long = computeOfflineEarnings(now - 48 * 3600_000, rates, now);
  assert.ok(long && long.elapsedSec === 8 * 3600, 'capped at 8 hours');
});

test('7-day daily check-in streak, same-day idempotency, missed-day reset, and day-7 rollover', () => {
  const settings = defaultSettings();
  settings.firstLoginDate = '2026-01-01';
  settings.lastCheckInDate = null;
  settings.checkInStreak = 0;

  const d1 = new Date(2026, 0, 1, 12, 0, 0);
  assert.equal(getDailyCheckInStatus(settings, { now: d1 }).nextDay, 1);
  const c1 = commitDailyCheckIn(settings, d1);
  assert.equal(c1.day, 1);
  assert.equal(getDailyCheckInStatus(settings, { now: d1 }).todayCheckedIn, true);

  // Day 2 consecutive
  const d2 = new Date(2026, 0, 2, 12, 0, 0);
  const st2 = getDailyCheckInStatus(settings, { now: d2 });
  assert.equal(st2.todayCheckedIn, false);
  assert.equal(st2.nextDay, 2);
  commitDailyCheckIn(settings, d2);

  // Missed day resets back to Day 1
  const d5 = new Date(2026, 0, 5, 12, 0, 0);
  assert.equal(getDailyCheckInStatus(settings, { now: d5 }).nextDay, 1);

  // Day 7 grand reward rolls over to Day 1 next day
  settings.lastCheckInDate = '2026-01-06';
  settings.checkInStreak = 6;
  const d7 = new Date(2026, 0, 7, 12, 0, 0);
  const st7 = getDailyCheckInStatus(settings, { now: d7 });
  assert.equal(st7.nextDay, 7);
  assert.equal(st7.reward.isGrand, true);
  commitDailyCheckIn(settings, d7);
  const d8 = new Date(2026, 0, 8, 12, 0, 0);
  assert.equal(getDailyCheckInStatus(settings, { now: d8 }).nextDay, 1);
});

test('review regressions: preserveSavedAt keeps offline clock & sanitizeGameState deduplicates council UIDs', () => {
  clearSavedGame();
  const s = createInitialState();
  const fixedTs = 1_700_000_000_000;
  const env = saveGameState(s, fixedTs);
  assert.ok(env && env.savedAt === fixedTs, 'preserveSavedAt keeps original timestamp');
  const loaded = loadGameEnvelope(createInitialState());
  assert.ok(loaded && loaded.savedAt === fixedTs);

  // Duplicate council UID in legacy save must be deduplicated
  const heroUid = s.livingRoster[0].uid;
  const dup = sanitizeGameState(
    { livingRoster: s.livingRoster, council: { ...s.council, archon: heroUid, general: heroUid, scholar: heroUid } },
    createInitialState()
  );
  const kept = Object.values(dup.council).filter((u) => u === heroUid);
  assert.equal(kept.length, 1, 'duplicate council UID deduplicated to a single seat');

  // Dangling activeBattleSpiritUid scrubbed cleanly; valid SS spirit UID preserved
  const validSp = s.livingRoster[0];
  validSp.rarity = 'SS';
  validSp.isAscendedSpirit = true;
  const scrubbed = sanitizeGameState(
    { heroicSpirits: [validSp], activeBattleSpiritUid: 'ghost-spirit-uid' },
    createInitialState()
  );
  assert.equal(scrubbed.activeBattleSpiritUid, null, 'dangling battle spirit UID scrubbed');
  const keptSp = sanitizeGameState(
    { heroicSpirits: [validSp], activeBattleSpiritUid: validSp.uid },
    createInitialState()
  );
  assert.equal(keptSp.activeBattleSpiritUid, validSp.uid, 'valid SS battle spirit UID preserved');

  // Ideology, Civilization Origin & Dynasty count sanitization
  const badMeta = sanitizeGameState(
    { ideologyId: 'anarchy' as unknown as 'order', civOrigin: 'atlantis' as unknown as 'river_cradle', dynastyCount: -4 },
    createInitialState()
  );
  assert.equal(badMeta.ideologyId, null, 'invalid ideology nulled');
  assert.equal(badMeta.civOrigin, 'river_cradle', 'invalid origin defaults safely');
  assert.equal(badMeta.dynastyCount, 0, 'negative dynasty count clamped to 0');
  const goodMeta = sanitizeGameState(
    { ideologyId: 'autocracy', civOrigin: 'steppe_horde', dynastyCount: 2 },
    createInitialState()
  );
  assert.equal(goodMeta.ideologyId, 'autocracy');
  assert.equal(goodMeta.civOrigin, 'steppe_horde');
  assert.equal(goodMeta.dynastyCount, 2);

  // Rival board sanitization: corrupt bossTrait & NaN threat scrubbed safely
  const initForRival = createInitialState();
  const sampleEmp = GREAT_EMPIRES[0];
  const corruptRival = {
    ...(initForRival.rivalBoard[2] ?? {}),
    id: 'rival_emp_corrupt',
    name: { en: 'Empire', zh: '霸主', es: 'Imperio' },
    tier: 'boss' as const,
    power: 5000,
    formation: 'phalanx' as const,
    rewardGold: 1000,
    rewardPacks: 2,
    rewardTributePerSec: 15,
    conquered: false,
    isGreatEmpire: true,
    empireId: sampleEmp.id,
    bossTrait: 'corrupt_trait' as unknown as 'iron_tortoise',
    diplomacy: { attitude: 'hostile' as const, tradeActive: false, researchPact: false, tributeCooldownSec: -9, threat: Number.NaN },
  };
  const sanitizedRivalState = sanitizeGameState({ rivalBoard: [corruptRival] }, createInitialState());
  assert.equal(sanitizedRivalState.rivalBoard.length, 1);
  assert.equal(sanitizedRivalState.rivalBoard[0].bossTrait, sampleEmp.bossTrait, 'corrupt bossTrait restored from empire def');
  assert.equal(sanitizedRivalState.rivalBoard[0].diplomacy?.threat, 0, 'NaN threat sanitized to 0');
  assert.equal(sanitizedRivalState.rivalBoard[0].diplomacy?.tributeCooldownSec, 0, 'negative cooldown clamped to 0');
  clearSavedGame();
});
