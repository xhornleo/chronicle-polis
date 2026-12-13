import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGES,
  CIV_POLICY_NODES,
  COUNCIL_SEATS,
  POLICY_CARDS,
  TECH_NODES,
  WONDERS,
} from '../assets/scripts/core/gameData';
import { GameEngine, createInitialState } from '../assets/scripts/core/gameEngine';
import { sanitizeGameState } from '../assets/scripts/core/storageAdapter';
import type { CityFocusId, CityProjectId, FormationId, SettlementId } from '../assets/scripts/core/types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SETTLEMENTS: SettlementId[] = [
  'capital', 'granary_town', 'port_east', 'academy_hill',
  'fortress_north', 'silk_market', 'artisan_foundry', 'sanctuary_grove',
];
const FOCUSES: CityFocusId[] = ['balanced', 'growth', 'gold', 'science', 'culture', 'military'];
const PROJECTS: CityProjectId[] = ['festival', 'symposium', 'muster'];
const FORMATIONS: FormationId[] = ['phalanx', 'cavalry', 'volley'];

function assertStateInvariants(eng: GameEngine, step: number): void {
  const s = eng.state;
  const nums: [string, number][] = [
    ['year', s.year],
    ['gold', s.gold],
    ['science', s.science],
    ['culture', s.culture],
    ['population', s.population],
    ['popCap', s.popCap],
    ['soldiers', s.soldiers],
    ['packsAvailable', s.packsAvailable],
    ['warOrders', s.warOrders],
    ['eraScore', s.eraScore],
    ['tributePerSec', s.tributePerSec],
  ];
  for (const [label, val] of nums) {
    assert.ok(Number.isFinite(val), `step ${step}: ${label} not finite (${val})`);
    assert.ok(val >= 0, `step ${step}: ${label} negative (${val})`);
  }
  assert.ok(s.ageIndex >= 0 && s.ageIndex < AGES.length, `step ${step}: ageIndex out of range`);

  const livingSet = new Set(s.livingRoster.map((c) => c.uid));
  for (const seat of COUNCIL_SEATS) {
    const uid = s.council[seat.id];
    assert.ok(uid === null || livingSet.has(uid), `step ${step}: stale council uid ${uid} in ${seat.id}`);
  }
  const ownedUnique = new Set(s.everOwnedTemplateIds);
  assert.equal(ownedUnique.size, s.everOwnedTemplateIds.length, `step ${step}: duplicate everOwnedTemplateIds`);

  const rates = eng.getRates();
  assert.ok(Number.isFinite(rates.goldPerSec) && rates.goldPerSec >= 0, `step ${step}: invalid goldPerSec`);
  assert.ok(Number.isFinite(rates.sciPerSec) && rates.sciPerSec >= 0, `step ${step}: invalid sciPerSec`);
  const power = eng.getArmyPower();
  assert.ok(Number.isFinite(power) && power > 0, `step ${step}: invalid armyPower`);
}

test('10,000-tick deterministic soak & fuzz test across all player actions', () => {
  const rng = mulberry32(20261213);
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];
  const eng = new GameEngine(createInitialState());

  for (let step = 1; step <= 10_000; step++) {
    // Advance simulation
    eng.tick(0.05 + rng() * 0.25, true, true);

    const roll = rng();
    if (roll < 0.08 && eng.state.packsAvailable > 0) {
      if (eng.state.packsAvailable >= 5 && rng() < 0.4) eng.openMultiPack(5);
      else eng.openPack();
      eng.flipAllPullCards();
      eng.settleLastPull();
    } else if (roll < 0.14) {
      eng.autoAssignBestCouncil();
    } else if (roll < 0.20) {
      const target = TECH_NODES.find(
        (n) => !eng.state.unlockedTechIds.includes(n.id) && (!n.prereqId || eng.state.unlockedTechIds.includes(n.prereqId))
      );
      if (target) eng.unlockTech(target.id);
    } else if (roll < 0.25) {
      eng.upgradeSettlement(pick(SETTLEMENTS));
    } else if (roll < 0.29) {
      eng.setCityFocus(pick(SETTLEMENTS), pick(FOCUSES));
    } else if (roll < 0.33) {
      eng.runCityProject(pick(PROJECTS), 'capital');
    } else if (roll < 0.37) {
      const w = WONDERS.find((x) => !eng.state.builtWonderIds.includes(x.id));
      if (w) eng.buildWonder(w.id);
    } else if (roll < 0.42) {
      const p = CIV_POLICY_NODES.find((x) => eng.canAdoptCivPolicy(x.id).ok);
      if (p) eng.adoptCivPolicy(p.id);
    } else if (roll < 0.46) {
      const gp = pick(POLICY_CARDS);
      eng.setPolicy(gp.slot, gp.id);
    } else if (roll < 0.52) {
      const r = pick(eng.state.rivalBoard);
      if (r) {
        if (rng() < 0.4) eng.toggleTradeCaravan(r.id);
        else if (rng() < 0.7) eng.signResearchPact(r.id);
        else eng.demandTribute(r.id);
      }
    } else if (roll < 0.62) {
      if (eng.state.liveBattle) {
        if (eng.state.liveBattle.finished) eng.closeLiveBattle();
        else if (rng() < 0.3) eng.switchBattleFormation(pick(FORMATIONS));
        else if (rng() < 0.6) eng.triggerBattleActiveSkill(true);
      } else {
        const r = eng.state.rivalBoard.find((x) => !x.conquered);
        if (r) eng.startLiveBattle(r.id, pick(FORMATIONS));
      }
    } else if (roll < 0.67) {
      if (eng.state.activeCrisis) eng.resolveCrisis(rng() < 0.5 ? 0 : 1);
      if (eng.state.bubbles.length > 0) eng.collectBubble(eng.state.bubbles[0].id);
    } else if (roll < 0.72) {
      const card = eng.state.livingRoster[0] ?? eng.state.heroicSpirits[0];
      if (card) {
        eng.trainCard(card.uid);
        eng.upgradeCard(card.uid);
      }
    } else if (roll < 0.75) {
      eng.claimCurrentQuest();
      eng.claimOnlinePacks();
    } else if (roll < 0.76) {
      eng.advanceAllLivingAges(3);
    }

    if (step % 100 === 0) assertStateInvariants(eng, step);
    if (step % 1000 === 0) {
      // Save-sanitize round-trip stability check
      const restored = sanitizeGameState(JSON.parse(JSON.stringify(eng.state)), createInitialState());
      eng.state = restored;
      eng.recomputeDerived();
      assertStateInvariants(eng, step);
    }
  }

  assertStateInvariants(eng, 10_000);
  assert.ok(eng.state.year > 100, 'simulation advanced meaningfully across centuries');
});
