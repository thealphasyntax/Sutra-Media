import { CanvasNode, Wire } from '../types/canvas';

export interface WorkspaceSnapshot {
  nodes: CanvasNode[];
  wires: Wire[];
}

export interface HistoryState {
  past: WorkspaceSnapshot[];
  present: WorkspaceSnapshot;
  future: WorkspaceSnapshot[];
}

const MAX_HISTORY = 40;

export function createHistory(initial: WorkspaceSnapshot): HistoryState {
  return {
    past: [],
    present: initial,
    future: [],
  };
}

export function pushHistory(
  state: HistoryState,
  next: WorkspaceSnapshot
): HistoryState {
  const past = [...state.past, state.present];
  if (past.length > MAX_HISTORY) {
    past.shift();
  }
  return {
    past,
    present: next,
    future: [],
  };
}

/** Records a prior pre-edit snapshot onto `past` once an interactive drag/typing burst settles. */
export function commitCheckpoint(
  state: HistoryState,
  priorSnapshot: WorkspaceSnapshot
): HistoryState {
  const past = [...state.past, priorSnapshot];
  if (past.length > MAX_HISTORY) {
    past.shift();
  }
  return {
    past,
    present: state.present,
    future: [],
  };
}

export function undoHistory(state: HistoryState): HistoryState {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  const newPast = state.past.slice(0, -1);
  return {
    past: newPast,
    present: previous,
    future: [state.present, ...state.future].slice(0, MAX_HISTORY),
  };
}

export function redoHistory(state: HistoryState): HistoryState {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  const newFuture = state.future.slice(1);
  return {
    past: [...state.past, state.present].slice(-MAX_HISTORY),
    present: next,
    future: newFuture,
  };
}
