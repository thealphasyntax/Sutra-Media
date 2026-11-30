import { CanvasNode, Wire } from '../types/canvas';
import { INITIAL_NODES, INITIAL_WIRES } from '../data/initialWorkspace';
import { validateWorkspacePayload } from './validation';

export interface WorkspaceBoard {
  id: string;
  name: string;
  updatedAt: number;
  nodes: CanvasNode[];
  wires: Wire[];
}

export interface WorkspaceStore {
  activeId: string;
  boards: WorkspaceBoard[];
}

const STORE_KEY = 'sutra_boards_v2';
const LEGACY_KEY = 'sutra_workspace_v1';

export function createDefaultStore(): WorkspaceStore {
  const defaultBoard: WorkspaceBoard = {
    id: 'board-studio',
    name: 'Client Delivery Hub',
    updatedAt: Date.now(),
    nodes: INITIAL_NODES,
    wires: INITIAL_WIRES,
  };
  return {
    activeId: defaultBoard.id,
    boards: [defaultBoard],
  };
}

export function loadWorkspaceStore(): WorkspaceStore {
  try {
    const rawV2 = localStorage.getItem(STORE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (parsed && Array.isArray(parsed.boards) && parsed.boards.length > 0) {
        const cleanBoards: WorkspaceBoard[] = [];
        for (const b of parsed.boards) {
          if (!b || typeof b !== 'object') continue;
          const valid = validateWorkspacePayload({ nodes: b.nodes, wires: b.wires });
          if (valid.ok) {
            cleanBoards.push({
              id: typeof b.id === 'string' && b.id ? b.id.slice(0, 64) : `board-${Date.now()}`,
              name: typeof b.name === 'string' && b.name.trim() ? b.name.slice(0, 50) : 'Untitled Surface',
              updatedAt: typeof b.updatedAt === 'number' ? b.updatedAt : Date.now(),
              nodes: valid.data.nodes,
              wires: valid.data.wires,
            });
          }
        }
        if (cleanBoards.length > 0) {
          const activeExists = cleanBoards.some((b) => b.id === parsed.activeId);
          return {
            activeId: activeExists ? parsed.activeId : cleanBoards[0].id,
            boards: cleanBoards,
          };
        }
      }
    }

    // Migrate legacy single-board storage cleanly
    const rawLegacy = localStorage.getItem(LEGACY_KEY);
    if (rawLegacy) {
      const parsedLegacy = JSON.parse(rawLegacy);
      const valid = validateWorkspacePayload(parsedLegacy);
      if (valid.ok && valid.data.nodes.length > 0) {
        return {
          activeId: 'board-studio',
          boards: [
            {
              id: 'board-studio',
              name: 'Studio Renovation',
              updatedAt: Date.now(),
              nodes: valid.data.nodes,
              wires: valid.data.wires,
            },
          ],
        };
      }
    }
  } catch {
    // Self-heal corrupted storage
  }
  return createDefaultStore();
}

export function saveWorkspaceStore(store: WorkspaceStore) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota exceeded gracefully
  }
}

export function createBoard(
  store: WorkspaceStore,
  name: string,
  nodes: CanvasNode[] = [],
  wires: Wire[] = []
): WorkspaceStore {
  const newBoard: WorkspaceBoard = {
    id: `board-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: name.trim().slice(0, 50) || 'Untitled Surface',
    updatedAt: Date.now(),
    nodes,
    wires,
  };
  return {
    activeId: newBoard.id,
    boards: [...store.boards, newBoard],
  };
}

export function renameBoard(
  store: WorkspaceStore,
  boardId: string,
  name: string
): WorkspaceStore {
  const cleanName = name.trim().slice(0, 50);
  if (!cleanName) return store;
  return {
    ...store,
    boards: store.boards.map((b) =>
      b.id === boardId ? { ...b, name: cleanName, updatedAt: Date.now() } : b
    ),
  };
}

export function deleteBoard(store: WorkspaceStore, boardId: string): WorkspaceStore {
  if (store.boards.length <= 1) return store;
  const remaining = store.boards.filter((b) => b.id !== boardId);
  return {
    activeId: store.activeId === boardId ? remaining[0].id : store.activeId,
    boards: remaining,
  };
}
