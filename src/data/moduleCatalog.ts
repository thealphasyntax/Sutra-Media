import { NodeKind } from '../types/canvas';

export type ModuleCategory = 'workspace' | 'finance' | 'automate';

export interface ModuleCatalogEntry {
  kind: NodeKind;
  label: string;
  shortLabel: string;
  category: ModuleCategory;
  replaces: string;
  summary: string;
  connectsTo: string;
}

export const CATEGORY_META: Record<
  ModuleCategory,
  { title: string; subtitle: string; accent: string }
> = {
  workspace: {
    title: 'Organize & Work',
    subtitle: 'Replace docs, boards & browser tabs',
    accent: '#E64815',
  },
  finance: {
    title: 'Money & Math',
    subtitle: 'Replace spreadsheets & bill splitters',
    accent: '#18794E',
  },
  automate: {
    title: 'Connect & Automate',
    subtitle: 'Trigger rules, alerts & focus blocks',
    accent: '#2563EB',
  },
};

export const MODULE_CATALOG: ModuleCatalogEntry[] = [
  {
    kind: 'board',
    label: 'Sprint Board',
    shortLabel: 'Board',
    category: 'workspace',
    replaces: 'Replaces Trello / Jira',
    summary: '3-column To Do, Doing & Done board that tracks % shipped.',
    connectsTo: 'Wires % -> Monitor or Rule',
  },
  {
    kind: 'portal',
    label: 'Tab Vault',
    shortLabel: 'Tabs',
    category: 'workspace',
    replaces: 'Replaces Browser Tabs',
    summary: 'Pin docs, repos & Figma links in one spot with live previews.',
    connectsTo: 'Keeps reference sites on canvas',
  },
  {
    kind: 'note',
    label: 'Note & Brief',
    shortLabel: 'Note',
    category: 'workspace',
    replaces: 'Replaces Notion Docs',
    summary: 'Clean Markdown brief with headings, bullets & wired metrics.',
    connectsTo: 'Double-click canvas to add',
  },
  {
    kind: 'checklist',
    label: 'Quick Tasks',
    shortLabel: 'Tasks',
    category: 'workspace',
    replaces: 'Replaces To-Do Apps',
    summary: 'Fast checkbox list for sequential steps & milestones.',
    connectsTo: 'Wires % -> Monitor or Rule',
  },
  {
    kind: 'zone',
    label: 'Section Frame',
    shortLabel: 'Surface',
    category: 'workspace',
    replaces: 'Group Work Areas',
    summary: 'Visual frame to organize cards & enable step-by-step Tour.',
    connectsTo: 'Locks once cards sit inside',
  },
  {
    kind: 'sheet',
    label: 'Cost Sheet',
    shortLabel: 'Sheet',
    category: 'finance',
    replaces: 'Replaces Excel / Sheets',
    summary: 'Structured Item × Qty × Rate table with auto totals & ₹/$ /€.',
    connectsTo: 'Wires total -> Chart / UPI QR',
  },
  {
    kind: 'ledger',
    label: 'Quick Expenses',
    shortLabel: 'Ledger',
    category: 'finance',
    replaces: 'Fast Expense List',
    summary: 'Compact cost list supporting inline math like 450 * 4.',
    connectsTo: 'Wires total -> Chart / Calc / UPI',
  },
  {
    kind: 'calculator',
    label: 'Formula Calc',
    shortLabel: 'Calc',
    category: 'finance',
    replaces: 'Desktop Calculator',
    summary: 'Use IN for wired totals (e.g. IN * 1.18 adds 18% GST).',
    connectsTo: 'Reads Sheet/Ledger -> Outputs result',
  },
  {
    kind: 'chart',
    label: 'Spend Chart',
    shortLabel: 'Chart',
    category: 'finance',
    replaces: 'Manual Pie Charts',
    summary: 'Auto breakdown showing % share of every wired cost card.',
    connectsTo: 'Wire 1+ Sheets or Ledgers in',
  },
  {
    kind: 'upi',
    label: 'UPI Split QR',
    shortLabel: 'UPI Split',
    category: 'finance',
    replaces: 'Splitwise + Calc',
    summary: 'Generates scannable NPCI UPI QR split across N people.',
    connectsTo: 'Wire Cost Sheet or Rule in',
  },
  {
    kind: 'gauge',
    label: 'Goal Monitor',
    shortLabel: 'Monitor',
    category: 'automate',
    replaces: 'Status Dashboards',
    summary: 'Live completion bar + spend total with over-budget warning.',
    connectsTo: 'Wire Tasks + Sheets together',
  },
  {
    kind: 'rule',
    label: 'Auto Rule',
    shortLabel: 'Rule',
    category: 'automate',
    replaces: 'If-This-Then-That',
    summary: 'Only passes money/trigger downstream when % or ₹ goal hits.',
    connectsTo: 'Board + Sheet -> Rule -> UPI QR',
  },
  {
    kind: 'chrono',
    label: 'Focus Timer',
    shortLabel: 'Timer',
    category: 'automate',
    replaces: 'Pomodoro Timers',
    summary: 'Focus countdown (15m/25m/45m) that arms from wired Rules.',
    connectsTo: 'Wire elapsed time -> Calc/Monitor',
  },
];

export interface WorkflowRecipe {
  id: string;
  presetId: string;
  title: string;
  flow: string;
  benefit: string;
}

export const WORKFLOW_RECIPES: WorkflowRecipe[] = [
  {
    id: 'recipe-launch',
    presetId: 'launch',
    title: 'Client Delivery & Escrow Payout',
    flow: 'Sprint Board + Cost Sheet -> Auto Rule -> UPI Split QR',
    benefit:
      'Keep links in Tab Vault, track sprint cards, and auto-unlock contractor QR payout only when Done hits 100%.',
  },
  {
    id: 'recipe-studio',
    presetId: 'studio',
    title: 'Project Budget + Cap Alert',
    flow: 'Tasks + Ledger -> Goal Monitor -> UPI Split QR',
    benefit:
      'Track renovation or event spend against a ₹35,000 cap while splitting bills in real time.',
  },
  {
    id: 'recipe-home',
    presetId: 'household',
    title: 'Monthly Shared Expense Split',
    flow: 'Fixed Bills + Groceries -> Spend Chart + 3x UPI QR',
    benefit:
      'See where money goes as a % chart and scan an instant 3-way split QR without a spreadsheet.',
  },
];
