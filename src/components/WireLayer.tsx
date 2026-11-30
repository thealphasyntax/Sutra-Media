import React from 'react';
import { CanvasNode, ThemeMode, Wire } from '../types/canvas';
import { computeNodeSignals } from '../utils/graph';

interface WireLayerProps {
  nodes: CanvasNode[];
  wires: Wire[];
  nodeHeights: Record<string, number>;
  selectedIds?: string[];
  theme: ThemeMode;
  draftWire: { x1: number; y1: number; x2: number; y2: number } | null;
  onRemoveWire: (wireId: string) => void;
}

function getPortPosition(
  node: CanvasNode,
  side: 'in' | 'out',
  nodeHeights: Record<string, number>
) {
  const height = nodeHeights[node.id] ?? 160;
  return {
    x: side === 'out' ? node.x + node.width : node.x,
    y: node.y + height / 2,
  };
}

function buildCurvePath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.abs(x2 - x1);
  const offset = Math.max(55, dx * 0.45);
  return `M ${x1} ${y1} C ${x1 + offset} ${y1}, ${x2 - offset} ${y2}, ${x2} ${y2}`;
}

function getWireBadge(
  fromNode: CanvasNode,
  nodes: CanvasNode[],
  wires: Wire[]
): { label: string; active: boolean } | null {
  const probeId = '__wire_probe__';
  const probeNode: CanvasNode = {
    id: probeId,
    kind: 'gauge',
    title: '',
    x: 0,
    y: 0,
    width: 10,
  };
  const sig = computeNodeSignals(
    probeId,
    [...nodes, probeNode],
    [...wires, { id: '__pw__', fromNodeId: fromNode.id, toNodeId: probeId }]
  );

  if (fromNode.kind === 'rule') {
    if (sig.sourceCount === 0) return null;
    return {
      label: sig.ruleTriggerActive
        ? sig.totalBudget > 0
          ? `PASS · ₹${sig.totalBudget.toLocaleString('en-IN')}`
          : 'PASS'
        : 'HOLD',
      active: sig.ruleTriggerActive,
    };
  }
  if (sig.totalBudget > 0) {
    return { label: `₹${sig.totalBudget.toLocaleString('en-IN')}`, active: true };
  }
  if (sig.hasTaskSource) {
    return {
      label: `${sig.completionPct}% (${sig.completedTasks}/${sig.totalTasks})`,
      active: sig.completionPct === 100,
    };
  }
  if (sig.hasChronoSource) {
    return { label: `${sig.activeTimerSecs}s`, active: sig.ruleTriggerActive };
  }
  return null;
}

export const WireLayer: React.FC<WireLayerProps> = ({
  nodes,
  wires,
  nodeHeights,
  selectedIds = [],
  theme,
  draftWire,
  onRemoveWire,
}) => {
  const isPaper = theme === 'paper';
  const baseStroke = isPaper ? '#C7C3B8' : '#3A3A33';
  const focusStroke = isPaper ? '#141412' : '#F2EFE9';
  const badgeBg = isPaper ? '#FFFFFF' : '#161614';
  const badgeBorder = isPaper ? '#DCD8CE' : '#2E2E29';
  const badgeMuted = isPaper ? '#737068' : '#8E8B82';
  const selectedSet = new Set(selectedIds);
  const hasSelection = selectedSet.size > 0;

  return (
    <svg
      className="absolute inset-0 overflow-visible pointer-events-none z-0"
      style={{ width: 1, height: 1 }}
    >
      <defs>
        <marker
          id="sutra-arrow-base"
          viewBox="0 0 8 8"
          refX="6.5"
          refY="4"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 7 4 L 0 7 z" fill={baseStroke} />
        </marker>
        <marker
          id="sutra-arrow-focus"
          viewBox="0 0 8 8"
          refX="6.5"
          refY="4"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 7 4 L 0 7 z" fill={focusStroke} />
        </marker>
        <marker
          id="sutra-arrow-accent"
          viewBox="0 0 8 8"
          refX="6.5"
          refY="4"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 7 4 L 0 7 z" fill="#E64815" />
        </marker>
      </defs>
      {wires.map((wire) => {
        const fromNode = nodes.find((n) => n.id === wire.fromNodeId);
        const toNode = nodes.find((n) => n.id === wire.toNodeId);
        if (!fromNode || !toNode) return null;

        const p1 = getPortPosition(fromNode, 'out', nodeHeights);
        const p2 = getPortPosition(toNode, 'in', nodeHeights);
        const d = buildCurvePath(p1.x, p1.y, p2.x, p2.y);
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        const badge = getWireBadge(fromNode, nodes, wires);
        const pillW = badge ? Math.max(42, badge.label.length * 6 + 12) : 0;
        const isEndpointSelected =
          selectedSet.has(fromNode.id) || selectedSet.has(toNode.id);
        const dimOpacity = hasSelection && !isEndpointSelected ? 'opacity-25 hover:opacity-100' : 'opacity-100';

        return (
          <g
            key={wire.id}
            onDoubleClick={(e) => e.stopPropagation()}
            className={`group pointer-events-auto cursor-pointer transition-opacity duration-200 ${dimOpacity}`}
          >
            <path
              d={d}
              fill="none"
              stroke="transparent"
              strokeWidth={10}
              onClick={(e) => {
                e.stopPropagation();
                onRemoveWire(wire.id);
              }}
            />
            <path
              d={d}
              fill="none"
              stroke={isEndpointSelected ? focusStroke : baseStroke}
              strokeWidth={isEndpointSelected ? 1.75 : 1.4}
              markerEnd={
                isEndpointSelected ? 'url(#sutra-arrow-focus)' : 'url(#sutra-arrow-base)'
              }
              className="group-hover:stroke-[#E64815] transition-colors"
            />
            <path
              d={d}
              fill="none"
              stroke="#E64815"
              strokeWidth={1.75}
              strokeLinecap="round"
              markerEnd="url(#sutra-arrow-accent)"
              className={`animate-wire-flow transition-opacity duration-150 ${
                isEndpointSelected
                  ? 'opacity-85'
                  : 'opacity-0 group-hover:opacity-100'
              }`}
            />
            {badge && (
              <g
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveWire(wire.id);
                }}
              >
                <rect
                  x={midX - pillW / 2}
                  y={midY - 9}
                  width={pillW}
                  height={18}
                  rx={3}
                  fill={badgeBg}
                  stroke={badge.active ? (isPaper ? '#18794E' : '#259D67') : badgeBorder}
                  strokeWidth={1}
                  className="group-hover:stroke-[#DC2626] transition-colors"
                />
                <text
                  x={midX}
                  y={midY + 3.5}
                  textAnchor="middle"
                  fill={badge.active ? '#18794E' : badgeMuted}
                  className="group-hover:opacity-0 transition-opacity"
                  style={{
                    fontFamily: '"JetBrains Mono", monospace',
                    fontSize: '9.5px',
                    fontWeight: 600,
                  }}
                >
                  {badge.label}
                </text>
                <text
                  x={midX}
                  y={midY + 3.5}
                  textAnchor="middle"
                  fill="#DC2626"
                  className="opacity-0 group-hover:opacity-100 transition-opacity"
                  style={{
                    fontFamily: '"JetBrains Mono", monospace',
                    fontSize: '9px',
                    fontWeight: 700,
                  }}
                >
                  × REMOVE
                </text>
              </g>
            )}
            {!badge && (
              <g
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveWire(wire.id);
                }}
                className="opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <circle
                  cx={midX}
                  cy={midY}
                  r={8}
                  fill={badgeBg}
                  stroke="#DC2626"
                  strokeWidth={1.2}
                />
                <text
                  x={midX}
                  y={midY + 3.5}
                  textAnchor="middle"
                  fill="#DC2626"
                  style={{
                    fontFamily: '"JetBrains Mono", monospace',
                    fontSize: '10px',
                    fontWeight: 700,
                  }}
                >
                  ×
                </text>
              </g>
            )}
          </g>
        );
      })}

      {draftWire && (
        <path
          d={buildCurvePath(draftWire.x1, draftWire.y1, draftWire.x2, draftWire.y2)}
          fill="none"
          stroke="#E64815"
          strokeWidth={2}
          strokeDasharray="5 5"
        />
      )}
    </svg>
  );
};
