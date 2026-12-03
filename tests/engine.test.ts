import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAllocatePassive,
  canRefundPassive,
  computePartyStats,
  simulateOfflineProgress,
} from '../src/engine/combat.ts';
import {
  applyCurrencyOrb,
  generateItem,
  generateUniqueItem,
} from '../src/engine/loot.ts';
import { openBoosterPack, upgradeHeroStar } from '../src/engine/packs.ts';
import {
  createInitialGameState,
  exportSaveCode,
  importSaveCode,
} from '../src/engine/storage.ts';

test('PoE crafting orbs follow affix and rarity rules', () => {
  const normal = generateItem(25, 0, 'normal', 'weapon');
  assert.equal(normal.rarity, 'normal');
  assert.equal(normal.affixes.length, 0);

  // Transmutation: normal -> magic (1-2 affixes)
  const trans = applyCurrencyOrb(normal, 'transmutation');
  assert.equal(trans.ok, true);
  assert.equal(trans.item.rarity, 'magic');
  assert.ok(trans.item.affixes.length >= 1 && trans.item.affixes.length <= 2);

  // Alteration on magic
  const alt = applyCurrencyOrb(trans.item, 'alteration');
  assert.equal(alt.ok, true);
  assert.equal(alt.item.rarity, 'magic');

  // Regal: magic -> rare (+1 affix)
  const regal = applyCurrencyOrb(alt.item, 'regal');
  assert.equal(regal.ok, true);
  assert.equal(regal.item.rarity, 'rare');
  assert.equal(regal.item.affixes.length, alt.item.affixes.length + 1);

  // Exalted on rare adds 1 affix (up to 6)
  const ex = applyCurrencyOrb(regal.item, 'exalted');
  assert.equal(ex.ok, true);
  assert.equal(ex.item.affixes.length, regal.item.affixes.length + 1);

  // Chaos rerolls rare to 3-6 affixes with <=3 prefix & <=3 suffix
  const chaos = applyCurrencyOrb(ex.item, 'chaos');
  assert.equal(chaos.ok, true);
  assert.ok(chaos.item.affixes.length >= 3 && chaos.item.affixes.length <= 6);
  assert.ok(chaos.item.affixes.filter((a) => a.kind === 'prefix').length <= 3);
  assert.ok(chaos.item.affixes.filter((a) => a.kind === 'suffix').length <= 3);

  // Scouring -> normal
  const scour = applyCurrencyOrb(chaos.item, 'scouring');
  assert.equal(scour.ok, true);
  assert.equal(scour.item.rarity, 'normal');
  assert.equal(scour.item.affixes.length, 0);

  // Alchemy: normal -> rare (3-5 affixes)
  const alch = applyCurrencyOrb(scour.item, 'alchemy');
  assert.equal(alch.ok, true);
  assert.equal(alch.item.rarity, 'rare');
  assert.ok(alch.item.affixes.length >= 3 && alch.item.affixes.length <= 5);

  // Unique rejects chaos but accepts divine
  const unique = generateUniqueItem(30, 'u_fangtian');
  assert.equal(applyCurrencyOrb(unique, 'chaos').ok, false);
  assert.equal(applyCurrencyOrb(unique, 'divine').ok, true);
});

test('Booster packs grant heroes, shards, and guarantee rare+ on elite pack', () => {
  const state = createInitialGameState();
  state.gold = 2000;

  const res = openBoosterPack(state, 'elite');
  assert.equal(res.ok, true);
  assert.equal(res.cards.length, 5);
  const lastCard = res.cards[res.cards.length - 1];
  assert.ok(lastCard.rarity === 'rare' || lastCard.rarity === 'unique');
  assert.equal(res.nextState.gold, 2000 - 850);

  // Star-up works when hero has enough shards
  res.nextState.ownedHeroes.guan_ping.shards = 5;
  const starRes = upgradeHeroStar(res.nextState, 'guan_ping');
  assert.equal(starRes.ok, true);
  assert.equal(starRes.nextState.ownedHeroes.guan_ping.stars, 2);
});

test('Passive skill tree connectivity & combat aggregation', () => {
  const state = createInitialGameState();
  state.lordLevel = 5; // 6 total points

  assert.equal(canAllocatePassive(state.allocatedPassives, state.lordLevel, 'm1'), true);
  assert.equal(canAllocatePassive(state.allocatedPassives, state.lordLevel, 'm_key_blood'), false);

  state.allocatedPassives = ['origin', 'm1', 'm3', 'm5', 'm_key_resolute'];
  assert.equal(canRefundPassive(state.allocatedPassives, 'origin'), false);
  assert.equal(canRefundPassive(state.allocatedPassives, 'm1'), false); // breaks tree connectivity
  assert.equal(canRefundPassive(state.allocatedPassives, 'm_key_resolute'), true);

  const summary = computePartyStats(state);
  assert.ok(summary.totalDps > 0);
  // Resolute Technique forces 0% crit chance
  for (const h of summary.heroes) {
    assert.equal(h.critChance, 0);
  }
});

test('Offline progress simulation and save export/import round-trip', () => {
  const state = createInitialGameState();
  const offline = simulateOfflineProgress(state, 600);
  assert.ok(offline !== null);
  assert.ok(offline.summary.killsSimulated > 0);
  assert.ok(offline.summary.goldEarned > 0);

  const code = exportSaveCode(offline.nextState);
  const restored = importSaveCode(code);
  assert.ok(restored !== null);
  assert.equal(restored.gold, offline.nextState.gold);
  assert.equal(restored.lordLevel, offline.nextState.lordLevel);
});
