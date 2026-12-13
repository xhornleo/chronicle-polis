import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGES,
  CIV_POLICY_NODES,
  COUNCIL_SEATS,
  HEROIC_SPIRITS,
  HISTORICAL_BONDS,
  MILESTONE_QUESTS,
  POLICY_CARDS,
  SETTLEMENT_META,
  TECH_NODES,
  WONDERS,
} from '../assets/scripts/core/gameData';
import {
  GameEngine,
  buildHeroicCard,
  createInitialState,
  evaluateFormationCounter,
  generateOrdinaryCard,
  getAgeMultiplier,
  getFormationCounterFor,
  syncCardStatsForAge,
} from '../assets/scripts/core/gameEngine';

test('static game data preserves 100% content integrity', () => {
  assert.equal(HEROIC_SPIRITS.length, 500, 'all 500 historical figures preserved');
  assert.equal(AGES.length, 10, 'all 10 historical ages preserved');
  assert.equal(TECH_NODES.length, 30, 'all 30 tech nodes preserved');
  assert.equal(Object.keys(SETTLEMENT_META).length, 8, 'all 8 cities preserved');
  assert.equal(WONDERS.length, 8, 'all 8 wonders preserved');
  assert.equal(HISTORICAL_BONDS.length, 26, 'all 26 historical bonds preserved');
  assert.equal(CIV_POLICY_NODES.length, 20, 'all 20 Civ V social policies preserved');
  assert.equal(POLICY_CARDS.length, 15, 'all 15 governance policy cards preserved');
});

test('initial state and defensive tick clamping invariants', () => {
  const eng = new GameEngine(createInitialState());
  const s = eng.state;
  assert.equal(s.ageIndex, 0);
  assert.equal(s.settlementLevels.capital, 1);
  assert.ok(s.packsAvailable >= 5);
  assert.ok(s.rivalBoard.length === 3);

  const beforeGold = s.gold;
  eng.tick(Number.NaN);
  eng.tick(Number.POSITIVE_INFINITY);
  eng.tick(-5);
  assert.ok(Number.isFinite(s.gold) && s.gold >= beforeGold);

  eng.tick(999); // must clamp rawDt cleanly without NaN or overflow
  assert.ok(Number.isFinite(s.year) && s.year < 50);
  assert.ok(Number.isFinite(s.population) && s.population >= 0);
});

test('pack opening, multi-pack settlement, pity guarantee, and shard merging', () => {
  const eng = new GameEngine(createInitialState());
  eng.state.packsAvailable = 20;

  // Single pack
  const pull1 = eng.openPack();
  assert.ok(pull1 && pull1.length === 5);
  assert.equal(eng.state.packsAvailable, 19);
  eng.flipAllPullCards();
  assert.ok(eng.state.lastPullFlipped.every(Boolean));
  const res1 = eng.settleLastPull();
  assert.ok(res1.popGain >= 0 && res1.goldGain >= 0);
  assert.equal(eng.state.lastPull, null);

  // Pity counter guarantees reset at 6 packs
  eng.state.pityCounter = 5;
  const pityPull = eng.openPack();
  assert.ok(pityPull && pityPull.length === 5);
  assert.equal(eng.state.pityCounter, 0);
  assert.ok(pityPull.some((c) => c.rarity === 'S' || c.rarity === 'SS'));
  eng.settleLastPull();

  // Multi-pack 5x settlement without duplicate everOwnedTemplateIds
  const multi = eng.openMultiPack(5);
  assert.ok(multi && multi.length === 5);
  assert.ok(eng.state.lastMultiPullSummary?.packs === 5);
  eng.settleLastPull();
  const uniqueOwned = new Set(eng.state.everOwnedTemplateIds);
  assert.equal(uniqueOwned.size, eng.state.everOwnedTemplateIds.length);
});

test('council assignment, resonance bonus, and lifespan peak-to-ascension rules', () => {
  const eng = new GameEngine(createInitialState());
  eng.state.livingRoster = [];
  eng.state.council = { archon: null, general: null, scholar: null, engineer: null, treasurer: null, healer: null };
  const ssTpl = HEROIC_SPIRITS.find((h) => h.rarity === 'SS')!;
  const sTpl = HEROIC_SPIRITS.find((h) => h.rarity === 'S')!;
  const ssCard = buildHeroicCard(ssTpl, false, 0);
  const sCard = buildHeroicCard(sTpl, false, 0);
  const aCard = generateOrdinaryCard(true, 0);
  eng.state.livingRoster.push(ssCard, sCard, aCard);

  // Child vs peak stat scaling
  const childMul = getAgeMultiplier(ssCard);
  ssCard.currentAge = ssCard.peakStart;
  syncCardStatsForAge(ssCard);
  const peakMul = getAgeMultiplier(ssCard);
  assert.ok(peakMul > childMul && peakMul === 1.0);

  // Auto-assign populates seats & unlocks council resonance when >=2 seated
  eng.autoAssignBestCouncil();
  const seatedCount = COUNCIL_SEATS.filter((seat) => eng.state.council[seat.id] !== null).length;
  assert.ok(seatedCount >= 3);
  const baseRates = eng.getRates();
  assert.ok(baseRates.goldPerSec > 0 && baseRates.sciPerSec > 0);

  // Advance ages beyond lifespan: ONLY SS ascends to heroicSpirits with activeSkill; S/A retire cleanly
  eng.advanceAllLivingAges(120);
  assert.equal(eng.state.livingRoster.length, 0);
  assert.ok(COUNCIL_SEATS.every((seat) => eng.state.council[seat.id] === null), 'retired council seats cleared');
  assert.equal(eng.state.heroicSpirits.length, 1, 'only SS ascends to Pantheon');
  assert.equal(eng.state.heroicSpirits[0].templateId, ssTpl.id);
  assert.equal(eng.state.heroicSpirits[0].isAscendedSpirit, true);
  assert.ok(eng.state.heroicSpirits[0].activeSkill, 'ascended SS spirit unlocks active battle skill');
  assert.equal(eng.state.newlyAscendedSpiritUid, eng.state.heroicSpirits[0].uid);
});

test('tech tree, settlements, city focus/projects, wonders, policies, and diplomacy', () => {
  const eng = new GameEngine(createInitialState());
  eng.state.gold = 9_999_999;
  eng.state.science = 9_999_999;
  eng.state.culture = 9_999_999;

  // Unlock root tech obeying prereqId
  const rootTech = TECH_NODES.find((n) => !n.prereqId)!;
  assert.equal(eng.unlockTech(rootTech.id), true);
  assert.equal(eng.unlockTech(rootTech.id), false, 'duplicate unlock rejected');

  // City upgrade + focus + project cooldown
  assert.equal(eng.upgradeSettlement('capital'), true);
  assert.equal(eng.getSettlementUpgradeLevel('capital'), 2);
  assert.equal(eng.setCityFocus('capital', 'science'), true);
  assert.equal(eng.getCityFocus('capital'), 'science');
  assert.equal(eng.runCityProject('festival', 'capital'), true);
  assert.equal(eng.runCityProject('festival', 'capital'), false, 'project respects cooldown');

  // Wonder construction
  const firstWonder = WONDERS[0];
  assert.equal(eng.buildWonder(firstWonder.id), true);
  assert.equal(eng.buildWonder(firstWonder.id), false, 'wonder cannot be built twice');

  // Civ V social policy branch + automatic finisher unlock
  const tradNodes = CIV_POLICY_NODES.filter((n) => n.branch === 'tradition' && !n.isFinisher);
  const tradFinisher = CIV_POLICY_NODES.find((n) => n.branch === 'tradition' && n.isFinisher)!;
  for (const node of tradNodes) assert.equal(eng.adoptCivPolicy(node.id), true);
  assert.ok(eng.state.unlockedCivPolicyIds.includes(tradFinisher.id), 'branch finisher auto-unlocks');

  // Governance policy slot
  const econPol = POLICY_CARDS.find((p) => p.slot === 'economic')!;
  assert.equal(eng.setPolicy('economic', econPol.id), true);
  assert.equal(eng.state.activePolicies.economic, econPol.id);

  // Diplomacy: trade caravan cap, research pact (+16% sci), and tribute cooldown/hostility
  const rival0 = eng.state.rivalBoard[0];
  assert.equal(eng.toggleTradeCaravan(rival0.id), true);
  assert.equal(eng.getActiveTradeRouteCount(), 1);
  assert.equal(eng.signResearchPact(rival0.id), true);
  assert.ok(eng.getDiplomacyYields().pactSciPct >= 0.16);
  eng.state.soldiers = 50_000;
  eng.recomputeDerived();
  assert.equal(eng.canDemandTribute(rival0.id).ok, true);
  const trib = eng.demandTribute(rival0.id);
  assert.equal(trib.ok, true);
  assert.ok(trib.gold > 0 && trib.packs === 1);
  assert.equal(eng.canDemandTribute(rival0.id).reason, 'cooldown');
  assert.equal(rival0.diplomacy?.attitude, 'hostile');
});

test('live battle RPS counter, lethal switch/ult finalization idempotency, and frontier reset', () => {
  const eng = new GameEngine(createInitialState());
  const ssCard = buildHeroicCard(HEROIC_SPIRITS.find((h) => h.rarity === 'SS')!, true, 30);
  eng.state.heroicSpirits.push(ssCard);
  eng.state.soldiers = 12_000;
  eng.state.warOrders = 6;
  eng.recomputeDerived();

  // Formation RPS invariants
  assert.equal(evaluateFormationCounter('phalanx', 'cavalry').state, 'advantage');
  assert.equal(evaluateFormationCounter('cavalry', 'volley').state, 'advantage');
  assert.equal(evaluateFormationCounter('volley', 'phalanx').state, 'advantage');
  assert.equal(evaluateFormationCounter('cavalry', 'phalanx').state, 'disadvantage');

  // Start battle & verify lethal switchBattleFormation finalizes once
  const r0 = eng.state.rivalBoard[0];
  const neutralForm = r0.formation;
  const b0 = eng.startLiveBattle(r0.id, neutralForm)!;
  assert.ok(b0);
  b0.enemyHp = 1;
  const sw = eng.switchBattleFormation(getFormationCounterFor(r0.formation));
  assert.equal(sw.switched, true);
  assert.equal(sw.countered, true);
  assert.equal(b0.finished, true);
  assert.equal(b0.won, true);
  assert.equal(eng.state.conqueredCount, 1);
  eng.closeLiveBattle();

  // Battle 2: perfect counter interrupt & stun + idempotent auto-cast kill
  const r1 = eng.state.rivalBoard[1];
  const b1 = eng.startLiveBattle(r1.id, getFormationCounterFor(r1.formation))!;
  b1.skillCharge = 100;
  b1.enemyWindupTimer = 1.5;
  const ult = eng.triggerBattleActiveSkill(true);
  assert.equal(ult.fired, true);
  assert.equal(ult.perfectCounter, true);
  assert.equal(b1.enemyWindupTimer, 0);
  assert.ok(b1.enemyStunTimer > 2.0);
  // Force auto-cast lethal finish past hit-stop and tick repeatedly: conqueredCount must increment ONLY once
  b1.hitStopTimer = 0;
  b1.skillCharge = 100;
  b1.autoCastTimer = 0.05;
  b1.enemyHp = 1;
  eng.tickBattle(0.1);
  eng.tickBattle(0.5);
  assert.equal(b1.finished, true);
  assert.equal(b1.won, true);
  assert.equal(eng.state.conqueredCount, 2, 'finalizeBattle is strictly idempotent');
  eng.closeLiveBattle();

  // Conquer last rival -> closeLiveBattle refreshes frontier + grants +1 bonus pack
  eng.state.rivalBoard[2].conquered = true;
  const packsBefore = eng.state.packsAvailable;
  eng.closeLiveBattle();
  assert.equal(eng.state.packsAvailable, packsBefore + 1);
  assert.ok(eng.state.rivalBoard.every((r) => !r.conquered), 'cleared frontier refreshes 3 new rivals');
});

test('milestone quests (all checkTypes including seats and pop) and victory claiming', () => {
  const eng = new GameEngine(createInitialState());
  const firstQuest = MILESTONE_QUESTS[0]; // q_pack_1
  assert.equal(eng.getQuestProgress(firstQuest).done, false);
  eng.openPack();
  eng.settleLastPull();
  assert.equal(eng.getQuestProgress(firstQuest).done, true);
  const reward = eng.claimCurrentQuest();
  assert.ok(reward && reward.rewardPacks === firstQuest.rewardPacks);

  // Also test seats & pop checkTypes directly
  eng.state.council = { archon: null, general: null, scholar: null, engineer: null, treasurer: null, healer: null };
  const seatQuest = { ...firstQuest, id: 't_seats', checkType: 'seats' as const, target: 3 };
  const popQuest = { ...firstQuest, id: 't_pop', checkType: 'pop' as const, target: 1000 };
  assert.equal(eng.getQuestProgress(seatQuest).done, false);
  for (let i = 0; i < seatQuest.target; i++) {
    const c = generateOrdinaryCard(true, 25);
    eng.state.livingRoster.push(c);
    eng.assignCouncil(COUNCIL_SEATS[i].id, c.uid);
  }
  assert.equal(eng.getQuestProgress(seatQuest).done, true);
  eng.state.population = popQuest.target + 100;
  assert.equal(eng.getQuestProgress(popQuest).done, true);

  // Domination victory auto-claim via checkVictories() grants legacy aura + 10 packs, and is idempotent
  eng.state.conqueredCount = 20;
  eng.state.greatEmpiresDefeated = 5;
  const packsBefore = eng.state.packsAvailable;
  eng.checkVictories();
  assert.equal(eng.state.victoryBannerId, 'domination');
  assert.ok(eng.state.packsAvailable >= packsBefore + 10, 'grants at least +10 victory packs (+2 if Golden Age triggers)');
  assert.equal(eng.claimVictory('domination'), false, 'cannot claim same victory twice');
  assert.equal(eng.getLegacyPrestigeBonus(), 0.25);
  eng.dismissVictoryBanner();
  assert.equal(eng.state.victoryBannerId, null);
});

test('review regressions: era ascension updates popCap/cities, autoAssign no self-resonance, peak FX, no 0-HP ult revive', () => {
  // 1. autoAssignBestCouncil with only 2 starter heroes must clear vacant seats and never self-resonate
  const eng = new GameEngine(createInitialState());
  eng.autoAssignBestCouncil();
  const assigned = COUNCIL_SEATS.map((seat) => eng.state.council[seat.id]).filter((u): u is string => u !== null);
  assert.equal(assigned.length, 2, 'only 2 unique seats filled for 2 living heroes');
  assert.equal(new Set(assigned).size, 2, 'no hero duplicated across two council seats');
  assert.equal(eng.getCouncilResonancePairs().every((p) => p.cardA.uid !== p.cardB.uid), true, 'no self-resonance');

  // 2. Era Ascension immediately updates popCap & unlocks Age-1 cities + upgrades tick emit to full
  const eng2 = new GameEngine(createInitialState());
  const kinds: string[] = [];
  eng2.subscribe((k) => kinds.push(k));
  eng2.state.population = AGES[1].reqPop;
  eng2.state.unlockedTechIds = ['hearth_farming', 'stone_circle', 'flint_spears'];
  const oldCap = eng2.state.popCap;
  eng2.emit('tick');
  assert.equal(eng2.state.ageIndex, 1);
  assert.ok(eng2.state.popCap > oldCap * 2, 'popCap immediately updated to Age 1');
  assert.ok(eng2.state.settlementLevels.granary_town >= 1 && eng2.state.settlementLevels.sanctuary_grove >= 1, 'Age 1 cities unlocked immediately');
  assert.equal(kinds[kinds.length - 1], 'full', 'era ascension upgrades tick emit to full');

  // 3. Peak prime banner triggers on crossing peakStart & popCap updates when Archon retires
  const eng3 = new GameEngine(createInitialState());
  const h = eng3.state.livingRoster[0];
  h.currentAge = h.peakStart - 1;
  eng3.state.fxBanner = null;
  eng3.advanceAllLivingAges(1);
  assert.equal(eng3.state.fxBanner?.type, 'peak_reached', 'PEAK PRIME banner triggers on entering peak phase');

  // 4. Lethal enemy special hit finalizes immediately before auto-cast Spirit Ult can revive 0-HP player + Grand Tactics counterPct=50
  const eng4 = new GameEngine(createInitialState());
  eng4.state.heroicSpirits.push(buildHeroicCard(HEROIC_SPIRITS.find((x) => x.rarity === 'SS')!, true, 30));
  eng4.state.ageIndex = 5;
  eng4.setPolicy('military', 'pol_tactics');
  const r = eng4.state.rivalBoard[0];
  const b = eng4.startLiveBattle(r.id, getFormationCounterFor(r.formation))!;
  assert.equal(b.counterPct, 50, 'Grand Tactics sets counterPct to 50');
  b.yourHp = 1;
  b.enemyHp = b.enemyMaxHp;
  b.enemyWindupTimer = 0.05;
  b.skillCharge = 100;
  b.autoCastTimer = 0.01;
  eng4.tickBattle(0.1);
  assert.equal(b.finished, true);
  assert.equal(b.won, false, '0-HP player loses instead of being resurrected by same-tick auto-cast ult');

  // 5. Player-selectable Battle Spirit overrides strongest/first SS spirit and carries into startLiveBattle
  const eng5 = new GameEngine(createInitialState());
  const ssList = HEROIC_SPIRITS.filter((h) => h.rarity === 'SS');
  const sp1 = buildHeroicCard(ssList[0], true, 30);
  sp1.level = 5;
  const sp2 = buildHeroicCard(ssList[1], true, 30);
  sp2.level = 1;
  eng5.state.heroicSpirits.push(sp1, sp2);
  assert.equal(eng5.getActiveBattleSpirit()?.uid, sp1.uid, 'defaults to highest-score SS spirit');
  assert.equal(eng5.setActiveBattleSpirit(sp2.uid), true, 'allows selecting any awakened SS spirit');
  assert.equal(eng5.getActiveBattleSpirit()?.uid, sp2.uid, 'returns player-selected SS spirit');
  assert.equal(eng5.setActiveBattleSpirit('nonexistent-uid'), false, 'rejects invalid spirit UID');
  const b5 = eng5.startLiveBattle(eng5.state.rivalBoard[0].id, 'phalanx')!;
  assert.equal(b5.activeSpiritCard?.uid, sp2.uid, 'selected battle spirit actually leads the battle');
});
