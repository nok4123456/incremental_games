import { useState } from 'react';
import { FACTION_META, HERO_MAP, RARITY_META } from '../data/heroes.ts';
import { STAGES, STAGE_MAP } from '../data/stages.ts';
import { getActiveSynergyDescriptions, getEnemyForWave } from '../engine/combat.ts';
import type {
  ComputedHeroStats,
  FloatingDamage,
  GameState,
} from '../types/game.ts';
import { PixelEnemySprite, PixelHeroSprite } from './PixelSprites.tsx';

interface BattleStageProps {
  state: GameState;
  partyStats: ComputedHeroStats[];
  heroCurrentHp: Record<string, number>;
  heroSkillProgress: Record<string, number>; // 0..1
  enemyHp: number;
  enemyMaxHp: number;
  warcryCooldownSec: number;
  floatingDamages: FloatingDamage[];
  onClickEnemy: () => void;
  onTriggerWarcry: () => void;
  onSelectStage: (stageId: number) => void;
  onToggleAutoAdvance: () => void;
}

export function BattleStage({
  state,
  partyStats,
  heroCurrentHp,
  heroSkillProgress,
  enemyHp,
  enemyMaxHp,
  warcryCooldownSec,
  floatingDamages,
  onClickEnemy,
  onTriggerWarcry,
  onSelectStage,
  onToggleAutoAdvance,
}: BattleStageProps) {
  const [enemyHitFlash, setEnemyHitFlash] = useState(false);

  const stage = STAGE_MAP[state.stageId] ?? STAGE_MAP[1];
  const enemyInfo = getEnemyForWave(state.stageId, state.waveIndex);
  const totalWaves = stage.wavesBeforeBoss + 1;
  const synergies = getActiveSynergyDescriptions(state.partyIds);
  const enemyHpPct = Math.max(0, Math.min(100, (enemyHp / Math.max(1, enemyMaxHp)) * 100));

  function handleEnemyStrike() {
    setEnemyHitFlash(true);
    window.setTimeout(() => setEnemyHitFlash(false), 120);
    onClickEnemy();
  }

  return (
    <div className="battle-layout">
      {/* Main Pixel Arena */}
      <section className="battle-arena" aria-label="放置戰場">
        {/* Stage Header & Wave Pips */}
        <div className="stage-banner">
          <div>
            <div className="stage-chapter">
              {stage.chapter} ・ 裝備等級 iLvl {stage.recommendedIlvl}
            </div>
            <h2 className="stage-name">{stage.name}</h2>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
            <div className="wave-pips" aria-label="波次進度">
              {Array.from({ length: totalWaves }).map((_, idx) => {
                const waveNum = idx + 1;
                const isBossPip = waveNum === totalWaves;
                const cls =
                  waveNum < state.waveIndex
                    ? 'wave-pip done'
                    : waveNum === state.waveIndex
                      ? 'wave-pip current'
                      : 'wave-pip';
                return (
                  <div
                    key={waveNum}
                    className={`${cls}${isBossPip ? ' boss' : ''}`}
                    title={isBossPip ? `首領：${stage.bossName}` : `第 ${waveNum} 波`}
                  />
                );
              })}
            </div>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {enemyInfo.isBoss
                ? `首領決戰：${stage.bossName}`
                : `波次 ${state.waveIndex} / ${totalWaves}`}
            </span>
          </div>
        </div>

        {/* Combatants */}
        <div className="combatants-row">
          {/* Player Pixel Party */}
          <div className="party-column">
            {partyStats.map((hStat) => {
              const tmpl = HERO_MAP[hStat.heroId];
              const owned = state.ownedHeroes[hStat.heroId];
              if (!tmpl || !owned) return null;
              const curHp = heroCurrentHp[hStat.heroId] ?? hStat.maxHp;
              const hpPct = Math.max(0, Math.min(100, (curHp / Math.max(1, hStat.maxHp)) * 100));
              const skillPct = Math.min(100, (heroSkillProgress[hStat.heroId] ?? 0) * 100);
              const factionColor = FACTION_META[tmpl.faction].color;
              const rarityColor = RARITY_META[tmpl.rarity].color;

              return (
                <div key={hStat.heroId} className="hero-battle-card">
                  <div
                    className="pixel-sprite-stage"
                    style={{ borderColor: rarityColor }}
                  >
                    <PixelHeroSprite
                      heroId={tmpl.id}
                      faction={tmpl.faction}
                      role={tmpl.role}
                      size={48}
                      className="sprite-bob"
                    />
                  </div>
                  <div className="hero-battle-meta">
                    <div className="hero-battle-top">
                      <div>
                        <span
                          className="hero-battle-name"
                          style={{ color: rarityColor }}
                        >
                          {tmpl.name}
                        </span>{' '}
                        <span style={{ fontSize: 11, color: factionColor }}>
                          [{FACTION_META[tmpl.faction].name}] ★{owned.stars}
                        </span>
                      </div>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--gold-bright)' }}>
                        DPS {hStat.estimatedDps.toLocaleString()}
                      </span>
                    </div>

                    <div className="bar-track" title="生命值">
                      <div className="bar-fill hp" style={{ width: `${hpPct}%` }} />
                    </div>
                    <div className="bar-track" style={{ height: 6 }} title={`固有戰法：${tmpl.skill.name}`}>
                      <div className="bar-fill skill" style={{ width: `${skillPct}%` }} />
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 11,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span className="mono">
                        HP {Math.ceil(curHp)}/{hStat.maxHp}
                      </span>
                      <span>戰法：{tmpl.skill.name}</span>
                    </div>
                  </div>
                </div>
              );
            })}

            {synergies.length > 0 && (
              <div
                style={{
                  padding: '6px 10px',
                  background: 'rgba(20, 16, 12, 0.88)',
                  border: '2px solid var(--gold)',
                  fontSize: 11.5,
                  color: 'var(--gold-bright)',
                }}
              >
                {synergies.join(' ｜ ')}
              </div>
            )}
          </div>

          {/* Pixel Enemy / Boss Target */}
          <div
            id="enemy-target-card"
            role="button"
            tabIndex={0}
            className={`enemy-stage-card${enemyInfo.isBoss ? ' boss' : ''}${enemyHitFlash ? ' hit' : ''}`}
            onClick={handleEnemyStrike}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') handleEnemyStrike();
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
              <PixelEnemySprite
                isBoss={enemyInfo.isBoss}
                isAtlas={stage.isAtlas}
                stageId={stage.id}
                size={enemyInfo.isBoss ? 92 : 76}
                className="sprite-enemy-bob"
              />
            </div>
            <div className="enemy-title">{enemyInfo.title}</div>
            <div className="enemy-name">{enemyInfo.name}</div>

            <div className="bar-track" style={{ height: 14 }}>
              <div className="bar-fill enemy" style={{ width: `${enemyHpPct}%` }} />
            </div>
            <div
              className="mono"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 11.5,
                color: 'var(--text-secondary)',
                marginTop: 4,
              }}
            >
              <span>HP {Math.ceil(enemyHp).toLocaleString()}</span>
              <span>/ {enemyMaxHp.toLocaleString()}</span>
            </div>
            <div className="click-hint">▶ 點擊敵將發動「主公劍氣」斬擊</div>
          </div>

          {/* Floating Damage Numbers */}
          <div className="floating-layer" aria-hidden="true">
            {floatingDamages.map((fd) => (
              <div
                key={fd.id}
                className={`float-dmg${fd.isCrit ? ' crit' : ''}${fd.isSkill ? ' skill' : ''}${fd.isHeal ? ' heal' : ''}`}
                style={{
                  left: fd.target === 'enemy' ? `${72 + fd.xOffset}%` : `${24 + fd.xOffset}%`,
                }}
              >
                {fd.label ? `${fd.label} ` : ''}
                {fd.isHeal ? `+${fd.value}` : fd.value.toLocaleString()}
                {fd.isCrit ? '!' : ''}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="battle-controls">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              id="btn-warcry"
              className="btn btn-crimson"
              disabled={warcryCooldownSec > 0}
              onClick={onTriggerWarcry}
            >
              {warcryCooldownSec > 0
                ? `全軍突擊冷卻 (${warcryCooldownSec.toFixed(1)}s)`
                : '發動號令：全軍突擊'}
            </button>
            <button
              id="btn-auto-advance"
              className={`btn ${state.autoAdvance ? 'btn-primary' : ''}`}
              onClick={onToggleAutoAdvance}
            >
              自動推進：{state.autoAdvance ? '開啟' : '關閉'}
            </button>
          </div>
          <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
            擊殺 {state.killsTotal.toLocaleString()} ・ 首領 {state.bossKillsTotal.toLocaleString()}
          </div>
        </div>
      </section>

      {/* Right Sidebar: Campaign & Atlas Selector + Battle Log */}
      <aside className="panel">
        <div className="panel-header">
          <h3 className="panel-title">戰役與異界圖鑑</h3>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {state.highestStageId}/{STAGES.length}
          </span>
        </div>

        <div className="stage-list">
          {STAGES.map((st) => {
            const unlocked = st.id <= state.highestStageId;
            const active = st.id === state.stageId;
            return (
              <button
                key={st.id}
                disabled={!unlocked}
                className={`stage-item${active ? ' active' : ''}${st.isAtlas ? ' atlas' : ''}`}
                onClick={() => onSelectStage(st.id)}
              >
                <div>
                  <div style={{ fontSize: 11, color: st.isAtlas ? '#eb7e3d' : 'var(--text-muted)' }}>
                    {st.chapter}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{st.name}</div>
                </div>
                <div style={{ textAlign: 'right', fontSize: 10.5 }} className="mono">
                  <div style={{ color: 'var(--gold-bright)' }}>iLvl {st.recommendedIlvl}</div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    {unlocked ? (active ? '征戰中' : '切換') : '未解鎖'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="battle-log" aria-label="戰報紀錄">
          {state.battleLog.slice(0, 8).map((line, i) => (
            <div key={i} style={{ opacity: i === 0 ? 1 : 0.78 }}>
              ▸ {line}
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
