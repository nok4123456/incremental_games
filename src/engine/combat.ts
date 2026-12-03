import { FACTION_META, HERO_MAP, RARITY_META } from '../data/heroes.ts';
import { PASSIVE_MAP } from '../data/passives.ts';
import { STAGE_MAP } from '../data/stages.ts';
import type {
  ComputedHeroStats,
  CurrencyId,
  Faction,
  GameState,
  ItemInstance,
  OfflineRewardSummary,
  StatKey,
  UniqueItemTemplate,
} from '../types/game.ts';
import { generateItem, getSalvageReward, rollCurrencyDrop } from './loot.ts';

export function expForNextLevel(level: number): number {
  return Math.round(70 * Math.pow(1.32, level - 1));
}

export function totalPassivePointsForLevel(lordLevel: number): number {
  // Start with 2 points at level 1 (1 spent on Origin + 1 free), +1 per level
  return lordLevel + 1;
}

export function getAllocatedKeystones(
  allocatedPassives: string[]
): Set<NonNullable<import('../types/game.ts').PassiveNode['keystoneKey']>> {
  const set = new Set<
    NonNullable<import('../types/game.ts').PassiveNode['keystoneKey']>
  >();
  for (const id of allocatedPassives) {
    const node = PASSIVE_MAP[id];
    if (node?.keystoneKey) set.add(node.keystoneKey);
  }
  return set;
}

export function canAllocatePassive(
  allocatedPassives: string[],
  lordLevel: number,
  nodeId: string
): boolean {
  if (allocatedPassives.includes(nodeId)) return false;
  if (allocatedPassives.length >= totalPassivePointsForLevel(lordLevel)) return false;
  const node = PASSIVE_MAP[nodeId];
  if (!node) return false;
  return node.connections.some((neighbor) => allocatedPassives.includes(neighbor));
}

export function canRefundPassive(
  allocatedPassives: string[],
  nodeId: string
): boolean {
  if (nodeId === 'origin') return false;
  if (!allocatedPassives.includes(nodeId)) return false;

  // Verify remaining nodes remain connected to 'origin' via BFS
  const remaining = new Set(allocatedPassives.filter((id) => id !== nodeId));
  const visited = new Set<string>(['origin']);
  const queue = ['origin'];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const node = PASSIVE_MAP[curr];
    if (!node) continue;
    for (const next of node.connections) {
      if (remaining.has(next) && !visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return visited.size === remaining.size;
}

export function getFactionCounts(partyIds: string[]): Record<Faction, number> {
  const counts: Record<Faction, number> = { shu: 0, wei: 0, wu: 0, qun: 0 };
  for (const id of partyIds) {
    const tmpl = HERO_MAP[id];
    if (tmpl) counts[tmpl.faction] += 1;
  }
  return counts;
}

export function getActiveSynergyDescriptions(partyIds: string[]): string[] {
  const counts = getFactionCounts(partyIds);
  const active: string[] = [];
  (Object.keys(counts) as Faction[]).forEach((f) => {
    if (counts[f] >= 3) active.push(FACTION_META[f].synergy3);
    else if (counts[f] >= 2) active.push(FACTION_META[f].synergy2);
  });
  return active;
}

function addStats(
  target: Record<StatKey, number>,
  source: Partial<Record<StatKey, number>>
) {
  (Object.keys(source) as StatKey[]).forEach((k) => {
    target[k] = (target[k] ?? 0) + (source[k] ?? 0);
  });
}

function emptyStats(): Record<StatKey, number> {
  return {
    flatAtk: 0,
    pctAtk: 0,
    flatSpell: 0,
    pctSpell: 0,
    flatHp: 0,
    pctHp: 0,
    attackSpeedPct: 0,
    critChancePct: 0,
    critMultiPct: 0,
    armor: 0,
    lifeLeechPct: 0,
    goldFindPct: 0,
    itemRarityPct: 0,
    skillCooldownPct: 0,
  };
}

export interface PartyComputedSummary {
  heroes: ComputedHeroStats[];
  totalDps: number;
  totalMaxHp: number;
  teamGoldFindPct: number;
  teamItemRarityPct: number;
  hasImperialSeal: boolean;
  keystones: Set<NonNullable<import('../types/game.ts').PassiveNode['keystoneKey']>>;
}

export function computePartyStats(state: GameState): PartyComputedSummary {
  const itemMap: Record<string, ItemInstance> = Object.fromEntries(
    state.inventory.map((it) => [it.id, it])
  );

  // 1. Passive tree totals
  const passiveStats = emptyStats();
  for (const nodeId of state.allocatedPassives) {
    const node = PASSIVE_MAP[nodeId];
    if (node) addStats(passiveStats, node.stats);
  }
  const keystones = getAllocatedKeystones(state.allocatedPassives);

  // 2. Faction synergy bonuses
  const factionCounts = getFactionCounts(state.partyIds);
  const synergyStats = emptyStats();
  let qunFinalDmgMult = 1;

  if (factionCounts.shu >= 3) {
    synergyStats.pctAtk += 35;
    synergyStats.critMultiPct += 30;
  } else if (factionCounts.shu >= 2) {
    synergyStats.pctAtk += 18;
  }

  if (factionCounts.wei >= 3) {
    synergyStats.pctSpell += 35;
    synergyStats.skillCooldownPct += 15;
  } else if (factionCounts.wei >= 2) {
    synergyStats.pctSpell += 18;
    synergyStats.armor += 20;
  }

  if (factionCounts.wu >= 3) {
    synergyStats.attackSpeedPct += 28;
    synergyStats.critChancePct += 10;
  } else if (factionCounts.wu >= 2) {
    synergyStats.attackSpeedPct += 15;
  }

  if (factionCounts.qun >= 3) {
    qunFinalDmgMult = 1.25;
    synergyStats.goldFindPct += 35;
  } else if (factionCounts.qun >= 2) {
    synergyStats.pctHp += 20;
    synergyStats.itemRarityPct += 20;
  }

  // Check team-wide unique auras across party
  let hasCaoCaoAura = false;
  let hasImperialSeal = false;
  let teamGoldFindPct = passiveStats.goldFindPct + synergyStats.goldFindPct;
  let teamItemRarityPct = passiveStats.itemRarityPct + synergyStats.itemRarityPct;

  for (const heroId of state.partyIds) {
    const owned = state.ownedHeroes[heroId];
    if (!owned) continue;
    for (const itemId of Object.values(owned.equipment)) {
      if (!itemId) continue;
      const item = itemMap[itemId];
      if (!item) continue;
      if (item.uniqueEffectKey === 'cao_cao_aura') hasCaoCaoAura = true;
      if (item.uniqueEffectKey === 'imperial_seal_loot') hasImperialSeal = true;
      if (item.implicit.stat === 'goldFindPct') teamGoldFindPct += item.implicit.value;
      if (item.implicit.stat === 'itemRarityPct') teamItemRarityPct += item.implicit.value;
      for (const aff of item.affixes) {
        if (aff.stat === 'goldFindPct') teamGoldFindPct += aff.value;
        if (aff.stat === 'itemRarityPct') teamItemRarityPct += aff.value;
      }
    }
  }
  if (hasImperialSeal) {
    teamGoldFindPct += 50;
    teamItemRarityPct += 60;
  }

  // 3. Compute each hero
  const lordScale = 1 + (state.lordLevel - 1) * 0.08;
  const heroes: ComputedHeroStats[] = [];

  for (const heroId of state.partyIds) {
    const tmpl = HERO_MAP[heroId];
    const owned = state.ownedHeroes[heroId];
    if (!tmpl || !owned) continue;

    const gearStats = emptyStats();
    const uniqueEffects = new Set<UniqueItemTemplate['uniqueEffectKey']>();

    for (const itemId of Object.values(owned.equipment)) {
      if (!itemId) continue;
      const item = itemMap[itemId];
      if (!item) continue;
      gearStats[item.implicit.stat] += item.implicit.value;
      for (const aff of item.affixes) {
        gearStats[aff.stat] += aff.value;
      }
      if (item.uniqueEffectKey) uniqueEffects.add(item.uniqueEffectKey);
    }

    const starMult =
      1 + (owned.stars - 1) * RARITY_META[tmpl.rarity].starBonusPerLevel;
    const auraPct = hasCaoCaoAura ? 15 : 0;
    const sunTzuBonus = uniqueEffects.has('sun_tzu_cdr') ? 20 : 0;

    const totalPctHp = passiveStats.pctHp + synergyStats.pctHp + gearStats.pctHp;
    const totalPctAtk =
      passiveStats.pctAtk + synergyStats.pctAtk + gearStats.pctAtk + auraPct;
    const totalPctSpell =
      passiveStats.pctSpell + synergyStats.pctSpell + gearStats.pctSpell + auraPct;
    const totalAsPct =
      passiveStats.attackSpeedPct +
      synergyStats.attackSpeedPct +
      gearStats.attackSpeedPct +
      sunTzuBonus;
    const totalCdrPct =
      passiveStats.skillCooldownPct +
      synergyStats.skillCooldownPct +
      gearStats.skillCooldownPct +
      sunTzuBonus;

    const maxHp = Math.round(
      (tmpl.baseHp * starMult * lordScale +
        passiveStats.flatHp +
        gearStats.flatHp) *
        (1 + totalPctHp / 100)
    );

    const atk = Math.round(
      (tmpl.baseAtk * starMult * lordScale +
        passiveStats.flatAtk +
        gearStats.flatAtk) *
        (1 + totalPctAtk / 100) *
        qunFinalDmgMult
    );

    const spell = Math.round(
      (tmpl.baseSpell * starMult * lordScale +
        passiveStats.flatSpell +
        gearStats.flatSpell) *
        (1 + totalPctSpell / 100) *
        qunFinalDmgMult
    );

    const atkSpeed = Number(
      Math.min(5.0, tmpl.baseAtkSpeed * (1 + totalAsPct / 100)).toFixed(2)
    );

    const resolute = keystones.has('resolute_technique');
    const critChance = resolute
      ? 0
      : Math.min(
          95,
          tmpl.baseCritChance +
            passiveStats.critChancePct +
            synergyStats.critChancePct +
            gearStats.critChancePct
        );

    const critMulti =
      tmpl.baseCritMulti +
      passiveStats.critMultiPct +
      synergyStats.critMultiPct +
      gearStats.critMultiPct;

    const armor = Math.round(
      tmpl.baseArmor * starMult +
        passiveStats.armor +
        synergyStats.armor +
        gearStats.armor
    );

    const lifeLeechPct =
      passiveStats.lifeLeechPct + gearStats.lifeLeechPct;

    const skillCooldownSec = Number(
      Math.max(1.8, tmpl.skill.cooldownSec / (1 + totalCdrPct / 100)).toFixed(2)
    );

    // Estimate DPS
    const critAvgMult = resolute
      ? 1.38
      : 1 + (critChance / 100) * (critMulti / 100 - 1);
    const phantomMult = keystones.has('phantom_strike') ? 1.25 : 1;
    const burnMult = uniqueEffects.has('zhou_yu_burn') ? 1.18 : 1;
    const luBuCritMult =
      uniqueEffects.has('lu_bu_double_crit') && !resolute
        ? 1 + (critChance / 100) * 0.45
        : 1;

    const basicDps =
      atk * atkSpeed * critAvgMult * phantomMult * burnMult * luBuCritMult;

    const skillBase = tmpl.skill.scaleWith === 'atk' ? atk : spell;
    const skillHits = tmpl.skill.hits ?? 1;
    const echoMult = uniqueEffects.has('zhuge_skill_echo') ? 1.35 : 1;
    const skillDps =
      ((skillBase * tmpl.skill.damageMultiplier * skillHits * critAvgMult * echoMult) /
        skillCooldownSec);

    heroes.push({
      heroId,
      maxHp,
      atk,
      spell,
      atkSpeed,
      critChance,
      critMulti,
      armor,
      lifeLeechPct,
      skillCooldownSec,
      estimatedDps: Math.round(basicDps + skillDps),
      uniqueEffects,
    });
  }

  return {
    heroes,
    totalDps: heroes.reduce((sum, h) => sum + h.estimatedDps, 0),
    totalMaxHp: heroes.reduce((sum, h) => sum + h.maxHp, 0),
    teamGoldFindPct,
    teamItemRarityPct,
    hasImperialSeal,
    keystones,
  };
}

export function getEnemyForWave(stageId: number, waveIndex: number) {
  const stage = STAGE_MAP[stageId] ?? STAGE_MAP[1];
  const isBoss = waveIndex > stage.wavesBeforeBoss;
  const waveScale = 1 + (waveIndex - 1) * 0.14;
  const maxHp = Math.round(stage.baseEnemyHp * (isBoss ? 3.4 : waveScale));
  const atk = Math.round(stage.baseEnemyAtk * (isBoss ? 1.55 : waveScale));
  const name = isBoss
    ? stage.bossName
    : stage.enemyNames[(waveIndex - 1) % stage.enemyNames.length];
  const title = isBoss ? stage.bossTitle : `第 ${waveIndex} 波敵軍`;

  return {
    name,
    title,
    isBoss,
    maxHp,
    atk,
    atkIntervalSec: isBoss ? 1.7 : 2.1,
  };
}

export function grantLordExp(
  lordLevel: number,
  lordExp: number,
  gainedExp: number
): { lordLevel: number; lordExp: number; leveledUp: boolean } {
  let lvl = lordLevel;
  let exp = lordExp + gainedExp;
  let leveledUp = false;
  while (exp >= expForNextLevel(lvl)) {
    exp -= expForNextLevel(lvl);
    lvl += 1;
    leveledUp = true;
  }
  return { lordLevel: lvl, lordExp: exp, leveledUp };
}

export function simulateOfflineProgress(
  state: GameState,
  elapsedSec: number
): { nextState: GameState; summary: OfflineRewardSummary } | null {
  const cappedSec = Math.min(elapsedSec, 8 * 3600); // cap at 8 hours
  if (cappedSec < 45) return null;

  const party = computePartyStats(state);
  const stage = STAGE_MAP[state.stageId] ?? STAGE_MAP[1];
  if (party.totalDps <= 0) return null;

  const avgEnemyHp = stage.baseEnemyHp * 1.45;
  const timePerKill = Math.max(1.2, avgEnemyHp / Math.max(1, party.totalDps) + 0.4);
  const killsSimulated = Math.max(1, Math.floor((cappedSec * 0.75) / timePerKill));

  const goldMult = 1 + party.teamGoldFindPct / 100;
  let goldEarned = Math.round(killsSimulated * stage.goldReward * goldMult);
  const expEarned = Math.round(killsSimulated * stage.expReward);

  const currenciesDropped: Partial<Record<CurrencyId, number>> = {};
  const nextCurrencies = { ...state.currencies };
  const nextInventory = [...state.inventory];
  let itemsDropped = 0;

  const lootChecks = Math.min(killsSimulated, 60);
  for (let i = 0; i < lootChecks; i++) {
    if (Math.random() < stage.currencyDropChance) {
      const orb = rollCurrencyDrop(false, party.hasImperialSeal);
      nextCurrencies[orb] = (nextCurrencies[orb] ?? 0) + 1;
      currenciesDropped[orb] = (currenciesDropped[orb] ?? 0) + 1;
    }
    if (Math.random() < stage.itemDropChance) {
      const item = generateItem(stage.recommendedIlvl, party.teamItemRarityPct);
      const shouldSalvage =
        (item.rarity === 'normal' && state.autoSalvage.normal) ||
        (item.rarity === 'magic' && state.autoSalvage.magic);
      if (shouldSalvage || nextInventory.length >= 60) {
        const reward = getSalvageReward(item);
        goldEarned += reward.gold;
        if (reward.orb) {
          nextCurrencies[reward.orb] = (nextCurrencies[reward.orb] ?? 0) + 1;
          currenciesDropped[reward.orb] = (currenciesDropped[reward.orb] ?? 0) + 1;
        }
      } else {
        nextInventory.unshift(item);
        itemsDropped += 1;
      }
    }
  }

  const expResult = grantLordExp(state.lordLevel, state.lordExp, expEarned);

  return {
    nextState: {
      ...state,
      gold: state.gold + goldEarned,
      lordLevel: expResult.lordLevel,
      lordExp: expResult.lordExp,
      killsTotal: state.killsTotal + killsSimulated,
      currencies: nextCurrencies,
      inventory: nextInventory,
      lastSavedAt: Date.now(),
    },
    summary: {
      elapsedSec: cappedSec,
      goldEarned,
      expEarned,
      killsSimulated,
      itemsDropped,
      currenciesDropped,
    },
  };
}
