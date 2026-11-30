import {
  CanvasNode,
  KanbanStage,
  NodeKind,
  RuleMetric,
  RuleOperator,
  Wire,
} from '../types/canvas';
import { wouldCreateCycle } from './graph';
import { safeEvaluateExpression } from './mathEngine';

const VALID_KINDS = new Set<NodeKind>([
  'note',
  'checklist',
  'ledger',
  'calculator',
  'gauge',
  'chrono',
  'upi',
  'chart',
  'rule',
  'board',
  'sheet',
  'portal',
  'zone',
]);

const VALID_KANBAN_STAGES = new Set<KanbanStage>(['todo', 'doing', 'done']);

const VALID_RULE_METRICS = new Set<RuleMetric>(['value', 'tasks', 'time']);
const VALID_RULE_OPS = new Set<RuleOperator>(['>', '>=', '<', '<=', '==']);

const MAX_NODES = 250;
const MAX_WIRES = 500;
const MAX_TITLE_LEN = 80;
const MAX_BODY_LEN = 5000;
const COORD_BOUND = 50000;
const MAX_AMOUNT = 1_000_000_000;

function sanitizeText(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').slice(0, maxLen);
}

function clampCoord(val: unknown, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(-COORD_BOUND, Math.min(COORD_BOUND, Math.round(val)));
}

function sanitizeAmount(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(-MAX_AMOUNT, Math.min(MAX_AMOUNT, Math.round(val * 100) / 100));
}

export interface WorkspacePayload {
  nodes: CanvasNode[];
  wires: Wire[];
}

export type ValidationResult =
  | { ok: true; data: WorkspacePayload }
  | { ok: false; error: string };

export function validateWorkspacePayload(raw: unknown): ValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Workspace payload must be an object' };
  }

  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.nodes) || !Array.isArray(obj.wires)) {
    return { ok: false, error: 'Missing nodes or wires array' };
  }

  if (obj.nodes.length > MAX_NODES) {
    return { ok: false, error: `Node count exceeds limit (${MAX_NODES})` };
  }
  if (obj.wires.length > MAX_WIRES) {
    return { ok: false, error: `Wire count exceeds limit (${MAX_WIRES})` };
  }

  const seenNodeIds = new Set<string>();
  const cleanNodes: CanvasNode[] = [];

  for (const item of obj.nodes) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const n = item as Record<string, unknown>;

    const id = sanitizeText(n.id, 64);
    const kind = n.kind as NodeKind;
    if (!id || !VALID_KINDS.has(kind) || seenNodeIds.has(id)) continue;
    if (id === '__proto__' || id === 'constructor' || id === 'prototype') continue;

    seenNodeIds.add(id);

    const node: CanvasNode = {
      id,
      kind,
      title: sanitizeText(n.title, MAX_TITLE_LEN, 'Untitled'),
      x: clampCoord(n.x, 0),
      y: clampCoord(n.y, 0),
      width: Math.max(180, Math.min(2400, clampCoord(n.width, 270))),
      height:
        typeof n.height === 'number' && Number.isFinite(n.height)
          ? Math.max(120, Math.min(2000, Math.round(n.height)))
          : undefined,
      tag: sanitizeText(n.tag, 24) || undefined,
    };

    if (kind === 'note') {
      node.body = sanitizeText(n.body, MAX_BODY_LEN, '');
    } else if (kind === 'checklist') {
      const items = Array.isArray(n.items) ? n.items : [];
      node.items = items
        .slice(0, 60)
        .filter((it): it is Record<string, unknown> => !!it && typeof it === 'object')
        .map((it, idx) => ({
          id: sanitizeText(it.id, 64, `item-${idx}`),
          label: sanitizeText(it.label, 140, 'Task'),
          done: Boolean(it.done),
        }));
    } else if (kind === 'ledger') {
      node.currency = sanitizeText(n.currency, 4, '₹') || '₹';
      const entries = Array.isArray(n.entries) ? n.entries : [];
      node.entries = entries
        .slice(0, 60)
        .filter((en): en is Record<string, unknown> => !!en && typeof en === 'object')
        .map((en, idx) => ({
          id: sanitizeText(en.id, 64, `entry-${idx}`),
          label: sanitizeText(en.label, 100, 'Item'),
          amount: sanitizeAmount(en.amount),
        }));
    } else if (kind === 'calculator') {
      const expr = sanitizeText(n.calcExpression, 128, '0');
      node.calcExpression = expr;
      const evalRes = safeEvaluateExpression(expr, { IN: 0 });
      node.calcResult = evalRes.ok
        ? evalRes.value
        : typeof n.calcResult === 'number' && Number.isFinite(n.calcResult)
          ? sanitizeAmount(n.calcResult)
          : 0;
    } else if (kind === 'chrono') {
      const total =
        typeof n.chronoSeconds === 'number' && Number.isFinite(n.chronoSeconds)
          ? Math.max(10, Math.min(7200, Math.round(n.chronoSeconds)))
          : 1500;
      const rem =
        typeof n.chronoRemaining === 'number' && Number.isFinite(n.chronoRemaining)
          ? Math.max(0, Math.min(total, Math.round(n.chronoRemaining)))
          : total;
      node.chronoSeconds = total;
      node.chronoRemaining = rem;
      node.chronoRunning = Boolean(n.chronoRunning);
    } else if (kind === 'gauge') {
      if (typeof n.budgetLimit === 'number' && Number.isFinite(n.budgetLimit) && n.budgetLimit >= 0) {
        node.budgetLimit = sanitizeAmount(n.budgetLimit);
      }
    } else if (kind === 'upi') {
      node.upiVpa = sanitizeText(n.upiVpa, 64, '');
      node.upiName = sanitizeText(n.upiName, 48, '');
      node.splitCount =
        typeof n.splitCount === 'number' && Number.isFinite(n.splitCount)
          ? Math.max(1, Math.min(50, Math.round(n.splitCount)))
          : 1;
      node.fallbackAmount =
        typeof n.fallbackAmount === 'number' && Number.isFinite(n.fallbackAmount)
          ? Math.max(0, sanitizeAmount(n.fallbackAmount))
          : 0;
      node.upiLockAmount = n.upiLockAmount !== false;
    } else if (kind === 'rule') {
      node.ruleMetric = VALID_RULE_METRICS.has(n.ruleMetric as RuleMetric)
        ? (n.ruleMetric as RuleMetric)
        : 'value';
      node.ruleOp = VALID_RULE_OPS.has(n.ruleOp as RuleOperator)
        ? (n.ruleOp as RuleOperator)
        : '>';
      node.ruleThreshold = sanitizeAmount(n.ruleThreshold);
    } else if (kind === 'board') {
      const cards = Array.isArray(n.kanbanCards) ? n.kanbanCards : [];
      node.kanbanCards = cards
        .slice(0, 60)
        .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
        .map((c, idx) => ({
          id: sanitizeText(c.id, 64, `kb-${idx}`),
          title: sanitizeText(c.title, 120, 'Card'),
          stage: VALID_KANBAN_STAGES.has(c.stage as KanbanStage)
            ? (c.stage as KanbanStage)
            : 'todo',
        }));
    } else if (kind === 'sheet') {
      node.currency = sanitizeText(n.currency, 4, '₹') || '₹';
      if (typeof n.sheetTaxPct === 'number' && Number.isFinite(n.sheetTaxPct)) {
        node.sheetTaxPct = Math.round(Math.max(0, Math.min(100, n.sheetTaxPct)) * 100) / 100;
      }
      const rows = Array.isArray(n.sheetRows) ? n.sheetRows : [];
      node.sheetRows = rows
        .slice(0, 60)
        .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
        .map((r, idx) => ({
          id: sanitizeText(r.id, 64, `row-${idx}`),
          item: sanitizeText(r.item, 100, 'Row'),
          qty: Math.max(0, sanitizeAmount(r.qty)),
          rate: sanitizeAmount(r.rate),
        }));
    } else if (kind === 'portal') {
      const links = Array.isArray(n.portalLinks) ? n.portalLinks : [];
      node.portalLinks = links
        .slice(0, 30)
        .filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
        .map((l, idx) => {
          const rawUrl = sanitizeText(l.url, 500, '');
          const safeUrl = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : '';
          return {
            id: sanitizeText(l.id, 64, `link-${idx}`),
            label: sanitizeText(l.label, 80, 'Saved Link'),
            url: safeUrl,
            embed: Boolean(l.embed) && Boolean(safeUrl),
          };
        })
        .filter((l) => l.url.length > 0);
    }

    cleanNodes.push(node);
  }

  const cleanWires: Wire[] = [];
  const seenWirePairs = new Set<string>();

  for (const item of obj.wires) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const w = item as Record<string, unknown>;
    const id = sanitizeText(w.id, 64);
    const fromNodeId = sanitizeText(w.fromNodeId, 64);
    const toNodeId = sanitizeText(w.toNodeId, 64);

    if (!id || !fromNodeId || !toNodeId) continue;
    if (!seenNodeIds.has(fromNodeId) || !seenNodeIds.has(toNodeId)) continue;

    const pairKey = `${fromNodeId}->${toNodeId}`;
    if (seenWirePairs.has(pairKey)) continue;
    if (wouldCreateCycle(cleanWires, fromNodeId, toNodeId)) continue;

    seenWirePairs.add(pairKey);
    cleanWires.push({ id, fromNodeId, toNodeId });
  }

  return {
    ok: true,
    data: { nodes: cleanNodes, wires: cleanWires },
  };
}
