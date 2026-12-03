export type Faction = 'shu' | 'wei' | 'wu' | 'qun';

export type Rarity = 'normal' | 'magic' | 'rare' | 'unique';

export type HeroRole = 'vanguard' | 'assassin' | 'strategist' | 'support';

export type EquipSlot = 'weapon' | 'armor' | 'accessory' | 'tome';

export type AffixKind = 'prefix' | 'suffix';

export type StatKey =
  | 'flatAtk'
  | 'pctAtk'
  | 'flatSpell'
  | 'pctSpell'
  | 'flatHp'
  | 'pctHp'
  | 'attackSpeedPct'
  | 'critChancePct'
  | 'critMultiPct'
  | 'armor'
  | 'lifeLeechPct'
  | 'goldFindPct'
  | 'itemRarityPct'
  | 'skillCooldownPct';

export type CurrencyId =
  | 'transmutation'
  | 'augmentation'
  | 'alteration'
  | 'regal'
  | 'alchemy'
  | 'chaos'
  | 'exalted'
  | 'scouring'
  | 'divine';

export type PackId = 'standard' | 'elite' | 'legendary';

export type TabId = 'battle' | 'packs' | 'roster' | 'forge' | 'passives';

export interface HeroSkill {
  name: string;
  description: string;
  cooldownSec: number;
  damageMultiplier: number;
  scaleWith: 'atk' | 'spell';
  hits?: number;
  healTeamPct?: number;
  buffCritPct?: number;
}

export interface HeroTemplate {
  id: string;
  name: string;
  title: string;
  faction: Faction;
  rarity: Rarity;
  role: HeroRole;
  monogram: string;
  baseHp: number;
  baseAtk: number;
  baseSpell: number;
  baseAtkSpeed: number; // attacks per second
  baseCritChance: number; // percent, e.g. 12
  baseCritMulti: number; // percent, e.g. 150
  baseArmor: number;
  skill: HeroSkill;
  lore: string;
}

export interface OwnedHero {
  heroId: string;
  stars: number; // 1 to 5
  shards: number;
  equipment: Partial<Record<EquipSlot, string>>; // EquipSlot -> ItemInstance.id
}

export interface AffixDefinition {
  id: string;
  kind: AffixKind;
  stat: StatKey;
  labelPrefix: string; // e.g. "暴虐的" or "之疾風"
  format: (value: number) => string;
  allowedSlots: EquipSlot[];
  tiers: {
    tier: number; // 5 (lowest) down to 1 (highest)
    minIlvl: number;
    min: number;
    max: number;
  }[];
}

export interface RolledAffix {
  affixId: string;
  kind: AffixKind;
  stat: StatKey;
  tier: number;
  value: number;
  min: number;
  max: number;
}

export interface ItemBase {
  id: string;
  name: string;
  slot: EquipSlot;
  minIlvl: number;
  implicitStat: StatKey;
  implicitMin: number;
  implicitMax: number;
}

export interface UniqueItemTemplate {
  id: string;
  name: string;
  baseId: string;
  slot: EquipSlot;
  minIlvl: number;
  flavorText: string;
  uniqueEffectText: string;
  uniqueEffectKey:
    | 'lu_bu_double_crit'
    | 'zhuge_skill_echo'
    | 'guan_yu_execute'
    | 'zhou_yu_burn'
    | 'cao_cao_aura'
    | 'imperial_seal_loot'
    | 'sun_tzu_cdr'
    | 'hua_tuo_sustain';
  fixedAffixes: {
    stat: StatKey;
    min: number;
    max: number;
  }[];
}

export interface ItemInstance {
  id: string;
  name: string;
  baseId: string;
  baseName: string;
  slot: EquipSlot;
  rarity: Rarity;
  ilvl: number;
  implicit: {
    stat: StatKey;
    value: number;
    min: number;
    max: number;
  };
  affixes: RolledAffix[];
  uniqueId?: string;
  uniqueEffectText?: string;
  uniqueEffectKey?: UniqueItemTemplate['uniqueEffectKey'];
  flavorText?: string;
  locked?: boolean;
}

export interface CurrencyDefinition {
  id: CurrencyId;
  name: string;
  shortName: string;
  description: string;
  dropWeight: number;
  color: string;
}

export interface StageDefinition {
  id: number;
  chapter: string;
  name: string;
  isAtlas: boolean;
  atlasTier?: number;
  recommendedIlvl: number;
  wavesBeforeBoss: number;
  enemyNames: string[];
  bossName: string;
  bossTitle: string;
  baseEnemyHp: number;
  baseEnemyAtk: number;
  goldReward: number;
  expReward: number;
  itemDropChance: number;
  currencyDropChance: number;
}

export type PassiveBranch = 'origin' | 'might' | 'agility' | 'strategy';

export interface PassiveNode {
  id: string;
  name: string;
  branch: PassiveBranch;
  isKeystone?: boolean;
  isNotable?: boolean;
  x: number; // SVG coordinate 0..800
  y: number; // SVG coordinate 0..560
  connections: string[];
  description: string;
  stats: Partial<Record<StatKey, number>>;
  keystoneKey?: 'resolute_technique' | 'blood_magic' | 'phantom_strike' | 'divine_mandate';
}

export interface ComputedHeroStats {
  heroId: string;
  maxHp: number;
  atk: number;
  spell: number;
  atkSpeed: number;
  critChance: number;
  critMulti: number;
  armor: number;
  lifeLeechPct: number;
  skillCooldownSec: number;
  estimatedDps: number;
  uniqueEffects: Set<UniqueItemTemplate['uniqueEffectKey']>;
}

export interface PackResultCard {
  heroId: string;
  rarity: Rarity;
  isNew: boolean;
  shardsGained: number;
  revealed: boolean;
}

export interface FloatingDamage {
  id: number;
  value: number;
  isCrit: boolean;
  isSkill: boolean;
  isHeal?: boolean;
  label?: string;
  target: 'enemy' | 'party';
  xOffset: number;
}

export interface AutoSalvageSettings {
  normal: boolean;
  magic: boolean;
}

export interface GameState {
  version: number;
  lastSavedAt: number;
  gold: number;
  jade: number; // 元寶
  lordLevel: number;
  lordExp: number;
  stageId: number;
  highestStageId: number;
  waveIndex: number; // 1..wavesBeforeBoss+1 (last wave is Boss)
  autoAdvance: boolean;
  killsTotal: number;
  bossKillsTotal: number;
  packsOpened: number;
  ownedHeroes: Record<string, OwnedHero>;
  partyIds: string[]; // up to 3 heroIds
  inventory: ItemInstance[];
  currencies: Record<CurrencyId, number>;
  allocatedPassives: string[];
  autoSalvage: AutoSalvageSettings;
  battleLog: string[];
}

export interface OfflineRewardSummary {
  elapsedSec: number;
  goldEarned: number;
  expEarned: number;
  killsSimulated: number;
  itemsDropped: number;
  currenciesDropped: Partial<Record<CurrencyId, number>>;
}
