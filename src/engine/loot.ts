import {
  AFFIX_MAP,
  AFFIX_POOL,
  CURRENCIES,
  ITEM_BASES,
  ITEM_BASE_MAP,
  RARE_NAME_PREFIXES,
  RARE_NAME_SUFFIXES,
  UNIQUE_ITEMS,
} from '../data/items.ts';
import type {
  AffixKind,
  CurrencyId,
  EquipSlot,
  ItemBase,
  ItemInstance,
  Rarity,
  RolledAffix,
} from '../types/game.ts';

let idCounter = 0;
export function nextUid(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function rollSingleAffix(
  slot: EquipSlot,
  ilvl: number,
  existing: RolledAffix[],
  forcedKind?: AffixKind
): RolledAffix | null {
  const prefixCount = existing.filter((a) => a.kind === 'prefix').length;
  const suffixCount = existing.filter((a) => a.kind === 'suffix').length;
  const existingIds = new Set(existing.map((a) => a.affixId));

  const candidates = AFFIX_POOL.filter((def) => {
    if (!def.allowedSlots.includes(slot)) return false;
    if (existingIds.has(def.id)) return false;
    if (forcedKind && def.kind !== forcedKind) return false;
    if (def.kind === 'prefix' && prefixCount >= 3) return false;
    if (def.kind === 'suffix' && suffixCount >= 3) return false;
    return true;
  });

  if (candidates.length === 0) return null;
  const chosen = pickRandom(candidates);
  const eligibleTiers = chosen.tiers.filter((t) => t.minIlvl <= ilvl);
  const tierPool = eligibleTiers.length > 0 ? eligibleTiers : [chosen.tiers[0]];

  // Weight slightly toward higher available tiers at higher ilvl
  const weights = tierPool.map((_, idx) => idx + 2);
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * totalWeight;
  let pickedTier = tierPool[0];
  for (let i = 0; i < tierPool.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      pickedTier = tierPool[i];
      break;
    }
  }

  return {
    affixId: chosen.id,
    kind: chosen.kind,
    stat: chosen.stat,
    tier: pickedTier.tier,
    value: randInt(pickedTier.min, pickedTier.max),
    min: pickedTier.min,
    max: pickedTier.max,
  };
}

function buildMagicName(baseName: string, affixes: RolledAffix[]): string {
  const pref = affixes.find((a) => a.kind === 'prefix');
  const suff = affixes.find((a) => a.kind === 'suffix');
  const prefLabel = pref ? AFFIX_MAP[pref.affixId]?.labelPrefix ?? '' : '';
  const suffLabel = suff ? AFFIX_MAP[suff.affixId]?.labelPrefix ?? '' : '';
  return `${prefLabel}${baseName}${suffLabel}`;
}

function buildRareName(): string {
  return `${pickRandom(RARE_NAME_PREFIXES)}${pickRandom(RARE_NAME_SUFFIXES)}`;
}

export function generateUniqueItem(ilvl: number, forcedUniqueId?: string): ItemInstance {
  const pool = forcedUniqueId
    ? UNIQUE_ITEMS.filter((u) => u.id === forcedUniqueId)
    : UNIQUE_ITEMS;
  const tmpl = pickRandom(pool.length > 0 ? pool : UNIQUE_ITEMS);
  const base = ITEM_BASE_MAP[tmpl.baseId] ?? ITEM_BASES[0];

  const affixes: RolledAffix[] = tmpl.fixedAffixes.map((fa, idx) => ({
    affixId: `unique_${tmpl.id}_${idx}`,
    kind: idx % 2 === 0 ? 'prefix' : 'suffix',
    stat: fa.stat,
    tier: 1,
    value: randInt(fa.min, fa.max),
    min: fa.min,
    max: fa.max,
  }));

  return {
    id: nextUid('item'),
    name: tmpl.name,
    baseId: base.id,
    baseName: base.name,
    slot: tmpl.slot,
    rarity: 'unique',
    ilvl: Math.max(ilvl, tmpl.minIlvl),
    implicit: {
      stat: base.implicitStat,
      value: randInt(base.implicitMin, base.implicitMax),
      min: base.implicitMin,
      max: base.implicitMax,
    },
    affixes,
    uniqueId: tmpl.id,
    uniqueEffectText: tmpl.uniqueEffectText,
    uniqueEffectKey: tmpl.uniqueEffectKey,
    flavorText: tmpl.flavorText,
  };
}

export function generateItem(
  ilvl: number,
  itemRarityBonusPct = 0,
  forcedRarity?: Rarity,
  forcedSlot?: EquipSlot
): ItemInstance {
  let rarity: Rarity;
  if (forcedRarity) {
    rarity = forcedRarity;
  } else {
    const mfMult = 1 + itemRarityBonusPct / 100;
    const uniqueChance = Math.min(0.14, 0.025 * mfMult);
    const rareChance = Math.min(0.45, 0.16 * mfMult);
    const magicChance = Math.min(0.45, 0.38 * mfMult);
    const roll = Math.random();
    if (roll < uniqueChance) rarity = 'unique';
    else if (roll < uniqueChance + rareChance) rarity = 'rare';
    else if (roll < uniqueChance + rareChance + magicChance) rarity = 'magic';
    else rarity = 'normal';
  }

  if (rarity === 'unique') {
    return generateUniqueItem(ilvl);
  }

  let basePool = ITEM_BASES.filter((b) => b.minIlvl <= ilvl + 4);
  if (forcedSlot) {
    basePool = basePool.filter((b) => b.slot === forcedSlot);
  }
  const base: ItemBase = pickRandom(basePool.length > 0 ? basePool : ITEM_BASES);

  const affixes: RolledAffix[] = [];
  if (rarity === 'magic') {
    const count = Math.random() < 0.55 ? 2 : 1;
    const first = rollSingleAffix(base.slot, ilvl, affixes);
    if (first) affixes.push(first);
    if (count === 2 && first) {
      const otherKind: AffixKind = first.kind === 'prefix' ? 'suffix' : 'prefix';
      const second = rollSingleAffix(base.slot, ilvl, affixes, otherKind);
      if (second) affixes.push(second);
    }
  } else if (rarity === 'rare') {
    const count = randInt(3, 5);
    for (let i = 0; i < count; i++) {
      const next = rollSingleAffix(base.slot, ilvl, affixes);
      if (next) affixes.push(next);
    }
  }

  const name =
    rarity === 'normal'
      ? base.name
      : rarity === 'magic'
        ? buildMagicName(base.name, affixes)
        : buildRareName();

  return {
    id: nextUid('item'),
    name,
    baseId: base.id,
    baseName: base.name,
    slot: base.slot,
    rarity,
    ilvl,
    implicit: {
      stat: base.implicitStat,
      value: randInt(base.implicitMin, base.implicitMax),
      min: base.implicitMin,
      max: base.implicitMax,
    },
    affixes,
  };
}

export function rollCurrencyDrop(isBoss: boolean, hasImperialSeal = false): CurrencyId {
  const weighted = CURRENCIES.map((c) => {
    let w = c.dropWeight;
    if (isBoss && (c.id === 'chaos' || c.id === 'exalted' || c.id === 'divine' || c.id === 'regal')) {
      w *= 2.4;
    }
    if (hasImperialSeal && (c.id === 'exalted' || c.id === 'divine' || c.id === 'chaos')) {
      w *= 1.5;
    }
    return { id: c.id, w };
  });

  const total = weighted.reduce((acc, item) => acc + item.w, 0);
  let r = Math.random() * total;
  for (const entry of weighted) {
    r -= entry.w;
    if (r <= 0) return entry.id;
  }
  return 'transmutation';
}

export interface CraftResult {
  ok: boolean;
  message: string;
  item: ItemInstance;
}

export function applyCurrencyOrb(item: ItemInstance, orb: CurrencyId): CraftResult {
  const clone: ItemInstance = {
    ...item,
    implicit: { ...item.implicit },
    affixes: item.affixes.map((a) => ({ ...a })),
  };

  if (orb === 'divine') {
    clone.implicit.value = randInt(clone.implicit.min, clone.implicit.max);
    clone.affixes = clone.affixes.map((a) => ({
      ...a,
      value: randInt(a.min, a.max),
    }));
    return {
      ok: true,
      message: `神聖石生效！已重新隨機「${clone.name}」所有詞綴數值。`,
      item: clone,
    };
  }

  if (clone.rarity === 'unique') {
    return {
      ok: false,
      message: '傳奇裝備僅能使用「神聖石」重新隨機數值。',
      item,
    };
  }

  switch (orb) {
    case 'transmutation': {
      if (clone.rarity !== 'normal') {
        return { ok: false, message: '蛻變石只能用於「普通」裝備。', item };
      }
      clone.rarity = 'magic';
      clone.affixes = [];
      const first = rollSingleAffix(clone.slot, clone.ilvl, clone.affixes);
      if (first) clone.affixes.push(first);
      if (Math.random() < 0.5 && first) {
        const second = rollSingleAffix(
          clone.slot,
          clone.ilvl,
          clone.affixes,
          first.kind === 'prefix' ? 'suffix' : 'prefix'
        );
        if (second) clone.affixes.push(second);
      }
      clone.name = buildMagicName(clone.baseName, clone.affixes);
      return { ok: true, message: `蛻變成功！化為魔法裝備「${clone.name}」。`, item: clone };
    }

    case 'augmentation': {
      if (clone.rarity !== 'magic') {
        return { ok: false, message: '增幅石只能用於「魔法」裝備。', item };
      }
      if (clone.affixes.length >= 2) {
        return { ok: false, message: '此魔法裝備已擁有前綴與後綴（上限 2 條）。', item };
      }
      const existingKind = clone.affixes[0]?.kind;
      const targetKind: AffixKind | undefined =
        existingKind === 'prefix' ? 'suffix' : existingKind === 'suffix' ? 'prefix' : undefined;
      const added = rollSingleAffix(clone.slot, clone.ilvl, clone.affixes, targetKind);
      if (!added) {
        return { ok: false, message: '沒有可用的詞綴可增幅。', item };
      }
      clone.affixes.push(added);
      clone.name = buildMagicName(clone.baseName, clone.affixes);
      return { ok: true, message: `增幅成功！新增 T${added.tier} 詞綴。`, item: clone };
    }

    case 'alteration': {
      if (clone.rarity !== 'magic') {
        return { ok: false, message: '改造石只能用於「魔法」裝備。', item };
      }
      clone.affixes = [];
      const first = rollSingleAffix(clone.slot, clone.ilvl, clone.affixes);
      if (first) clone.affixes.push(first);
      if (Math.random() < 0.55 && first) {
        const second = rollSingleAffix(
          clone.slot,
          clone.ilvl,
          clone.affixes,
          first.kind === 'prefix' ? 'suffix' : 'prefix'
        );
        if (second) clone.affixes.push(second);
      }
      clone.name = buildMagicName(clone.baseName, clone.affixes);
      return { ok: true, message: `改造完成！「${clone.name}」已重骰魔法詞綴。`, item: clone };
    }

    case 'regal': {
      if (clone.rarity !== 'magic') {
        return { ok: false, message: '富豪石只能將「魔法」裝備升級為稀有。', item };
      }
      clone.rarity = 'rare';
      const added = rollSingleAffix(clone.slot, clone.ilvl, clone.affixes);
      if (added) clone.affixes.push(added);
      clone.name = buildRareName();
      return {
        ok: true,
        message: `富豪昇華！晉升稀有裝備「${clone.name}」並新增 1 條詞綴。`,
        item: clone,
      };
    }

    case 'alchemy': {
      if (clone.rarity !== 'normal') {
        return { ok: false, message: '點金石只能用於「普通」裝備。', item };
      }
      clone.rarity = 'rare';
      clone.affixes = [];
      const count = randInt(3, 5);
      for (let i = 0; i < count; i++) {
        const next = rollSingleAffix(clone.slot, clone.ilvl, clone.affixes);
        if (next) clone.affixes.push(next);
      }
      clone.name = buildRareName();
      return {
        ok: true,
        message: `點金成功！鍛造出稀有裝備「${clone.name}」（${clone.affixes.length} 條詞綴）。`,
        item: clone,
      };
    }

    case 'chaos': {
      if (clone.rarity !== 'rare') {
        return { ok: false, message: '混沌石只能用於「稀有」裝備。', item };
      }
      clone.affixes = [];
      const count = randInt(3, 6);
      for (let i = 0; i < count; i++) {
        const next = rollSingleAffix(clone.slot, clone.ilvl, clone.affixes);
        if (next) clone.affixes.push(next);
      }
      clone.name = buildRareName();
      return {
        ok: true,
        message: `混沌重鑄！「${clone.name}」重骰獲得 ${clone.affixes.length} 條詞綴。`,
        item: clone,
      };
    }

    case 'exalted': {
      if (clone.rarity !== 'rare') {
        return { ok: false, message: '崇高石只能用於「稀有」裝備。', item };
      }
      if (clone.affixes.length >= 6) {
        return { ok: false, message: '此稀有裝備已達 6 條詞綴上限（3 前綴 3 後綴）。', item };
      }
      const added = rollSingleAffix(clone.slot, clone.ilvl, clone.affixes);
      if (!added) {
        return { ok: false, message: '此裝備已無可新增的詞綴槽位。', item };
      }
      clone.affixes.push(added);
      return {
        ok: true,
        message: `崇高鑄入！為「${clone.name}」新增 T${added.tier} 詞綴！`,
        item: clone,
      };
    }

    case 'scouring': {
      if (clone.rarity === 'normal') {
        return { ok: false, message: '此裝備已經是普通裝備。', item };
      }
      clone.rarity = 'normal';
      clone.affixes = [];
      clone.name = clone.baseName;
      return { ok: true, message: `重鑄完成，已回復為普通基底「${clone.baseName}」。`, item: clone };
    }
  }
}

export function getSalvageReward(item: ItemInstance): {
  gold: number;
  orb?: CurrencyId;
} {
  const baseGold = Math.round(12 + item.ilvl * 4);
  if (item.rarity === 'normal') return { gold: baseGold };
  if (item.rarity === 'magic') {
    return {
      gold: baseGold * 2,
      orb: Math.random() < 0.35 ? 'transmutation' : undefined,
    };
  }
  if (item.rarity === 'rare') {
    return {
      gold: baseGold * 4,
      orb: Math.random() < 0.45 ? 'alteration' : 'alchemy',
    };
  }
  return {
    gold: baseGold * 10,
    orb: 'chaos',
  };
}
