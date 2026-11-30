import { describe, it, expect } from 'vitest';
import {
  applyCalculatorInput,
  safeEvaluateExpression,
  sanitizeCalculatorExpression,
} from '../utils/mathEngine';
import {
  buildSheetCsv,
  clampZoom,
  computeFitCamera,
  computeNodeSignals,
  computeSheetTotals,
  computeZoneCamera,
  evaluateRuleComparison,
  hasNodesInsideZone,
  screenToWorld,
  wouldCreateCycle,
} from '../utils/graph';
import { validateWorkspacePayload } from '../utils/validation';
import {
  commitCheckpoint,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from '../utils/history';
import { buildUpiUri, isValidUpiVpa } from '../utils/upi';
import { decodeWorkspaceFromHash, encodeWorkspaceToHash } from '../utils/shareLink';
import {
  createBoard,
  createDefaultStore,
  deleteBoard,
  renameBoard,
} from '../utils/workspaces';
import { computeExportBounds } from '../utils/exportPng';
import { parseInlineMarkdown, parseMarkdownBlocks } from '../utils/markdown';
import { MODULE_CATALOG, WORKFLOW_RECIPES } from '../data/moduleCatalog';
import { WORKSPACE_PRESETS } from '../data/presets';
import { INITIAL_NODES, INITIAL_WIRES } from '../data/initialWorkspace';
import { CanvasNode, Wire } from '../types/canvas';

describe('Safe Arithmetic Engine (No eval / Injection Guard)', () => {
  it('evaluates valid arithmetic expressions and IN variable substitution', () => {
    expect(safeEvaluateExpression('= 450 * 4 - 200')).toEqual({ ok: true, value: 1600 });
    expect(safeEvaluateExpression('(100 + 50) / 3')).toEqual({ ok: true, value: 50 });
    expect(safeEvaluateExpression('-25 + 10.5')).toEqual({ ok: true, value: -14.5 });
    expect(safeEvaluateExpression('IN * 1.18', { IN: 1000 })).toEqual({ ok: true, value: 1180 });
    expect(safeEvaluateExpression('EVIL * 2', { IN: 1000 }).ok).toBe(false);
  });

  it('rejects code injection and malformed expressions cleanly', () => {
    expect(safeEvaluateExpression('alert(1)').ok).toBe(false);
    expect(safeEvaluateExpression('process.exit(0)').ok).toBe(false);
    expect(safeEvaluateExpression('100 / 0')).toEqual({
      ok: false,
      error: 'Division by zero',
    });
    expect(safeEvaluateExpression('10 % 0')).toEqual({
      ok: false,
      error: 'Modulo by zero',
    });
    expect(safeEvaluateExpression('(10 + 5')).toEqual({
      ok: false,
      error: 'Unmatched parenthesis',
    });
    expect(safeEvaluateExpression('1'.repeat(200))).toEqual({
      ok: false,
      error: 'Expression too long',
    });
  });

  it('restricts calculator keyboard expressions to numbers/symbols and handles key actions', () => {
    expect(sanitizeCalculatorExpression('abc120+45.5*IN')).toBe('120+45.5*IN');
    expect(sanitizeCalculatorExpression('hello world 9/3')).toBe('  9/3');

    const step1 = applyCalculatorInput('0', '5', 100, 0);
    expect(step1).toEqual({ calcExpression: '5', calcResult: 5, commit: false });

    const step2 = applyCalculatorInput(step1.calcExpression, '+', 100, step1.calcResult);
    expect(step2.calcExpression).toBe('5+');

    const step3 = applyCalculatorInput('5+3', 'BACK', 100, 8);
    expect(step3).toEqual({ calcExpression: '5+', calcResult: 8, commit: false });

    const evalStep = applyCalculatorInput('5*4', '=', 100, 0);
    expect(evalStep).toEqual({ calcExpression: '20', calcResult: 20, commit: true });
  });
});

describe('Surface Containment, DAG Cycles & Calculator Signal Piping', () => {
  it('detects when a Surface contains child cards vs when it is empty', () => {
    const zone: CanvasNode = {
      id: 'z1',
      kind: 'zone',
      title: 'Surface',
      x: 0,
      y: 0,
      width: 500,
      height: 400,
    };
    const insideCard: CanvasNode = {
      id: 'n1',
      kind: 'note',
      title: 'Inside',
      x: 50,
      y: 50,
      width: 250,
    };
    const outsideCard: CanvasNode = {
      id: 'n2',
      kind: 'note',
      title: 'Outside',
      x: 800,
      y: 50,
      width: 250,
    };

    expect(hasNodesInsideZone(zone, [zone, outsideCard])).toBe(false);
    expect(hasNodesInsideZone(zone, [zone, insideCard])).toBe(true);
  });

  it('blocks self-loops and multi-hop circular feedback loops', () => {
    const wires: Wire[] = [
      { id: 'w1', fromNodeId: 'A', toNodeId: 'B' },
      { id: 'w2', fromNodeId: 'B', toNodeId: 'C' },
    ];

    expect(wouldCreateCycle(wires, 'A', 'A')).toBe(true);
    expect(wouldCreateCycle(wires, 'B', 'A')).toBe(true);
    expect(wouldCreateCycle(wires, 'C', 'A')).toBe(true);
    expect(wouldCreateCycle(wires, 'A', 'C')).toBe(false);
  });

  it('pipes Calculator -> Ledger -> Gauge & Breakdown Chart accurately', () => {
    const nodes: CanvasNode[] = [
      {
        id: 'calc1',
        kind: 'calculator',
        title: 'Calc',
        x: 0,
        y: 0,
        width: 260,
        calcExpression: '250*4',
        calcResult: 1000,
      },
      {
        id: 'l2',
        kind: 'ledger',
        title: 'Master',
        x: 300,
        y: 0,
        width: 260,
        entries: [{ id: 'e2', label: 'B', amount: 3000 }],
      },
      { id: 'g1', kind: 'gauge', title: 'Gauge', x: 600, y: 0, width: 260 },
      { id: 'ch1', kind: 'chart', title: 'Breakdown', x: 600, y: 250, width: 270 },
    ];

    const wires: Wire[] = [
      { id: 'w1', fromNodeId: 'calc1', toNodeId: 'l2' },
      { id: 'w2', fromNodeId: 'l2', toNodeId: 'g1' },
      { id: 'w3', fromNodeId: 'calc1', toNodeId: 'ch1' },
      { id: 'w4', fromNodeId: 'l2', toNodeId: 'ch1' },
    ];

    const gaugeSignals = computeNodeSignals('g1', nodes, wires);
    expect(gaugeSignals.totalBudget).toBe(4000);

    const chartSignals = computeNodeSignals('ch1', nodes, wires);
    expect(chartSignals.breakdown).toHaveLength(2);
    expect(chartSignals.breakdown[0].pct).toBe(20);
    expect(chartSignals.breakdown[1].pct).toBe(80);
  });

  it('pipes Ledger -> Calculator (IN * 1.18) -> Gauge & Rule Gate dynamically', () => {
    const nodes: CanvasNode[] = [
      {
        id: 'l1',
        kind: 'ledger',
        title: 'Base',
        x: 0,
        y: 0,
        width: 260,
        entries: [{ id: 'e1', label: 'Hardware', amount: 1000 }],
      },
      {
        id: 'calc1',
        kind: 'calculator',
        title: 'GST Calc',
        x: 300,
        y: 0,
        width: 260,
        calcExpression: 'IN * 1.18',
        calcResult: 0,
      },
      {
        id: 'r1',
        kind: 'rule',
        title: 'Approval Gate',
        x: 600,
        y: 0,
        width: 260,
        ruleMetric: 'value',
        ruleOp: '>=',
        ruleThreshold: 1180,
      },
      { id: 'g1', kind: 'gauge', title: 'Final', x: 900, y: 0, width: 260 },
    ];

    const wires: Wire[] = [
      { id: 'w1', fromNodeId: 'l1', toNodeId: 'calc1' },
      { id: 'w2', fromNodeId: 'calc1', toNodeId: 'r1' },
      { id: 'w3', fromNodeId: 'r1', toNodeId: 'g1' },
    ];

    const ruleSignals = computeNodeSignals('r1', nodes, wires);
    expect(ruleSignals.totalBudget).toBe(1180);
    expect(evaluateRuleComparison(ruleSignals.totalBudget, '>=', 1180)).toBe(true);
    expect(evaluateRuleComparison(ruleSignals.totalBudget, '>', 1200)).toBe(false);

    const gaugeSignals = computeNodeSignals('g1', nodes, wires);
    expect(gaugeSignals.totalBudget).toBe(1180);
  });

  it('supports universal matrix: Milestone Escrow (Ledger+Tasks->Rule->UPI), Gauge pass-through, and Chrono triggers', () => {
    const nodes: CanvasNode[] = [
      {
        id: 'l1',
        kind: 'ledger',
        title: 'Milestone Fee',
        x: 0,
        y: 0,
        width: 260,
        entries: [{ id: 'e1', label: 'Phase 1', amount: 15000 }],
      },
      {
        id: 't1',
        kind: 'checklist',
        title: 'Deliverables',
        x: 0,
        y: 200,
        width: 260,
        items: [
          { id: 'c1', label: 'Build', done: true },
          { id: 'c2', label: 'Verify', done: false },
        ],
      },
      {
        id: 'r1',
        kind: 'rule',
        title: 'Escrow Release',
        x: 320,
        y: 100,
        width: 260,
        ruleMetric: 'tasks',
        ruleOp: '==',
        ruleThreshold: 100,
      },
      {
        id: 'upi1',
        kind: 'upi',
        title: 'Payout QR',
        x: 640,
        y: 100,
        width: 260,
        upiVpa: 'dev@okaxis',
        splitCount: 1,
      },
      {
        id: 'chr1',
        kind: 'chrono',
        title: 'Sprint Timer',
        x: 640,
        y: 350,
        width: 260,
        chronoSeconds: 1500,
        chronoRemaining: 1200,
        chronoRunning: false,
      },
      {
        id: 'calcTime',
        kind: 'calculator',
        title: 'Mins',
        x: 940,
        y: 350,
        width: 260,
        calcExpression: 'IN / 60',
      },
      { id: 'gPass', kind: 'gauge', title: 'Monitor', x: 940, y: 100, width: 260 },
    ];

    const wires: Wire[] = [
      { id: 'w1', fromNodeId: 'l1', toNodeId: 'r1' },
      { id: 'w2', fromNodeId: 't1', toNodeId: 'r1' },
      { id: 'w3', fromNodeId: 'r1', toNodeId: 'upi1' },
      { id: 'w4', fromNodeId: 'r1', toNodeId: 'chr1' },
      { id: 'w5', fromNodeId: 'chr1', toNodeId: 'calcTime' },
      { id: 'w6', fromNodeId: 'calcTime', toNodeId: 'gPass' },
    ];

    // While tasks are 50%, Escrow Rule blocks payout (0) and Chrono trigger stays FALSE
    expect(computeNodeSignals('upi1', nodes, wires).totalBudget).toBe(0);
    expect(computeNodeSignals('chr1', nodes, wires).ruleTriggerActive).toBe(false);

    // Chrono (300s elapsed) -> Calculator (IN / 60) -> Gauge = 5 mins
    expect(computeNodeSignals('gPass', nodes, wires).totalBudget).toBe(5);

    // Complete 100% of tasks -> Escrow unlocks full 15,000 AND Chrono trigger flips TRUE!
    const doneNodes = nodes.map((n) =>
      n.id === 't1'
        ? { ...n, items: n.items!.map((i) => ({ ...i, done: true })) }
        : n
    );
    expect(computeNodeSignals('upi1', doneNodes, wires).totalBudget).toBe(15000);
    expect(computeNodeSignals('chr1', doneNodes, wires).ruleTriggerActive).toBe(true);

    // Checklist (100%) -> Gauge -> Chrono must also forward ruleTriggerActive
    const tgNodes: CanvasNode[] = [
      doneNodes.find((n) => n.id === 't1')!,
      { id: 'g1', kind: 'gauge', title: 'Live Telemetry', x: 350, y: 100, width: 260 },
      { id: 'chr2', kind: 'chrono', title: 'Deep Work', x: 700, y: 100, width: 260, chronoSeconds: 1500 },
    ];
    const tgWires: Wire[] = [
      { id: 'tg1', fromNodeId: 't1', toNodeId: 'g1' },
      { id: 'tg2', fromNodeId: 'g1', toNodeId: 'chr2' },
    ];
    expect(computeNodeSignals('chr2', tgNodes, tgWires).ruleTriggerActive).toBe(true);
    expect(computeNodeSignals('chr2', tgNodes, tgWires).completionPct).toBe(100);
  });
});

describe('UPI DPI Protocol & Zero-Server URL Compression', () => {
  it('validates UPI VPA formats and formats NPCI payment URIs', () => {
    expect(isValidUpiVpa('studio.pune@okaxis')).toBe(true);
    expect(isValidUpiVpa('invalid-vpa')).toBe(false);
    expect(isValidUpiVpa('bad@')).toBe(false);

    const fixedUri = buildUpiUri('studio@okicici', 'Studio Name', 1250.5, 'Dinner');
    expect(fixedUri.startsWith('upi://pay?')).toBe(true);
    expect(fixedUri).toContain('pa=studio@okicici');
    expect(fixedUri).toContain('pn=Studio%20Name');
    expect(fixedUri).toContain('am=1250.50');
    expect(fixedUri).toContain('cu=INR');

    const minimalFixed = buildUpiUri('hnikhil587851-2@oksbi', '', 250, 'UPI Split QR');
    expect(minimalFixed).toBe('upi://pay?pa=hnikhil587851-2@oksbi&am=250.00&cu=INR');

    const openUri = buildUpiUri('studio@okicici', 'Studio Name', 1250.5, 'Dinner', false);
    expect(openUri).toContain('pa=studio@okicici');
    expect(openUri).toContain('cu=INR');
    expect(openUri).not.toContain('am=');
  });

  it('encodes/decodes workspace URL hashes and rejects tampered hashes', async () => {
    const nodes: CanvasNode[] = [
      { id: 'n1', kind: 'upi', title: 'Split', x: 10, y: 20, width: 265, upiVpa: 'a@b', splitCount: 3 },
    ];
    const wires: Wire[] = [];

    const hash = await encodeWorkspaceToHash(nodes, wires);
    expect(hash.startsWith('#z=') || hash.startsWith('#r=')).toBe(true);

    const decoded = await decodeWorkspaceFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.nodes[0].upiVpa).toBe('a@b');
    expect(decoded?.nodes[0].splitCount).toBe(3);

    expect(await decodeWorkspaceFromHash('#z=corrupted_garbage_123')).toBeNull();
    expect(await decodeWorkspaceFromHash('#bad=123')).toBeNull();
  });
});

describe('Security Validation & Malformed Payload Rejection', () => {
  it('rejects malformed root payloads and prototype pollution IDs', () => {
    expect(validateWorkspacePayload(null).ok).toBe(false);
    expect(validateWorkspacePayload([]).ok).toBe(false);
    expect(validateWorkspacePayload({ nodes: 'bad', wires: [] }).ok).toBe(false);

    const polluted = validateWorkspacePayload({
      nodes: [
        { id: '__proto__', kind: 'note', title: 'Evil', x: 0, y: 0, width: 200 },
        { id: 'n1', kind: 'calculator', title: 'Good\x00Calc', x: NaN, y: 999999, width: 250, calcExpression: 'alert(1)' },
      ],
      wires: [
        { id: 'w-bad', fromNodeId: 'n1', toNodeId: 'n1' },
        { id: 'w-ghost', fromNodeId: 'n1', toNodeId: 'missing' },
      ],
    });

    expect(polluted.ok).toBe(true);
    if (polluted.ok) {
      expect(polluted.data.nodes).toHaveLength(1);
      expect(polluted.data.nodes[0].id).toBe('n1');
      expect(polluted.data.nodes[0].title).toBe('GoodCalc');
      expect(polluted.data.nodes[0].calcResult).toBe(0);
      expect(polluted.data.nodes[0].x).toBe(0);
      expect(polluted.data.nodes[0].y).toBe(50000);
      expect(polluted.data.wires).toHaveLength(0);
    }
  });
});

describe('Undo / Redo History & Camera Kinematics', () => {
  it('tracks undo/redo state transitions', () => {
    const s0 = createHistory({ nodes: [], wires: [] });
    const s1 = pushHistory(s0, {
      nodes: [{ id: 'n1', kind: 'note', title: 'One', x: 0, y: 0, width: 250 }],
      wires: [],
    });
    expect(s1.present.nodes).toHaveLength(1);

    const undone = undoHistory(s1);
    expect(undone.present.nodes).toHaveLength(0);

    const redone = redoHistory(undone);
    expect(redone.present.nodes).toHaveLength(1);

    // Debounced text typing checkpoint: applies live edit first, commits pre-edit snapshot cleanly
    const beforeTyping = redone.present;
    const midTyping = {
      ...redone,
      present: {
        ...beforeTyping,
        nodes: [{ ...beforeTyping.nodes[0], body: 'Typed note' }],
      },
    };
    const committed = commitCheckpoint(midTyping, beforeTyping);
    const revertedText = undoHistory(committed);
    expect(revertedText.present.nodes[0].body).toBeUndefined();
  });

  it('parses Note Markdown headings, bullets, bold, code, and safe links without HTML injection', () => {
    const blocks = parseMarkdownBlocks('# Studio Spec\n• **Cap** `35k` https://sutra.local\n\nPlain line');
    expect(blocks).toHaveLength(4);
    expect(blocks[0]).toEqual({
      type: 'heading',
      level: 1,
      segments: [{ type: 'text', text: 'Studio Spec' }],
    });
    expect(blocks[1].type).toBe('bullet');
    expect(parseInlineMarkdown('Visit javascript:alert(1)')).toEqual([
      { type: 'text', text: 'Visit javascript:alert(1)' },
    ]);
  });

  it('clamps zoom and computes Fit and Tour Zone cameras accurately', () => {
    expect(clampZoom(0.01)).toBe(0.2);
    expect(clampZoom(10)).toBe(2.2);
    expect(clampZoom(Number.NaN)).toBe(1);

    const cam = { x: 200, y: 100, zoom: 2 };
    expect(screenToWorld(300, 200, cam)).toEqual({ x: 50, y: 50 });

    const fit = computeFitCamera(
      [{ id: 'a', kind: 'note', title: 'A', x: 0, y: 0, width: 300, height: 200 }],
      { width: 1200, height: 800 }
    );
    expect(fit.zoom).toBeGreaterThanOrEqual(0.2);
    expect(fit.zoom).toBeLessThanOrEqual(1.05);

    const tourCam = computeZoneCamera(
      { id: 'z1', kind: 'zone', title: 'Zone', x: 100, y: 100, width: 800, height: 480 },
      { width: 1280, height: 720 }
    );
    expect(tourCam.zoom).toBeGreaterThan(0.5);
  });
});

describe('Multi-Board Store & PNG Export Bounds', () => {
  it('creates, renames, and protects the last remaining board from deletion', () => {
    const s0 = createDefaultStore();
    expect(s0.boards).toHaveLength(1);

    // Cannot delete the final board
    expect(deleteBoard(s0, s0.activeId).boards).toHaveLength(1);

    const s1 = createBoard(s0, 'Trip Plan', [], []);
    expect(s1.boards).toHaveLength(2);
    expect(s1.activeId).toBe(s1.boards[1].id);

    const s2 = renameBoard(s1, s1.activeId, 'Goa Budget');
    expect(s2.boards[1].name).toBe('Goa Budget');

    const s3 = deleteBoard(s2, s2.activeId);
    expect(s3.boards).toHaveLength(1);
    expect(s3.activeId).toBe(s0.boards[0].id);
  });

  it('computes padded bounding boxes for PNG blueprint export', () => {
    const bounds = computeExportBounds(
      [
        { id: 'a', kind: 'note', title: 'A', x: 100, y: 50, width: 250 },
        { id: 'b', kind: 'ledger', title: 'B', x: 500, y: 200, width: 270 },
      ],
      { a: 150, b: 200 }
    );
    expect(bounds.minX).toBe(36);
    expect(bounds.minY).toBe(-14);
    expect(bounds.width).toBeGreaterThanOrEqual(670);
  });
});

describe('High-Level Workspace Modules (Board, Sheet, Tab Vault)', () => {
  it('propagates Kanban Board completion into Rule Gate & Chrono triggers', () => {
    const nodes: CanvasNode[] = [
      {
        id: 'kb1',
        kind: 'board',
        title: 'Launch Sprint',
        x: 0,
        y: 0,
        width: 520,
        kanbanCards: [
          { id: 'c1', title: 'Build API', stage: 'done' },
          { id: 'c2', title: 'Write docs', stage: 'doing' },
        ],
      },
      {
        id: 'r1',
        kind: 'rule',
        title: 'Release Gate',
        x: 600,
        y: 0,
        width: 280,
        ruleMetric: 'tasks',
        ruleOp: '==',
        ruleThreshold: 100,
      },
      {
        id: 'chr1',
        kind: 'chrono',
        title: 'Release Block',
        x: 920,
        y: 0,
        width: 280,
        chronoSeconds: 1500,
      },
    ];
    const wires: Wire[] = [
      { id: 'w1', fromNodeId: 'kb1', toNodeId: 'r1' },
      { id: 'w2', fromNodeId: 'r1', toNodeId: 'chr1' },
    ];

    const partialSig = computeNodeSignals('r1', nodes, wires);
    expect(partialSig.hasTaskSource).toBe(true);
    expect(partialSig.totalTasks).toBe(2);
    expect(partialSig.completedTasks).toBe(1);
    expect(partialSig.completionPct).toBe(50);
    expect(computeNodeSignals('chr1', nodes, wires).ruleTriggerActive).toBe(false);

    const shippedNodes = nodes.map((n) =>
      n.id === 'kb1'
        ? {
            ...n,
            kanbanCards: n.kanbanCards!.map((c) => ({ ...c, stage: 'done' as const })),
          }
        : n
    );
    expect(computeNodeSignals('r1', shippedNodes, wires).completionPct).toBe(100);
    expect(computeNodeSignals('chr1', shippedNodes, wires).ruleTriggerActive).toBe(true);
  });

  it('computes Cost Sheet Qty * Rate totals and feeds Chart & UPI Split', () => {
    const nodes: CanvasNode[] = [
      {
        id: 's1',
        kind: 'sheet',
        title: 'Infra Cost Sheet',
        x: 0,
        y: 0,
        width: 480,
        currency: '₹',
        sheetRows: [
          { id: 'r1', item: 'GPU Node', qty: 2, rate: 4500 },
          { id: 'r2', item: 'Domain', qty: 1, rate: 1000 },
        ],
      },
      { id: 'ch1', kind: 'chart', title: 'Cost Breakdown', x: 540, y: 0, width: 308 },
      { id: 'u1', kind: 'upi', title: 'Team Split', x: 540, y: 260, width: 308, splitCount: 2 },
    ];
    const wires: Wire[] = [
      { id: 'w1', fromNodeId: 's1', toNodeId: 'ch1' },
      { id: 'w2', fromNodeId: 's1', toNodeId: 'u1' },
    ];

    const chartSig = computeNodeSignals('ch1', nodes, wires);
    expect(chartSig.hasValueSource).toBe(true);
    expect(chartSig.totalBudget).toBe(10000);
    expect(chartSig.breakdown).toHaveLength(1);
    expect(chartSig.breakdown[0].amount).toBe(10000);
    expect(computeNodeSignals('u1', nodes, wires).totalBudget).toBe(10000);
  });

  it('validates and sanitizes Board, Sheet, and rejects unsafe javascript: Portal URLs', () => {
    const validated = validateWorkspacePayload({
      nodes: [
        {
          id: 'b1',
          kind: 'board',
          title: 'Ops Board',
          x: 0,
          y: 0,
          width: 520,
          kanbanCards: [
            { id: 'k1', title: 'Valid', stage: 'doing' },
            { id: 'k2', title: 'UnknownStage', stage: 'invalid_stage' },
          ],
        },
        {
          id: 's1',
          kind: 'sheet',
          title: 'Budget Sheet',
          x: 0,
          y: 300,
          width: 480,
          sheetRows: [{ id: 'r1', item: 'Server', qty: -5, rate: 500 }],
        },
        {
          id: 'p1',
          kind: 'portal',
          title: 'Tab Vault',
          x: 600,
          y: 0,
          width: 420,
          portalLinks: [
            { id: 'ok', label: 'Docs', url: 'https://react.dev', embed: true },
            { id: 'xss', label: 'Evil', url: 'javascript:alert(1)', embed: true },
          ],
        },
      ],
      wires: [],
    });

    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    const board = validated.data.nodes.find((n) => n.id === 'b1')!;
    expect(board.kanbanCards?.[0].stage).toBe('doing');
    expect(board.kanbanCards?.[1].stage).toBe('todo');

    const sheet = validated.data.nodes.find((n) => n.id === 's1')!;
    expect(sheet.sheetRows?.[0].qty).toBe(0);

    const portal = validated.data.nodes.find((n) => n.id === 'p1')!;
    expect(portal.portalLinks).toHaveLength(1);
    expect(portal.portalLinks?.[0].url).toBe('https://react.dev');
  });

  it('keeps Module Catalog, Workflow Recipes, Starter Workspace, and Presets valid', () => {
    expect(MODULE_CATALOG).toHaveLength(13);
    const presetIds = new Set(WORKSPACE_PRESETS.map((p) => p.id));
    for (const recipe of WORKFLOW_RECIPES) {
      expect(presetIds.has(recipe.presetId)).toBe(true);
    }
    expect(validateWorkspacePayload({ nodes: INITIAL_NODES, wires: INITIAL_WIRES }).ok).toBe(true);
    for (const preset of WORKSPACE_PRESETS) {
      expect(validateWorkspacePayload({ nodes: preset.nodes, wires: preset.wires }).ok).toBe(true);
    }
  });

  it('round-trips compact share QR payloads for complex workspaces cleanly', async () => {
    const hash = await encodeWorkspaceToHash(INITIAL_NODES, INITIAL_WIRES);
    expect(hash.length).toBeLessThan(2200);
    const decoded = await decodeWorkspaceFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.nodes).toHaveLength(INITIAL_NODES.length);
    expect(decoded?.wires).toHaveLength(INITIAL_WIRES.length);
  });

  it('computes Cost Sheet GST/Tax rollups, downstream wire propagation, and RFC 4180 CSV export', () => {
    const sheetNode: CanvasNode = {
      id: 's-tax',
      kind: 'sheet',
      title: 'Agency Invoice',
      x: 0,
      y: 0,
      width: 480,
      currency: '₹',
      sheetTaxPct: 18,
      sheetRows: [
        { id: 'r1', item: 'UI, UX & "Prototype"', qty: 2, rate: 5000 },
      ],
    };
    const upiNode: CanvasNode = {
      id: 'u-tax',
      kind: 'upi',
      title: 'Client QR',
      x: 520,
      y: 0,
      width: 308,
      upiVpa: 'studio@okaxis',
      splitCount: 1,
    };

    expect(computeSheetTotals(sheetNode)).toEqual({
      subtotal: 10000,
      taxPct: 18,
      taxAmount: 1800,
      total: 11800,
    });

    const sig = computeNodeSignals('u-tax', [sheetNode, upiNode], [
      { id: 'w1', fromNodeId: 's-tax', toNodeId: 'u-tax' },
    ]);
    expect(sig.totalBudget).toBe(11800);

    const csv = buildSheetCsv(sheetNode, 500);
    expect(csv).toContain('"UI, UX & ""Prototype""",2,5000,10000');
    expect(csv).toContain('Subtotal,,,10000');
    expect(csv).toContain('Tax (18%),,,1800');
    expect(csv).toContain('Grand Total,,,12300');

    const sanitized = validateWorkspacePayload({
      nodes: [{ ...sheetNode, sheetTaxPct: 250 }],
      wires: [],
    });
    expect(sanitized.ok).toBe(true);
    if (sanitized.ok) {
      expect(sanitized.data.nodes[0].sheetTaxPct).toBe(100);
    }
  });

  it('autoArrangeWorkspace lays out wired chains left-to-right and refits Zones cleanly', async () => {
    const { autoArrangeWorkspace } = await import('../utils/graph');
    const nodes: CanvasNode[] = [
      { id: 'z1', kind: 'zone', title: 'Flow', x: 0, y: 0, width: 500, height: 500 },
      // Deliberately overlapping stacked cards out of flow order
      { id: 'c', kind: 'upi', title: 'Total', x: 40, y: 80, width: 260, height: 180, upiVpa: 'a@upi', splitCount: 1 },
      { id: 'a', kind: 'ledger', title: 'Input A', x: 45, y: 85, width: 260, height: 180 },
      { id: 'b', kind: 'sheet', title: 'Sheet B', x: 50, y: 90, width: 280, height: 220, sheetRows: [] },
      { id: 'loose', kind: 'note', title: 'Loose Note', x: 620, y: 60, width: 240, height: 160 },
    ];
    const wires: Wire[] = [
      { id: 'w1', fromNodeId: 'a', toNodeId: 'b' },
      { id: 'w2', fromNodeId: 'b', toNodeId: 'c' },
    ];

    const tidied = autoArrangeWorkspace(nodes, wires, { a: 180, b: 220, c: 180, loose: 160 }, 24);
    const byId = Object.fromEntries(tidied.map((n) => [n.id, n]));

    // Wired chain is strictly left-to-right with breathing room
    expect(byId.a.x + byId.a.width).toBeLessThan(byId.b.x);
    expect(byId.b.x + byId.b.width).toBeLessThan(byId.c.x);
    expect(byId.a.x % 24).toBe(0);
    expect(byId.b.x % 24).toBe(0);

    // Enclosing zone contains a, b, c cleanly
    const z1 = byId.z1;
    expect(byId.a.x).toBeGreaterThanOrEqual(z1.x);
    expect(byId.c.x + byId.c.width).toBeLessThanOrEqual(z1.x + z1.width);
    expect(byId.b.y + 220).toBeLessThanOrEqual(z1.y + (z1.height || 0));

    // Ungrouped loose card does not overlap the zone vertically
    expect(byId.loose.y).toBeGreaterThanOrEqual(z1.y + (z1.height || 0));
  });
});
