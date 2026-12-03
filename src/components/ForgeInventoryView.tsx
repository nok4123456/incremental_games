import { useState } from 'react';
import { HERO_MAP, RARITY_META } from '../data/heroes.ts';
import { CURRENCIES, SLOT_NAMES } from '../data/items.ts';
import type { CurrencyId, EquipSlot, GameState } from '../types/game.ts';
import { ItemTooltipCard } from './ItemTooltipCard.tsx';
import { PixelEquipSprite, PixelOrbSprite } from './PixelSprites.tsx';

interface ForgeInventoryViewProps {
  state: GameState;
  craftFeedback: string | null;
  onUseOrb: (itemId: string, orbId: CurrencyId) => void;
  onSalvageItem: (itemId: string) => void;
  onSalvageBulk: (rarity: 'normal' | 'magic') => void;
  onToggleAutoSalvage: (rarity: 'normal' | 'magic') => void;
}

export function ForgeInventoryView({
  state,
  craftFeedback,
  onUseOrb,
  onSalvageItem,
  onSalvageBulk,
  onToggleAutoSalvage,
}: ForgeInventoryViewProps) {
  const [slotFilter, setSlotFilter] = useState<EquipSlot | 'all'>('all');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    state.inventory[0]?.id ?? null
  );

  // Map equipped items
  const equippedByMap: Record<string, string> = {};
  for (const [hid, oh] of Object.entries(state.ownedHeroes)) {
    const hName = HERO_MAP[hid]?.name ?? hid;
    for (const itemId of Object.values(oh.equipment)) {
      if (itemId) equippedByMap[itemId] = hName;
    }
  }

  const filteredItems = state.inventory.filter(
    (it) => slotFilter === 'all' || it.slot === slotFilter
  );

  const selectedItem =
    state.inventory.find((it) => it.id === selectedItemId) ?? filteredItems[0] ?? null;

  return (
    <div className="forge-layout">
      {/* Left: PoE Stash */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">流亡倉庫 ({state.inventory.length}/60)</h2>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              選取任一裝備後，可於右側工坊使用通貨進行蛻變、點金、混沌重骰與崇高鑄詞。
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              className="btn btn-sm"
              onClick={() => onSalvageBulk('normal')}
            >
              分解全部普通
            </button>
            <button
              className="btn btn-sm"
              onClick={() => onSalvageBulk('magic')}
            >
              分解全部魔法
            </button>
          </div>
        </div>

        {/* Filter Bar + Auto-Salvage */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: 8,
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(['all', 'weapon', 'armor', 'accessory', 'tome'] as const).map((slot) => (
              <button
                key={slot}
                className={`btn btn-sm ${slotFilter === slot ? 'btn-primary' : ''}`}
                onClick={() => setSlotFilter(slot)}
              >
                {slot === 'all' ? '全部' : SLOT_NAMES[slot]}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, fontSize: 12, alignItems: 'center' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={state.autoSalvage.normal}
                onChange={() => onToggleAutoSalvage('normal')}
              />
              自動分解普通
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={state.autoSalvage.magic}
                onChange={() => onToggleAutoSalvage('magic')}
              />
              自動分解魔法
            </label>
          </div>
        </div>

        <div className="inventory-grid">
          {filteredItems.map((it) => {
            const rMeta = RARITY_META[it.rarity];
            const wearer = equippedByMap[it.id];
            const isSelected = selectedItem?.id === it.id;
            return (
              <button
                key={it.id}
                className={`inv-tile${isSelected ? ' selected' : ''}`}
                style={{
                  borderLeftWidth: 4,
                  borderLeftColor: rMeta.color,
                }}
                onClick={() => setSelectedItemId(it.id)}
              >
                <div className="pixel-sprite-stage" style={{ borderColor: rMeta.color, padding: 3 }}>
                  <PixelEquipSprite slot={it.slot} rarity={it.rarity} size={24} />
                </div>
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <div
                    className="serif"
                    style={{ fontWeight: 700, fontSize: 13.5, color: rMeta.color }}
                  >
                    {it.name}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 11,
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span>{SLOT_NAMES[it.slot]}・{rMeta.name}</span>
                    <span className="mono">iLvl {it.ilvl}</span>
                  </div>
                  <div style={{ fontSize: 11, color: wearer ? 'var(--gold-bright)' : 'var(--text-secondary)' }}>
                    {wearer ? `裝備於：${wearer}` : `${it.affixes.length} 條詞綴`}
                  </div>
                </div>
              </button>
            );
          })}
          {filteredItems.length === 0 && (
            <div style={{ gridColumn: '1 / -1', padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
              此分類目前無裝備。
            </div>
          )}
        </div>
      </section>

      {/* Right: PoE Crafting Bench */}
      <aside className="panel">
        <div className="panel-header">
          <h2 className="panel-title">通貨洗煉工坊</h2>
          {selectedItem && !equippedByMap[selectedItem.id] && (
            <button
              className="btn btn-crimson btn-sm"
              onClick={() => onSalvageItem(selectedItem.id)}
            >
              分解此裝備
            </button>
          )}
        </div>

        {selectedItem ? (
          <ItemTooltipCard
            item={selectedItem}
            equippedByHeroName={equippedByMap[selectedItem.id]}
          />
        ) : (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
            請從左側倉庫選取一件裝備開始洗煉。
          </div>
        )}

        {craftFeedback && (
          <div
            style={{
              marginTop: 12,
              padding: '8px 12px',
              background: 'rgba(207, 165, 82, 0.12)',
              border: '2px solid var(--gold)',
              color: 'var(--gold-bright)',
              fontSize: 12.5,
            }}
          >
            {craftFeedback}
          </div>
        )}

        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
            流亡通貨袋（點擊通貨對上方裝備洗煉）
          </div>
          <div className="orb-grid">
            {CURRENCIES.map((orb) => {
              const count = state.currencies[orb.id] ?? 0;
              return (
                <button
                  key={orb.id}
                  id={`btn-orb-${orb.id}`}
                  className="orb-btn"
                  disabled={!selectedItem || count <= 0}
                  title={orb.description}
                  onClick={() => selectedItem && onUseOrb(selectedItem.id, orb.id)}
                >
                  <PixelOrbSprite orbId={orb.id} size={28} />
                  <div style={{ fontSize: 12.5, fontWeight: 700 }}>{orb.name}</div>
                  <div className="mono" style={{ fontSize: 11, color: count > 0 ? 'var(--gold-bright)' : 'var(--text-muted)' }}>
                    × {count}
                  </div>
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--text-muted)' }}>
            提示：將滑鼠停留在通貨上可檢視洗煉規則；已穿戴於武將身上的裝備也可直接洗煉，屬性即時生效！
          </div>
        </div>
      </aside>
    </div>
  );
}
