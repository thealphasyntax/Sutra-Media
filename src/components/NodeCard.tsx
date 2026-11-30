import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  Check,
  Plus,
  Trash2,
  Play,
  Pause,
  RotateCcw,
  GripHorizontal,
  X,
  Minus,
  AlertTriangle,
  Lock,
  Delete,
  Zap,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  Download,
  GripVertical,
  ChevronDown,
  ChevronUp,
  Search,
  Link2,
} from 'lucide-react';
import {
  CanvasNode,
  KanbanStage,
  RuleMetric,
  RuleOperator,
  ThemeMode,
  Wire,
} from '../types/canvas';
import { sound } from '../utils/sound';
import {
  buildSheetCsv,
  computeNodeSignals,
  computeSheetTotals,
  evaluateRuleComparison,
  hasNodesInsideZone,
  resolveCalculatorInputValue,
  wouldCreateCycle,
} from '../utils/graph';
import {
  applyCalculatorInput,
  safeEvaluateExpression,
  sanitizeCalculatorExpression,
} from '../utils/mathEngine';
import { MdInlineSegment, parseMarkdownBlocks } from '../utils/markdown';
import { buildUpiUri, isPlaceholderUpiVpa, isValidUpiVpa } from '../utils/upi';
import { QrCodeSvg } from './QrCodeSvg';

interface NodeCardProps {
  node: CanvasNode;
  allNodes: CanvasNode[];
  wires: Wire[];
  nodeHeights: Record<string, number>;
  zoom: number;
  theme: ThemeMode;
  layoutMode?: 'canvas' | 'flow';
  collapsed?: boolean;
  focusDimmed?: boolean;
  onToggleCollapse?: (id: string) => void;
  isSelected: boolean;
  onSelect: (id: string, additive?: boolean) => void;
  onUpdate: (id: string, patch: Partial<CanvasNode>, recordHistory?: boolean) => void;
  onDelete: (id: string) => void;
  onDragStart: (e: React.PointerEvent, id: string) => void;
  onResizeStart: (e: React.PointerEvent, id: string) => void;
  onPortMouseDown: (e: React.PointerEvent, nodeId: string, portType: 'in' | 'out') => void;
  onPortMouseUp: (e: React.PointerEvent, nodeId: string, portType: 'in' | 'out') => void;
  onMeasure: (nodeId: string, height: number) => void;
  onNotify: (msg: string, type?: 'info' | 'error') => void;
  onNodeContextMenu: (e: React.MouseEvent, nodeId: string) => void;
  onConnectNodes?: (fromId: string, toId: string) => void;
  onRemoveWire?: (wireId: string) => void;
}

export const NodeCard: React.FC<NodeCardProps> = React.memo(({
  node,
  allNodes,
  wires,
  nodeHeights,
  zoom,
  theme,
  layoutMode = 'canvas',
  collapsed = false,
  focusDimmed = false,
  onToggleCollapse,
  isSelected,
  onSelect,
  onUpdate,
  onDelete,
  onDragStart,
  onResizeStart,
  onPortMouseDown,
  onPortMouseUp,
  onMeasure,
  onNotify,
  onNodeContextMenu,
  onConnectNodes,
  onRemoveWire,
}) => {
  const [newItemText, setNewItemText] = useState('');
  const [newLedgerLabel, setNewLedgerLabel] = useState('');
  const [newLedgerAmt, setNewLedgerAmt] = useState('');
  const [editingNote, setEditingNote] = useState(false);
  const [editingLedgerId, setEditingLedgerId] = useState<string | null>(null);
  const [editingLedgerAmt, setEditingLedgerAmt] = useState('');
  const [newBoardText, setNewBoardText] = useState('');
  const [newBoardStage, setNewBoardStage] = useState<KanbanStage>('todo');
  const [draggingKanbanId, setDraggingKanbanId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<KanbanStage | null>(null);
  const [editingKanbanId, setEditingKanbanId] = useState<string | null>(null);
  const [editingKanbanTitle, setEditingKanbanTitle] = useState('');
  const [newSheetItem, setNewSheetItem] = useState('');
  const [newSheetQty, setNewSheetQty] = useState('1');
  const [newSheetRate, setNewSheetRate] = useState('');
  const [newPortalTitle, setNewPortalTitle] = useState('');
  const [newPortalUrl, setNewPortalUrl] = useState('');
  const [portalUrlError, setPortalUrlError] = useState(false);
  const [showAllItems, setShowAllItems] = useState(false);
  const [itemFilter, setItemFilter] = useState('');
  const [flowBoardTab, setFlowBoardTab] = useState<'all' | KanbanStage>('all');
  const [connectOpen, setConnectOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  const isPaper = theme === 'paper';
  const isFlow = layoutMode === 'flow';
  const isOverview = !isFlow && zoom < 0.42;

  useEffect(() => {
    const el = cardRef.current;
    if (!el || node.kind === 'zone') return;

    const updateHeight = () => {
      onMeasure(node.id, el.offsetHeight);
    };

    updateHeight();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [node.id, node.kind, onMeasure]);

  useLayoutEffect(() => {
    const ta = noteRef.current;
    if (!ta || node.kind !== 'note' || isOverview) return;
    ta.style.height = 'auto';
    const nextH = Math.max(84, Math.min(480, ta.scrollHeight));
    ta.style.height = `${nextH}px`;
    ta.style.overflowY = ta.scrollHeight > 480 ? 'auto' : 'hidden';
  }, [node.kind, node.body, node.width, isOverview, editingNote]);

  const cardBg = isPaper ? 'bg-[#FFFFFF]' : 'bg-[#161614]';
  const cardBorder = isSelected
    ? 'border-[#E64815]'
    : isPaper
      ? 'border-[#E0DDD4]'
      : 'border-[#2A2A26]';
  const inkPrimary = isPaper ? 'text-[#141412]' : 'text-[#F2EFE9]';
  const inkMuted = isPaper ? 'text-[#737068]' : 'text-[#8E8B82]';
  const surfaceSubtle = isPaper ? 'bg-[#F7F5F0]' : 'bg-[#1F1F1C]';
  const addBtnCls = isPaper
    ? 'bg-[#141412] text-white hover:bg-[#E64815]'
    : 'bg-[#F2EFE9] text-[#141412] hover:bg-[#E64815] hover:text-white';
  const activeTabBtnCls = isPaper
    ? 'bg-[#141412] border-[#141412] text-white'
    : 'bg-[#F2EFE9] border-[#F2EFE9] text-[#141412]';
  const divider = isPaper ? 'border-[#ECE9E1]' : 'border-[#242420]';
  const subtleSurface = isPaper
    ? 'bg-[#F7F5F0] border-[#DCD8CE]'
    : 'bg-[#1F1F1C] border-[#2E2E29]';
  const inputSurface = isPaper
    ? 'bg-[#FFFFFF] border-[#DCD8CE] text-[#141412] focus:border-[#E64815]'
    : 'bg-[#171715] border-[#2E2E29] text-[#F2EFE9] focus:border-[#E64815]';

  // SURFACE (ZONE)
  if (node.kind === 'zone') {
    const isLocked = hasNodesInsideZone(node, allNodes, nodeHeights);

    return (
      <div
        style={{
          transform: `translate(${node.x}px, ${node.y}px)`,
          width: node.width,
          height: node.height || 420,
        }}
        className={`absolute top-0 left-0 rounded-lg border border-dashed transition-colors pointer-events-none ${
          isSelected
            ? 'border-[#E64815]/75'
            : isPaper
              ? 'border-[#C9C5BA]'
              : 'border-[#33332E]'
        } ${isPaper ? 'bg-[#EAE7DF]/35' : 'bg-[#1A1A17]/35'}`}
      >
        <div
          onPointerDown={(e) => {
            if (!isLocked) {
              e.stopPropagation();
              onSelect(node.id, e.shiftKey);
              onDragStart(e, node.id);
            }
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onNodeContextMenu(e, node.id);
          }}
          className={`pointer-events-auto flex items-center justify-between px-3.5 py-2 border-b border-dashed ${
            isPaper ? 'border-[#D5D1C7]' : 'border-[#2D2D28]'
          } ${isLocked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                isLocked ? 'bg-[#18794E]' : 'bg-[#E64815]'
              }`}
            />
            <input
              value={node.title}
              onChange={(e) => onUpdate(node.id, { title: e.target.value }, false)}
              onPointerDown={(e) => e.stopPropagation()}
              className={`font-mono-tech text-[11px] font-semibold tracking-wider uppercase bg-transparent outline-none w-64 ${inkMuted}`}
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`flex items-center gap-1 font-mono-tech text-[9.5px] ${inkMuted}`}
              title={
                isLocked
                  ? 'Surface position locked while it contains cards. Drag bottom-right corner to resize.'
                  : 'Empty surface — drag to move or resize bottom-right corner.'
              }
            >
              {isLocked && <Lock className="w-2.5 h-2.5 text-[#18794E]" />}
              {isLocked ? 'LOCKED' : 'DRAG / RESIZE'}
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(node.id);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`p-0.5 rounded hover:text-[#E64815] transition-colors ${inkMuted}`}
              title="Remove surface"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {!isLocked && (
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              onSelect(node.id, e.shiftKey);
              onDragStart(e, node.id);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onNodeContextMenu(e, node.id);
            }}
            className="pointer-events-auto w-full h-[calc(100%-36px)] cursor-grab active:cursor-grabbing"
          />
        )}

        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            onSelect(node.id, false);
            onResizeStart(e, node.id);
          }}
          title="Drag to resize surface"
          className="pointer-events-auto absolute bottom-0 right-0 w-7 h-7 flex items-end justify-end p-1.5 cursor-nwse-resize group z-20"
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            className={`${
              isPaper ? 'text-[#9E9B93]' : 'text-[#66635C]'
            } group-hover:text-[#E64815] transition-colors`}
          >
            <path
              d="M11 3L3 11M11 7L7 11"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    );
  }

  const incomingCount = wires.filter((w) => w.toNodeId === node.id).length;
  const outgoingCount = wires.filter((w) => w.fromNodeId === node.id).length;
  const signals = computeNodeSignals(node.id, allNodes, wires);

  // Live Calculator formula evaluation with upstream `IN` variable
  const calcInValue = resolveCalculatorInputValue(signals);

  const calcLiveEval =
    node.kind === 'calculator'
      ? safeEvaluateExpression(node.calcExpression ?? '0', { IN: calcInValue })
      : null;
  const liveCalcResult =
    calcLiveEval && calcLiveEval.ok ? calcLiveEval.value : node.calcResult ?? 0;

  // Rule Gate evaluation
  const ruleMetric: RuleMetric = node.ruleMetric || 'value';
  const ruleOp: RuleOperator = node.ruleOp || '>';
  const ruleThreshold = node.ruleThreshold ?? 0;
  const ruleActual =
    ruleMetric === 'tasks'
      ? signals.completionPct
      : ruleMetric === 'time'
        ? signals.activeTimerSecs
        : signals.totalBudget;
  const rulePassed =
    node.kind === 'rule' &&
    signals.sourceCount > 0 &&
    evaluateRuleComparison(ruleActual, ruleOp, ruleThreshold);

  const ruleMismatchTarget: RuleMetric | null =
    node.kind === 'rule' && signals.sourceCount > 0
      ? ruleMetric === 'tasks' && !signals.hasTaskSource && signals.hasValueSource
        ? 'value'
        : ruleMetric === 'tasks' && !signals.hasTaskSource && signals.hasChronoSource
          ? 'time'
          : ruleMetric === 'value' && !signals.hasValueSource && signals.hasTaskSource
            ? 'tasks'
            : ruleMetric === 'value' && !signals.hasValueSource && signals.hasChronoSource
              ? 'time'
              : null
      : null;

  const ownLedgerTotal =
    node.kind === 'ledger'
      ? (node.entries || []).reduce(
          (sum, e) => sum + (Number.isFinite(e.amount) ? e.amount : 0),
          0
        )
      : 0;
  const combinedLedgerTotal = ownLedgerTotal + signals.totalBudget;

  const sheetTotals =
    node.kind === 'sheet'
      ? computeSheetTotals(node)
      : { subtotal: 0, taxPct: 0, taxAmount: 0, total: 0 };
  const combinedSheetTotal = Math.round((sheetTotals.total + signals.totalBudget) * 100) / 100;

  const boardCards = node.kind === 'board' ? node.kanbanCards || [] : [];
  const boardDoneCount = boardCards.filter((c) => c.stage === 'done').length;
  const boardTotalCount = boardCards.length;
  const boardPct = boardTotalCount > 0 ? Math.round((boardDoneCount / boardTotalCount) * 100) : 0;

  const isOverBudget =
    node.kind === 'gauge' &&
    typeof node.budgetLimit === 'number' &&
    node.budgetLimit > 0 &&
    signals.totalBudget > node.budgetLimit;

  const splitCount = Math.max(1, node.splitCount ?? 1);
  const upiGrossAmount =
    signals.totalBudget > 0 ? signals.totalBudget : (node.fallbackAmount ?? 0);
  const upiPerPerson = Math.round((upiGrossAmount / splitCount) * 100) / 100;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const wordCount = (node.body || '').split(/\s+/).filter(Boolean).length;
  const headerSummary =
    node.kind === 'ledger'
      ? `${node.currency || '₹'}${combinedLedgerTotal.toLocaleString('en-IN')}`
      : node.kind === 'sheet'
        ? `${node.currency || '₹'}${combinedSheetTotal.toLocaleString('en-IN')}`
        : node.kind === 'board'
          ? `${boardDoneCount}/${boardTotalCount} DONE`
          : node.kind === 'portal'
            ? `${(node.portalLinks || []).length} TABS`
            : node.kind === 'calculator'
              ? liveCalcResult.toLocaleString('en-IN')
              : node.kind === 'checklist'
                ? `${(node.items || []).filter((i) => i.done).length}/${(node.items || []).length} DONE`
                : node.kind === 'chrono'
                  ? formatTimer(node.chronoRemaining ?? 1500)
                  : node.kind === 'rule'
                    ? signals.sourceCount === 0
                      ? 'NO INPUT'
                      : rulePassed
                        ? 'UNLOCKED'
                        : 'WAITING'
                    : node.kind === 'upi'
                      ? `₹${upiPerPerson.toLocaleString('en-IN')} × ${splitCount}`
                      : node.kind === 'gauge' || node.kind === 'chart'
                        ? signals.totalBudget > 0
                          ? `₹${signals.totalBudget.toLocaleString('en-IN')}`
                          : signals.hasTaskSource
                            ? `${signals.completionPct}% DONE`
                            : 'READY'
                        : `${wordCount} WORDS`;

  const renderFilterInput = (totalItems: number, noun: string) =>
    isFlow && totalItems > 6 ? (
      <div
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${inputSurface}`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <Search className={`w-3.5 h-3.5 shrink-0 ${inkMuted}`} />
        <input
          value={itemFilter}
          onChange={(e) => setItemFilter(e.target.value)}
          placeholder={`Filter ${totalItems} ${noun}...`}
          className="flex-1 min-w-0 bg-transparent text-[12px] outline-none"
        />
        {itemFilter && (
          <button
            type="button"
            onClick={() => setItemFilter('')}
            className={`p-0.5 rounded hover:text-[#E64815] ${inkMuted}`}
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
    ) : null;

  const renderSliceToggle = (shownCount: number, totalCount: number, noun: string) =>
    isFlow && !itemFilter.trim() && totalCount > shownCount ? (
      <button
        type="button"
        onClick={() => setShowAllItems((v) => !v)}
        className={`w-full py-1.5 px-2.5 rounded-lg border border-dashed font-mono-tech text-[10.5px] font-medium transition-colors ${
          isPaper
            ? 'border-[#D5D1C7] text-[#6F6D66] hover:border-[#E64815] hover:text-[#E64815]'
            : 'border-[#33332E] text-[#8E8B82] hover:border-[#E64815] hover:text-[#E64815]'
        }`}
      >
        Show all {totalCount} {noun} (+{totalCount - shownCount} more)
      </button>
    ) : isFlow && !itemFilter.trim() && showAllItems && totalCount > 5 ? (
      <button
        type="button"
        onClick={() => setShowAllItems(false)}
        className={`w-full py-1 px-2.5 rounded-lg font-mono-tech text-[10px] transition-colors ${inkMuted} hover:text-[#E64815]`}
      >
        Show fewer {noun}
      </button>
    ) : null;
  const vpaValid = isValidUpiVpa(node.upiVpa || '');
  const isSampleVpa = isPlaceholderUpiVpa(node.upiVpa || '');
  const upiLockAmount = node.upiLockAmount !== false;
  const upiUri =
    vpaValid && upiPerPerson > 0
      ? buildUpiUri(
          node.upiVpa || '',
          node.upiName || '',
          upiPerPerson,
          '',
          upiLockAmount
        )
      : '';

  // Calculator keypad handler supporting `IN`
  const handleCalcKey = (key: string) => {
    sound.click(key === '=' ? 840 : 620);
    const out = applyCalculatorInput(
      node.calcExpression || '0',
      key,
      calcInValue,
      node.calcResult ?? 0
    );
    if (out.error) {
      onNotify(`Calculator: ${out.error}`, 'error');
      return;
    }
    if (out.commit) sound.snap();
    onUpdate(
      node.id,
      { calcExpression: out.calcExpression, calcResult: out.calcResult },
      out.commit
    );
  };

  return (
    <div
      ref={cardRef}
      style={{
        ...(isFlow
          ? { width: '100%' }
          : { transform: `translate(${node.x}px, ${node.y}px)`, width: node.width }),
        boxShadow: isSelected
          ? isPaper
            ? '0 0 0 1px rgba(230, 72, 21, 0.35), 0 8px 20px rgba(20, 20, 18, 0.08)'
            : '0 0 0 1px rgba(230, 72, 21, 0.45), 0 10px 24px rgba(0, 0, 0, 0.5)'
          : isPaper
            ? '0 1px 2px rgba(20, 20, 18, 0.05), 0 4px 12px rgba(20, 20, 18, 0.03)'
            : '0 1px 3px rgba(0, 0, 0, 0.35), 0 6px 16px rgba(0, 0, 0, 0.25)',
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        onSelect(node.id, e.shiftKey);
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onSelect(node.id, false);
        onNodeContextMenu(e, node.id);
      }}
      className={`group/card ${
        isFlow ? 'relative w-full' : 'absolute top-0 left-0'
      } rounded-lg border transition-[box-shadow,opacity,border-color] duration-150 ${cardBg} ${cardBorder} ${
        isOverBudget
          ? 'border-l-[2.5px] border-l-[#DC2626]'
          : rulePassed
            ? 'border-l-[2.5px] border-l-[#18794E]'
            : ''
      } ${!isFlow && focusDimmed ? 'opacity-40 hover:opacity-100' : 'opacity-100'} z-10`}
    >
      {/* Left Input Port */}
      {!isFlow && (
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            onPortMouseDown(e, node.id, 'in');
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onPortMouseUp(e, node.id, 'in');
          }}
          title="Input Signal Port"
          className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center cursor-crosshair group z-20"
        >
          <div
            className={`w-2 h-2 rounded-[2px] border transition-all duration-150 ${
              incomingCount > 0
                ? 'bg-[#E64815] border-[#E64815] rotate-45 scale-105'
                : `${
                    isPaper ? 'bg-[#FFFFFF] border-[#A3A096]' : 'bg-[#161614] border-[#5E5B53]'
                  } opacity-70 group-hover/card:opacity-100 group-hover:scale-125 group-hover:border-[#E64815]`
            }`}
          />
        </div>
      )}

      {/* Right Output Port */}
      {!isFlow && (
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            onPortMouseDown(e, node.id, 'out');
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onPortMouseUp(e, node.id, 'out');
          }}
          title="Drag wire to connect"
          className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center cursor-crosshair group z-20"
        >
          <div
            className={`w-2 h-2 rounded-[2px] border transition-all duration-150 ${
              outgoingCount > 0
                ? 'bg-[#18794E] border-[#18794E] rotate-45 scale-105'
                : `${
                    isPaper ? 'bg-[#FFFFFF] border-[#E64815]' : 'bg-[#161614] border-[#E64815]'
                  } opacity-75 group-hover/card:opacity-100 group-hover:scale-125`
            }`}
          />
        </div>
      )}

      {/* Header Bar */}
      <div
        onPointerDown={(e) => {
          onSelect(node.id, e.shiftKey);
          if (!isFlow) onDragStart(e, node.id);
        }}
        className={`flex items-center justify-between px-3.5 py-2 ${
          isFlow && collapsed ? '' : `border-b ${divider}`
        } ${isFlow ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {!isFlow && (
            <GripHorizontal className={`w-3.5 h-3.5 shrink-0 opacity-40 ${inkMuted}`} />
          )}
          <input
            value={node.title}
            onChange={(e) => onUpdate(node.id, { title: e.target.value }, false)}
            onPointerDown={(e) => e.stopPropagation()}
            className={`text-[13px] font-semibold tracking-tight bg-transparent outline-none truncate w-full ${inkPrimary}`}
          />
        </div>
        <div className="flex items-center gap-1.5 shrink-0 ml-2">
          {isFlow && collapsed ? (
            <span className="font-mono-tech text-[10.5px] font-bold text-[#E64815] px-1">
              {headerSummary}
            </span>
          ) : (
            <span
              className={`font-mono-tech text-[9.5px] font-medium tracking-[0.06em] uppercase ${inkMuted} opacity-75`}
            >
              {node.tag || node.kind}
            </span>
          )}
          {isFlow && onToggleCollapse && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                sound.click(620);
                onToggleCollapse(node.id);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`p-1 rounded-md transition-colors ${inkMuted} hover:text-[#E64815]`}
              title={collapsed ? 'Expand card' : 'Collapse card'}
            >
              {collapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          {onConnectNodes && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                sound.click(640);
                setConnectOpen((v) => !v);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`p-1 rounded-md transition-colors ${
                connectOpen
                  ? 'bg-[#E64815]/15 text-[#E64815]'
                  : `${isFlow ? 'opacity-80' : 'opacity-0 group-hover/card:opacity-75'} hover:!opacity-100 hover:text-[#E64815] ${inkMuted}`
              }`}
              title="Connect or manage wires (1-tap)"
            >
              <Link2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              sound.click(400);
              onDelete(node.id);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className={`p-0.5 rounded ${
              isFlow ? 'opacity-60' : 'opacity-0 group-hover/card:opacity-60'
            } hover:!opacity-100 hover:text-[#E64815] transition-all ${inkMuted}`}
            title="Delete node"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 1-Tap Signal Connect / Unlink Panel */}
      {connectOpen && !(isFlow && collapsed) && onConnectNodes && (() => {
        const outWires = wires.filter((w) => w.fromNodeId === node.id);
        const inWires = wires.filter((w) => w.toNodeId === node.id);
        const eligibleTargets = allNodes.filter(
          (t) =>
            t.id !== node.id &&
            t.kind !== 'zone' &&
            !outWires.some((w) => w.toNodeId === t.id) &&
            !wouldCreateCycle(wires, node.id, t.id)
        );

        return (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className={`px-4 py-2.5 border-b ${divider} ${surfaceSubtle} space-y-2`}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#E64815]">
                Wire Connections
              </span>
              <button
                type="button"
                onClick={() => setConnectOpen(false)}
                className={`p-0.5 rounded hover:text-[#E64815] ${inkMuted}`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            {(inWires.length > 0 || outWires.length > 0) && (
              <div className="flex flex-wrap gap-1.5">
                {inWires.map((w) => {
                  const srcTitle = allNodes.find((n) => n.id === w.fromNodeId)?.title || 'Card';
                  return (
                    <span
                      key={w.id}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono-tech text-[10px] ${inputSurface}`}
                    >
                      <span className="text-[#E64815]">← {srcTitle}</span>
                      {onRemoveWire && (
                        <button
                          type="button"
                          onClick={() => onRemoveWire(w.id)}
                          className="text-red-500 hover:opacity-80"
                          title="Disconnect"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </span>
                  );
                })}
                {outWires.map((w) => {
                  const dstTitle = allNodes.find((n) => n.id === w.toNodeId)?.title || 'Card';
                  return (
                    <span
                      key={w.id}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono-tech text-[10px] ${inputSurface}`}
                    >
                      <span className="text-[#18794E]">→ {dstTitle}</span>
                      {onRemoveWire && (
                        <button
                          type="button"
                          onClick={() => onRemoveWire(w.id)}
                          className="text-red-500 hover:opacity-80"
                          title="Disconnect"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            <div className="space-y-1">
              <div className={`font-mono-tech text-[9.5px] uppercase ${inkMuted}`}>
                Connect output to →
              </div>
              {eligibleTargets.length === 0 ? (
                <div className={`text-[11px] ${inkMuted}`}>
                  All compatible cards already linked or no other cards on board.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {eligibleTargets.map((target) => (
                    <button
                      key={target.id}
                      type="button"
                      onClick={() => {
                        onConnectNodes(node.id, target.id);
                        setConnectOpen(false);
                      }}
                      className={`px-2 py-1 rounded border text-[11px] font-medium transition-colors hover:border-[#E64815] ${inputSurface} ${inkPrimary}`}
                    >
                      + {target.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Overview Mode when zoomed far out: executive KPI summary */}
      {isFlow && collapsed ? null : isOverview ? (
        <div className="p-4 flex flex-col items-center justify-center text-center gap-1.5">
          <span className={`text-sm font-bold truncate max-w-full ${inkPrimary}`}>
            {node.title}
          </span>
          <span className="font-mono-tech text-base font-bold text-[#E64815]">
            {headerSummary}
          </span>
        </div>
      ) : (
        <div className="p-4">
          {/* 1. NOTE NODE (Markdown reading view + click-to-edit + live wired signal strip) */}
          {node.kind === 'note' && (
            <div className="space-y-2">
              {editingNote || !(node.body || '').trim() ? (
                <textarea
                  ref={noteRef}
                  autoFocus={editingNote}
                  value={node.body || ''}
                  onChange={(e) => onUpdate(node.id, { body: e.target.value }, false)}
                  onBlur={() => setEditingNote(false)}
                  onPointerDown={(e) => e.stopPropagation()}
                  rows={3}
                  placeholder="Write notes, # headings, **bold**, or bullet lists..."
                  className={`w-full resize-none overflow-hidden bg-transparent outline-none text-[12.5px] leading-relaxed ${inkPrimary} placeholder:opacity-40`}
                />
              ) : (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setEditingNote(true)}
                  className={`cursor-text text-[12.5px] leading-relaxed space-y-1 min-h-[84px] ${inkPrimary}`}
                >
                  {(() => {
                    const allBlocks = parseMarkdownBlocks(node.body || '');
                    const visibleBlocks =
                      isFlow && !showAllItems && allBlocks.length > 6
                        ? allBlocks.slice(0, 6)
                        : allBlocks;
                    return visibleBlocks.map((block, bIdx) => {
                      const renderInline = (segs: MdInlineSegment[]) =>
                        segs.map((seg, sIdx) => {
                          if (seg.type === 'bold') {
                            return (
                              <strong key={sIdx} className="font-semibold">
                                {seg.text}
                              </strong>
                            );
                          }
                          if (seg.type === 'code') {
                            return (
                              <code
                                key={sIdx}
                                className={`font-mono-tech text-[11px] px-1 py-0.5 rounded ${surfaceSubtle}`}
                              >
                                {seg.text}
                              </code>
                            );
                          }
                          if (seg.type === 'link') {
                            return (
                              <a
                                key={sIdx}
                                href={seg.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="text-[#E64815] underline underline-offset-2 hover:opacity-80 break-all"
                              >
                                {seg.text}
                              </a>
                            );
                          }
                          return <React.Fragment key={sIdx}>{seg.text}</React.Fragment>;
                        });

                      if (block.type === 'spacer') {
                        return <div key={bIdx} className="h-2" />;
                      }
                      if (block.type === 'heading') {
                        const cls =
                          block.level === 1
                            ? 'text-[14px] font-bold tracking-tight pt-0.5'
                            : block.level === 2
                              ? 'text-[13px] font-semibold pt-0.5'
                              : 'text-[12.5px] font-semibold uppercase tracking-wide';
                        return (
                          <div key={bIdx} className={cls}>
                            {renderInline(block.segments)}
                          </div>
                        );
                      }
                      if (block.type === 'bullet') {
                        return (
                          <div key={bIdx} className="flex items-start gap-1.5 pl-0.5">
                            <span className="text-[#E64815] font-bold select-none">•</span>
                            <span className="flex-1 min-w-0 break-words">
                              {renderInline(block.segments)}
                            </span>
                          </div>
                        );
                      }
                      return (
                        <p key={bIdx} className="break-words">
                          {renderInline(block.segments)}
                        </p>
                      );
                    });
                  })()}
                </div>
              )}
              {isFlow && !editingNote && parseMarkdownBlocks(node.body || '').length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllItems((v) => !v)}
                  className={`font-mono-tech text-[10.5px] font-medium text-[#E64815] hover:underline`}
                >
                  {showAllItems ? 'Show less' : `Read full note (${wordCount} words)`}
                </button>
              )}
              {signals.sourceCount > 0 && (
                <div
                  className={`px-2 py-1.5 rounded border border-dashed font-mono-tech text-[10px] flex flex-wrap items-center gap-2 ${
                    isPaper ? 'border-[#D5D1C7]' : 'border-[#2E2E29]'
                  } text-[#18794E]`}
                >
                  <span>● LINKED:</span>
                  {signals.totalBudget > 0 && (
                    <span>₹{signals.totalBudget.toLocaleString('en-IN')}</span>
                  )}
                  {signals.hasTaskSource && <span>{signals.completionPct}% DONE</span>}
                  {signals.hasChronoSource && <span>{signals.activeTimerSecs}s</span>}
                  {signals.hasRuleSource && (
                    <span>{signals.ruleTriggerActive ? 'PASS' : 'HOLD'}</span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2. CHECKLIST NODE */}
          {node.kind === 'checklist' && (() => {
            const allItems = node.items || [];
            const q = isFlow ? itemFilter.trim().toLowerCase() : '';
            const matchingItems = q
              ? allItems.filter((it) => it.label.toLowerCase().includes(q))
              : allItems;
            const shownItems =
              isFlow && !q && !showAllItems ? matchingItems.slice(0, 5) : matchingItems;

            return (
            <div className="space-y-2">
              {renderFilterInput(allItems.length, 'tasks')}
              {shownItems.map((item) => (
                <div
                  key={item.id}
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`group flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg ${surfaceSubtle} transition-colors`}
                >
                  <button
                    onClick={() => {
                      sound.click(item.done ? 520 : 840);
                      const updated = allItems.map((it) =>
                        it.id === item.id ? { ...it, done: !it.done } : it
                      );
                      onUpdate(node.id, { items: updated }, true);
                    }}
                    className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition-colors ${
                      item.done
                        ? 'bg-[#18794E] border-[#18794E] text-white'
                        : isPaper
                          ? 'border-[#C5C2B8] bg-white'
                          : 'border-[#3E3E38] bg-[#161614]'
                    }`}
                  >
                    {item.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </button>
                  <input
                    value={item.label}
                    onChange={(e) => {
                      const updated = allItems.map((it) =>
                        it.id === item.id ? { ...it, label: e.target.value } : it
                      );
                      onUpdate(node.id, { items: updated }, false);
                    }}
                    className={`flex-1 min-w-0 bg-transparent outline-none text-[12.5px] transition-all ${
                      item.done ? `line-through opacity-45 ${inkMuted}` : inkPrimary
                    }`}
                  />
                  <button
                    onClick={() => {
                      sound.click(400);
                      onUpdate(
                        node.id,
                        { items: allItems.filter((it) => it.id !== item.id) },
                        true
                      );
                    }}
                    className={`${
                      isFlow ? 'opacity-60' : 'opacity-0 group-hover:opacity-70'
                    } hover:!opacity-100 hover:text-[#E64815] ${inkMuted}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {renderSliceToggle(shownItems.length, matchingItems.length, 'tasks')}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newItemText.trim()) return;
                  sound.snap();
                  onUpdate(
                    node.id,
                    {
                      items: [
                        ...(node.items || []),
                        { id: `chk-${Date.now()}`, label: newItemText.trim(), done: false },
                      ],
                    },
                    true
                  );
                  setNewItemText('');
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="flex items-center gap-1.5 pt-1"
              >
                <input
                  value={newItemText}
                  onChange={(e) => setNewItemText(e.target.value)}
                  placeholder="Add item..."
                  className={`flex-1 text-[12px] px-2 py-1 rounded border outline-none bg-transparent ${
                    isPaper ? 'border-[#E0DDD4]' : 'border-[#2A2A26]'
                  } ${inkPrimary}`}
                />
                <button
                  type="submit"
                  className={`p-1 rounded transition-colors ${addBtnCls}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>

              {signals.sourceCount > 0 && (
                <div
                  className={`px-2 py-1 rounded border border-dashed font-mono-tech text-[10px] flex items-center justify-between ${
                    isPaper ? 'border-[#D5D1C7]' : 'border-[#2E2E29]'
                  } text-[#18794E]`}
                >
                  <span>● LINKED SIGNAL</span>
                  <span>
                    {signals.ruleTriggerActive
                      ? 'TRIGGER PASS'
                      : signals.totalBudget > 0
                        ? `₹${signals.totalBudget.toLocaleString('en-IN')}`
                        : `${signals.activeTimerSecs}s`}
                  </span>
                </div>
              )}
            </div>
            );
          })()}

          {/* 3. LEDGER NODE */}
          {node.kind === 'ledger' && (() => {
            const allEntries = node.entries || [];
            const q = isFlow ? itemFilter.trim().toLowerCase() : '';
            const matchingEntries = q
              ? allEntries.filter((e) => e.label.toLowerCase().includes(q))
              : allEntries;
            const shownEntries =
              isFlow && !q && !showAllItems ? matchingEntries.slice(0, 5) : matchingEntries;

            return (
            <div className="space-y-2">
              {renderFilterInput(allEntries.length, 'entries')}
              {shownEntries.map((entry) => {
                const isEditingAmt = editingLedgerId === entry.id;
                const commitLedgerAmount = () => {
                  const res = safeEvaluateExpression(editingLedgerAmt || '0');
                  setEditingLedgerId(null);
                  if (!res.ok) {
                    onNotify(`Math error: ${res.error}`, 'error');
                    return;
                  }
                  if (res.value !== entry.amount) {
                    const updated = allEntries.map((it) =>
                      it.id === entry.id ? { ...it, amount: res.value } : it
                    );
                    onUpdate(node.id, { entries: updated }, true);
                  }
                };

                return (
                  <div
                    key={entry.id}
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg ${surfaceSubtle}`}
                  >
                    <input
                      value={entry.label}
                      onChange={(e) => {
                        const updated = allEntries.map((it) =>
                          it.id === entry.id ? { ...it, label: e.target.value } : it
                        );
                        onUpdate(node.id, { entries: updated }, false);
                      }}
                      className={`flex-1 min-w-0 bg-transparent outline-none text-[12px] ${inkPrimary}`}
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isEditingAmt ? (
                        <input
                          autoFocus
                          value={editingLedgerAmt}
                          onChange={(e) => setEditingLedgerAmt(e.target.value)}
                          onBlur={commitLedgerAmount}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitLedgerAmount();
                            } else if (e.key === 'Escape') {
                              setEditingLedgerId(null);
                            }
                          }}
                          className={`w-20 text-right font-mono-tech text-[12px] font-medium px-1 rounded border outline-none bg-transparent ${
                            isPaper ? 'border-[#E64815]' : 'border-[#E64815]'
                          } ${inkPrimary}`}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLedgerId(entry.id);
                            setEditingLedgerAmt(String(entry.amount));
                          }}
                          className={`font-mono-tech text-[12px] font-medium hover:text-[#E64815] transition-colors ${inkPrimary}`}
                        >
                          {node.currency || '₹'}
                          {entry.amount.toLocaleString('en-IN')}
                        </button>
                      )}
                      <button
                        onClick={() => {
                          sound.click(400);
                          onUpdate(
                            node.id,
                            { entries: allEntries.filter((e) => e.id !== entry.id) },
                            true
                          );
                        }}
                        className={`${
                          isFlow ? 'opacity-60' : 'opacity-0 group-hover:opacity-70'
                        } hover:!opacity-100 hover:text-[#E64815] ${inkMuted}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {renderSliceToggle(shownEntries.length, matchingEntries.length, 'entries')}

              {signals.totalBudget > 0 && (
                <div
                  className={`flex items-center justify-between px-2 py-1 rounded border border-dashed ${
                    isPaper ? 'border-[#D5D1C7]' : 'border-[#2E2E29]'
                  }`}
                >
                  <span className="font-mono-tech text-[10px] text-[#18794E]">
                    + PIPED SIGNAL
                  </span>
                  <span className="font-mono-tech text-[11.5px] font-medium text-[#18794E]">
                    +{node.currency || '₹'}
                    {signals.totalBudget.toLocaleString('en-IN')}
                  </span>
                </div>
              )}

              <div className={`flex items-center justify-between pt-2 mt-1 border-t ${divider}`}>
                <span className={`font-mono-tech text-[10px] uppercase ${inkMuted}`}>Total</span>
                <span className="font-mono-tech text-[13px] font-semibold text-[#E64815]">
                  {node.currency || '₹'}
                  {combinedLedgerTotal.toLocaleString('en-IN')}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newLedgerLabel.trim() || !newLedgerAmt.trim()) return;
                  const evalRes = safeEvaluateExpression(newLedgerAmt);
                  if (!evalRes.ok) {
                    onNotify(`Math error: ${evalRes.error}`, 'error');
                    return;
                  }
                  sound.snap();
                  onUpdate(
                    node.id,
                    {
                      entries: [
                        ...(node.entries || []),
                        {
                          id: `led-${Date.now()}`,
                          label: newLedgerLabel.trim(),
                          amount: evalRes.value,
                        },
                      ],
                    },
                    true
                  );
                  setNewLedgerLabel('');
                  setNewLedgerAmt('');
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="flex items-center gap-1 pt-1"
              >
                <input
                  value={newLedgerLabel}
                  onChange={(e) => setNewLedgerLabel(e.target.value)}
                  placeholder="Item"
                  className={`w-[44%] text-[11.5px] px-2 py-1 rounded border outline-none bg-transparent ${
                    isPaper ? 'border-[#E0DDD4]' : 'border-[#2A2A26]'
                  } ${inkPrimary}`}
                />
                <input
                  value={newLedgerAmt}
                  onChange={(e) => setNewLedgerAmt(e.target.value)}
                  placeholder="Amount"
                  type="text"
                  className={`w-[44%] font-mono-tech text-[11.5px] px-2 py-1 rounded border outline-none bg-transparent ${
                    isPaper ? 'border-[#E0DDD4]' : 'border-[#2A2A26]'
                  } ${inkPrimary}`}
                />
                <button
                  type="submit"
                  className={`p-1 rounded transition-colors shrink-0 ${addBtnCls}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
            );
          })()}

          {/* 4. BRAUN-STYLE HARDWARE CALCULATOR NODE (WITH LIVE `IN` PIPING) */}
          {node.kind === 'calculator' && (
            <div className="space-y-3" onPointerDown={(e) => e.stopPropagation()}>
              {signals.sourceCount > 0 && (
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#18794E]/10 text-[#18794E] font-mono-tech text-[10px]">
                  <span>PIPED IN</span>
                  <span className="font-bold">
                    {signals.totalBudget > 0
                      ? `₹${calcInValue.toLocaleString('en-IN')}`
                      : signals.hasChronoSource
                        ? `${calcInValue}s`
                        : `${calcInValue}%`}
                  </span>
                </div>
              )}

              <div className={`p-3.5 rounded-xl ${surfaceSubtle} text-right space-y-1`}>
                <input
                  value={node.calcExpression ?? '0'}
                  onChange={(e) => {
                    const expr = sanitizeCalculatorExpression(e.target.value);
                    const res = safeEvaluateExpression(expr || '0', { IN: calcInValue });
                    onUpdate(
                      node.id,
                      {
                        calcExpression: expr,
                        calcResult: res.ok ? res.value : node.calcResult ?? 0,
                      },
                      false
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCalcKey('=');
                    }
                  }}
                  className={`w-full text-right font-mono-tech text-[11.5px] bg-transparent outline-none ${inkMuted}`}
                />
                <div className={`font-mono-tech text-2xl font-bold tracking-tight truncate ${inkPrimary}`}>
                  {liveCalcResult.toLocaleString('en-IN')}
                </div>
              </div>

              {/* Quick Formula Chips */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleCalcKey('IN')}
                  className="px-2.5 py-1.5 rounded-md bg-[#18794E]/12 text-[#18794E] font-mono-tech text-[10px] font-bold hover:bg-[#18794E]/20"
                  title="Insert wired upstream IN value"
                >
                  IN
                </button>
                <button
                  onClick={() => {
                    sound.snap();
                    const expr = 'IN * 1.18';
                    const res = safeEvaluateExpression(expr, { IN: calcInValue });
                    onUpdate(
                      node.id,
                      { calcExpression: expr, calcResult: res.ok ? res.value : 0 },
                      true
                    );
                  }}
                  className={`flex-1 py-1.5 rounded-md font-mono-tech text-[10px] ${surfaceSubtle} ${inkMuted} hover:text-[#E64815]`}
                >
                  +18% GST
                </button>
                <button
                  onClick={() => {
                    sound.snap();
                    const expr = 'IN * 0.9';
                    const res = safeEvaluateExpression(expr, { IN: calcInValue });
                    onUpdate(
                      node.id,
                      { calcExpression: expr, calcResult: res.ok ? res.value : 0 },
                      true
                    );
                  }}
                  className={`flex-1 py-1.5 rounded-md font-mono-tech text-[10px] ${surfaceSubtle} ${inkMuted} hover:text-[#E64815]`}
                >
                  -10% DISC
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {[
                  'C', '(', ')', '/',
                  '7', '8', '9', '*',
                  '4', '5', '6', '-',
                  '1', '2', '3', '+',
                  '0', '.', 'BACK', '=',
                ].map((k) => {
                  const isOp = ['/', '*', '-', '+', '(', ')'].includes(k);
                  const isEq = k === '=';
                  const isClear = k === 'C';
                  return (
                    <button
                      key={k}
                      onClick={() => handleCalcKey(k)}
                      className={`h-9 rounded-lg font-mono-tech text-xs font-semibold flex items-center justify-center transition-all active:scale-95 ${
                        isEq
                          ? 'bg-[#E64815] text-white hover:opacity-90'
                          : isClear
                            ? 'bg-[#DC2626]/12 text-[#DC2626] hover:bg-[#DC2626]/20'
                            : isOp
                              ? isPaper
                                ? 'bg-[#ECE9E1] text-[#141412] hover:bg-[#E2DFD7]'
                                : 'bg-[#262622] text-[#F2EFE9] hover:bg-[#32322C]'
                              : `${surfaceSubtle} ${inkPrimary} hover:opacity-80`
                      }`}
                    >
                      {k === 'BACK' ? <Delete className="w-3.5 h-3.5" /> : k}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. GAUGE / TELEMETRY NODE */}
          {node.kind === 'gauge' && (
            <div className="space-y-2.5">
              {signals.sourceCount === 0 ? (
                <div
                  className={`p-3 rounded border border-dashed text-center ${
                    isPaper ? 'border-[#D5D1C7]' : 'border-[#33332E]'
                  }`}
                >
                  <p className={`text-[11.5px] ${inkMuted}`}>
                    Awaiting wired input
                  </p>
                </div>
              ) : (
                <>
                  {signals.totalTasks > 0 && (
                    <div className={`p-2.5 rounded ${surfaceSubtle}`}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className={`font-mono-tech text-[10px] uppercase ${inkMuted}`}>
                          Completion
                        </span>
                        <span className={`font-mono-tech text-[13px] font-semibold ${inkPrimary}`}>
                          {signals.completionPct}% ({signals.completedTasks}/{signals.totalTasks})
                        </span>
                      </div>
                      <div
                        className={`w-full h-1.5 rounded-full overflow-hidden ${
                          isPaper ? 'bg-[#E2DFD7]' : 'bg-[#2C2C28]'
                        }`}
                      >
                        <div
                          className="h-full bg-[#18794E] transition-all duration-300"
                          style={{ width: `${signals.completionPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {signals.totalBudget > 0 && (
                    <div
                      className={`p-2.5 rounded ${
                        isOverBudget ? 'bg-[#DC2626]/10' : surfaceSubtle
                      } space-y-1.5`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`font-mono-tech text-[10px] uppercase ${inkMuted}`}>
                          Wired Total
                        </span>
                        <span
                          className={`font-mono-tech text-[15px] font-bold ${
                            isOverBudget ? 'text-[#DC2626]' : 'text-[#E64815]'
                          }`}
                        >
                          ₹{signals.totalBudget.toLocaleString('en-IN')}
                        </span>
                      </div>

                      <div
                        onPointerDown={(e) => e.stopPropagation()}
                        className="flex items-center justify-between gap-2 pt-1"
                      >
                        <span className={`font-mono-tech text-[10px] ${inkMuted}`}>
                          Limit (₹)
                        </span>
                        <input
                          type="number"
                          placeholder="Optional"
                          value={node.budgetLimit ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Number(e.target.value) : undefined;
                            onUpdate(node.id, { budgetLimit: val }, false);
                          }}
                          className={`w-24 text-right font-mono-tech text-[11px] px-1.5 py-0.5 rounded border outline-none bg-transparent ${
                            isOverBudget
                              ? 'border-[#DC2626] text-[#DC2626]'
                              : isPaper
                                ? 'border-[#D8D5CC]'
                                : 'border-[#32322C]'
                          } ${inkPrimary}`}
                        />
                      </div>

                      {isOverBudget && (
                        <div className="flex items-center gap-1 text-[10.5px] font-medium text-[#DC2626]">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>
                            Exceeds limit by ₹
                            {(signals.totalBudget - (node.budgetLimit || 0)).toLocaleString(
                              'en-IN'
                            )}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {signals.hasChronoSource && (
                    <div className={`p-2.5 rounded ${surfaceSubtle} flex items-center justify-between`}>
                      <span className={`font-mono-tech text-[10px] uppercase ${inkMuted}`}>
                        Focus Elapsed
                      </span>
                      <span className={`font-mono-tech text-[13px] font-semibold ${inkPrimary}`}>
                        {formatTimer(signals.activeTimerSecs)}
                      </span>
                    </div>
                  )}

                  <div className={`flex items-center justify-between text-[10px] font-mono-tech ${inkMuted}`}>
                    <span>LINKED CARDS: {signals.sourceCount}</span>
                    <span className={isOverBudget ? 'text-[#DC2626]' : 'text-[#18794E]'}>
                      {isOverBudget ? '● OVER CAP' : '● LIVE SYNC'}
                    </span>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 6. CHRONO / FOCUS HARDWARE TIMER NODE */}
          {node.kind === 'chrono' && (
            <div className="space-y-3">
              <div className={`p-3 rounded ${surfaceSubtle} flex items-center justify-between`}>
                <div>
                  <span className={`font-mono-tech text-[10px] uppercase block ${inkMuted}`}>
                    {node.chronoRunning ? 'RUNNING' : 'STANDBY'}
                  </span>
                  <span className={`font-mono-tech text-2xl font-bold tracking-tight ${inkPrimary}`}>
                    {formatTimer(node.chronoRemaining ?? 1500)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => {
                      sound.snap();
                      onUpdate(node.id, { chronoRunning: !node.chronoRunning }, false);
                    }}
                    className={`w-8 h-8 rounded flex items-center justify-center transition-colors ${
                      node.chronoRunning
                        ? 'bg-[#E64815] text-white'
                        : isPaper
                          ? 'bg-[#141412] text-white'
                          : 'bg-[#F2EFE9] text-[#141412]'
                    }`}
                  >
                    {node.chronoRunning ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5 ml-0.5" />
                    )}
                  </button>
                  <button
                    onClick={() => {
                      sound.click(500);
                      onUpdate(
                        node.id,
                        {
                          chronoRunning: false,
                          chronoRemaining: node.chronoSeconds ?? 1500,
                        },
                        false
                      );
                    }}
                    className={`w-8 h-8 rounded border flex items-center justify-center ${
                      isPaper ? 'border-[#D5D1C7]' : 'border-[#33332E]'
                    } ${inkMuted} hover:text-[#E64815]`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
                {[
                  { label: '15m', sec: 900 },
                  { label: '25m', sec: 1500 },
                  { label: '45m', sec: 2700 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    onClick={() => {
                      sound.click(650);
                      onUpdate(
                        node.id,
                        {
                          chronoSeconds: preset.sec,
                          chronoRemaining: preset.sec,
                          chronoRunning: false,
                        },
                        true
                      );
                    }}
                    className={`flex-1 font-mono-tech text-[10px] py-1 rounded border transition-colors ${
                      node.chronoSeconds === preset.sec
                        ? 'border-[#E64815] text-[#E64815]'
                        : `${isPaper ? 'border-[#E0DDD4]' : 'border-[#2A2A26]'} ${inkMuted}`
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {signals.sourceCount > 0 && (
                <div
                  className={`px-2 py-1 rounded border border-dashed font-mono-tech text-[10px] flex items-center justify-between ${
                    signals.ruleTriggerActive
                      ? 'border-[#18794E] text-[#18794E]'
                      : isPaper
                        ? 'border-[#D5D1C7] text-[#737068]'
                        : 'border-[#2E2E29] text-[#8E8B82]'
                  }`}
                >
                  <span>AUTO-TRIGGER</span>
                  <span>{signals.ruleTriggerActive ? '● ACTIVE' : '○ WAITING'}</span>
                </div>
              )}
            </div>
          )}

          {/* 7. LIVE UPI SPLIT & SCANNABLE QR NODE */}
          {node.kind === 'upi' && (
            <div className="space-y-3" onPointerDown={(e) => e.stopPropagation()}>
              <div className="space-y-2">
                <input
                  value={node.upiVpa || ''}
                  onChange={(e) => onUpdate(node.id, { upiVpa: e.target.value }, false)}
                  placeholder="yourname@okaxis"
                  className={`w-full font-mono-tech text-[12px] px-3 py-2 rounded-lg border outline-none bg-transparent ${
                    node.upiVpa && !vpaValid
                      ? 'border-[#DC2626]'
                      : isSampleVpa
                        ? 'border-[#D97706]'
                        : isPaper
                          ? 'border-[#E0DDD4]'
                          : 'border-[#2A2A26]'
                  } ${inkPrimary}`}
                />
                {isSampleVpa && (
                  <div className="px-2.5 py-1.5 rounded-md bg-[#D97706]/10 text-[#D97706] text-[10.5px] leading-snug">
                    Sample UPI ID — enter your own UPI ID to receive payments
                  </div>
                )}
                <input
                  value={node.upiName || ''}
                  onChange={(e) => onUpdate(node.id, { upiName: e.target.value }, false)}
                  placeholder="Recipient name (optional)"
                  className={`w-full text-[12px] px-3 py-1.5 rounded-lg border outline-none bg-transparent ${
                    isPaper ? 'border-[#E0DDD4]' : 'border-[#2A2A26]'
                  } ${inkPrimary}`}
                />

                <div className="flex items-center gap-2">
                  <div className={`flex-1 flex items-center justify-between px-3 py-2 rounded-lg ${surfaceSubtle}`}>
                    <span className={`text-[11.5px] ${inkMuted}`}>Split</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          sound.click(550);
                          onUpdate(node.id, { splitCount: Math.max(1, splitCount - 1) }, true);
                        }}
                        className={`w-5 h-5 rounded border flex items-center justify-center ${
                          isPaper ? 'border-[#D5D1C7] bg-white' : 'border-[#33332E] bg-[#161614]'
                        } ${inkPrimary}`}
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className={`font-mono-tech text-xs font-semibold w-4 text-center ${inkPrimary}`}>
                        {splitCount}
                      </span>
                      <button
                        onClick={() => {
                          sound.click(720);
                          onUpdate(node.id, { splitCount: Math.min(50, splitCount + 1) }, true);
                        }}
                        className={`w-5 h-5 rounded border flex items-center justify-center ${
                          isPaper ? 'border-[#D5D1C7] bg-white' : 'border-[#33332E] bg-[#161614]'
                        } ${inkPrimary}`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {signals.totalBudget === 0 && (
                    <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
                      isPaper ? 'border-[#E0DDD4]' : 'border-[#2A2A26]'
                    }`}>
                      <span className={`text-[11px] ${inkMuted}`}>₹</span>
                      <input
                        type="number"
                        value={node.fallbackAmount || ''}
                        onChange={(e) =>
                          onUpdate(
                            node.id,
                            { fallbackAmount: Math.max(0, Number(e.target.value) || 0) },
                            false
                          )
                        }
                        placeholder="500"
                        className={`w-16 text-right font-mono-tech text-[12px] outline-none bg-transparent ${inkPrimary}`}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className={`px-3.5 py-2.5 rounded-lg ${surfaceSubtle} flex items-center justify-between`}>
                <span className={`font-mono-tech text-[10px] uppercase ${inkMuted}`}>
                  {splitCount > 1 ? 'Per Person' : 'Payable'}
                </span>
                <span className="font-mono-tech text-base font-bold text-[#E64815]">
                  ₹{upiPerPerson.toLocaleString('en-IN')}
                </span>
              </div>

              {upiUri ? (
                <div className="flex flex-col items-center pt-1.5 space-y-2.5">
                  <div className={isSampleVpa ? 'opacity-85' : ''}>
                    <QrCodeSvg value={upiUri} size={140} />
                  </div>
                  <span
                    className={`font-mono-tech text-[9.5px] ${
                      isSampleVpa ? 'text-[#D97706]' : inkMuted
                    }`}
                  >
                    {isSampleVpa
                      ? 'SAMPLE PREVIEW • ENTER REAL UPI ID'
                      : upiLockAmount
                        ? `FIXED SPLIT • ₹${upiPerPerson.toLocaleString('en-IN')}`
                        : `OPEN AMOUNT • ENTER ₹${upiPerPerson.toLocaleString('en-IN')}`}
                  </span>
                  <div className="flex items-center gap-2">
                    {!isSampleVpa && (
                      <a
                        href={upiUri}
                        className="text-[10.5px] font-mono-tech px-2.5 py-1 rounded-md bg-[#E64815] text-white hover:opacity-90 transition-opacity"
                      >
                        Pay ₹{upiPerPerson.toLocaleString('en-IN')}
                      </a>
                    )}
                    <button
                      onClick={() => {
                        sound.click(640);
                        onUpdate(node.id, { upiLockAmount: !upiLockAmount }, true);
                      }}
                      className={`text-[10.5px] font-mono-tech px-2.5 py-1 rounded-md border transition-colors ${
                        !upiLockAmount
                          ? 'border-[#E64815] text-[#E64815]'
                          : `${isPaper ? 'border-[#D5D1C7]' : 'border-[#33332E]'} ${inkMuted}`
                      }`}
                      title="Toggle between fixed split amount (am=) and open amount if a specific P2P scanner restricts locked amounts"
                    >
                      {upiLockAmount ? 'Open Amount' : 'Lock Split'}
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={`p-2.5 rounded border border-dashed text-center text-[11px] ${
                    isPaper ? 'border-[#D5D1C7]' : 'border-[#33332E]'
                  } ${inkMuted}`}
                >
                  {!vpaValid
                    ? 'Enter a valid UPI ID (e.g. name@upi)'
                    : 'Wire a Ledger or enter an amount'}
                </div>
              )}
            </div>
          )}

          {/* 8. PROPORTIONAL BREAKDOWN CHART NODE */}
          {node.kind === 'chart' && (
            <div className="space-y-3">
              {signals.breakdown.length === 0 ? (
                <div
                  className={`p-3 rounded border border-dashed text-center ${
                    isPaper ? 'border-[#D5D1C7]' : 'border-[#33332E]'
                  }`}
                >
                  <p className={`text-[11.5px] ${inkMuted}`}>
                    No numeric inputs
                  </p>
                </div>
              ) : (
                <>
                  <div className="w-full h-3 rounded-full overflow-hidden flex gap-0.5">
                    {signals.breakdown.map((slice) => (
                      <div
                        key={slice.id}
                        style={{
                          width: `${Math.max(4, slice.pct)}%`,
                          backgroundColor: slice.color,
                        }}
                        className="h-full transition-all duration-300"
                        title={`${slice.title}: ${slice.pct}%`}
                      />
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    {signals.breakdown.map((slice) => (
                      <div
                        key={slice.id}
                        className={`flex items-center justify-between px-2 py-1.5 rounded ${surfaceSubtle}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: slice.color }}
                          />
                          <span className={`text-[12px] truncate ${inkPrimary}`}>
                            {slice.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 ml-2">
                          <span className={`font-mono-tech text-[11px] ${inkMuted}`}>
                            {slice.pct}%
                          </span>
                          <span className={`font-mono-tech text-[11.5px] font-semibold ${inkPrimary}`}>
                            ₹{slice.amount.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* 9. CONDITIONAL LOGIC RULE GATE NODE */}
          {node.kind === 'rule' && (
            <div className="space-y-3" onPointerDown={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-2">
                <select
                  value={ruleMetric}
                  style={{ colorScheme: isPaper ? 'light' : 'dark' }}
                  onChange={(e) =>
                    onUpdate(node.id, { ruleMetric: e.target.value as RuleMetric }, true)
                  }
                  className={`flex-1 text-[12px] font-medium px-2.5 py-2 rounded-lg border outline-none ${surfaceSubtle} ${
                    isPaper ? 'border-[#E0DDD4]' : 'border-[#2A2A26]'
                  } ${inkPrimary}`}
                >
                  <option value="value">IF Budget (₹)</option>
                  <option value="tasks">IF Done (%)</option>
                  <option value="time">IF Timer (s)</option>
                </select>

                <select
                  value={ruleOp}
                  style={{ colorScheme: isPaper ? 'light' : 'dark' }}
                  onChange={(e) =>
                    onUpdate(node.id, { ruleOp: e.target.value as RuleOperator }, true)
                  }
                  className={`w-14 font-mono-tech text-xs font-bold px-1.5 py-2 rounded-lg border outline-none text-center ${surfaceSubtle} ${
                    isPaper ? 'border-[#E0DDD4]' : 'border-[#2A2A26]'
                  } ${inkPrimary}`}
                >
                  {['>', '>=', '<', '<=', '=='].map((op) => (
                    <option key={op} value={op}>
                      {op}
                    </option>
                  ))}
                </select>

                <input
                  type="number"
                  value={ruleThreshold}
                  onChange={(e) =>
                    onUpdate(node.id, { ruleThreshold: Number(e.target.value) || 0 }, false)
                  }
                  className={`w-[84px] text-right font-mono-tech text-xs px-2.5 py-2 rounded-lg border outline-none bg-transparent ${
                    isPaper ? 'border-[#E0DDD4]' : 'border-[#2A2A26]'
                  } ${inkPrimary}`}
                />
              </div>

              <div
                className={`p-3 rounded-lg flex items-center justify-between ${
                  rulePassed
                    ? 'bg-[#18794E]/12 text-[#18794E]'
                    : surfaceSubtle
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Zap
                    className={`w-3.5 h-3.5 ${
                      rulePassed ? 'text-[#18794E]' : inkMuted
                    }`}
                  />
                  <span
                    className={`font-mono-tech text-[11px] font-bold ${
                      rulePassed ? 'text-[#18794E]' : inkMuted
                    }`}
                  >
                    {signals.sourceCount === 0
                      ? 'NO INPUT'
                      : rulePassed
                        ? 'UNLOCKED'
                        : 'WAITING'}
                  </span>
                </div>
                <span className={`font-mono-tech text-xs font-semibold ${inkPrimary}`}>
                  {ruleMetric === 'tasks'
                    ? `${ruleActual}%`
                    : ruleMetric === 'time'
                      ? `${ruleActual}s`
                      : `₹${ruleActual.toLocaleString('en-IN')}`}
                </span>
              </div>

              {ruleMismatchTarget && (
                <button
                  onClick={() => {
                    sound.snap();
                    onUpdate(node.id, { ruleMetric: ruleMismatchTarget }, true);
                  }}
                  className="w-full py-1 px-2 rounded bg-[#E64815]/10 text-[#E64815] font-mono-tech text-[10px] font-medium hover:bg-[#E64815]/18 transition-colors"
                >
                  Match: {ruleMismatchTarget.toUpperCase()}
                </button>
              )}
            </div>
          )}

          {/* 10. SPRINT BOARD (3-column Kanban workflow with Drag-and-Drop) */}
          {node.kind === 'board' && (() => {
            const stages: { key: KanbanStage; label: string; accent: string }[] = [
              { key: 'todo', label: 'To Do', accent: isPaper ? '#6F6D66' : '#8E8B82' },
              { key: 'doing', label: 'Doing', accent: '#E64815' },
              { key: 'done', label: 'Done', accent: '#18794E' },
            ];

            const moveCard = (cardId: string, dir: -1 | 1) => {
              const order: KanbanStage[] = ['todo', 'doing', 'done'];
              const nextCards = boardCards.map((c) => {
                if (c.id !== cardId) return c;
                const nextIdx = Math.max(0, Math.min(2, order.indexOf(c.stage) + dir));
                return { ...c, stage: order[nextIdx] };
              });
              sound.snap();
              onUpdate(node.id, { kanbanCards: nextCards }, true);
            };

            const moveCardToStage = (cardId: string, nextStage: KanbanStage) => {
              const targetCard = boardCards.find((c) => c.id === cardId);
              if (!targetCard || targetCard.stage === nextStage) return;
              const nextCards = boardCards.map((c) =>
                c.id === cardId ? { ...c, stage: nextStage } : c
              );
              sound.snap();
              onUpdate(node.id, { kanbanCards: nextCards }, true);
            };

            const commitCardTitle = (cardId: string) => {
              const trimmed = editingKanbanTitle.trim();
              setEditingKanbanId(null);
              if (!trimmed) return;
              const nextCards = boardCards.map((c) =>
                c.id === cardId ? { ...c, title: trimmed.slice(0, 140) } : c
              );
              onUpdate(node.id, { kanbanCards: nextCards }, true);
            };

            const addBoardCard = () => {
              const text = newBoardText.trim();
              if (!text) return;
              const nextCards = [
                ...boardCards,
                {
                  id: `kb-${Date.now()}`,
                  title: text.slice(0, 140),
                  stage: newBoardStage,
                },
              ];
              sound.click(680);
              onUpdate(node.id, { kanbanCards: nextCards }, true);
              setNewBoardText('');
            };

            const removeBoardCard = (cardId: string) => {
              sound.click(480);
              onUpdate(
                node.id,
                { kanbanCards: boardCards.filter((c) => c.id !== cardId) },
                true
              );
            };

            const q = isFlow ? itemFilter.trim().toLowerCase() : '';
            const flowFilteredCards = isFlow
              ? boardCards.filter((c) => {
                  if (flowBoardTab !== 'all' && c.stage !== flowBoardTab) return false;
                  if (q && !c.title.toLowerCase().includes(q)) return false;
                  return true;
                })
              : boardCards;
            const flowShownCards =
              isFlow && !q && !showAllItems
                ? flowFilteredCards.slice(0, 5)
                : flowFilteredCards;

            return (
              <div className="space-y-3" onPointerDown={(e) => e.stopPropagation()}>
                {isFlow ? (
                  <>
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                      {(
                        [
                          { key: 'all' as const, label: `All (${boardCards.length})` },
                          {
                            key: 'todo' as const,
                            label: `To Do (${boardCards.filter((c) => c.stage === 'todo').length})`,
                          },
                          {
                            key: 'doing' as const,
                            label: `Doing (${boardCards.filter((c) => c.stage === 'doing').length})`,
                          },
                          {
                            key: 'done' as const,
                            label: `Done (${boardCards.filter((c) => c.stage === 'done').length})`,
                          },
                        ]
                      ).map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => {
                            sound.click(620);
                            setFlowBoardTab(tab.key);
                          }}
                          className={`px-2.5 py-1 rounded-md font-mono-tech text-[10px] font-semibold shrink-0 border transition-colors ${
                            flowBoardTab === tab.key
                              ? activeTabBtnCls
                              : `${subtleSurface} ${inkMuted}`
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {renderFilterInput(boardCards.length, 'cards')}

                    {flowShownCards.length === 0 ? (
                      <div
                        className={`rounded-md border p-4 text-center text-[11px] ${subtleSurface} ${inkMuted}`}
                      >
                        No cards in this stage.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {flowShownCards.map((c) => {
                          const stageColor =
                            c.stage === 'done'
                              ? '#18794E'
                              : c.stage === 'doing'
                                ? '#E64815'
                                : isPaper
                                  ? '#6F6D66'
                                  : '#8E8B82';
                          const stageLabel =
                            c.stage === 'done'
                              ? 'DONE'
                              : c.stage === 'doing'
                                ? 'DOING'
                                : 'TO DO';

                          return (
                            <div
                              key={c.id}
                              className={`rounded-lg p-2.5 border flex items-center justify-between gap-2 ${
                                isPaper
                                  ? 'bg-[#F8F7F3] border-[#E4E0D6]'
                                  : 'bg-[#1D1D1A] border-[#2C2C27]'
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <span
                                  className="inline-block font-mono-tech text-[9px] font-bold px-1.5 py-0.5 rounded"
                                  style={{
                                    color: stageColor,
                                    backgroundColor: `${stageColor}18`,
                                  }}
                                >
                                  {stageLabel}
                                </span>
                                {editingKanbanId === c.id ? (
                                  <input
                                    autoFocus
                                    value={editingKanbanTitle}
                                    onChange={(e) => setEditingKanbanTitle(e.target.value)}
                                    onBlur={() => commitCardTitle(c.id)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        commitCardTitle(c.id);
                                      } else if (e.key === 'Escape') {
                                        setEditingKanbanId(null);
                                      }
                                    }}
                                    className={`w-full text-[12px] font-medium px-2 py-1 rounded border outline-none ${inputSurface}`}
                                  />
                                ) : (
                                  <div
                                    onClick={() => {
                                      setEditingKanbanId(c.id);
                                      setEditingKanbanTitle(c.title);
                                    }}
                                    className={`text-[12px] leading-snug font-medium break-words ${
                                      c.stage === 'done' ? `line-through ${inkMuted}` : inkPrimary
                                    }`}
                                  >
                                    {c.title}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  onClick={() => moveCard(c.id, -1)}
                                  disabled={c.stage === 'todo'}
                                  title="Previous stage"
                                  className={`p-1.5 rounded border disabled:opacity-25 ${inputSurface}`}
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => moveCard(c.id, 1)}
                                  disabled={c.stage === 'done'}
                                  title="Next stage"
                                  className={`p-1.5 rounded border disabled:opacity-25 ${inputSurface}`}
                                >
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => removeBoardCard(c.id)}
                                  title="Delete card"
                                  className="p-1.5 rounded text-red-500 hover:bg-red-500/10"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {renderSliceToggle(flowShownCards.length, flowFilteredCards.length, 'cards')}
                  </>
                ) : (
                  <div className={`grid gap-2 ${node.width < 380 ? 'grid-cols-1' : 'grid-cols-3'}`}>
                    {stages.map((col) => {
                      const colCards = boardCards.filter((c) => c.stage === col.key);
                      const isDropTarget = dragOverStage === col.key && draggingKanbanId !== null;
                      return (
                        <div
                          key={col.key}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragOverStage !== col.key) setDragOverStage(col.key);
                          }}
                          onDragLeave={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                              setDragOverStage((curr) => (curr === col.key ? null : curr));
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const droppedId = draggingKanbanId || e.dataTransfer.getData('text/plain');
                            setDraggingKanbanId(null);
                            setDragOverStage(null);
                            if (droppedId) moveCardToStage(droppedId, col.key);
                          }}
                          className={`rounded-md p-2 border flex flex-col gap-1.5 min-h-[120px] max-h-[260px] overflow-y-auto transition-all ${subtleSurface} ${
                            isDropTarget ? 'ring-1 ring-[#E64815] bg-[#E64815]/5' : ''
                          }`}
                        >
                          <div className={`flex items-center justify-between pb-1 border-b ${divider}`}>
                            <span
                              className="font-mono-tech text-[10px] font-bold uppercase tracking-wider"
                              style={{ color: col.accent }}
                            >
                              {col.label}
                            </span>
                            <span className={`font-mono-tech text-[10px] ${inkMuted}`}>
                              {colCards.length}
                            </span>
                          </div>

                          {colCards.length === 0 ? (
                            <div className={`text-[10.5px] py-4 text-center opacity-50 ${inkMuted}`}>
                              {isDropTarget ? 'Drop here' : 'Empty'}
                            </div>
                          ) : (
                            colCards.map((c) => (
                              <div
                                key={c.id}
                                draggable={editingKanbanId !== c.id}
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  e.dataTransfer.setData('text/plain', c.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                  setDraggingKanbanId(c.id);
                                }}
                                onDragEnd={() => {
                                  setDraggingKanbanId(null);
                                  setDragOverStage(null);
                                }}
                                className={`group rounded p-2 border transition-all cursor-grab active:cursor-grabbing ${
                                  draggingKanbanId === c.id ? 'opacity-45 scale-[0.98]' : ''
                                } ${
                                  isPaper
                                    ? 'bg-white border-[#E4E0D6] hover:border-[#CBC6B8]'
                                    : 'bg-[#171715] border-[#2C2C27] hover:border-[#3D3D37]'
                                }`}
                              >
                                {editingKanbanId === c.id ? (
                                  <input
                                    autoFocus
                                    value={editingKanbanTitle}
                                    onChange={(e) => setEditingKanbanTitle(e.target.value)}
                                    onBlur={() => commitCardTitle(c.id)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        commitCardTitle(c.id);
                                      } else if (e.key === 'Escape') {
                                        setEditingKanbanId(null);
                                      }
                                    }}
                                    className={`w-full text-[11.5px] leading-snug font-medium px-1.5 py-0.5 rounded border outline-none ${inputSurface}`}
                                  />
                                ) : (
                                  <div className="flex items-start gap-1">
                                    <GripVertical className={`w-3 h-3 mt-0.5 shrink-0 opacity-30 group-hover:opacity-75 ${inkMuted}`} />
                                    <div
                                      onDoubleClick={() => {
                                        setEditingKanbanId(c.id);
                                        setEditingKanbanTitle(c.title);
                                      }}
                                      title="Drag card across columns or double-click to edit"
                                      className={`text-[11.5px] leading-snug font-medium break-words flex-1 ${
                                        c.stage === 'done' ? `line-through ${inkMuted}` : inkPrimary
                                      }`}
                                    >
                                      {c.title}
                                    </div>
                                  </div>
                                )}
                                <div className={`flex items-center justify-between mt-1.5 pt-1 border-t ${divider}`}>
                                  <div className="flex items-center gap-0.5">
                                    <button
                                      onClick={() => moveCard(c.id, -1)}
                                      disabled={c.stage === 'todo'}
                                      title="Move left"
                                      className={`p-0.5 rounded transition-colors disabled:opacity-20 ${
                                        isPaper ? 'hover:bg-[#F3F1EC]' : 'hover:bg-[#262622]'
                                      }`}
                                    >
                                      <ChevronLeft className="w-3 h-3" />
                                    </button>
                                    <button
                                      onClick={() => moveCard(c.id, 1)}
                                      disabled={c.stage === 'done'}
                                      title="Move right"
                                      className={`p-0.5 rounded transition-colors disabled:opacity-20 ${
                                        isPaper ? 'hover:bg-[#F3F1EC]' : 'hover:bg-[#262622]'
                                      }`}
                                    >
                                      <ChevronRight className="w-3 h-3" />
                                    </button>
                                  </div>
                                  <button
                                    onClick={() => removeBoardCard(c.id)}
                                    title="Delete card"
                                    className="opacity-60 sm:opacity-0 group-hover:opacity-100 p-0.5 rounded text-red-500 hover:bg-red-500/10 transition-opacity"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <select
                    value={newBoardStage}
                    style={{ colorScheme: isPaper ? 'light' : 'dark' }}
                    onChange={(e) => setNewBoardStage(e.target.value as KanbanStage)}
                    className={`rounded px-1.5 py-1.5 text-[11px] font-mono-tech outline-none border ${inputSurface}`}
                  >
                    <option value="todo">To Do</option>
                    <option value="doing">Doing</option>
                    <option value="done">Done</option>
                  </select>
                  <input
                    value={newBoardText}
                    onChange={(e) => setNewBoardText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addBoardCard();
                      }
                    }}
                    placeholder="Add task card to column..."
                    className={`flex-1 min-w-0 rounded px-2.5 py-1.5 text-[12px] outline-none border ${inputSurface}`}
                  />
                  <button
                    onClick={addBoardCard}
                    className={`px-2.5 py-1.5 rounded transition-colors flex items-center justify-center shrink-0 ${addBtnCls}`}
                    title="Add card"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div
                  className={`flex items-center justify-between pt-2 border-t ${
                    isPaper ? 'border-[#ECE9E1]' : 'border-[#242420]'
                  }`}
                >
                  <span className={`font-mono-tech text-[10px] ${inkMuted}`}>
                    {boardDoneCount}/{boardTotalCount} SHIPPED
                  </span>
                  <span
                    className={`font-mono-tech text-[11px] font-bold ${
                      boardPct === 100 ? 'text-[#18794E]' : 'text-[#E64815]'
                    }`}
                  >
                    {boardPct}% DONE
                  </span>
                </div>
              </div>
            );
          })()}

          {/* 11. COST SHEET (Structured Multi-Column Table) */}
          {node.kind === 'sheet' && (() => {
            const rows = node.sheetRows || [];
            const currency = node.currency || '₹';

            const updateSheetRow = (
              rowId: string,
              patch: Partial<{ item: string; qty: number; rate: number }>,
              recordHistory = false
            ) => {
              const nextRows = rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r));
              onUpdate(node.id, { sheetRows: nextRows }, recordHistory);
            };

            const addSheetRow = () => {
              const item = newSheetItem.trim();
              const qty = Math.max(0, Number.parseFloat(newSheetQty) || 1);
              const rate = Math.max(0, Number.parseFloat(newSheetRate) || 0);
              if (!item && rate <= 0) return;
              const nextRows = [
                ...rows,
                {
                  id: `sr-${Date.now()}`,
                  item: (item || 'Line item').slice(0, 80),
                  qty,
                  rate,
                },
              ];
              sound.click(680);
              onUpdate(node.id, { sheetRows: nextRows }, true);
              setNewSheetItem('');
              setNewSheetQty('1');
              setNewSheetRate('');
            };

            const removeSheetRow = (rowId: string) => {
              sound.click(480);
              onUpdate(
                node.id,
                { sheetRows: rows.filter((r) => r.id !== rowId) },
                true
              );
            };

            const exportCsv = () => {
              const csv = buildSheetCsv(node, signals.totalBudget);
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              const slug = (node.title || 'cost-sheet')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '') || 'cost-sheet';
              a.href = url;
              a.download = `${slug}.csv`;
              a.click();
              URL.revokeObjectURL(url);
              sound.snap();
              onNotify(`Exported ${slug}.csv`);
            };

            return (
              <div className="space-y-2.5" onPointerDown={(e) => e.stopPropagation()}>
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    {(['₹', '$', '€'] as const).map((sym) => (
                      <button
                        key={sym}
                        onClick={() => {
                          sound.click(540);
                          onUpdate(node.id, { currency: sym }, true);
                        }}
                        className={`px-2 py-0.5 rounded font-mono-tech text-[11px] font-semibold border transition-colors ${
                          currency === sym
                            ? activeTabBtnCls
                            : `${subtleSurface} ${inkMuted}`
                        }`}
                      >
                        {sym}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      value={sheetTotals.taxPct}
                      style={{ colorScheme: isPaper ? 'light' : 'dark' }}
                      onChange={(e) => {
                        sound.click(600);
                        onUpdate(
                          node.id,
                          { sheetTaxPct: Number(e.target.value) || 0 },
                          true
                        );
                      }}
                      title="Apply GST / Tax percentage"
                      className={`px-1.5 py-0.5 rounded font-mono-tech text-[10.5px] font-semibold border outline-none ${inputSurface}`}
                    >
                      <option value={0}>No Tax</option>
                      <option value={5}>+5% GST</option>
                      <option value={12}>+12% GST</option>
                      <option value={18}>+18% GST</option>
                      <option value={28}>+28% GST</option>
                    </select>

                    <button
                      onClick={exportCsv}
                      title="Export Cost Sheet as CSV"
                      className={`px-2 py-0.5 rounded font-mono-tech text-[10.5px] font-medium border flex items-center gap-1 transition-colors hover:border-[#E64815] ${inputSurface} ${inkPrimary}`}
                    >
                      <Download className="w-3 h-3 text-[#E64815]" />
                      CSV
                    </button>
                  </div>
                </div>

                {signals.totalBudget > 0 && (
                  <div className="font-mono-tech text-[10px] text-[#18794E] font-medium">
                    +{currency}
                    {signals.totalBudget.toLocaleString('en-IN')} WIRED IN
                  </div>
                )}

                {renderFilterInput(rows.length, 'rows')}

                {(() => {
                  const q = isFlow ? itemFilter.trim().toLowerCase() : '';
                  const matchingRows = q
                    ? rows.filter((r) => r.item.toLowerCase().includes(q))
                    : rows;
                  const visibleRows =
                    isFlow && !q && !showAllItems
                      ? matchingRows.slice(0, 5)
                      : matchingRows;

                  return (
                    <>
                <div className={`rounded-md border overflow-hidden ${subtleSurface}`}>
                  <div
                    className={`grid grid-cols-[1fr_42px_62px_66px_20px] sm:grid-cols-[1fr_52px_74px_76px_22px] gap-1.5 px-2.5 py-1.5 border-b font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider ${
                      isPaper
                        ? 'bg-[#EFECE4] border-[#DCD8CE] text-[#6F6D66]'
                        : 'bg-[#22221E] border-[#2E2E29] text-[#8E8B82]'
                    }`}
                  >
                    <span>Item</span>
                    <span className="text-right">Qty</span>
                    <span className="text-right">Rate</span>
                    <span className="text-right">Total</span>
                    <span />
                  </div>

                  <div
                    className={`${isFlow ? '' : 'max-h-[240px] overflow-y-auto'} divide-y ${
                      isPaper ? 'divide-[#ECE9E1]' : 'divide-[#242420]'
                    }`}
                  >
                    {visibleRows.length === 0 ? (
                      <div className={`px-3 py-4 text-center text-[11px] ${inkMuted}`}>
                        {rows.length === 0
                          ? 'Add rows below to calculate totals.'
                          : 'No matching rows.'}
                      </div>
                    ) : (
                      visibleRows.map((r) => {
                        const rowTotal = Math.round((r.qty || 0) * (r.rate || 0) * 100) / 100;
                        return (
                          <div
                            key={r.id}
                            className="group grid grid-cols-[1fr_42px_62px_66px_20px] sm:grid-cols-[1fr_52px_74px_76px_22px] gap-1.5 px-2.5 py-1.5 items-center"
                          >
                            <input
                              value={r.item}
                              onChange={(e) =>
                                updateSheetRow(r.id, { item: e.target.value.slice(0, 80) }, false)
                              }
                              onBlur={() => onUpdate(node.id, { sheetRows: rows }, true)}
                              className={`w-full min-w-0 bg-transparent text-[12px] outline-none ${inkPrimary}`}
                            />
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={r.qty}
                              onChange={(e) =>
                                updateSheetRow(
                                  r.id,
                                  { qty: Math.max(0, Number.parseFloat(e.target.value) || 0) },
                                  false
                                )
                              }
                              onBlur={() => onUpdate(node.id, { sheetRows: rows }, true)}
                              className={`w-full bg-transparent text-right font-mono-tech text-[11.5px] outline-none ${inkPrimary}`}
                            />
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={r.rate}
                              onChange={(e) =>
                                updateSheetRow(
                                  r.id,
                                  { rate: Math.max(0, Number.parseFloat(e.target.value) || 0) },
                                  false
                                )
                              }
                              onBlur={() => onUpdate(node.id, { sheetRows: rows }, true)}
                              className={`w-full bg-transparent text-right font-mono-tech text-[11.5px] outline-none ${inkPrimary}`}
                            />
                            <span
                              className={`text-right font-mono-tech text-[11.5px] font-semibold truncate ${inkPrimary}`}
                            >
                              {currency}
                              {rowTotal.toLocaleString('en-IN')}
                            </span>
                            <button
                              onClick={() => removeSheetRow(r.id)}
                              title="Remove row"
                              className="opacity-60 sm:opacity-0 group-hover:opacity-100 p-0.5 rounded text-red-500 hover:bg-red-500/10 transition-opacity"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
                {renderSliceToggle(visibleRows.length, matchingRows.length, 'rows')}
                    </>
                  );
                })()}

                <div className="grid grid-cols-[1fr_44px_64px_32px] sm:grid-cols-[1fr_52px_74px_34px] gap-1.5">
                  <input
                    value={newSheetItem}
                    onChange={(e) => setNewSheetItem(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSheetRow();
                      }
                    }}
                    placeholder="Line item"
                    className={`min-w-0 rounded px-2 py-1.5 text-[12px] outline-none border ${inputSurface}`}
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={newSheetQty}
                    onChange={(e) => setNewSheetQty(e.target.value)}
                    placeholder="Qty"
                    className={`min-w-0 rounded px-1.5 py-1.5 text-right font-mono-tech text-[11.5px] outline-none border ${inputSurface}`}
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={newSheetRate}
                    onChange={(e) => setNewSheetRate(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSheetRow();
                      }
                    }}
                    placeholder="Rate"
                    className={`min-w-0 rounded px-1.5 py-1.5 text-right font-mono-tech text-[11.5px] outline-none border ${inputSurface}`}
                  />
                  <button
                    onClick={addSheetRow}
                    className={`rounded transition-colors flex items-center justify-center ${addBtnCls}`}
                    title="Add row"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div
                  className={`flex items-center justify-between pt-2 border-t ${divider}`}
                >
                  <span className={`font-mono-tech text-[10px] ${inkMuted}`}>
                    {sheetTotals.taxPct > 0
                      ? `SUB ${currency}${sheetTotals.subtotal.toLocaleString('en-IN')} + ${sheetTotals.taxPct}% TAX (${currency}${sheetTotals.taxAmount.toLocaleString('en-IN')})`
                      : `${rows.length} ROW${rows.length === 1 ? '' : 'S'}`}
                  </span>
                  <span className="font-mono-tech text-sm font-bold text-[#E64815]">
                    {currency}
                    {combinedSheetTotal.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* 12. TAB VAULT / WEB PORTAL */}
          {node.kind === 'portal' && (() => {
            const links = node.portalLinks || [];

            const normalizeSafeUrl = (raw: string): string | null => {
              const trimmed = raw.trim();
              if (!trimmed) return null;
              if (/^https?:\/\//i.test(trimmed)) return trimmed;
              if (/^[a-zA-Z0-9-]+\.[a-zA-Z]{2,}/.test(trimmed)) {
                return `https://${trimmed}`;
              }
              return null;
            };

            const addPortalLink = () => {
              const safeUrl = normalizeSafeUrl(newPortalUrl);
              if (!safeUrl) {
                setPortalUrlError(true);
                return;
              }
              setPortalUrlError(false);
              let fallbackTitle = 'Link';
              try {
                fallbackTitle = new URL(safeUrl).hostname.replace(/^www\./, '');
              } catch {
                fallbackTitle = 'Workspace Tab';
              }
              const nextLinks = [
                ...links,
                {
                  id: `pl-${Date.now()}`,
                  label: (newPortalTitle.trim() || fallbackTitle).slice(0, 80),
                  url: safeUrl.slice(0, 500),
                  embed: false,
                },
              ];
              sound.click(680);
              onUpdate(node.id, { portalLinks: nextLinks }, true);
              setNewPortalTitle('');
              setNewPortalUrl('');
            };

            const toggleEmbed = (linkId: string) => {
              const nextLinks = links.map((l) =>
                l.id === linkId ? { ...l, embed: !l.embed } : l
              );
              sound.snap();
              onUpdate(node.id, { portalLinks: nextLinks }, true);
            };

            const removeLink = (linkId: string) => {
              sound.click(480);
              onUpdate(
                node.id,
                { portalLinks: links.filter((l) => l.id !== linkId) },
                true
              );
            };

            return (
              <div className="space-y-2.5" onPointerDown={(e) => e.stopPropagation()}>
                <div className="space-y-1.5">
                  <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr_34px] gap-1.5">
                    <input
                      value={newPortalTitle}
                      onChange={(e) => setNewPortalTitle(e.target.value)}
                      placeholder="Tab title"
                      className={`min-w-0 rounded px-2 py-1.5 text-[12px] outline-none border ${inputSurface}`}
                    />
                    <div className="flex gap-1.5">
                      <input
                        value={newPortalUrl}
                        onChange={(e) => {
                          setNewPortalUrl(e.target.value);
                          if (portalUrlError) setPortalUrlError(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addPortalLink();
                          }
                        }}
                        placeholder="https://docs.example.com"
                        className={`flex-1 min-w-0 rounded px-2 py-1.5 text-[12px] font-mono-tech outline-none border ${
                          portalUrlError ? 'border-red-500' : ''
                        } ${inputSurface}`}
                      />
                      <button
                        onClick={addPortalLink}
                        className={`sm:hidden px-2.5 rounded transition-colors flex items-center justify-center shrink-0 ${addBtnCls}`}
                        title="Save tab"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      onClick={addPortalLink}
                      className={`hidden sm:flex rounded transition-colors items-center justify-center ${addBtnCls}`}
                      title="Save tab"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {portalUrlError && (
                    <div className="text-[10.5px] font-mono-tech text-red-500">
                      Enter a valid http:// or https:// web URL.
                    </div>
                  )}
                </div>

                {renderFilterInput(links.length, 'tabs')}

                {(() => {
                  const q = isFlow ? itemFilter.trim().toLowerCase() : '';
                  const matchingLinks = q
                    ? links.filter(
                        (l) =>
                          l.label.toLowerCase().includes(q) ||
                          l.url.toLowerCase().includes(q)
                      )
                    : links;
                  const visibleLinks =
                    isFlow && !q && !showAllItems
                      ? matchingLinks.slice(0, 4)
                      : matchingLinks;

                  return (
                    <>
                <div className={`space-y-2 ${isFlow ? '' : 'max-h-[340px] overflow-y-auto'}`}>
                  {visibleLinks.length === 0 ? (
                    <div className={`rounded p-4 text-center text-[11.5px] border ${subtleSurface} ${inkMuted}`}>
                      {links.length === 0
                        ? 'Save docs, repos, Figma links, or tools here to keep them pinned inside your workspace.'
                        : 'No matching tabs.'}
                    </div>
                  ) : (
                    visibleLinks.map((l) => {
                      const isSafeHref = /^https?:\/\//i.test(l.url);
                      let host = l.url;
                      try {
                        host = new URL(l.url).hostname.replace(/^www\./, '');
                      } catch {}

                      return (
                        <div
                          key={l.id}
                          className={`rounded-md border p-2.5 space-y-2 ${subtleSurface}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className={`text-[12px] font-semibold truncate ${inkPrimary}`}>
                                {l.label}
                              </div>
                              <div className={`font-mono-tech text-[10px] truncate ${inkMuted}`}>
                                {host}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => toggleEmbed(l.id)}
                                title={l.embed ? 'Hide live frame' : 'Embed live view'}
                                className={`px-2 py-1 rounded text-[10.5px] font-mono-tech flex items-center gap-1 border transition-colors ${
                                  l.embed
                                    ? 'bg-[#E64815]/12 border-[#E64815]/40 text-[#E64815]'
                                    : `${inputSurface} ${inkMuted}`
                                }`}
                              >
                                {l.embed ? (
                                  <>
                                    <EyeOff className="w-3 h-3" />
                                    Hide
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    Preview
                                  </>
                                )}
                              </button>

                              {isSafeHref && (
                                <a
                                  href={l.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`px-2 py-1 rounded text-[10.5px] font-mono-tech flex items-center gap-1 border transition-colors ${inputSurface} ${inkPrimary}`}
                                >
                                  Open
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}

                              <button
                                onClick={() => removeLink(l.id)}
                                title="Remove link"
                                className="p-1 rounded text-red-500 hover:bg-red-500/10 transition-colors"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {l.embed && isSafeHref && (
                            <div className="space-y-1">
                              <iframe
                                src={l.url}
                                title={l.label}
                                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                                referrerPolicy="no-referrer"
                                className={`w-full h-56 rounded border ${
                                  isPaper ? 'border-[#DCD8CE] bg-white' : 'border-[#2E2E29] bg-[#0E0E0D]'
                                }`}
                              />
                              <div className={`font-mono-tech text-[9.5px] ${inkMuted}`}>
                                Sites that block iframes via X-Frame-Options open externally with Open.
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
                {renderSliceToggle(visibleLinks.length, matchingLinks.length, 'tabs')}
                    </>
                  );
                })()}
              </div>
            );
          })()}
        </div>
      )}

      {/* Responsive Flow Mode Connection Summary */}
      {isFlow && !collapsed && (incomingCount > 0 || outgoingCount > 0) && (
        <div
          className={`px-4 py-2 border-t ${divider} flex flex-wrap items-center gap-1.5 font-mono-tech text-[10px] ${inkMuted}`}
        >
          {wires
            .filter((w) => w.toNodeId === node.id)
            .map((w) => {
              const srcTitle = allNodes.find((n) => n.id === w.fromNodeId)?.title || 'Card';
              return (
                <span
                  key={w.id}
                  className="px-2 py-0.5 rounded bg-[#E64815]/10 text-[#E64815]"
                >
                  ← From {srcTitle}
                </span>
              );
            })}
          {wires
            .filter((w) => w.fromNodeId === node.id)
            .map((w) => {
              const dstTitle = allNodes.find((n) => n.id === w.toNodeId)?.title || 'Card';
              return (
                <span
                  key={w.id}
                  className="px-2 py-0.5 rounded bg-[#18794E]/10 text-[#18794E]"
                >
                  → Feeds {dstTitle}
                </span>
              );
            })}
        </div>
      )}

      {/* Subtle Width Resize Grip */}
      {!isFlow && (
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            onResizeStart(e, node.id);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          title="Drag to resize card width"
          className="absolute right-0.5 bottom-1 w-3.5 h-3.5 cursor-ew-resize flex items-center justify-center opacity-0 group-hover/card:opacity-65 hover:!opacity-100 transition-opacity"
        >
          <div
            className={`w-[2px] h-2.5 rounded-full ${
              isPaper ? 'bg-[#B8B4A9]' : 'bg-[#484840]'
            }`}
          />
        </div>
      )}
    </div>
  );
});
