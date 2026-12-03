import boosterPackArt from '../assets/booster_pack_art.jpg';
import { BOOSTER_PACKS, FACTION_META, HERO_MAP, RARITY_META } from '../data/heroes.ts';
import type { GameState, PackId, PackResultCard } from '../types/game.ts';
import { PixelHeroSprite } from './PixelSprites.tsx';

interface BoosterPackViewProps {
  state: GameState;
  lastPackCards: PackResultCard[];
  packError: string | null;
  onOpenPack: (packId: PackId) => void;
  onRevealCard: (index: number) => void;
  onRevealAll: () => void;
}

export function BoosterPackView({
  state,
  lastPackCards,
  packError,
  onOpenPack,
  onRevealCard,
  onRevealAll,
}: BoosterPackViewProps) {
  const hasUnrevealed = lastPackCards.some((c) => !c.revealed);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">武將卡包閣</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              撕開三國名將卡包招募新武將；重複獲得的武將將自動轉化為碎片，用於突破升星（最高 ★5）。
            </div>
          </div>
          <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            已開啟卡包：{state.packsOpened} ・ 已收集武將：
            {Object.keys(state.ownedHeroes).length}/{Object.keys(HERO_MAP).length}
          </div>
        </div>

        {packError && (
          <div
            style={{
              marginBottom: 14,
              padding: '8px 12px',
              borderRadius: 6,
              background: 'rgba(184, 64, 50, 0.16)',
              border: '1px solid rgba(217, 90, 74, 0.45)',
              color: '#f2b8b0',
              fontSize: 13,
            }}
          >
            {packError}
          </div>
        )}

        <div className="packs-grid">
          {BOOSTER_PACKS.map((pack) => {
            const canAfford =
              (pack.costGold ? state.gold >= pack.costGold : true) &&
              (pack.costJade ? state.jade >= pack.costJade : true);

            return (
              <div key={pack.id} className="pack-card">
                <div className="pack-art-wrap">
                  <img
                    src={boosterPackArt}
                    alt={pack.name}
                    className="pack-art-img"
                  />
                  <span className="pack-badge">{pack.badge}</span>
                </div>
                <div className="pack-body">
                  <div>
                    <h3
                      className="serif"
                      style={{ margin: 0, fontSize: 18, color: 'var(--gold-bright)' }}
                    >
                      {pack.name}
                    </h3>
                    <p
                      style={{
                        margin: '4px 0 0',
                        fontSize: 12.5,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {pack.subtitle}
                    </p>
                  </div>

                  <div className="pack-rates mono">
                    <span style={{ color: 'var(--rarity-normal)' }}>
                      普通 {Math.round(pack.rates.normal * 100)}%
                    </span>
                    <span style={{ color: 'var(--rarity-magic)' }}>
                      魔法 {Math.round(pack.rates.magic * 100)}%
                    </span>
                    <span style={{ color: 'var(--rarity-rare)' }}>
                      稀有 {Math.round(pack.rates.rare * 100)}%
                    </span>
                    <span style={{ color: 'var(--rarity-unique)' }}>
                      傳奇 {Math.round(pack.rates.unique * 100)}%
                    </span>
                  </div>

                  <button
                    id={`btn-buy-pack-${pack.id}`}
                    className="btn btn-primary"
                    style={{ marginTop: 'auto', width: '100%', padding: '10px 14px' }}
                    disabled={!canAfford}
                    onClick={() => onOpenPack(pack.id)}
                  >
                    {pack.costGold
                      ? `開啟卡包（${pack.costGold.toLocaleString()} 銅錢）`
                      : `開啟卡包（${pack.costJade} 元寶）`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Interactive 3D Card Reveal Stage */}
        {lastPackCards.length > 0 && (
          <div className="reveal-stage">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div>
                <h3 className="panel-title" style={{ fontSize: 16 }}>
                  開包結果（點擊卡牌翻開）
                </h3>
              </div>
              {hasUnrevealed && (
                <button
                  id="btn-reveal-all"
                  className="btn btn-primary btn-sm"
                  onClick={onRevealAll}
                >
                  全部翻開
                </button>
              )}
            </div>

            <div className="reveal-cards-row">
              {lastPackCards.map((card, idx) => {
                const hero = HERO_MAP[card.heroId];
                if (!hero) return null;
                const rarityMeta = RARITY_META[card.rarity];
                const factionMeta = FACTION_META[hero.faction];

                return (
                  <div
                    key={`${card.heroId}_${idx}`}
                    role="button"
                    tabIndex={0}
                    className={`flip-card${card.revealed ? ' revealed' : ''}`}
                    onClick={() => onRevealCard(idx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') onRevealCard(idx);
                    }}
                  >
                    <div className="flip-card-inner">
                      {/* Card Back */}
                      <div
                        className="flip-face flip-back"
                        style={{ borderColor: rarityMeta.color }}
                      >
                        <span
                          className="flip-back-label"
                          style={{
                            borderColor: rarityMeta.color,
                            color: rarityMeta.color,
                          }}
                        >
                          {rarityMeta.name}氣息・點擊翻開
                        </span>
                      </div>

                      {/* Card Front */}
                      <div
                        className="flip-face flip-front"
                        style={{ borderColor: rarityMeta.color }}
                      >
                        <div
                          style={{
                            width: '100%',
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: 11,
                          }}
                        >
                          <span style={{ color: factionMeta.color, fontWeight: 700 }}>
                            {factionMeta.name}
                          </span>
                          <span style={{ color: rarityMeta.color, fontWeight: 700 }}>
                            {rarityMeta.name}
                          </span>
                        </div>

                        <div
                          className="pixel-sprite-stage"
                          style={{ borderColor: rarityMeta.color, padding: 6 }}
                        >
                          <PixelHeroSprite
                            heroId={hero.id}
                            faction={hero.faction}
                            role={hero.role}
                            size={60}
                            className="sprite-bob"
                          />
                        </div>

                        <div>
                          <div
                            className="serif"
                            style={{ fontSize: 18, fontWeight: 900, color: rarityMeta.color }}
                          >
                            {hero.name}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {hero.title}
                          </div>
                        </div>

                        <div
                          style={{
                            fontSize: 11.5,
                            padding: '3px 8px',
                            borderRadius: 4,
                            background: card.isNew
                              ? 'rgba(75, 155, 110, 0.22)'
                              : 'rgba(207, 165, 82, 0.14)',
                            color: card.isNew ? '#85e0ab' : 'var(--gold-bright)',
                          }}
                        >
                          {card.isNew ? '新招募武將！' : `轉化碎片 +${card.shardsGained}`}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
