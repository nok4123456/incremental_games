import type { CurrencyId, GameState } from '../types/game.ts';
import { generateItem } from './loot.ts';

export const SAVE_STORAGE_KEY = 'tk_path_of_warlords_save_v1';

export function createInitialGameState(): GameState {
  const starterWeapon = generateItem(4, 0, 'magic', 'weapon');
  const starterArmor = generateItem(4, 0, 'normal', 'armor');

  const currencies: Record<CurrencyId, number> = {
    transmutation: 5,
    augmentation: 3,
    alteration: 4,
    regal: 1,
    alchemy: 2,
    chaos: 2,
    exalted: 1,
    scouring: 2,
    divine: 1,
  };

  return {
    version: 1,
    lastSavedAt: Date.now(),
    gold: 300, // Enough to immediately open a booster pack!
    jade: 80,  // Enough to try a legendary pack or save up!
    lordLevel: 1,
    lordExp: 0,
    stageId: 1,
    highestStageId: 1,
    waveIndex: 1,
    autoAdvance: true,
    killsTotal: 0,
    bossKillsTotal: 0,
    packsOpened: 0,
    ownedHeroes: {
      guan_ping: {
        heroId: 'guan_ping',
        stars: 1,
        shards: 0,
        equipment: {
          weapon: starterWeapon.id,
        },
      },
      huang_zhong: {
        heroId: 'huang_zhong',
        stars: 1,
        shards: 0,
        equipment: {},
      },
    },
    partyIds: ['guan_ping', 'huang_zhong'],
    inventory: [starterWeapon, starterArmor],
    currencies,
    allocatedPassives: ['origin'],
    autoSalvage: {
      normal: false,
      magic: false,
    },
    battleLog: [
      '主公揭竿而起，率領關平、黃忠踏上三國流亡征途！',
      '提示：前往「武將卡包」抽取名將湊齊三人陣容，或在「工坊洗煉」使用流亡通貨鍛造神兵。',
    ],
  };
}

export function saveGameState(state: GameState): void {
  try {
    const payload: GameState = { ...state, lastSavedAt: Date.now() };
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function loadGameState(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || typeof parsed.gold !== 'number' || !parsed.ownedHeroes) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function exportSaveCode(state: GameState): string {
  const json = JSON.stringify({ ...state, lastSavedAt: Date.now() });
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function importSaveCode(code: string): GameState | null {
  try {
    const binary = atob(code.trim());
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as GameState;
    if (!parsed || typeof parsed.gold !== 'number' || !parsed.ownedHeroes) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
