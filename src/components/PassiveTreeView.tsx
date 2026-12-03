import { useState } from 'react';
import { PASSIVE_MAP, PASSIVE_NODES } from '../data/passives.ts';
import {
  canAllocatePassive,
  canRefundPassive,
  totalPassivePointsForLevel,
} from '../engine/combat.ts';
import type { GameState, PassiveBranch } from '../types/game.ts';

interface PassiveTreeViewProps {
  state: GameState;
  onTogglePassive: (nodeId: string) => void;
  onResetPassives: () => void;
}

const BRANCH_COLOR: Record<PassiveBranch, string> = {
  origin: '#e5c278',
  might: '#d95a4a',
  agility: '#58b37d',
  strategy: '#6ba0de',
};

const BRANCH_LABEL: Record<PassiveBranch, string> = {
  origin: '起點',
  might: '紅・霸道（物理／生命／吸血）',
  agility: '綠・奇襲（攻速／暴擊／連擊）',
  strategy: '藍・謀略（法強／冷卻／掉寶）',
};

export function PassiveTreeView({
  state,
  onTogglePassive,
  onResetPassives,
}: PassiveTreeViewProps) {
  const [focusedId, setFocusedId] = useState<string>('origin');

  const totalPoints = totalPassivePointsForLevel(state.lordLevel);
  const spentPoints = state.allocatedPassives.length;
  const availablePoints = Math.max(0, totalPoints - spentPoints);

  const focusedNode = PASSIVE_MAP[focusedId] ?? PASSIVE_NODES[0];
  const isFocusedAllocated = state.allocatedPassives.includes(focusedNode.id);
  const canAllocFocused = canAllocatePassive(
    state.allocatedPassives,
    state.lordLevel,
    focusedNode.id
  );
  const canRefundFocused = canRefundPassive(state.allocatedPassives, focusedNode.id);

  // Deduplicate edges
  const edges: { from: string; to: string }[] = [];
  const seen = new Set<string>();
  for (const node of PASSIVE_NODES) {
    for (const target of node.connections) {
      const key = [node.id, target].sort().join('--');
      if (!seen.has(key)) {
        seen.add(key);
        edges.push({ from: node.id, to: target });
      }
    }
  }

  return (
    <div className="passive-layout">
      {/* Left: Interactive SVG Passive Tree */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">流亡天賦星盤</h2>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              主公每提升 1 級獲得 1 點天賦。點擊相鄰節點配置天賦，或點擊已配置末端節點退點。
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="mono" style={{ fontSize: 13, color: 'var(--gold-bright)' }}>
              可用天賦點：{availablePoints} / {totalPoints}
            </span>
            <button
              className="btn btn-sm"
              disabled={spentPoints <= 1}
              onClick={onResetPassives}
            >
              洗點重置
            </button>
          </div>
        </div>

        <div className="passive-canvas-wrap">
          <svg
            viewBox="0 0 800 560"
            className="passive-svg"
            role="img"
            aria-label="三國流亡天賦星盤"
          >
            {/* Subtle constellation rings */}
            <circle cx="400" cy="280" r="110" fill="none" stroke="rgba(207,165,82,0.08)" strokeDasharray="4 6" />
            <circle cx="400" cy="280" r="215" fill="none" stroke="rgba(207,165,82,0.06)" strokeDasharray="4 8" />

            {/* Edges */}
            {edges.map(({ from, to }) => {
              const a = PASSIVE_MAP[from];
              const b = PASSIVE_MAP[to];
              if (!a || !b) return null;
              const bothAlloc =
                state.allocatedPassives.includes(from) &&
                state.allocatedPassives.includes(to);
              const oneAlloc =
                state.allocatedPassives.includes(from) ||
                state.allocatedPassives.includes(to);
              return (
                <line
                  key={`${from}-${to}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={
                    bothAlloc
                      ? '#e5c278'
                      : oneAlloc
                        ? 'rgba(207, 165, 82, 0.35)'
                        : 'rgba(180, 165, 140, 0.16)'
                  }
                  strokeWidth={bothAlloc ? 3.5 : 2}
                />
              );
            })}

            {/* Nodes */}
            {PASSIVE_NODES.map((node) => {
              const allocated = state.allocatedPassives.includes(node.id);
              const allocatable = canAllocatePassive(
                state.allocatedPassives,
                state.lordLevel,
                node.id
              );
              const radius = node.isKeystone ? 24 : node.isNotable ? 19 : 14;
              const color = BRANCH_COLOR[node.branch];

              return (
                <g
                  key={node.id}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setFocusedId(node.id)}
                  onClick={() => {
                    setFocusedId(node.id);
                    onTogglePassive(node.id);
                  }}
                >
                  {allocatable && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={radius + 6}
                      fill="none"
                      stroke={color}
                      strokeWidth="1.5"
                      strokeDasharray="3 3"
                      opacity="0.75"
                    />
                  )}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={radius}
                    fill={allocated ? color : '#1c1813'}
                    fillOpacity={allocated ? 0.28 : 1}
                    stroke={
                      focusedId === node.id
                        ? '#fff3d1'
                        : allocated
                          ? color
                          : allocatable
                            ? 'rgba(235, 208, 140, 0.55)'
                            : 'rgba(160, 145, 120, 0.32)'
                    }
                    strokeWidth={allocated || focusedId === node.id ? 2.5 : 1.5}
                  />
                  <text
                    x={node.x}
                    y={node.y + radius + 14}
                    textAnchor="middle"
                    fill={allocated ? '#f4ead6' : '#a89c86'}
                    fontSize={node.isKeystone ? 12 : 11}
                    fontWeight={node.isKeystone || node.isNotable ? 700 : 500}
                  >
                    {node.name}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Right: Node Inspector & Legend */}
      <aside className="panel">
        <div className="panel-header">
          <h3 className="panel-title">節點詳情</h3>
        </div>

        <div
          style={{
            padding: 14,
            borderRadius: 10,
            background: 'var(--bg-inset)',
            border: `1px solid ${BRANCH_COLOR[focusedNode.branch]}`,
          }}
        >
          <div style={{ fontSize: 11.5, color: BRANCH_COLOR[focusedNode.branch], fontWeight: 700 }}>
            {BRANCH_LABEL[focusedNode.branch]}
            {focusedNode.isKeystone ? ' ・ 關鍵天賦' : focusedNode.isNotable ? ' ・ 核心天賦' : ''}
          </div>
          <h4 className="serif" style={{ margin: '4px 0 8px', fontSize: 19, color: 'var(--text-primary)' }}>
            {focusedNode.name}
          </h4>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
            {focusedNode.description}
          </p>

          <div style={{ marginTop: 14 }}>
            {isFocusedAllocated ? (
              <button
                className="btn btn-crimson"
                style={{ width: '100%' }}
                disabled={!canRefundFocused}
                onClick={() => onTogglePassive(focusedNode.id)}
              >
                {focusedNode.id === 'origin'
                  ? '起點節點（不可取消）'
                  : canRefundFocused
                    ? '退回此天賦點'
                    : '請先退回外圍相連節點'}
              </button>
            ) : (
              <button
                className="btn btn-primary"
                style={{ width: '100%' }}
                disabled={!canAllocFocused}
                onClick={() => onTogglePassive(focusedNode.id)}
              >
                {canAllocFocused
                  ? '點亮此天賦'
                  : availablePoints <= 0
                    ? '可用天賦點不足'
                    : '需先點亮相鄰節點'}
              </button>
            )}
          </div>
        </div>

        <div style={{ marginTop: 16, fontSize: 12.5, color: 'var(--text-secondary)' }}>
          <div style={{ fontWeight: 700, color: 'var(--gold)', marginBottom: 6 }}>
            三大流派指引
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>
              <strong style={{ color: '#d95a4a' }}>霸道（紅）</strong>：堆疊生命、護甲與吸血，點出「堅決打擊」獲得穩定高額物傷。
            </li>
            <li>
              <strong style={{ color: '#58b37d' }}>奇襲（綠）</strong>：極致攻速與暴擊，點出「影襲連擊」觸發額外追擊。
            </li>
            <li>
              <strong style={{ color: '#6ba0de' }}>謀略（藍）</strong>：強化法師戰法與冷卻，點出「天命所歸」大幅提升掉寶與高級通貨。
            </li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
