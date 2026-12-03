import { useState } from 'react';
import {
  FACTION_META,
  HERO_MAP,
  RARITY_META,
  shardsNeededForNextStar,
} from '../data/heroes.ts';
import { SLOT_NAMES } from '../data/items.ts';
import { getActiveSynergyDescriptions } from '../engine/combat.ts';
import type {
  ComputedHeroStats,
  EquipSlot,
  GameState,
  ItemInstance,
} from '../types/game.ts';
import { ItemTooltipCard } from './ItemTooltipCard.tsx';
import { PixelEquipSprite, PixelHeroSprite } from './PixelSprites.tsx';

interface HeroRosterViewProps {
  state: GameState;
  partyStatsMap: Record<string, ComputedHeroStats>;
  onToggleParty: (heroId: string) => void;
  onStarUp: (heroId: string) => void;
  onEquipItem: (heroId: string, slot: EquipSlot, itemId: string | null) => void;
}

const SLOTS: EquipSlot[] = ['weapon', 'armor', 'accessory', 'tome'];
const RARITY_RANK = { unique: 4, rare: 3, magic: 2, normal: 1 };

export function HeroRosterView({
  state,
  partyStatsMap,
  onToggleParty,
  onStarUp,
  onEquipItem,
}: HeroRosterViewProps) {
  const ownedIds = Object.keys(state.ownedHeroes).sort((a, b) => {
    const ha = HERO_MAP[a];
    const hb = HERO_MAP[b];
    const inPartyA = state.partyIds.includes(a) ? 1 : 0;
    const inPartyB = state.partyIds.includes(b) ? 1 : 0;
    if (inPartyA !== inPartyB) return inPartyB - inPartyA;
    return (RARITY_RANK[hb.rarity] ?? 0) - (RARITY_RANK[ha.rarity] ?? 0);
  });

  const [selectedHeroId, setSelectedHeroId] = useState<string>(
    ownedIds[0] ?? 'guan_ping'
  );
  const [pickingSlot, setPickingSlot] = useState<EquipSlot | null>(null);

  const activeHeroId = state.ownedHeroes[selectedHeroId]
    ? selectedHeroId
    : ownedIds[0];
  const owned = state.ownedHeroes[activeHeroId];
  const tmpl = HERO_MAP[activeHeroId];

  const itemMap: Record<string, ItemInstance> = Object.fromEntries(
    state.inventory.map((it) => [it.id, it])
  );

  // Map itemId -> heroName for equipped indicator
  const equippedByMap: Record<string, string> = {};
  for (const [hid, oh] of Object.entries(state.ownedHeroes)) {
    const hName = HERO_MAP[hid]?.name ?? hid;
    for (const itemId of Object.values(oh.equipment)) {
      if (itemId) equippedByMap[itemId] = hName;
    }
  }

  const synergies = getActiveSynergyDescriptions(state.partyIds);
  const inParty = state.partyIds.includes(activeHeroId);
  const computed = partyStatsMap[activeHeroId];

  return (
    <div className="roster-grid">
      {/* Left: Owned Hero List */}
      <aside className="panel">
        <div className="panel-header">
          <h2 className="panel-title">武將名冊</h2>
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            出陣 {state.partyIds.length}/3
          </span>
        </div>

        {synergies.length > 0 && (
          <div
            style={{
              marginBottom: 12,
              padding: '8px 10px',
              borderRadius: 6,
              background: 'rgba(207, 165, 82, 0.1)',
              border: '1px solid rgba(207, 165, 82, 0.28)',
              fontSize: 12,
              color: 'var(--gold-bright)',
            }}
          >
            {synergies.map((s, i) => (
              <div key={i}>✦ {s}</div>
            ))}
          </div>
        )}

        <div className="hero-list">
          {ownedIds.map((hid) => {
            const h = HERO_MAP[hid];
            const oh = state.ownedHeroes[hid];
            if (!h || !oh) return null;
            const rMeta = RARITY_META[h.rarity];
            const fMeta = FACTION_META[h.faction];
            const deployed = state.partyIds.includes(hid);

            return (
              <button
                key={hid}
                className={`hero-row-btn${hid === activeHeroId ? ' selected' : ''}`}
                onClick={() => {
                  setSelectedHeroId(hid);
                  setPickingSlot(null);
                }}
              >
                <div
                  className="pixel-sprite-stage"
                  style={{ borderColor: rMeta.color }}
                >
                  <PixelHeroSprite
                    heroId={h.id}
                    faction={h.faction}
                    role={h.role}
                    size={38}
                  />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                    <span className="serif" style={{ fontWeight: 700, color: rMeta.color }}>
                      {h.name}
                    </span>
                    <span className="mono" style={{ fontSize: 11.5, color: 'var(--gold)' }}>
                      ★{oh.stars}
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 11.5,
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span style={{ color: fMeta.color }}>{fMeta.name}・{rMeta.name}</span>
                    <span>{deployed ? '【出陣中】' : `碎片 ${oh.shards}`}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right: Hero Detail & Equipment */}
      {tmpl && owned && (
        <section className="panel">
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                className="pixel-sprite-stage"
                style={{ borderColor: RARITY_META[tmpl.rarity].color, padding: 4 }}
              >
                <PixelHeroSprite
                  heroId={tmpl.id}
                  faction={tmpl.faction}
                  role={tmpl.role}
                  size={56}
                  className="sprite-bob"
                />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <h2
                    className="panel-title"
                    style={{ fontSize: 22, color: RARITY_META[tmpl.rarity].color }}
                  >
                    {tmpl.name}
                  </h2>
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {tmpl.title}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      color: FACTION_META[tmpl.faction].color,
                      fontWeight: 700,
                    }}
                  >
                    [{FACTION_META[tmpl.faction].name}]
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  {tmpl.lore}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className={`btn ${inParty ? 'btn-crimson' : 'btn-primary'}`}
                disabled={!inParty && state.partyIds.length >= 3}
                onClick={() => onToggleParty(activeHeroId)}
              >
                {inParty ? '撤下陣容' : '派遣出陣'}
              </button>
              <button
                className="btn btn-primary"
                disabled={
                  owned.stars >= 5 ||
                  owned.shards < shardsNeededForNextStar(owned.stars)
                }
                onClick={() => onStarUp(activeHeroId)}
              >
                {owned.stars >= 5
                  ? '已滿星 ★5'
                  : `突破升星 (${owned.shards}/${shardsNeededForNextStar(owned.stars)} 碎片)`}
              </button>
            </div>
          </div>

          {/* Stats + Skill */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 12,
              marginBottom: 14,
            }}
          >
            <div
              style={{
                padding: 12,
                borderRadius: 8,
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-subtle)',
                fontSize: 13,
              }}
            >
              <div style={{ fontWeight: 700, color: 'var(--gold)', marginBottom: 6 }}>
                {computed ? '實戰綜合屬性（含裝備與天賦）' : '基礎屬性（出陣後套用天賦與羈絆）'}
              </div>
              <div
                className="mono"
                style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 12px', fontSize: 12.5 }}
              >
                <span>生命：{computed ? computed.maxHp : tmpl.baseHp}</span>
                <span>護甲：{computed ? computed.armor : tmpl.baseArmor}</span>
                <span>物攻：{computed ? computed.atk : tmpl.baseAtk}</span>
                <span>法強：{computed ? computed.spell : tmpl.baseSpell}</span>
                <span>攻速：{computed ? computed.atkSpeed : tmpl.baseAtkSpeed}/s</span>
                <span>暴擊：{computed ? computed.critChance : tmpl.baseCritChance}%</span>
                <span>爆傷：{computed ? computed.critMulti : tmpl.baseCritMulti}%</span>
                {computed && (
                  <span style={{ color: '#e89268' }}>
                    DPS：{computed.estimatedDps.toLocaleString()}
                  </span>
                )}
              </div>
            </div>

            <div
              style={{
                padding: 12,
                borderRadius: 8,
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-subtle)',
                fontSize: 13,
              }}
            >
              <div style={{ fontWeight: 700, color: 'var(--gold)', marginBottom: 6 }}>
                固有戰法：{tmpl.skill.name}
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
                {tmpl.skill.description}
              </div>
              <div className="mono" style={{ marginTop: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
                冷卻時間：{computed ? computed.skillCooldownSec : tmpl.skill.cooldownSec} 秒 ・ 傷害倍率：
                {Math.round(tmpl.skill.damageMultiplier * 100)}%
                {tmpl.skill.hits ? ` × ${tmpl.skill.hits}段` : ''}
              </div>
            </div>
          </div>

          {/* 4 Equipment Slots */}
          <h3 className="panel-title" style={{ fontSize: 15 }}>
            武將裝備配置（點擊欄位更換流亡裝備）
          </h3>
          <div className="equip-slots-grid">
            {SLOTS.map((slot) => {
              const eqId = owned.equipment[slot];
              const eqItem = eqId ? itemMap[eqId] : undefined;
              const isPicking = pickingSlot === slot;

              return (
                <div
                  key={slot}
                  className="equip-slot-box"
                  style={{
                    borderColor: isPicking ? 'var(--gold)' : undefined,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 8,
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: 13 }}>
                      {SLOT_NAMES[slot]}
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {eqItem && (
                        <button
                          className="btn btn-sm"
                          onClick={() => onEquipItem(activeHeroId, slot, null)}
                        >
                          卸下
                        </button>
                      )}
                      <button
                        className={`btn btn-sm ${isPicking ? 'btn-primary' : ''}`}
                        onClick={() => setPickingSlot(isPicking ? null : slot)}
                      >
                        {isPicking ? '收起清單' : '更換'}
                      </button>
                    </div>
                  </div>

                  {eqItem ? (
                    <ItemTooltipCard item={eqItem} />
                  ) : (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '14px 0', textAlign: 'center' }}>
                      尚未穿戴{SLOT_NAMES[slot]}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Slot Picker Drawer */}
          {pickingSlot && (
            <div
              style={{
                marginTop: 14,
                padding: 14,
                borderRadius: 10,
                background: 'var(--bg-inset)',
                border: '1px solid var(--gold)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: 10,
                }}
              >
                <span style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>
                  選擇「{SLOT_NAMES[pickingSlot]}」裝備給 {tmpl.name}
                </span>
                <button className="btn btn-sm" onClick={() => setPickingSlot(null)}>
                  關閉
                </button>
              </div>
              <div className="inventory-grid" style={{ maxHeight: 260 }}>
                {state.inventory
                  .filter((it) => it.slot === pickingSlot)
                  .map((it) => {
                    const rColor = RARITY_META[it.rarity].color;
                    const wearer = equippedByMap[it.id];
                    return (
                      <button
                        key={it.id}
                        className="inv-tile"
                        style={{ borderColor: rColor }}
                        onClick={() => {
                          onEquipItem(activeHeroId, pickingSlot, it.id);
                          setPickingSlot(null);
                        }}
                      >
                        <div className="pixel-sprite-stage" style={{ borderColor: rColor, padding: 3 }}>
                          <PixelEquipSprite slot={it.slot} rarity={it.rarity} size={22} />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="serif" style={{ fontWeight: 700, color: rColor, fontSize: 13.5 }}>
                            {it.name}
                          </div>
                          <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            iLvl {it.ilvl} ・ {it.affixes.length} 詞綴
                            {wearer ? ` ・ ${wearer}使用中` : ''}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                {state.inventory.filter((it) => it.slot === pickingSlot).length === 0 && (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    倉庫中沒有「{SLOT_NAMES[pickingSlot]}」類型的裝備，請先掛機刷寶！
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
