import type { CurrencyId, EquipSlot, Faction, HeroRole, Rarity } from '../types/game.ts';

const FACTION_PALETTE: Record<
  Faction,
  { primary: string; secondary: string; trim: string }
> = {
  shu: { primary: '#3d8b5f', secondary: '#24573b', trim: '#e5c278' },
  wei: { primary: '#4472ad', secondary: '#25436b', trim: '#c7d6eb' },
  wu: { primary: '#b54434', secondary: '#70241a', trim: '#f0c26b' },
  qun: { primary: '#b88a32', secondary: '#6e4e18', trim: '#f3d999' },
};

const RARITY_COLOR: Record<Rarity, string> = {
  normal: '#d6d1c7',
  magic: '#7da1e8',
  rare: '#e8c468',
  unique: '#e87f42',
};

interface PixelHeroSpriteProps {
  heroId: string;
  faction: Faction;
  role: HeroRole;
  size?: number;
  className?: string;
}

export function PixelHeroSprite({
  heroId,
  faction,
  role,
  size = 48,
  className,
}: PixelHeroSpriteProps) {
  const pal = FACTION_PALETTE[faction];
  const isLuBu = heroId === 'lu_bu';
  const isGuanYu = heroId === 'guan_yu';
  const isZhuge = heroId === 'zhuge_liang';
  const isDiaoChan = heroId === 'diao_chan';
  const isBow = heroId === 'huang_zhong';
  const isBearded = isGuanYu || heroId === 'zhang_fei' || heroId === 'huang_zhong';

  const bodyMain = isLuBu
    ? '#9e2620'
    : isZhuge
      ? '#d8d2c5'
      : isDiaoChan
        ? '#c9566e'
        : pal.primary;
  const bodyDark = isLuBu
    ? '#571210'
    : isZhuge
      ? '#7c7870'
      : isDiaoChan
        ? '#7a2a3d'
        : pal.secondary;
  const trim = isLuBu ? '#f2c75c' : pal.trim;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {/* Ground shadow */}
      <rect x="4" y="14" width="8" height="2" fill="#000000" fillOpacity="0.45" />

      {/* Lu Bu twin pheasant-tail feathers */}
      {isLuBu && (
        <>
          <rect x="3" y="0" width="1" height="1" fill="#e85838" />
          <rect x="4" y="1" width="1" height="2" fill="#f2c75c" />
          <rect x="12" y="0" width="1" height="1" fill="#e85838" />
          <rect x="11" y="1" width="1" height="2" fill="#f2c75c" />
        </>
      )}

      {/* Helmet / Crown */}
      {isZhuge ? (
        <>
          <rect x="6" y="1" width="4" height="2" fill="#2b2723" />
          <rect x="7" y="1" width="2" height="1" fill="#e5c278" />
        </>
      ) : isDiaoChan ? (
        <>
          <rect x="5" y="2" width="6" height="2" fill="#231c1a" />
          <rect x="4" y="2" width="1" height="1" fill="#f2c75c" />
          <rect x="11" y="2" width="1" height="1" fill="#f2c75c" />
        </>
      ) : (
        <>
          <rect x="7" y="1" width="2" height="1" fill="#d94a38" />
          <rect x="5" y="2" width="6" height="2" fill={bodyDark} />
          <rect x="6" y="2" width="4" height="1" fill={trim} />
        </>
      )}

      {/* Head / Face */}
      <rect x="5" y="4" width="6" height="3" fill={isGuanYu ? '#d9886c' : '#f0c9a2'} />
      {/* Eyes */}
      <rect x="6" y="5" width="1" height="1" fill="#1a1410" />
      <rect x="9" y="5" width="1" height="1" fill="#1a1410" />
      {/* Beard */}
      {isBearded && (
        <>
          <rect x="6" y="7" width="4" height="2" fill={heroId === 'huang_zhong' ? '#d9d4c7' : '#1e1916'} />
          {isGuanYu && <rect x="7" y="9" width="2" height="1" fill="#1e1916" />}
        </>
      )}

      {/* Torso / Armor */}
      <rect x="4" y="7" width="8" height="5" fill={bodyMain} />
      <rect x="4" y="7" width="1" height="4" fill={bodyDark} />
      <rect x="11" y="7" width="1" height="4" fill={bodyDark} />
      {/* Chestplate / Sash */}
      <rect x="6" y="8" width="4" height="2" fill={trim} />
      <rect x="5" y="10" width="6" height="1" fill={bodyDark} />

      {/* Legs / Boots */}
      <rect x="5" y="12" width="2" height="3" fill="#2b241d" />
      <rect x="9" y="12" width="2" height="3" fill="#2b241d" />
      <rect x="5" y="14" width="2" height="1" fill="#14100d" />
      <rect x="9" y="14" width="2" height="1" fill="#14100d" />

      {/* Weapon on right hand */}
      {role === 'strategist' || role === 'support' ? (
        isZhuge ? (
          <>
            {/* Feather fan */}
            <rect x="12" y="6" width="3" height="3" fill="#f5f0e6" />
            <rect x="13" y="5" width="2" height="1" fill="#ffffff" />
            <rect x="12" y="9" width="1" height="2" fill="#8c6239" />
          </>
        ) : (
          <>
            {/* Jade / Arcane Staff */}
            <rect x="13" y="4" width="1" height="9" fill="#8c6239" />
            <rect x="12" y="3" width="3" height="2" fill="#79d4a2" />
          </>
        )
      ) : isBow ? (
        <>
          {/* Longbow */}
          <rect x="13" y="4" width="1" height="8" fill="#a67238" />
          <rect x="14" y="5" width="1" height="6" fill="#d9b06c" />
          <rect x="12" y="7" width="3" height="1" fill="#e8e2d5" />
        </>
      ) : (
        <>
          {/* Halberd / Crescent Blade / Spear */}
          <rect x="13" y="2" width="1" height="12" fill="#7d5832" />
          <rect x="13" y="1" width="1" height="3" fill="#dfe6ed" />
          <rect x="14" y="2" width="2" height="3" fill={isLuBu ? '#f2c75c' : '#b8c4d0'} />
          {isLuBu && <rect x="12" y="2" width="1" height="2" fill="#f2c75c" />}
        </>
      )}
    </svg>
  );
}

interface PixelEnemySpriteProps {
  isBoss: boolean;
  isAtlas: boolean;
  stageId: number;
  size?: number;
  className?: string;
}

export function PixelEnemySprite({
  isBoss,
  isAtlas,
  stageId,
  size = 76,
  className,
}: PixelEnemySpriteProps) {
  const isYellowTurban = stageId === 1;
  const armorMain = isAtlas
    ? '#52212b'
    : isBoss
      ? '#8a241c'
      : isYellowTurban
        ? '#8c6e23'
        : '#4f4942';
  const armorTrim = isAtlas ? '#e87f42' : isBoss ? '#ebd08c' : '#9c9284';
  const eyeColor = isAtlas || isBoss ? '#ff5938' : '#1a1410';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {/* Shadow */}
      <rect x="4" y="16" width="10" height="2" fill="#000000" fillOpacity="0.55" />

      {/* Boss Crown / Horns */}
      {isBoss ? (
        <>
          <rect x="4" y="1" width="2" height="2" fill={armorTrim} />
          <rect x="12" y="1" width="2" height="2" fill={armorTrim} />
          <rect x="6" y="2" width="6" height="2" fill={armorMain} />
          <rect x="8" y="1" width="2" height="2" fill="#e85838" />
        </>
      ) : isYellowTurban ? (
        <>
          <rect x="6" y="3" width="6" height="2" fill="#e5ba45" />
          <rect x="12" y="4" width="2" height="1" fill="#e5ba45" />
        </>
      ) : (
        <rect x="6" y="3" width="6" height="2" fill="#3a3530" />
      )}

      {/* Head */}
      <rect x="6" y="5" width="6" height="3" fill={isAtlas ? '#705860' : '#d6b08c'} />
      <rect x="7" y="6" width="1" height="1" fill={eyeColor} />
      <rect x="10" y="6" width="1" height="1" fill={eyeColor} />

      {/* Heavy Shoulders & Torso */}
      <rect x="4" y="8" width="10" height="5" fill={armorMain} />
      <rect x="3" y="8" width="2" height="3" fill={armorTrim} />
      <rect x="13" y="8" width="2" height="3" fill={armorTrim} />
      <rect x="7" y="9" width="4" height="2" fill={armorTrim} />

      {/* Legs */}
      <rect x="5" y="13" width="3" height="3" fill="#211c18" />
      <rect x="10" y="13" width="3" height="3" fill="#211c18" />

      {/* Left-facing heavy weapon */}
      <rect x="1" y="3" width="1" height="12" fill="#6b4a2b" />
      <rect x="0" y="2" width="3" height="4" fill={isBoss ? '#e8c468' : '#aeb8c4'} />
      <rect x="0" y="3" width="1" height="3" fill="#ffffff" fillOpacity="0.65" />
    </svg>
  );
}

interface PixelOrbSpriteProps {
  orbId: CurrencyId;
  size?: number;
}

export function PixelOrbSprite({ orbId, size = 28 }: PixelOrbSpriteProps) {
  const palette: Record<
    CurrencyId,
    { outer: string; mid: string; hi: string; accent: string }
  > = {
    transmutation: { outer: '#2c4a82', mid: '#5a88d6', hi: '#a9c8ff', accent: '#ffffff' },
    augmentation: { outer: '#2a5a6e', mid: '#5ca3bd', hi: '#b5e6f5', accent: '#e8c468' },
    alteration: { outer: '#32447a', mid: '#6f8fe8', hi: '#c5d7ff', accent: '#3d2c5e' },
    regal: { outer: '#6e4e18', mid: '#c4933b', hi: '#f7dc8d', accent: '#7da1e8' },
    alchemy: { outer: '#785616', mid: '#d9a738', hi: '#fff0a6', accent: '#e07a3f' },
    chaos: { outer: '#593d1c', mid: '#b8833e', hi: '#ebd08c', accent: '#2b1c10' },
    exalted: { outer: '#855814', mid: '#e8b648', hi: '#fff5bf', accent: '#d94a38' },
    scouring: { outer: '#4a453f', mid: '#9c9488', hi: '#e6dfd3', accent: '#26221e' },
    divine: { outer: '#853c18', mid: '#e07a3f', hi: '#ffd4a3', accent: '#fff6d6' },
  };
  const p = palette[orbId];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {/* Octagonal pixel orb */}
      <rect x="4" y="1" width="4" height="10" fill={p.outer} />
      <rect x="2" y="2" width="8" height="8" fill={p.outer} />
      <rect x="1" y="4" width="10" height="4" fill={p.outer} />

      <rect x="4" y="2" width="4" height="8" fill={p.mid} />
      <rect x="2" y="4" width="8" height="4" fill={p.mid} />
      <rect x="3" y="3" width="6" height="6" fill={p.mid} />

      {/* Highlight */}
      <rect x="3" y="3" width="2" height="2" fill={p.hi} />
      <rect x="5" y="2" width="2" height="1" fill={p.hi} />

      {/* Emblem detail */}
      {orbId === 'chaos' || orbId === 'exalted' || orbId === 'divine' ? (
        <>
          <rect x="4" y="5" width="1" height="1" fill={p.accent} />
          <rect x="7" y="5" width="1" height="1" fill={p.accent} />
          <rect x="5" y="7" width="2" height="1" fill={p.accent} />
        </>
      ) : (
        <rect x="5" y="5" width="2" height="2" fill={p.accent} />
      )}
    </svg>
  );
}

interface PixelEquipSpriteProps {
  slot: EquipSlot;
  rarity: Rarity;
  size?: number;
}

export function PixelEquipSprite({
  slot,
  rarity,
  size = 24,
}: PixelEquipSpriteProps) {
  const c = RARITY_COLOR[rarity];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {slot === 'weapon' && (
        <>
          <rect x="2" y="9" width="2" height="2" fill="#8c6239" />
          <rect x="4" y="7" width="2" height="2" fill="#8c6239" />
          <rect x="5" y="5" width="2" height="2" fill={c} />
          <rect x="7" y="3" width="2" height="2" fill={c} />
          <rect x="8" y="1" width="3" height="3" fill={c} />
          <rect x="9" y="2" width="1" height="1" fill="#ffffff" />
        </>
      )}
      {slot === 'armor' && (
        <>
          <rect x="2" y="2" width="3" height="3" fill={c} />
          <rect x="7" y="2" width="3" height="3" fill={c} />
          <rect x="3" y="3" width="6" height="7" fill={c} />
          <rect x="5" y="3" width="2" height="2" fill="#171410" />
          <rect x="4" y="6" width="4" height="1" fill="#fff2cc" fillOpacity="0.55" />
        </>
      )}
      {slot === 'accessory' && (
        <>
          <rect x="4" y="2" width="4" height="2" fill={c} />
          <rect x="2" y="4" width="2" height="4" fill={c} />
          <rect x="8" y="4" width="2" height="4" fill={c} />
          <rect x="4" y="8" width="4" height="2" fill={c} />
          <rect x="5" y="5" width="2" height="2" fill="#ffffff" fillOpacity="0.6" />
        </>
      )}
      {slot === 'tome' && (
        <>
          <rect x="2" y="2" width="8" height="9" fill={c} />
          <rect x="3" y="3" width="6" height="7" fill="#241e18" />
          <rect x="4" y="4" width="4" height="1" fill={c} />
          <rect x="4" y="6" width="4" height="1" fill={c} />
          <rect x="4" y="8" width="3" height="1" fill={c} />
        </>
      )}
    </svg>
  );
}

export function PixelCoinIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="3" y="1" width="4" height="8" fill="#c9932c" />
      <rect x="1" y="3" width="8" height="4" fill="#c9932c" />
      <rect x="2" y="2" width="6" height="6" fill="#ebd08c" />
      <rect x="4" y="4" width="2" height="2" fill="#171410" />
    </svg>
  );
}

export function PixelJadeIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="4" width="6" height="4" fill="#3a8a5e" />
      <rect x="1" y="5" width="8" height="2" fill="#63c78e" />
      <rect x="3" y="2" width="4" height="3" fill="#98f0be" />
      <rect x="4" y="3" width="2" height="1" fill="#ffffff" />
    </svg>
  );
}

export function PixelSwordIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="1" y="7" width="2" height="2" fill="#a67238" />
      <rect x="3" y="5" width="2" height="2" fill="#ebd08c" />
      <rect x="5" y="3" width="2" height="2" fill="#e6edf5" />
      <rect x="7" y="1" width="2" height="2" fill="#ffffff" />
    </svg>
  );
}
