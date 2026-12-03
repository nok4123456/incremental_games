import { useEffect, useMemo, useRef, useState } from 'react';
import { BattleStage } from './components/BattleStage.tsx';
import { BoosterPackView } from './components/BoosterPackView.tsx';
import { ForgeInventoryView } from './components/ForgeInventoryView.tsx';
import { HeroRosterView } from './components/HeroRosterView.tsx';
import { PassiveTreeView } from './components/PassiveTreeView.tsx';
import {
  PixelCoinIcon,
  PixelJadeIcon,
  PixelSwordIcon,
} from './components/PixelSprites.tsx';
import { HERO_MAP } from './data/heroes.ts';
import { CURRENCY_MAP } from './data/items.ts';
import { STAGES, STAGE_MAP } from './data/stages.ts';
import {
  canAllocatePassive,
  canRefundPassive,
  computePartyStats,
  expForNextLevel,
  getEnemyForWave,
  grantLordExp,
  simulateOfflineProgress,
  totalPassivePointsForLevel,
} from './engine/combat.ts';
import {
  applyCurrencyOrb,
  generateItem,
  getSalvageReward,
  rollCurrencyDrop,
} from './engine/loot.ts';
import { openBoosterPack, upgradeHeroStar } from './engine/packs.ts';
import {
  createInitialGameState,
  exportSaveCode,
  importSaveCode,
  loadGameState,
  saveGameState,
} from './engine/storage.ts';
import type {
  CurrencyId,
  EquipSlot,
  FloatingDamage,
  GameState,
  OfflineRewardSummary,
  PackId,
  PackResultCard,
  TabId,
} from './types/game.ts';

function pushLog(log: string[], entry: string): string[] {
  return [entry, ...log].slice(0, 25);
}

export default function App() {
  const [state, setState] = useState<GameState>(() => {
    const loaded = loadGameState();
    return loaded ?? createInitialGameState();
  });

  const [activeTab, setActiveTab] = useState<TabId>('battle');
  const [offlineSummary, setOfflineSummary] = useState<OfflineRewardSummary | null>(null);
  const [lastPackCards, setLastPackCards] = useState<PackResultCard[]>([]);
  const [packError, setPackError] = useState<string | null>(null);
  const [craftFeedback, setCraftFeedback] = useState<string | null>(null);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveCodeInput, setSaveCodeInput] = useState('');
  const [saveModalMsg, setSaveModalMsg] = useState<string | null>(null);

  // Live combat UI state
  const initialEnemy = getEnemyForWave(state.stageId, state.waveIndex);
  const [enemyHp, setEnemyHp] = useState<number>(initialEnemy.maxHp);
  const [enemyMaxHp, setEnemyMaxHp] = useState<number>(initialEnemy.maxHp);
  const [heroCurrentHp, setHeroCurrentHp] = useState<Record<string, number>>({});
  const [heroSkillProgress, setHeroSkillProgress] = useState<Record<string, number>>({});
  const [warcryCooldownSec, setWarcryCooldownSec] = useState<number>(0);
  const [floatingDamages, setFloatingDamages] = useState<FloatingDamage[]>([]);

  const partySummary = useMemo(() => computePartyStats(state), [state]);
  const partyStatsMap = useMemo(
    () => Object.fromEntries(partySummary.heroes.map((h) => [h.heroId, h])),
    [partySummary]
  );

  // Keep refs for high-frequency 50ms combat loop
  const stateRef = useRef(state);
  stateRef.current = state;
  const partyRef = useRef(partySummary);
  partyRef.current = partySummary;

  const combatRef = useRef({
    enemyHp: initialEnemy.maxHp,
    enemyMaxHp: initialEnemy.maxHp,
    enemyAtkTimer: 0,
    heroHp: {} as Record<string, number>,
    heroAtkTimers: {} as Record<string, number>,
    heroSkillTimers: {} as Record<string, number>,
    warcryCd: 0,
    warcryBuffSec: 0,
    floatId: 1,
    stageKey: `${state.stageId}_${state.waveIndex}`,
  });

  // Check offline progress once on mount
  useEffect(() => {
    const elapsedSec = Math.floor((Date.now() - stateRef.current.lastSavedAt) / 1000);
    const offline = simulateOfflineProgress(stateRef.current, elapsedSec);
    if (offline) {
      setState(offline.nextState);
      setOfflineSummary(offline.summary);
    }
  }, []);

  // Auto-save every 10 seconds
  useEffect(() => {
    const id = window.setInterval(() => {
      saveGameState(stateRef.current);
    }, 10000);
    return () => window.clearInterval(id);
  }, []);

  // Helper to spawn floating numbers
  function spawnFloat(
    value: number,
    opts: {
      isCrit?: boolean;
      isSkill?: boolean;
      isHeal?: boolean;
      label?: string;
      target?: 'enemy' | 'party';
    } = {}
  ) {
    const id = combatRef.current.floatId++;
    const xOffset = Math.round((Math.random() - 0.5) * 20);
    const entry: FloatingDamage = {
      id,
      value: Math.round(value),
      isCrit: Boolean(opts.isCrit),
      isSkill: Boolean(opts.isSkill),
      isHeal: opts.isHeal,
      label: opts.label,
      target: opts.target ?? 'enemy',
      xOffset,
    };
    setFloatingDamages((prev) => [...prev.slice(-14), entry]);
    window.setTimeout(() => {
      setFloatingDamages((prev) => prev.filter((item) => item.id !== id));
    }, 860);
  }

  // Handle enemy defeat & loot drops
  function handleEnemyDefeated() {
    const curr = stateRef.current;
    const party = partyRef.current;
    const stage = STAGE_MAP[curr.stageId] ?? STAGE_MAP[1];
    const enemyInfo = getEnemyForWave(curr.stageId, curr.waveIndex);

    const goldMult = 1 + party.teamGoldFindPct / 100;
    let goldGain = Math.round(
      stage.goldReward * (enemyInfo.isBoss ? 3.2 : 1) * goldMult
    );
    const expGain = Math.round(stage.expReward * (enemyInfo.isBoss ? 3.0 : 1));
    const jadeGain = enemyInfo.isBoss ? 8 + Math.floor(curr.stageId * 1.5) : 0;

    const nextCurrencies = { ...curr.currencies };
    const nextInventory = [...curr.inventory];
    let nextLog = curr.battleLog;

    // Currency drops
    const currencyChance = enemyInfo.isBoss ? 1 : stage.currencyDropChance;
    if (Math.random() < currencyChance) {
      const orb = rollCurrencyDrop(enemyInfo.isBoss, party.hasImperialSeal);
      nextCurrencies[orb] = (nextCurrencies[orb] ?? 0) + 1;
      if (enemyInfo.isBoss || orb === 'exalted' || orb === 'divine' || orb === 'chaos') {
        nextLog = pushLog(nextLog, `獲得通貨：${CURRENCY_MAP[orb].name} ×1`);
      }
    }

    // Divine Mandate keystone bonus orb on Boss
    if (enemyInfo.isBoss && party.keystones.has('divine_mandate')) {
      const bonusOrb = rollCurrencyDrop(true, true);
      nextCurrencies[bonusOrb] = (nextCurrencies[bonusOrb] ?? 0) + 1;
      nextLog = pushLog(nextLog, `【天命所歸】額外掉落 ${CURRENCY_MAP[bonusOrb].name} ×1`);
    }

    // Item drops
    const itemChance = enemyInfo.isBoss ? 0.92 : stage.itemDropChance;
    if (Math.random() < itemChance) {
      const dropped = generateItem(
        stage.recommendedIlvl + (enemyInfo.isBoss ? 2 : 0),
        party.teamItemRarityPct + (enemyInfo.isBoss ? 40 : 0)
      );
      const shouldAutoSalvage =
        (dropped.rarity === 'normal' && curr.autoSalvage.normal) ||
        (dropped.rarity === 'magic' && curr.autoSalvage.magic);

      if (shouldAutoSalvage || nextInventory.length >= 60) {
        const salv = getSalvageReward(dropped);
        goldGain += salv.gold;
        if (salv.orb) {
          nextCurrencies[salv.orb] = (nextCurrencies[salv.orb] ?? 0) + 1;
        }
      } else {
        nextInventory.unshift(dropped);
        if (dropped.rarity === 'rare' || dropped.rarity === 'unique') {
          nextLog = pushLog(
            nextLog,
            `掉落${dropped.rarity === 'unique' ? '【傳奇】' : '【稀有】'}裝備：${dropped.name}`
          );
        }
      }
    }

    const expRes = grantLordExp(curr.lordLevel, curr.lordExp, expGain);
    if (expRes.leveledUp) {
      nextLog = pushLog(
        nextLog,
        `主公晉升至 Lv.${expRes.lordLevel}！獲得 1 點天賦星盤點數。`
      );
    }

    // Advance wave or stage
    let nextStageId = curr.stageId;
    let nextHighest = curr.highestStageId;
    let nextWave = curr.waveIndex + 1;

    if (enemyInfo.isBoss) {
      nextLog = pushLog(
        nextLog,
        `擊敗首領「${stage.bossName}」！獲得 ${goldGain} 銅錢、${jadeGain} 元寶。`
      );
      if (curr.stageId >= nextHighest && curr.stageId < STAGES.length) {
        nextHighest = curr.stageId + 1;
        const unlockedStage = STAGE_MAP[nextHighest];
        if (unlockedStage) {
          nextLog = pushLog(nextLog, `解鎖新戰場：${unlockedStage.chapter}・${unlockedStage.name}！`);
        }
      }
      if (curr.autoAdvance && curr.stageId < nextHighest) {
        nextStageId = curr.stageId + 1;
      }
      nextWave = 1;
    }

    // Setup next enemy immediately in combatRef
    const nextEnemy = getEnemyForWave(nextStageId, nextWave);
    combatRef.current.enemyHp = nextEnemy.maxHp;
    combatRef.current.enemyMaxHp = nextEnemy.maxHp;
    combatRef.current.enemyAtkTimer = 0;
    combatRef.current.stageKey = `${nextStageId}_${nextWave}`;

    // Heal party slightly between waves
    for (const h of party.heroes) {
      const prev = combatRef.current.heroHp[h.heroId] ?? h.maxHp;
      combatRef.current.heroHp[h.heroId] = Math.min(h.maxHp, prev + h.maxHp * 0.25);
    }

    setEnemyHp(nextEnemy.maxHp);
    setEnemyMaxHp(nextEnemy.maxHp);

    setState((prev) => ({
      ...prev,
      gold: prev.gold + goldGain,
      jade: prev.jade + jadeGain,
      lordLevel: expRes.lordLevel,
      lordExp: expRes.lordExp,
      stageId: nextStageId,
      highestStageId: nextHighest,
      waveIndex: nextWave,
      killsTotal: prev.killsTotal + 1,
      bossKillsTotal: prev.bossKillsTotal + (enemyInfo.isBoss ? 1 : 0),
      currencies: nextCurrencies,
      inventory: nextInventory,
      battleLog: nextLog,
    }));
  }

  // Main 50ms combat loop
  useEffect(() => {
    const TICK_MS = 50;
    const dt = TICK_MS / 1000;

    const timer = window.setInterval(() => {
      const curr = stateRef.current;
      const party = partyRef.current;
      const c = combatRef.current;

      // Sync stage change if user manually switched stages
      const desiredKey = `${curr.stageId}_${curr.waveIndex}`;
      if (c.stageKey !== desiredKey) {
        const nextEnemy = getEnemyForWave(curr.stageId, curr.waveIndex);
        c.enemyHp = nextEnemy.maxHp;
        c.enemyMaxHp = nextEnemy.maxHp;
        c.enemyAtkTimer = 0;
        c.stageKey = desiredKey;
        setEnemyHp(nextEnemy.maxHp);
        setEnemyMaxHp(nextEnemy.maxHp);
      }

      if (c.warcryCd > 0) c.warcryCd = Math.max(0, c.warcryCd - dt);
      if (c.warcryBuffSec > 0) c.warcryBuffSec = Math.max(0, c.warcryBuffSec - dt);
      const warcryMult = c.warcryBuffSec > 0 ? 1.6 : 1;

      const resolute = party.keystones.has('resolute_technique');
      const phantom = party.keystones.has('phantom_strike');
      const skillProgressSnapshot: Record<string, number> = {};

      // Ensure all party heroes have initialized HP
      for (const h of party.heroes) {
        if (c.heroHp[h.heroId] === undefined) {
          c.heroHp[h.heroId] = h.maxHp;
        } else if (c.heroHp[h.heroId] > h.maxHp) {
          c.heroHp[h.heroId] = h.maxHp;
        }
      }

      // Party attacks & skills
      for (const h of party.heroes) {
        const tmpl = HERO_MAP[h.heroId];
        if (!tmpl) continue;
        if ((c.heroHp[h.heroId] ?? 0) <= 0) continue;

        // Hua Tuo unique sustain regen
        if (h.uniqueEffects.has('hua_tuo_sustain')) {
          c.heroHp[h.heroId] = Math.min(
            h.maxHp,
            c.heroHp[h.heroId] + h.maxHp * 0.04 * dt
          );
        }

        const atkInterval = 1 / Math.max(0.2, h.atkSpeed * (c.warcryBuffSec > 0 ? 1.35 : 1));
        c.heroAtkTimers[h.heroId] = (c.heroAtkTimers[h.heroId] ?? 0) + dt;
        c.heroSkillTimers[h.heroId] = (c.heroSkillTimers[h.heroId] ?? 0) + dt;

        // Basic attack
        if (c.heroAtkTimers[h.heroId] >= atkInterval) {
          c.heroAtkTimers[h.heroId] -= atkInterval;
          const strikes = phantom && Math.random() < 0.25 ? 2 : 1;

          for (let s = 0; s < strikes; s++) {
            const isCrit = !resolute && Math.random() * 100 < h.critChance;
            let dmg = h.atk * warcryMult * (resolute ? 1.38 : 1);
            if (isCrit) dmg *= h.critMulti / 100;
            if (h.uniqueEffects.has('zhou_yu_burn')) dmg *= 1.18;
            if (
              h.uniqueEffects.has('guan_yu_execute') &&
              c.enemyHp / Math.max(1, c.enemyMaxHp) < 0.35
            ) {
              dmg *= 1.4;
            }
            c.enemyHp -= dmg;
            spawnFloat(dmg, { isCrit, target: 'enemy' });

            // Lu Bu unique double crit slash
            if (isCrit && h.uniqueEffects.has('lu_bu_double_crit')) {
              const extra = dmg * 0.45;
              c.enemyHp -= extra;
              spawnFloat(extra, { isCrit: true, label: '無雙', target: 'enemy' });
            }

            // Life leech
            if (h.lifeLeechPct > 0) {
              c.heroHp[h.heroId] = Math.min(
                h.maxHp,
                c.heroHp[h.heroId] + dmg * (h.lifeLeechPct / 100)
              );
            }
          }
        }

        // Hero Skill
        if (c.heroSkillTimers[h.heroId] >= h.skillCooldownSec) {
          c.heroSkillTimers[h.heroId] = 0;
          const casts =
            h.uniqueEffects.has('zhuge_skill_echo') && Math.random() < 0.35 ? 2 : 1;

          for (let castIdx = 0; castIdx < casts; castIdx++) {
            const baseStat = tmpl.skill.scaleWith === 'atk' ? h.atk : h.spell;
            const hits = tmpl.skill.hits ?? 1;
            const isCrit = !resolute && Math.random() * 100 < h.critChance;
            let totalDmg =
              baseStat *
              tmpl.skill.damageMultiplier *
              hits *
              warcryMult *
              (resolute ? 1.38 : 1);
            if (isCrit) totalDmg *= h.critMulti / 100;
            if (
              h.uniqueEffects.has('guan_yu_execute') &&
              c.enemyHp / Math.max(1, c.enemyMaxHp) < 0.35
            ) {
              totalDmg *= 1.4;
            }
            c.enemyHp -= totalDmg;
            spawnFloat(totalDmg, {
              isCrit,
              isSkill: true,
              label: castIdx === 1 ? '迴響' : tmpl.skill.name,
              target: 'enemy',
            });

            if (tmpl.skill.healTeamPct) {
              for (const ally of party.heroes) {
                const healAmt = Math.round(ally.maxHp * (tmpl.skill.healTeamPct / 100));
                c.heroHp[ally.heroId] = Math.min(
                  ally.maxHp,
                  (c.heroHp[ally.heroId] ?? ally.maxHp) + healAmt
                );
              }
              spawnFloat(
                Math.round(h.maxHp * (tmpl.skill.healTeamPct / 100)),
                { isHeal: true, label: '回春', target: 'party' }
              );
            }
          }
        }

        skillProgressSnapshot[h.heroId] = Math.min(
          1,
          (c.heroSkillTimers[h.heroId] ?? 0) / h.skillCooldownSec
        );
      }

      // Check enemy defeated
      if (c.enemyHp <= 0) {
        handleEnemyDefeated();
        setHeroCurrentHp({ ...c.heroHp });
        setHeroSkillProgress(skillProgressSnapshot);
        setWarcryCooldownSec(c.warcryCd);
        return;
      }

      // Enemy attacks random alive hero
      const enemyInfo = getEnemyForWave(curr.stageId, curr.waveIndex);
      c.enemyAtkTimer += dt;
      if (c.enemyAtkTimer >= enemyInfo.atkIntervalSec) {
        c.enemyAtkTimer = 0;
        const alive = party.heroes.filter((h) => (c.heroHp[h.heroId] ?? 0) > 0);
        if (alive.length > 0) {
          const target = alive[Math.floor(Math.random() * alive.length)];
          const mitigation = 100 / (100 + target.armor * 1.4);
          const dmgTaken = Math.max(1, Math.round(enemyInfo.atk * mitigation));
          c.heroHp[target.heroId] = Math.max(0, (c.heroHp[target.heroId] ?? target.maxHp) - dmgTaken);
          spawnFloat(dmgTaken, { target: 'party' });
        }
      }

      // Check party wipe -> respawn wave 1 of current stage with full HP
      const anyAlive = party.heroes.some((h) => (c.heroHp[h.heroId] ?? 0) > 0);
      if (!anyAlive && party.heroes.length > 0) {
        for (const h of party.heroes) {
          c.heroHp[h.heroId] = h.maxHp;
        }
        const resetEnemy = getEnemyForWave(curr.stageId, 1);
        c.enemyHp = resetEnemy.maxHp;
        c.enemyMaxHp = resetEnemy.maxHp;
        c.stageKey = `${curr.stageId}_1`;
        setEnemyHp(resetEnemy.maxHp);
        setEnemyMaxHp(resetEnemy.maxHp);
        setState((prev) => ({
          ...prev,
          waveIndex: 1,
          battleLog: pushLog(prev.battleLog, '我軍力竭撤退重整，建議強化裝備或抽卡提升戰力！'),
        }));
      } else {
        setEnemyHp(Math.max(0, c.enemyHp));
      }

      setHeroCurrentHp({ ...c.heroHp });
      setHeroSkillProgress(skillProgressSnapshot);
      setWarcryCooldownSec(c.warcryCd);
    }, TICK_MS);

    return () => window.clearInterval(timer);
  }, []);

  // Active player interactions
  function handleClickEnemy() {
    const clickDmg = Math.max(12, Math.round(partySummary.totalDps * 0.42));
    combatRef.current.enemyHp -= clickDmg;
    spawnFloat(clickDmg, { label: '劍氣', isCrit: true, target: 'enemy' });
    if (combatRef.current.enemyHp <= 0) {
      handleEnemyDefeated();
    } else {
      setEnemyHp(combatRef.current.enemyHp);
    }
  }

  function handleTriggerWarcry() {
    if (combatRef.current.warcryCd > 0) return;
    combatRef.current.warcryCd = 14;
    combatRef.current.warcryBuffSec = 6;
    const burst = Math.max(40, Math.round(partySummary.totalDps * 1.8));
    combatRef.current.enemyHp -= burst;
    spawnFloat(burst, { label: '全軍突擊', isSkill: true, isCrit: true, target: 'enemy' });
    setState((prev) => ({
      ...prev,
      battleLog: pushLog(prev.battleLog, '發動號令「全軍突擊」！6 秒內全軍傷害 +60%、攻速 +35%。'),
    }));
    if (combatRef.current.enemyHp <= 0) {
      handleEnemyDefeated();
    } else {
      setEnemyHp(combatRef.current.enemyHp);
    }
  }

  function handleSelectStage(stageId: number) {
    if (stageId > state.highestStageId) return;
    for (const h of partySummary.heroes) {
      combatRef.current.heroHp[h.heroId] = h.maxHp;
    }
    setState((prev) => ({
      ...prev,
      stageId,
      waveIndex: 1,
    }));
  }

  function handleOpenPack(packId: PackId) {
    const result = openBoosterPack(state, packId);
    if (!result.ok) {
      setPackError(result.error ?? '無法開啟卡包');
      return;
    }
    setPackError(null);
    setState(result.nextState);
    setLastPackCards(result.cards);
  }

  function handleRevealCard(index: number) {
    setLastPackCards((prev) =>
      prev.map((c, i) => (i === index ? { ...c, revealed: true } : c))
    );
  }

  function handleRevealAll() {
    setLastPackCards((prev) => prev.map((c) => ({ ...c, revealed: true })));
  }

  function handleToggleParty(heroId: string) {
    setState((prev) => {
      const exists = prev.partyIds.includes(heroId);
      if (exists) {
        if (prev.partyIds.length <= 1) return prev;
        return { ...prev, partyIds: prev.partyIds.filter((id) => id !== heroId) };
      }
      if (prev.partyIds.length >= 3) return prev;
      return { ...prev, partyIds: [...prev.partyIds, heroId] };
    });
  }

  function handleStarUp(heroId: string) {
    const res = upgradeHeroStar(state, heroId);
    if (res.ok) {
      setState({
        ...res.nextState,
        battleLog: pushLog(
          res.nextState.battleLog,
          `${HERO_MAP[heroId]?.name ?? heroId} ${res.message}`
        ),
      });
    }
  }

  function handleEquipItem(heroId: string, slot: EquipSlot, itemId: string | null) {
    setState((prev) => {
      const nextOwned = { ...prev.ownedHeroes };
      // Unequip this item from any other hero first
      if (itemId) {
        for (const [hid, oh] of Object.entries(nextOwned)) {
          const eqCopy = { ...oh.equipment };
          let changed = false;
          (Object.keys(eqCopy) as EquipSlot[]).forEach((s) => {
            if (eqCopy[s] === itemId) {
              delete eqCopy[s];
              changed = true;
            }
          });
          if (changed) {
            nextOwned[hid] = { ...oh, equipment: eqCopy };
          }
        }
      }

      const targetHero = nextOwned[heroId];
      if (!targetHero) return prev;
      const nextEq = { ...targetHero.equipment };
      if (itemId) nextEq[slot] = itemId;
      else delete nextEq[slot];
      nextOwned[heroId] = { ...targetHero, equipment: nextEq };

      return { ...prev, ownedHeroes: nextOwned };
    });
  }

  function handleUseOrb(itemId: string, orbId: CurrencyId) {
    const count = state.currencies[orbId] ?? 0;
    if (count <= 0) {
      setCraftFeedback(`「${CURRENCY_MAP[orbId].name}」數量不足。`);
      return;
    }
    const target = state.inventory.find((it) => it.id === itemId);
    if (!target) return;

    const result = applyCurrencyOrb(target, orbId);
    setCraftFeedback(result.message);
    if (!result.ok) return;

    setState((prev) => ({
      ...prev,
      currencies: {
        ...prev.currencies,
        [orbId]: Math.max(0, (prev.currencies[orbId] ?? 0) - 1),
      },
      inventory: prev.inventory.map((it) => (it.id === itemId ? result.item : it)),
    }));
  }

  function handleSalvageItem(itemId: string) {
    const target = state.inventory.find((it) => it.id === itemId);
    if (!target) return;
    const reward = getSalvageReward(target);
    setState((prev) => ({
      ...prev,
      gold: prev.gold + reward.gold,
      currencies: reward.orb
        ? { ...prev.currencies, [reward.orb]: (prev.currencies[reward.orb] ?? 0) + 1 }
        : prev.currencies,
      inventory: prev.inventory.filter((it) => it.id !== itemId),
    }));
    setCraftFeedback(
      `分解「${target.name}」獲得 ${reward.gold} 銅錢${
        reward.orb ? `與 ${CURRENCY_MAP[reward.orb].name} ×1` : ''
      }。`
    );
  }

  function handleSalvageBulk(rarity: 'normal' | 'magic') {
    const equippedSet = new Set<string>();
    for (const oh of Object.values(state.ownedHeroes)) {
      for (const id of Object.values(oh.equipment)) {
        if (id) equippedSet.add(id);
      }
    }
    const toSalvage = state.inventory.filter(
      (it) => it.rarity === rarity && !equippedSet.has(it.id)
    );
    if (toSalvage.length === 0) {
      setCraftFeedback('沒有可分解的未裝備物品。');
      return;
    }
    let totalGold = 0;
    const nextCurrencies = { ...state.currencies };
    for (const it of toSalvage) {
      const r = getSalvageReward(it);
      totalGold += r.gold;
      if (r.orb) nextCurrencies[r.orb] = (nextCurrencies[r.orb] ?? 0) + 1;
    }
    const salvageIds = new Set(toSalvage.map((it) => it.id));
    setState((prev) => ({
      ...prev,
      gold: prev.gold + totalGold,
      currencies: nextCurrencies,
      inventory: prev.inventory.filter((it) => !salvageIds.has(it.id)),
    }));
    setCraftFeedback(`已批次分解 ${toSalvage.length} 件裝備，獲得 ${totalGold} 銅錢。`);
  }

  function handleTogglePassive(nodeId: string) {
    setState((prev) => {
      if (prev.allocatedPassives.includes(nodeId)) {
        if (!canRefundPassive(prev.allocatedPassives, nodeId)) return prev;
        return {
          ...prev,
          allocatedPassives: prev.allocatedPassives.filter((id) => id !== nodeId),
        };
      }
      if (!canAllocatePassive(prev.allocatedPassives, prev.lordLevel, nodeId)) {
        return prev;
      }
      return {
        ...prev,
        allocatedPassives: [...prev.allocatedPassives, nodeId],
      };
    });
  }

  const availablePassivePts = Math.max(
    0,
    totalPassivePointsForLevel(state.lordLevel) - state.allocatedPassives.length
  );
  const nextLvlExp = expForNextLevel(state.lordLevel);

  return (
    <div className="app-shell">
      {/* Top Header */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-seal" aria-hidden="true">
            漢
          </div>
          <div>
            <h1>三國・流亡記</h1>
            <div className="brand-sub">
              主公 Lv.{state.lordLevel}（經驗 {state.lordExp}/{nextLvlExp}）
            </div>
          </div>
        </div>

        <div className="resource-strip">
          <div className="resource-chip">
            <PixelCoinIcon size={16} />
            <span className="resource-label">銅錢</span>
            <span className="resource-val gold">
              {Math.floor(state.gold).toLocaleString()}
            </span>
          </div>
          <div className="resource-chip">
            <PixelJadeIcon size={16} />
            <span className="resource-label">元寶</span>
            <span className="resource-val jade">{state.jade.toLocaleString()}</span>
          </div>
          <div className="resource-chip">
            <PixelSwordIcon size={16} />
            <span className="resource-label">全軍 DPS</span>
            <span className="resource-val dps">
              {partySummary.totalDps.toLocaleString()}
            </span>
          </div>
          <div className="resource-chip">
            <span className="resource-label">掉寶稀有度</span>
            <span className="resource-val">+{partySummary.teamItemRarityPct}%</span>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="nav-bar" aria-label="主功能導覽">
        <div className="nav-tabs">
          <button
            id="tab-battle"
            className={`nav-tab${activeTab === 'battle' ? ' active' : ''}`}
            onClick={() => setActiveTab('battle')}
          >
            放置征戰
          </button>
          <button
            id="tab-packs"
            className={`nav-tab${activeTab === 'packs' ? ' active' : ''}`}
            onClick={() => setActiveTab('packs')}
          >
            武將卡包
            {state.gold >= 220 && <span className="tab-badge">可抽</span>}
          </button>
          <button
            id="tab-roster"
            className={`nav-tab${activeTab === 'roster' ? ' active' : ''}`}
            onClick={() => setActiveTab('roster')}
          >
            武將與配裝
            <span className="tab-badge">{state.partyIds.length}/3</span>
          </button>
          <button
            id="tab-forge"
            className={`nav-tab${activeTab === 'forge' ? ' active' : ''}`}
            onClick={() => setActiveTab('forge')}
          >
            工坊與倉庫
            <span className="tab-badge">{state.inventory.length}</span>
          </button>
          <button
            id="tab-passives"
            className={`nav-tab${activeTab === 'passives' ? ' active' : ''}`}
            onClick={() => setActiveTab('passives')}
          >
            天賦星盤
            {availablePassivePts > 0 && (
              <span className="tab-badge">+{availablePassivePts}</span>
            )}
          </button>
        </div>

        <div className="nav-actions">
          <button
            className="btn btn-sm"
            onClick={() => {
              saveGameState(state);
              setSaveCodeInput(exportSaveCode(state));
              setSaveModalMsg(null);
              setSaveModalOpen(true);
            }}
          >
            存檔 / 匯出
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <main>
        {activeTab === 'battle' && (
          <BattleStage
            state={state}
            partyStats={partySummary.heroes}
            heroCurrentHp={heroCurrentHp}
            heroSkillProgress={heroSkillProgress}
            enemyHp={enemyHp}
            enemyMaxHp={enemyMaxHp}
            warcryCooldownSec={warcryCooldownSec}
            floatingDamages={floatingDamages}
            onClickEnemy={handleClickEnemy}
            onTriggerWarcry={handleTriggerWarcry}
            onSelectStage={handleSelectStage}
            onToggleAutoAdvance={() =>
              setState((prev) => ({ ...prev, autoAdvance: !prev.autoAdvance }))
            }
          />
        )}

        {activeTab === 'packs' && (
          <BoosterPackView
            state={state}
            lastPackCards={lastPackCards}
            packError={packError}
            onOpenPack={handleOpenPack}
            onRevealCard={handleRevealCard}
            onRevealAll={handleRevealAll}
          />
        )}

        {activeTab === 'roster' && (
          <HeroRosterView
            state={state}
            partyStatsMap={partyStatsMap}
            onToggleParty={handleToggleParty}
            onStarUp={handleStarUp}
            onEquipItem={handleEquipItem}
          />
        )}

        {activeTab === 'forge' && (
          <ForgeInventoryView
            state={state}
            craftFeedback={craftFeedback}
            onUseOrb={handleUseOrb}
            onSalvageItem={handleSalvageItem}
            onSalvageBulk={handleSalvageBulk}
            onToggleAutoSalvage={(rarity) =>
              setState((prev) => ({
                ...prev,
                autoSalvage: {
                  ...prev.autoSalvage,
                  [rarity]: !prev.autoSalvage[rarity],
                },
              }))
            }
          />
        )}

        {activeTab === 'passives' && (
          <PassiveTreeView
            state={state}
            onTogglePassive={handleTogglePassive}
            onResetPassives={() =>
              setState((prev) => ({ ...prev, allocatedPassives: ['origin'] }))
            }
          />
        )}
      </main>

      {/* Offline Progress Modal */}
      {offlineSummary && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h2 className="panel-title" style={{ fontSize: 20, marginBottom: 8 }}>
              離線征戰回報
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 0 }}>
              主公離線期間（共 {Math.floor(offlineSummary.elapsedSec / 60)} 分鐘），大軍持續掃蕩戰場：
            </p>
            <div className="mono" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5, marginBottom: 16 }}>
              <div>• 擊破敵軍：{offlineSummary.killsSimulated.toLocaleString()} 名</div>
              <div style={{ color: 'var(--gold-bright)' }}>
                • 斬獲銅錢：+{offlineSummary.goldEarned.toLocaleString()}
              </div>
              <div>• 獲得主公經驗：+{offlineSummary.expEarned.toLocaleString()}</div>
              <div>• 拾取裝備：{offlineSummary.itemsDropped} 件</div>
            </div>
            <button
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={() => setOfflineSummary(null)}
            >
              收入囊中
            </button>
          </div>
        </div>
      )}

      {/* Save / Export / Import Modal */}
      {saveModalOpen && (
        <div className="modal-backdrop" onClick={() => setSaveModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2 className="panel-title" style={{ fontSize: 19, marginBottom: 8 }}>
              存檔管理（每 10 秒自動存檔）
            </h2>
            <textarea
              value={saveCodeInput}
              onChange={(e) => setSaveCodeInput(e.target.value)}
              rows={4}
              style={{
                width: '100%',
                background: 'var(--bg-inset)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)',
                borderRadius: 6,
                padding: 8,
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
              }}
            />
            {saveModalMsg && (
              <div style={{ marginTop: 8, fontSize: 12.5, color: 'var(--gold-bright)' }}>
                {saveModalMsg}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <button
                className="btn btn-primary"
                onClick={() => {
                  navigator.clipboard?.writeText(saveCodeInput);
                  setSaveModalMsg('已複製存檔代碼到剪貼簿！');
                }}
              >
                複製代碼
              </button>
              <button
                className="btn"
                onClick={() => {
                  const imported = importSaveCode(saveCodeInput);
                  if (!imported) {
                    setSaveModalMsg('存檔代碼格式無效。');
                    return;
                  }
                  saveGameState(imported);
                  setState(imported);
                  setSaveModalMsg('存檔匯入成功！');
                }}
              >
                匯入代碼
              </button>
              <button
                className="btn btn-crimson"
                onClick={() => {
                  const fresh = createInitialGameState();
                  saveGameState(fresh);
                  setState(fresh);
                  setLastPackCards([]);
                  setSaveModalOpen(false);
                }}
              >
                重置進度
              </button>
              <button
                className="btn"
                style={{ marginLeft: 'auto' }}
                onClick={() => setSaveModalOpen(false)}
              >
                關閉
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
