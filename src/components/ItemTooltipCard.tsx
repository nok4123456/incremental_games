import { RARITY_META } from '../data/heroes.ts';
import { SLOT_NAMES, STAT_LABELS } from '../data/items.ts';
import type { ItemInstance } from '../types/game.ts';
import { PixelEquipSprite } from './PixelSprites.tsx';

interface ItemTooltipCardProps {
  item: ItemInstance;
  equippedByHeroName?: string;
}

export function ItemTooltipCard({
  item,
  equippedByHeroName,
}: ItemTooltipCardProps) {
  const rarityMeta = RARITY_META[item.rarity];
  const prefixes = item.affixes.filter((a) => a.kind === 'prefix');
  const suffixes = item.affixes.filter((a) => a.kind === 'suffix');

  return (
    <div
      className="poe-item-card"
      style={{ borderColor: rarityMeta.color }}
    >
      <div
        className="poe-item-header"
        style={{ background: rarityMeta.bg }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}>
          <PixelEquipSprite slot={item.slot} rarity={item.rarity} size={28} />
        </div>
        <div
          className="poe-item-name"
          style={{ color: rarityMeta.color }}
        >
          {item.name}
        </div>
        {item.name !== item.baseName && (
          <div className="poe-item-base">{item.baseName}</div>
        )}
        <div
          style={{
            marginTop: 4,
            fontSize: 11,
            color: 'var(--text-muted)',
            display: 'flex',
            justifyContent: 'center',
            gap: 10,
          }}
        >
          <span>{rarityMeta.name}・{SLOT_NAMES[item.slot]}</span>
          <span className="mono">物品等級 {item.ilvl}</span>
          {equippedByHeroName && (
            <span style={{ color: 'var(--gold-bright)' }}>
              已裝備：{equippedByHeroName}
            </span>
          )}
        </div>
      </div>

      {/* Implicit */}
      <div className="poe-item-section">
        <div className="poe-affix-line" style={{ color: '#e6d8b8' }}>
          <span>{STAT_LABELS[item.implicit.stat](item.implicit.value)}</span>
          <span className="poe-tier-tag">
            基底 ({item.implicit.min}–{item.implicit.max})
          </span>
        </div>
      </div>

      {/* Explicit Affixes */}
      {item.affixes.length > 0 && (
        <div className="poe-item-section">
          {item.rarity !== 'unique' && (
            <div
              style={{
                fontSize: 10.5,
                color: 'var(--text-muted)',
                marginBottom: 4,
              }}
            >
              前綴 {prefixes.length}/3 ・ 後綴 {suffixes.length}/3
            </div>
          )}
          {item.affixes.map((aff, idx) => (
            <div key={`${aff.affixId}_${idx}`} className="poe-affix-line">
              <span>{STAT_LABELS[aff.stat](aff.value)}</span>
              <span className="poe-tier-tag">
                {item.rarity === 'unique'
                  ? `(${aff.min}–${aff.max})`
                  : `${aff.kind === 'prefix' ? '前' : '後'} T${aff.tier} (${aff.min}–${aff.max})`}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Unique Effect */}
      {item.uniqueEffectText && (
        <div className="poe-item-section">
          <div className="poe-unique-effect">{item.uniqueEffectText}</div>
        </div>
      )}

      {/* Flavor Text */}
      {item.flavorText && (
        <div className="poe-item-section">
          <div className="poe-flavor">{item.flavorText}</div>
        </div>
      )}
    </div>
  );
}
