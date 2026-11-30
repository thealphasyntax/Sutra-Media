import { CanvasNode, RuleOperator, Wire } from '../types/canvas';
import { safeEvaluateExpression } from './mathEngine';

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 2.2;

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

export function screenToWorld(
  sx: number,
  sy: number,
  camera: { x: number; y: number; zoom: number }
) {
  const safeZoom = clampZoom(camera.zoom);
  return {
    x: (sx - camera.x) / safeZoom,
    y: (sy - camera.y) / safeZoom,
  };
}

export function hasNodesInsideZone(
  zone: CanvasNode,
  allNodes: CanvasNode[],
  nodeHeights: Record<string, number> = {}
): boolean {
  if (zone.kind !== 'zone') return false;
  const zx1 = zone.x;
  const zy1 = zone.y;
  const zx2 = zone.x + zone.width;
  const zy2 = zone.y + (zone.height || 420);

  return allNodes.some((n) => {
    if (n.id === zone.id || n.kind === 'zone') return false;
    const nh = nodeHeights[n.id] ?? 160;
    const cx = n.x + n.width / 2;
    const cy = n.y + nh / 2;
    return cx >= zx1 && cx <= zx2 && cy >= zy1 && cy <= zy2;
  });
}

export function wouldCreateCycle(
  wires: Wire[],
  fromNodeId: string,
  toNodeId: string
): boolean {
  if (fromNodeId === toNodeId) return true;

  const adjacency = new Map<string, string[]>();
  for (const w of wires) {
    const list = adjacency.get(w.fromNodeId) || [];
    list.push(w.toNodeId);
    adjacency.set(w.fromNodeId, list);
  }

  const visited = new Set<string>();
  const queue: string[] = [toNodeId];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr === fromNodeId) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);

    const neighbors = adjacency.get(curr) || [];
    for (const next of neighbors) {
      if (!visited.has(next)) {
        queue.push(next);
      }
    }
  }

  return false;
}

const CHART_PALETTE = [
  '#E64815',
  '#18794E',
  '#2563EB',
  '#D97706',
  '#52525B',
  '#0891B2',
];

export interface BreakdownSlice {
  id: string;
  title: string;
  amount: number;
  pct: number;
  color: string;
}

export interface NodeAggregatedSignals {
  sourceCount: number;
  totalTasks: number;
  completedTasks: number;
  completionPct: number;
  totalBudget: number;
  activeTimerSecs: number;
  hasChronoSource: boolean;
  hasValueSource: boolean;
  hasTaskSource: boolean;
  hasRuleSource: boolean;
  ruleTriggerActive: boolean;
  breakdown: BreakdownSlice[];
}

export function computeSheetTotals(
  node: Pick<CanvasNode, 'sheetRows' | 'sheetTaxPct'>
): { subtotal: number; taxPct: number; taxAmount: number; total: number } {
  const rawSubtotal = (node.sheetRows || []).reduce(
    (acc, row) =>
      acc +
      (Number.isFinite(row.qty) && Number.isFinite(row.rate) ? row.qty * row.rate : 0),
    0
  );
  const subtotal = Math.round(rawSubtotal * 100) / 100;
  const taxPct =
    typeof node.sheetTaxPct === 'number' && Number.isFinite(node.sheetTaxPct)
      ? Math.max(0, Math.min(100, node.sheetTaxPct))
      : 0;
  const taxAmount = Math.round(subtotal * (taxPct / 100) * 100) / 100;
  const total = Math.round((subtotal + taxAmount) * 100) / 100;
  return { subtotal, taxPct, taxAmount, total };
}

function escapeCsvCell(val: string | number): string {
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSheetCsv(
  node: Pick<CanvasNode, 'title' | 'currency' | 'sheetRows' | 'sheetTaxPct'>,
  pipedTotal = 0
): string {
  const currency = node.currency || '₹';
  const rows = node.sheetRows || [];
  const { subtotal, taxPct, taxAmount, total } = computeSheetTotals(node);
  const lines: string[] = [
    [
      'Item',
      'Qty',
      `Rate (${currency})`,
      `Line Total (${currency})`,
    ]
      .map(escapeCsvCell)
      .join(','),
  ];

  for (const r of rows) {
    const lineTotal = Math.round((r.qty || 0) * (r.rate || 0) * 100) / 100;
    lines.push(
      [r.item, r.qty, r.rate, lineTotal].map(escapeCsvCell).join(',')
    );
  }

  lines.push(['Subtotal', '', '', subtotal].map(escapeCsvCell).join(','));
  if (taxPct > 0) {
    lines.push([`Tax (${taxPct}%)`, '', '', taxAmount].map(escapeCsvCell).join(','));
  }
  if (pipedTotal > 0) {
    lines.push(['Wired Input', '', '', pipedTotal].map(escapeCsvCell).join(','));
  }
  const grandTotal = Math.round((total + Math.max(0, pipedTotal)) * 100) / 100;
  lines.push(['Grand Total', '', '', grandTotal].map(escapeCsvCell).join(','));
  return lines.join('\r\n');
}

export function resolveCalculatorInputValue(sig: NodeAggregatedSignals): number {
  if (sig.totalBudget > 0) return sig.totalBudget;
  if (sig.hasChronoSource) return sig.activeTimerSecs;
  if (sig.hasTaskSource) return sig.completionPct;
  return 0;
}

export function evaluateRuleComparison(
  actual: number,
  op: RuleOperator,
  threshold: number
): boolean {
  switch (op) {
    case '>':
      return actual > threshold;
    case '>=':
      return actual >= threshold;
    case '<':
      return actual < threshold;
    case '<=':
      return actual <= threshold;
    case '==':
      return actual === threshold;
    default:
      return false;
  }
}

export function computeNodeSignals(
  targetNodeId: string,
  nodes: CanvasNode[],
  wires: Wire[],
  visitedExternal?: Set<string>
): NodeAggregatedSignals {
  const visited = visitedExternal ? new Set(visitedExternal) : new Set<string>();
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const incomingWires = wires.filter((w) => w.toNodeId === targetNodeId);

  let totalTasks = 0;
  let completedTasks = 0;
  let totalBudget = 0;
  let activeTimerSecs = 0;
  let hasChronoSource = false;
  let hasValueSource = false;
  let hasTaskSource = false;
  let hasRuleSource = false;
  let ruleTriggerActive = false;

  const rawSlices: { id: string; title: string; amount: number }[] = [];

  const getNumericSignalRecursive = (
    srcId: string,
    branchVisited: Set<string>
  ): number => {
    if (branchVisited.has(srcId)) return 0;
    const nextVisited = new Set(branchVisited);
    nextVisited.add(srcId);

    const node = nodeMap.get(srcId);
    if (!node) return 0;

    if (node.kind === 'ledger') {
      const ownSum = (node.entries || []).reduce(
        (acc, item) => acc + (Number.isFinite(item.amount) ? item.amount : 0),
        0
      );
      const upstreamWires = wires.filter((w) => w.toNodeId === srcId);
      let pipedSum = 0;
      for (const w of upstreamWires) {
        pipedSum += getNumericSignalRecursive(w.fromNodeId, nextVisited);
      }
      return ownSum + pipedSum;
    }

    if (node.kind === 'sheet') {
      const ownSum = computeSheetTotals(node).total;
      const upstreamWires = wires.filter((w) => w.toNodeId === srcId);
      let pipedSum = 0;
      for (const w of upstreamWires) {
        pipedSum += getNumericSignalRecursive(w.fromNodeId, nextVisited);
      }
      return ownSum + pipedSum;
    }

    if (node.kind === 'calculator') {
      const upstreamSig = computeNodeSignals(node.id, nodes, wires, nextVisited);
      const inVal = resolveCalculatorInputValue(upstreamSig);
      const expr = node.calcExpression ?? '0';
      const evalRes = safeEvaluateExpression(expr, { IN: inVal });
      if (evalRes.ok) return evalRes.value;
      return Number.isFinite(node.calcResult) ? (node.calcResult as number) : 0;
    }

    if (node.kind === 'gauge') {
      const upstreamSig = computeNodeSignals(node.id, nodes, wires, nextVisited);
      return upstreamSig.totalBudget;
    }

    if (node.kind === 'rule') {
      const sig = computeNodeSignals(node.id, nodes, wires, nextVisited);
      if (sig.sourceCount === 0) return 0;
      const metric = node.ruleMetric || 'value';
      const actual =
        metric === 'tasks'
          ? sig.completionPct
          : metric === 'time'
            ? sig.activeTimerSecs
            : sig.totalBudget;
      const passed = evaluateRuleComparison(
        actual,
        node.ruleOp || '>',
        node.ruleThreshold ?? 0
      );
      if (!passed) return 0;
      // Forward any upstream budget/value when passing (enables Milestone Escrow!), else forward metric value
      return sig.totalBudget > 0 ? sig.totalBudget : actual;
    }

    return 0;
  };

  for (const w of incomingWires) {
    if (visited.has(w.fromNodeId)) continue;
    const src = nodeMap.get(w.fromNodeId);
    if (!src) continue;

    if (src.kind === 'checklist' && src.items) {
      hasTaskSource = true;
      totalTasks += src.items.length;
      completedTasks += src.items.filter((i) => i.done).length;
      if (src.items.length > 0 && src.items.every((i) => i.done)) {
        ruleTriggerActive = true;
      }
    } else if (src.kind === 'board' && src.kanbanCards) {
      hasTaskSource = true;
      totalTasks += src.kanbanCards.length;
      completedTasks += src.kanbanCards.filter((c) => c.stage === 'done').length;
      if (src.kanbanCards.length > 0 && src.kanbanCards.every((c) => c.stage === 'done')) {
        ruleTriggerActive = true;
      }
    } else if (
      src.kind === 'ledger' ||
      src.kind === 'sheet' ||
      src.kind === 'calculator' ||
      src.kind === 'gauge' ||
      src.kind === 'rule'
    ) {
      if (src.kind === 'rule') {
        hasRuleSource = true;
        const ruleSig = computeNodeSignals(src.id, nodes, wires, new Set([...visited, targetNodeId]));
        if (ruleSig.sourceCount > 0) {
          const metric = src.ruleMetric || 'value';
          const actual =
            metric === 'tasks'
              ? ruleSig.completionPct
              : metric === 'time'
                ? ruleSig.activeTimerSecs
                : ruleSig.totalBudget;
          if (evaluateRuleComparison(actual, src.ruleOp || '>', src.ruleThreshold ?? 0)) {
            ruleTriggerActive = true;
          }
        }
      } else {
        hasValueSource = true;
      }

      if (src.kind === 'gauge') {
        const gSig = computeNodeSignals(src.id, nodes, wires, new Set([...visited, targetNodeId]));
        if (gSig.hasTaskSource) {
          hasTaskSource = true;
          totalTasks += gSig.totalTasks;
          completedTasks += gSig.completedTasks;
        }
        if (gSig.hasChronoSource) {
          hasChronoSource = true;
          activeTimerSecs += gSig.activeTimerSecs;
        }
        if (gSig.hasRuleSource) {
          hasRuleSource = true;
        }
        if (gSig.ruleTriggerActive) {
          ruleTriggerActive = true;
        }
        if (
          typeof src.budgetLimit === 'number' &&
          src.budgetLimit > 0 &&
          gSig.totalBudget > src.budgetLimit
        ) {
          ruleTriggerActive = true;
        }
      }

      if (src.kind === 'calculator') {
        const cSig = computeNodeSignals(src.id, nodes, wires, new Set([...visited, targetNodeId]));
        if (cSig.hasRuleSource) hasRuleSource = true;
        if (cSig.ruleTriggerActive) ruleTriggerActive = true;
      }

      const amt = Math.max(
        0,
        getNumericSignalRecursive(src.id, new Set([...visited, targetNodeId]))
      );
      totalBudget += amt;
      if (amt > 0) {
        rawSlices.push({ id: src.id, title: src.title, amount: amt });
      }
    } else if (src.kind === 'chrono' && src.chronoSeconds) {
      hasChronoSource = true;
      const rem = src.chronoRemaining ?? src.chronoSeconds;
      activeTimerSecs += Math.max(0, src.chronoSeconds - rem);
      if (rem === 0) {
        ruleTriggerActive = true;
      }
    }
  }

  const sliceTotal = rawSlices.reduce((acc, s) => acc + s.amount, 0);
  const breakdown: BreakdownSlice[] = rawSlices.map((s, idx) => ({
    ...s,
    pct: sliceTotal > 0 ? Math.round((s.amount / sliceTotal) * 100) : 0,
    color: CHART_PALETTE[idx % CHART_PALETTE.length],
  }));

  const completionPct =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return {
    sourceCount: incomingWires.length,
    totalTasks,
    completedTasks,
    completionPct,
    totalBudget,
    activeTimerSecs,
    hasChronoSource,
    hasValueSource,
    hasTaskSource,
    hasRuleSource,
    ruleTriggerActive,
    breakdown,
  };
}

export function computeFitCamera(
  nodes: CanvasNode[],
  viewport: { width: number; height: number }
) {
  if (nodes.length === 0) {
    return { x: viewport.width / 2, y: viewport.height / 2, zoom: 0.92 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + (n.height || 200));
  }

  const contentW = Math.max(200, maxX - minX);
  const contentH = Math.max(200, maxY - minY);
  const pad = 110;

  const zoomX = (viewport.width - pad * 2) / contentW;
  const zoomY = (viewport.height - pad * 2) / contentH;
  const zoom = clampZoom(Math.min(zoomX, zoomY, 1.05));

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return {
    zoom,
    x: viewport.width / 2 - centerX * zoom,
    y: viewport.height / 2 - centerY * zoom,
  };
}

export function computeZoneCamera(
  zone: CanvasNode,
  viewport: { width: number; height: number }
) {
  const w = zone.width;
  const h = zone.height || 420;
  const pad = 90;
  const zoom = clampZoom(
    Math.min((viewport.width - pad * 2) / w, (viewport.height - pad * 2) / h, 1.15)
  );
  const centerX = zone.x + w / 2;
  const centerY = zone.y + h / 2;
  return {
    zoom,
    x: viewport.width / 2 - centerX * zoom,
    y: viewport.height / 2 - centerY * zoom,
  };
}

function alignToGrid(value: number, gridStep: number, roundUp = false): number {
  if (gridStep <= 0) return Math.round(value);
  return roundUp
    ? Math.ceil(value / gridStep) * gridStep
    : Math.round(value / gridStep) * gridStep;
}

function layoutCardCluster(
  clusterCards: CanvasNode[],
  allWires: Wire[],
  nodeHeights: Record<string, number>,
  originX: number,
  originY: number,
  gridStep: number
) {
  const positions = new Map<string, { x: number; y: number }>();
  if (clusterCards.length === 0) {
    return { positions, width: 0, height: 0 };
  }

  const COL_GAP = 84;
  const ROW_GAP = 28;
  const MAX_COL_HEIGHT = 640;

  const cardById = new Map(clusterCards.map((c) => [c.id, c]));
  const incoming = new Map<string, string[]>();
  const outgoing = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const c of clusterCards) {
    incoming.set(c.id, []);
    outgoing.set(c.id, []);
    inDegree.set(c.id, 0);
  }

  for (const w of allWires) {
    if (w.fromNodeId === w.toNodeId) continue;
    if (!cardById.has(w.fromNodeId) || !cardById.has(w.toNodeId)) continue;
    outgoing.get(w.fromNodeId)!.push(w.toNodeId);
    incoming.get(w.toNodeId)!.push(w.fromNodeId);
    inDegree.set(w.toNodeId, (inDegree.get(w.toNodeId) || 0) + 1);
  }

  // Topological longest-path layer assignment (cycle-safe fallback included).
  const layer = new Map<string, number>(clusterCards.map((c) => [c.id, 0]));
  const remIn = new Map(inDegree);
  const queue = clusterCards
    .filter((c) => (remIn.get(c.id) || 0) === 0)
    .sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id))
    .map((c) => c.id);

  const visited = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift()!;
    visited.add(id);
    const curLayer = layer.get(id) || 0;
    for (const nextId of outgoing.get(id) || []) {
      layer.set(nextId, Math.max(layer.get(nextId) || 0, curLayer + 1));
      const nextDeg = (remIn.get(nextId) || 1) - 1;
      remIn.set(nextId, nextDeg);
      if (nextDeg === 0) queue.push(nextId);
    }
  }

  if (visited.size < clusterCards.length) {
    const remaining = clusterCards
      .filter((c) => !visited.has(c.id))
      .sort((a, b) => a.x - b.x || a.y - b.y);
    for (const c of remaining) {
      const parentLayers = (incoming.get(c.id) || [])
        .filter((p) => visited.has(p))
        .map((p) => (layer.get(p) || 0) + 1);
      if (parentLayers.length > 0) {
        layer.set(c.id, Math.max(...parentLayers));
      }
      visited.add(c.id);
    }
  }

  const maxLayer = Math.max(0, ...layer.values());
  const byLayer = new Map<number, CanvasNode[]>();
  for (const c of clusterCards) {
    const l = layer.get(c.id) || 0;
    const list = byLayer.get(l) || [];
    list.push(c);
    byLayer.set(l, list);
  }

  const getHeight = (n: CanvasNode) => Math.max(120, nodeHeights[n.id] || n.height || 180);
  let cursorX = alignToGrid(originX, gridStep);
  let maxX = cursorX;
  let maxY = alignToGrid(originY, gridStep);

  for (let l = 0; l <= maxLayer; l++) {
    const group = byLayer.get(l);
    if (!group || group.length === 0) continue;

    // Order each layer by average placed parent center Y to reduce wire crossings.
    group.sort((a, b) => {
      const bary = (node: CanvasNode) => {
        const parents = (incoming.get(node.id) || []).filter((p) => positions.has(p));
        if (parents.length === 0) return node.y;
        const sum = parents.reduce((acc, pId) => {
          const pPos = positions.get(pId)!;
          const pNode = cardById.get(pId)!;
          return acc + pPos.y + getHeight(pNode) / 2;
        }, 0);
        return sum / parents.length;
      };
      return bary(a) - bary(b) || a.x - b.x || a.id.localeCompare(b.id);
    });

    // Split tall layers into bounded sub-columns so boards stay compact horizontally.
    const subCols: CanvasNode[][] = [];
    let currentCol: CanvasNode[] = [];
    let currentHeight = 0;

    for (const card of group) {
      const h = getHeight(card);
      const added = currentCol.length === 0 ? h : ROW_GAP + h;
      if (currentCol.length > 0 && currentHeight + added > MAX_COL_HEIGHT) {
        subCols.push(currentCol);
        currentCol = [card];
        currentHeight = h;
      } else {
        currentCol.push(card);
        currentHeight += added;
      }
    }
    if (currentCol.length > 0) subCols.push(currentCol);

    for (const col of subCols) {
      let cursorY = alignToGrid(originY, gridStep);
      let colMaxW = 0;
      for (const card of col) {
        const x = cursorX;
        const y = cursorY;
        positions.set(card.id, { x, y });
        const h = getHeight(card);
        colMaxW = Math.max(colMaxW, card.width);
        maxX = Math.max(maxX, x + card.width);
        maxY = Math.max(maxY, y + h);
        cursorY = alignToGrid(y + h + ROW_GAP, gridStep, gridStep > 0);
      }
      cursorX = alignToGrid(cursorX + colMaxW + COL_GAP, gridStep, gridStep > 0);
    }
  }

  return {
    positions,
    width: Math.max(0, maxX - alignToGrid(originX, gridStep)),
    height: Math.max(0, maxY - alignToGrid(originY, gridStep)),
  };
}

/**
 * Deterministically arranges canvas cards left-to-right by DAG wire topology,
 * preserving Zone membership and resizing enclosing Zones around tidied cards.
 */
export function autoArrangeWorkspace(
  nodes: CanvasNode[],
  wires: Wire[],
  nodeHeights: Record<string, number> = {},
  gridStep = 0
): CanvasNode[] {
  if (nodes.length === 0) return nodes;

  const ZONE_PAD_X = 32;
  const ZONE_PAD_TOP = 64;
  const ZONE_PAD_BOTTOM = 32;
  const ZONE_GAP = 44;

  const zones = nodes.filter((n) => n.kind === 'zone');
  const cards = nodes.filter((n) => n.kind !== 'zone');

  const zoneAssignments = new Map<string, CanvasNode[]>();
  for (const z of zones) zoneAssignments.set(z.id, []);
  const ungroupedCards: CanvasNode[] = [];

  for (const card of cards) {
    const ch = Math.max(120, nodeHeights[card.id] || card.height || 180);
    const cx = card.x + card.width / 2;
    const cy = card.y + ch / 2;
    let bestZone: CanvasNode | null = null;
    let bestArea = Infinity;

    for (const z of zones) {
      const zh = z.height || 420;
      if (cx >= z.x && cx <= z.x + z.width && cy >= z.y && cy <= z.y + zh) {
        const area = z.width * zh;
        if (area < bestArea) {
          bestArea = area;
          bestZone = z;
        }
      }
    }

    if (bestZone) zoneAssignments.get(bestZone.id)!.push(card);
    else ungroupedCards.push(card);
  }

  // Order zones left-to-right respecting any cross-zone wires where possible.
  const cardZone = new Map<string, string>();
  zoneAssignments.forEach((list, zId) => list.forEach((c) => cardZone.set(c.id, zId)));
  const zoneScore = new Map<string, number>(zones.map((z) => [z.id, 0]));
  for (const w of wires) {
    const fromZ = cardZone.get(w.fromNodeId);
    const toZ = cardZone.get(w.toNodeId);
    if (fromZ && toZ && fromZ !== toZ) {
      zoneScore.set(toZ, Math.max(zoneScore.get(toZ) || 0, (zoneScore.get(fromZ) || 0) + 1));
    }
  }
  const orderedZones = [...zones].sort(
    (a, b) =>
      (zoneScore.get(a.id) || 0) - (zoneScore.get(b.id) || 0) ||
      a.x - b.x ||
      a.y - b.y
  );

  const nextPositions = new Map<string, { x: number; y: number; width?: number; height?: number }>();
  const baseOriginX = alignToGrid(120, gridStep);
  const baseOriginY = alignToGrid(100, gridStep);
  let zoneCursorX = baseOriginX;
  let maxZoneBottom = baseOriginY;

  for (const z of orderedZones) {
    const zCards = zoneAssignments.get(z.id) || [];
    const zx = zoneCursorX;
    const zy = baseOriginY;

    if (zCards.length === 0) {
      const zh = z.height || 420;
      nextPositions.set(z.id, { x: zx, y: zy, width: z.width, height: zh });
      zoneCursorX = alignToGrid(zx + z.width + ZONE_GAP, gridStep, gridStep > 0);
      maxZoneBottom = Math.max(maxZoneBottom, zy + zh);
      continue;
    }

    const layout = layoutCardCluster(
      zCards,
      wires,
      nodeHeights,
      zx + ZONE_PAD_X,
      zy + ZONE_PAD_TOP,
      gridStep
    );
    layout.positions.forEach((pos, id) => nextPositions.set(id, pos));

    const zw = Math.max(340, alignToGrid(layout.width + ZONE_PAD_X * 2, gridStep, gridStep > 0));
    const zh = Math.max(
      240,
      alignToGrid(layout.height + ZONE_PAD_TOP + ZONE_PAD_BOTTOM, gridStep, gridStep > 0)
    );
    nextPositions.set(z.id, { x: zx, y: zy, width: zw, height: zh });
    zoneCursorX = alignToGrid(zx + zw + ZONE_GAP, gridStep, gridStep > 0);
    maxZoneBottom = Math.max(maxZoneBottom, zy + zh);
  }

  if (ungroupedCards.length > 0) {
    const ungroupedOriginY =
      zones.length === 0
        ? baseOriginY
        : alignToGrid(maxZoneBottom + 48, gridStep, gridStep > 0);
    const layout = layoutCardCluster(
      ungroupedCards,
      wires,
      nodeHeights,
      baseOriginX,
      ungroupedOriginY,
      gridStep
    );
    layout.positions.forEach((pos, id) => nextPositions.set(id, pos));
  }

  return nodes.map((n) => {
    const upd = nextPositions.get(n.id);
    if (!upd) return n;
    return {
      ...n,
      x: upd.x,
      y: upd.y,
      ...(upd.width !== undefined ? { width: upd.width } : {}),
      ...(upd.height !== undefined ? { height: upd.height } : {}),
    };
  });
}
