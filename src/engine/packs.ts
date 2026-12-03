import {
  BOOSTER_PACKS,
  HERO_TEMPLATES,
  shardsNeededForNextStar,
} from '../data/heroes.ts';
import type {
  GameState,
  OwnedHero,
  PackId,
  PackResultCard,
  Rarity,
} from '../types/game.ts';
import { pickRandom } from './loot.ts';

const RARITY_ORDER: Rarity[] = ['normal', 'magic', 'rare', 'unique'];

function rollRarity(rates: Record<Rarity, number>, minRarity?: Rarity): Rarity {
  const minIdx = minRarity ? RARITY_ORDER.indexOf(minRarity) : 0;
  const filtered = RARITY_ORDER.filter((_, idx) => idx >= minIdx);
  const total = filtered.reduce((acc, r) => acc + rates[r], 0);
  let roll = Math.random() * total;
  for (const r of filtered) {
    roll -= rates[r];
    if (roll <= 0) return r;
  }
  return filtered[filtered.length - 1];
}

export function openBoosterPack(
  state: GameState,
  packId: PackId
): {
  ok: boolean;
  error?: string;
  nextState: GameState;
  cards: PackResultCard[];
} {
  const pack = BOOSTER_PACKS.find((p) => p.id === packId);
  if (!pack) {
    return { ok: false, error: '找不到此卡包。', nextState: state, cards: [] };
  }

  if (pack.costGold && state.gold < pack.costGold) {
    return { ok: false, error: '銅錢不足，無法購買此卡包。', nextState: state, cards: [] };
  }
  if (pack.costJade && state.jade < pack.costJade) {
    return { ok: false, error: '元寶不足，無法購買此卡包。', nextState: state, cards: [] };
  }

  const nextOwned: Record<string, OwnedHero> = { ...state.ownedHeroes };
  const cards: PackResultCard[] = [];

  for (let i = 0; i < pack.cardCount; i++) {
    const isLastCard = i === pack.cardCount - 1;
    const minRarity = isLastCard ? pack.guaranteedMinRarity : undefined;
    const rarity = rollRarity(pack.rates, minRarity);
    const pool = HERO_TEMPLATES.filter((h) => h.rarity === rarity);
    const hero = pickRandom(pool.length > 0 ? pool : HERO_TEMPLATES);

    const existing = nextOwned[hero.id];
    if (!existing) {
      nextOwned[hero.id] = {
        heroId: hero.id,
        stars: 1,
        shards: 0,
        equipment: {},
      };
      cards.push({
        heroId: hero.id,
        rarity: hero.rarity,
        isNew: true,
        shardsGained: 0,
        revealed: false,
      });
    } else {
      const shardsGained =
        hero.rarity === 'unique' ? 3 : hero.rarity === 'rare' ? 2 : 1;
      nextOwned[hero.id] = {
        ...existing,
        shards: existing.shards + shardsGained,
      };
      cards.push({
        heroId: hero.id,
        rarity: hero.rarity,
        isNew: false,
        shardsGained,
        revealed: false,
      });
    }
  }

  // Auto-fill party if fewer than 3 heroes deployed
  const nextParty = [...state.partyIds];
  for (const card of cards) {
    if (nextParty.length < 3 && !nextParty.includes(card.heroId)) {
      nextParty.push(card.heroId);
    }
  }

  const nextState: GameState = {
    ...state,
    gold: state.gold - (pack.costGold ?? 0),
    jade: state.jade - (pack.costJade ?? 0),
    packsOpened: state.packsOpened + 1,
    ownedHeroes: nextOwned,
    partyIds: nextParty,
  };

  return { ok: true, nextState, cards };
}

export function upgradeHeroStar(
  state: GameState,
  heroId: string
): { ok: boolean; message: string; nextState: GameState } {
  const owned = state.ownedHeroes[heroId];
  if (!owned) {
    return { ok: false, message: '尚未擁有此武將。', nextState: state };
  }
  if (owned.stars >= 5) {
    return { ok: false, message: '此武將已達最高五星。', nextState: state };
  }
  const needed = shardsNeededForNextStar(owned.stars);
  if (owned.shards < needed) {
    return {
      ok: false,
      message: `武將碎片不足（需要 ${needed}，目前 ${owned.shards}）。`,
      nextState: state,
    };
  }

  const nextOwned: OwnedHero = {
    ...owned,
    stars: owned.stars + 1,
    shards: owned.shards - needed,
  };

  return {
    ok: true,
    message: `升星成功！已突破至 ★${nextOwned.stars}。`,
    nextState: {
      ...state,
      ownedHeroes: {
        ...state.ownedHeroes,
        [heroId]: nextOwned,
      },
    },
  };
}
