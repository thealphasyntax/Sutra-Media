export type NodeKind =
  | 'note'
  | 'checklist'
  | 'ledger'
  | 'calculator'
  | 'gauge'
  | 'chrono'
  | 'upi'
  | 'chart'
  | 'rule'
  | 'board'
  | 'sheet'
  | 'portal'
  | 'zone';

export type KanbanStage = 'todo' | 'doing' | 'done';

export interface KanbanCardItem {
  id: string;
  title: string;
  stage: KanbanStage;
}

export interface SheetRow {
  id: string;
  item: string;
  qty: number;
  rate: number;
}

export interface PortalLink {
  id: string;
  label: string;
  url: string;
  embed?: boolean;
}

export type ThemeMode = 'paper' | 'carbon';

export type RuleMetric = 'value' | 'tasks' | 'time';
export type RuleOperator = '>' | '>=' | '<' | '<=' | '==';

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface LedgerEntry {
  id: string;
  label: string;
  amount: number;
}

export interface CanvasNode {
  id: string;
  kind: NodeKind;
  title: string;
  x: number;
  y: number;
  width: number;
  height?: number;
  tag?: string;
  // Specific payloads by node kind
  body?: string;
  items?: ChecklistItem[];
  entries?: LedgerEntry[];
  currency?: string;
  // Calculator fields
  calcExpression?: string;
  calcResult?: number;
  // Chrono fields
  chronoSeconds?: number;
  chronoRemaining?: number;
  chronoRunning?: boolean;
  // Gauge threshold
  budgetLimit?: number;
  // UPI Split fields
  upiVpa?: string;
  upiName?: string;
  splitCount?: number;
  fallbackAmount?: number;
  upiLockAmount?: boolean;
  // Rule Gate fields
  ruleMetric?: RuleMetric;
  ruleOp?: RuleOperator;
  ruleThreshold?: number;
  // Kanban Board, Sheet Table & Tab Portal fields
  kanbanCards?: KanbanCardItem[];
  sheetRows?: SheetRow[];
  sheetTaxPct?: number;
  portalLinks?: PortalLink[];
  // Zone styling
  zoneColor?: string;
}

export interface Wire {
  id: string;
  fromNodeId: string;
  toNodeId: string;
}

export interface PeerPresence {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  lastActive: number;
}
