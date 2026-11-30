import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Sun,
  Moon,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Share2,
  Compass,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  HelpCircle,
  Plus,
  Trash2,
  Copy,
  AlignHorizontalJustifyStart,
  AlignVerticalJustifyStart,
  X,
  AlertCircle,
  CheckCircle2,
  LayoutList,
  Layers,
  ChevronsUpDown,
  Sparkles,
} from 'lucide-react';
import {
  CanvasNode,
  NodeKind,
  PeerPresence,
  ThemeMode,
  Wire,
} from './types/canvas';
import { INITIAL_NODES, INITIAL_WIRES } from './data/initialWorkspace';
import { WORKSPACE_PRESETS, WorkspacePreset } from './data/presets';
import { NodeCard } from './components/NodeCard';
import { WireLayer } from './components/WireLayer';
import { Minimap } from './components/Minimap';
import { Dock } from './components/Dock';
import { CommandPalette } from './components/CommandPalette';
import { ShareModal } from './components/ShareModal';
import { ContextMenu, ContextMenuState } from './components/ContextMenu';
import { LandingPage } from './components/LandingPage';
import { HelpModal } from './components/HelpModal';
import { PrintReportSheet } from './components/PrintReportSheet';
import { sound } from './utils/sound';
import {
  autoArrangeWorkspace,
  clampZoom,
  computeFitCamera,
  computeNodeSignals,
  computeZoneCamera,
  evaluateRuleComparison,
  resolveCalculatorInputValue,
  screenToWorld,
  wouldCreateCycle,
} from './utils/graph';
import { applyCalculatorInput } from './utils/mathEngine';
import { validateWorkspacePayload } from './utils/validation';
import { decodeWorkspaceFromHash } from './utils/shareLink';
import {
  commitCheckpoint,
  createHistory,
  HistoryState,
  pushHistory,
  redoHistory,
  undoHistory,
} from './utils/history';
import {
  createBoard,
  deleteBoard,
  loadWorkspaceStore,
  renameBoard,
  saveWorkspaceStore,
  WorkspaceStore,
} from './utils/workspaces';
import { exportWorkspaceAsPng } from './utils/exportPng';

const CHANNEL_NAME = 'sutra_realtime_mesh';
const GRID_STEP = 24;
const PEER_PALETTE = ['#2563EB', '#059669', '#D97706', '#DC2626', '#7C3AED'];

function isWorkbenchHash(hash: string): boolean {
  return hash === '#workbench' || hash.startsWith('#z=') || hash.startsWith('#r=');
}

export default function App() {
  const [tabId] = useState(() => `peer-${Math.random().toString(36).slice(2, 7)}`);
  const [peerName] = useState(() => `Peer-${Math.floor(10 + Math.random() * 89)}`);
  const [peerColor] = useState(
    () => PEER_PALETTE[Math.floor(Math.random() * PEER_PALETTE.length)]
  );

  const [store, setStore] = useState<WorkspaceStore>(() => loadWorkspaceStore());
  const activeBoard =
    store.boards.find((b) => b.id === store.activeId) || store.boards[0];

  const [history, setHistory] = useState<HistoryState>(() =>
    createHistory({ nodes: activeBoard.nodes, wires: activeBoard.wires })
  );
  const { nodes, wires } = history.present;

  const [theme, setTheme] = useState<ThemeMode>('paper');
  const [muted, setMuted] = useState(true);
  const [viewMode, setViewMode] = useState<'landing' | 'workbench'>(() =>
    typeof window !== 'undefined' && isWorkbenchHash(window.location.hash)
      ? 'workbench'
      : 'landing'
  );
  const [installPromptEvent, setInstallPromptEvent] = useState<{
    prompt: () => Promise<void>;
  } | null>(null);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [boardMenuOpen, setBoardMenuOpen] = useState(false);
  const [showTelemetry, setShowTelemetry] = useState(false);
  const [fps, setFps] = useState(60);

  const [tourIndex, setTourIndex] = useState<number | null>(null);
  const [isCameraAnimating, setIsCameraAnimating] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  // Shift+Drag Marquee rectangle in world coordinates
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const [toast, setToast] = useState<{
    id: number;
    msg: string;
    type: 'info' | 'error';
  } | null>(null);

  const [nodeHeights, setNodeHeights] = useState<Record<string, number>>({});

  const [viewport, setViewport] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  });
  const [mobileLayoutPref, setMobileLayoutPref] = useState<'auto' | 'stack' | 'canvas'>('auto');
  const [collapsedNodeIds, setCollapsedNodeIds] = useState<Record<string, boolean>>({});
  const [stackSectionFilter, setStackSectionFilter] = useState<string>('all');

  const getResponsiveFitCamera = useCallback(
    (targetNodes: CanvasNode[], vp: { width: number; height: number }) => {
      const fit = computeFitCamera(targetNodes, vp);
      if (vp.width < 640 && fit.zoom < 0.72 && targetNodes.length > 0) {
        const firstCard =
          targetNodes.find((n) => n.kind !== 'zone') || targetNodes[0];
        const z = Math.min(0.85, Math.max(0.72, (vp.width - 28) / Math.max(280, firstCard.width)));
        return {
          zoom: z,
          x: vp.width / 2 - (firstCard.x + firstCard.width / 2) * z,
          y: 92 - firstCard.y * z,
        };
      }
      return fit;
    },
    []
  );

  const [camera, setCamera] = useState(() =>
    getResponsiveFitCamera(activeBoard.nodes, {
      width: typeof window !== 'undefined' ? window.innerWidth : 1280,
      height: typeof window !== 'undefined' ? window.innerHeight : 720,
    })
  );

  const [peers, setPeers] = useState<Record<string, PeerPresence>>({});

  const canvasRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const historyRef = useRef(history);
  historyRef.current = history;
  const nodeHeightsRef = useRef(nodeHeights);
  nodeHeightsRef.current = nodeHeights;

  const panState = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
  }>({ active: false, startX: 0, startY: 0, camStartX: 0, camStartY: 0 });

  // Supports dragging 1 or N selected nodes simultaneously
  const dragNodeState = useRef<{
    active: boolean;
    startMouseX: number;
    startMouseY: number;
    initialPositions: Record<string, { x: number; y: number }>;
    moved: boolean;
    preDragSnapshot: { nodes: CanvasNode[]; wires: Wire[] } | null;
  }>({
    active: false,
    startMouseX: 0,
    startMouseY: 0,
    initialPositions: {},
    moved: false,
    preDragSnapshot: null,
  });

  const resizeNodeState = useRef<{
    nodeId: string | null;
    startMouseX: number;
    startMouseY: number;
    startW: number;
    startH: number;
    resized: boolean;
    preResizeSnapshot: { nodes: CanvasNode[]; wires: Wire[] } | null;
  }>({
    nodeId: null,
    startMouseX: 0,
    startMouseY: 0,
    startW: 0,
    startH: 0,
    resized: false,
    preResizeSnapshot: null,
  });

  const [wiringFrom, setWiringFrom] = useState<{
    nodeId: string;
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const lastCursorSentRef = useRef(0);
  const lastStateSentRef = useRef(0);
  const animTimerRef = useRef<number | null>(null);
  const prevTriggerMapRef = useRef<Record<string, boolean>>({});
  const prevRulePassedRef = useRef<Record<string, boolean> | null>(null);
  const boardMenuRef = useRef<HTMLDivElement>(null);
  const typingUndoSnapshotRef = useRef<{ nodes: CanvasNode[]; wires: Wire[] } | null>(null);
  const typingUndoTimerRef = useRef<number | null>(null);
  const activeTouchPointsRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
    worldX: number;
    worldY: number;
  } | null>(null);

  const notify = useCallback((msg: string, type: 'info' | 'error' = 'info') => {
    const id = Date.now();
    setToast({ id, msg, type });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3000);
  }, []);

  const animateCameraTo = useCallback(
    (nextCam: { x: number; y: number; zoom: number }) => {
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
      setIsCameraAnimating(true);
      setCamera(nextCam);
      animTimerRef.current = window.setTimeout(() => {
        setIsCameraAnimating(false);
      }, 480);
    },
    []
  );

  useEffect(() => {
    const handle = setTimeout(() => {
      setStore((prev) => {
        const updated: WorkspaceStore = {
          ...prev,
          boards: prev.boards.map((b) =>
            b.id === prev.activeId
              ? { ...b, nodes, wires, updatedAt: Date.now() }
              : b
          ),
        };
        saveWorkspaceStore(updated);
        return updated;
      });
    }, 350);
    return () => clearTimeout(handle);
  }, [nodes, wires]);

  const navigateView = useCallback((nextMode: 'landing' | 'workbench') => {
    setViewMode(nextMode);
    if (typeof window !== 'undefined') {
      const targetUrl =
        nextMode === 'workbench'
          ? `${window.location.pathname}#workbench`
          : window.location.pathname;
      const currentUrl = `${window.location.pathname}${window.location.hash}`;
      if (currentUrl !== targetUrl) {
        window.history.pushState(null, '', targetUrl);
      }
    }
  }, []);

  useEffect(() => {
    const syncFromLocation = () => {
      setViewMode(isWorkbenchHash(window.location.hash) ? 'workbench' : 'landing');
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.hash) return;
    const rawHash = window.location.hash;
    if (!rawHash.startsWith('#z=') && !rawHash.startsWith('#r=')) return;

    let cancelled = false;
    decodeWorkspaceFromHash(rawHash).then((payload) => {
      if (cancelled || !payload) return;
      window.history.replaceState(null, '', `${window.location.pathname}#workbench`);
      setStore((prev) => {
        const nextStore = createBoard(
          prev,
          `Shared Surface ${prev.boards.length + 1}`,
          payload.nodes,
          payload.wires
        );
        saveWorkspaceStore(nextStore);
        return nextStore;
      });
      setHistory(createHistory(payload));
      setCamera(getResponsiveFitCamera(payload.nodes, viewport));
      setViewMode('workbench');
      notify(`Opened shared board (${payload.nodes.length} cards)`);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as unknown as { prompt: () => Promise<void> });
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPromptEvent) return;
    await installPromptEvent.prompt();
    setInstallPromptEvent(null);
  };

  const broadcastState = useCallback(
    (nextNodes: CanvasNode[], nextWires: Wire[], force = false) => {
      const now = performance.now();
      if (!force && now - lastStateSentRef.current < 32) return;
      lastStateSentRef.current = now;

      channelRef.current?.postMessage({
        type: 'STATE_SYNC',
        senderId: tabId,
        nodes: nextNodes,
        wires: nextWires,
      });
    },
    [tabId]
  );

  const clearPendingTypingUndo = useCallback(() => {
    if (typingUndoTimerRef.current !== null) {
      window.clearTimeout(typingUndoTimerRef.current);
      typingUndoTimerRef.current = null;
    }
    const pending = typingUndoSnapshotRef.current;
    typingUndoSnapshotRef.current = null;
    return pending;
  }, []);

  const handleSelectBoard = useCallback(
    (boardId: string) => {
      const target = store.boards.find((b) => b.id === boardId);
      if (!target) return;
      clearPendingTypingUndo();
      sound.click(680);
      setTourIndex(null);
      setSelectedIds([]);
      setBoardMenuOpen(false);
      setStackSectionFilter('all');
      setStore((prev) => {
        const synced = {
          ...prev,
          activeId: target.id,
          boards: prev.boards.map((b) =>
            b.id === prev.activeId ? { ...b, nodes, wires, updatedAt: Date.now() } : b
          ),
        };
        saveWorkspaceStore(synced);
        return synced;
      });
      prevRulePassedRef.current = null;
      setHistory(createHistory({ nodes: target.nodes, wires: target.wires }));
      animateCameraTo(getResponsiveFitCamera(target.nodes, viewport));
    },
    [animateCameraTo, clearPendingTypingUndo, getResponsiveFitCamera, nodes, store.boards, viewport, wires]
  );

  const handleCreateBlankBoard = useCallback(() => {
    sound.snap();
    setTourIndex(null);
    setSelectedIds([]);
    setBoardMenuOpen(false);
    const title = `Surface ${store.boards.length + 1}`;
    setStore((prev) => {
      const withCurrent = {
        ...prev,
        boards: prev.boards.map((b) =>
          b.id === prev.activeId ? { ...b, nodes, wires, updatedAt: Date.now() } : b
        ),
      };
      const next = createBoard(withCurrent, title, [], []);
      saveWorkspaceStore(next);
      return next;
    });
    setHistory(createHistory({ nodes: [], wires: [] }));
    animateCameraTo({ x: viewport.width / 2, y: viewport.height / 2, zoom: 0.92 });
    notify(`Created "${title}"`);
  }, [animateCameraTo, nodes, notify, store.boards.length, viewport, wires]);

  const handleDeleteBoard = useCallback(
    (boardId: string) => {
      if (store.boards.length <= 1) {
        notify('At least one workspace board is required', 'error');
        return;
      }
      sound.click(420);
      setStore((prev) => {
        const next = deleteBoard(prev, boardId);
        saveWorkspaceStore(next);
        const active = next.boards.find((b) => b.id === next.activeId) || next.boards[0];
        setHistory(createHistory({ nodes: active.nodes, wires: active.wires }));
        animateCameraTo(getResponsiveFitCamera(active.nodes, viewport));
        return next;
      });
      notify('Board removed');
    },
    [animateCameraTo, getResponsiveFitCamera, notify, store.boards.length, viewport]
  );

  useEffect(() => {
    if (!showTelemetry) return;
    let frames = 0;
    let last = performance.now();
    let rafId = 0;

    const loop = (now: number) => {
      frames++;
      if (now - last >= 500) {
        setFps(Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [showTelemetry]);

  useEffect(() => {
    if (!boardMenuOpen) return;
    const onOutside = (e: PointerEvent) => {
      if (boardMenuRef.current && !boardMenuRef.current.contains(e.target as Node)) {
        setBoardMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onOutside, true);
    return () => window.removeEventListener('pointerdown', onOutside, true);
  }, [boardMenuOpen]);

  useEffect(() => {
    const onResize = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (viewMode !== 'workbench') return;
      e.preventDefault();
      setIsCameraAnimating(false);
      const cam = cameraRef.current;
      const zoomFactor = e.deltaY < 0 ? 1.09 : 0.91;
      const nextZoom = clampZoom(cam.zoom * zoomFactor);

      const worldX = (e.clientX - cam.x) / cam.zoom;
      const worldY = (e.clientY - cam.y) / cam.zoom;

      setCamera({
        zoom: nextZoom,
        x: e.clientX - worldX * nextZoom,
        y: e.clientY - worldY * nextZoom,
      });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [viewMode]);

  useEffect(() => {
    const handleGlobalUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        activeTouchPointsRef.current.delete(e.pointerId);
        if (activeTouchPointsRef.current.size < 2) {
          pinchStartRef.current = null;
        }
      }
      panState.current.active = false;
      setMarquee(null);
      if (dragNodeState.current.active) {
        if (dragNodeState.current.moved && dragNodeState.current.preDragSnapshot) {
          const preSnap = dragNodeState.current.preDragSnapshot;
          setHistory((prev) => commitCheckpoint(prev, preSnap));
          const latest = historyRef.current.present;
          broadcastState(latest.nodes, latest.wires, true);
        }
        dragNodeState.current.active = false;
        dragNodeState.current.moved = false;
        dragNodeState.current.preDragSnapshot = null;
      }
      if (resizeNodeState.current.nodeId) {
        if (resizeNodeState.current.resized && resizeNodeState.current.preResizeSnapshot) {
          const preSnap = resizeNodeState.current.preResizeSnapshot;
          setHistory((prev) => commitCheckpoint(prev, preSnap));
          const latest = historyRef.current.present;
          broadcastState(latest.nodes, latest.wires, true);
        }
        resizeNodeState.current.nodeId = null;
        resizeNodeState.current.resized = false;
        resizeNodeState.current.preResizeSnapshot = null;
      }
      setWiringFrom(null);
    };

    window.addEventListener('pointerup', handleGlobalUp);
    window.addEventListener('pointercancel', handleGlobalUp);
    return () => {
      window.removeEventListener('pointerup', handleGlobalUp);
      window.removeEventListener('pointercancel', handleGlobalUp);
    };
  }, [broadcastState]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;

    ch.onmessage = (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || msg.senderId === tabId) return;

      if (
        msg.type === 'CURSOR' &&
        typeof msg.x === 'number' &&
        typeof msg.y === 'number' &&
        Number.isFinite(msg.x) &&
        Number.isFinite(msg.y)
      ) {
        setPeers((prev) => ({
          ...prev,
          [msg.senderId]: {
            id: String(msg.senderId).slice(0, 32),
            name: String(msg.name || 'Peer').slice(0, 20),
            color: String(msg.color || '#2563EB').slice(0, 16),
            x: msg.x,
            y: msg.y,
            lastActive: Date.now(),
          },
        }));
      } else if (msg.type === 'STATE_SYNC') {
        const validated = validateWorkspacePayload({
          nodes: msg.nodes,
          wires: msg.wires,
        });
        if (validated.ok) {
          setHistory((prev) => ({
            ...prev,
            present: validated.data,
          }));
        }
      }
    };

    const pruneTimer = setInterval(() => {
      const now = Date.now();
      setPeers((prev) => {
        const next: Record<string, PeerPresence> = {};
        let changed = false;
        for (const [k, v] of Object.entries(prev)) {
          if (now - v.lastActive < 8000) {
            next[k] = v;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 3000);

    return () => {
      clearInterval(pruneTimer);
      ch.close();
    };
  }, [tabId]);

  const hasRunningChrono = nodes.some((n) => n.kind === 'chrono' && n.chronoRunning);
  useEffect(() => {
    if (!hasRunningChrono) return;

    const timer = setInterval(() => {
      setHistory((prev) => ({
        ...prev,
        present: {
          ...prev.present,
          nodes: prev.present.nodes.map((n) => {
            if (n.kind !== 'chrono' || !n.chronoRunning) return n;
            const rem = (n.chronoRemaining ?? 1500) - 1;
            if (rem <= 0) {
              sound.chime();
              return { ...n, chronoRemaining: 0, chronoRunning: false };
            }
            return { ...n, chronoRemaining: rem };
          }),
        },
      }));
    }, 1000);

    return () => clearInterval(timer);
  }, [hasRunningChrono]);

  // Rising-Edge Universal Trigger Engine (Rule Unlock notice + Chrono auto-start)
  useEffect(() => {
    const chronosToStart: string[] = [];
    const nextMap: Record<string, boolean> = {};
    const nextRuleMap: Record<string, boolean> = {};
    const newlyUnlockedRules: string[] = [];

    for (const node of nodes) {
      if (node.kind === 'rule') {
        const sig = computeNodeSignals(node.id, nodes, wires);
        const metric = node.ruleMetric || 'value';
        const op = node.ruleOp || '>';
        const thresh = node.ruleThreshold ?? 0;
        const actual =
          metric === 'tasks'
            ? sig.completionPct
            : metric === 'time'
              ? sig.activeTimerSecs
              : sig.totalBudget;
        const passed = sig.sourceCount > 0 && evaluateRuleComparison(actual, op, thresh);
        nextRuleMap[node.id] = passed;
        if (
          viewMode === 'workbench' &&
          prevRulePassedRef.current !== null &&
          !prevRulePassedRef.current[node.id] &&
          passed
        ) {
          newlyUnlockedRules.push(node.title);
        }
        continue;
      }

      if (node.kind !== 'chrono') continue;
      const sig = computeNodeSignals(node.id, nodes, wires);
      const active = sig.sourceCount > 0 && sig.ruleTriggerActive;
      nextMap[node.id] = active;
      const wasActive = Boolean(prevTriggerMapRef.current[node.id]);
      if (!wasActive && active && !node.chronoRunning) {
        chronosToStart.push(node.id);
      }
    }

    prevTriggerMapRef.current = nextMap;
    prevRulePassedRef.current = nextRuleMap;

    if (newlyUnlockedRules.length > 0 && chronosToStart.length === 0) {
      sound.chime();
      notify(`Rule unlocked: "${newlyUnlockedRules[0]}" is now passing signals`);
    }

    if (chronosToStart.length > 0) {
      const startSet = new Set(chronosToStart);
      sound.chime();
      notify('Chrono auto-started by wired signal');
      setHistory((prev) => ({
        ...prev,
        present: {
          ...prev.present,
          nodes: prev.present.nodes.map((n) => {
            if (!startSet.has(n.id)) return n;
            const total = n.chronoSeconds ?? 1500;
            const rem = (n.chronoRemaining ?? total) <= 0 ? total : (n.chronoRemaining ?? total);
            return { ...n, chronoRunning: true, chronoRemaining: rem };
          }),
        },
      }));
    }
  }, [nodes, notify, viewMode, wires]);

  const tourZones = nodes.filter((n) => n.kind === 'zone');

  const startTour = useCallback(() => {
    if (tourZones.length === 0) {
      notify('Add at least one Surface frame to run a Tour', 'error');
      return;
    }
    sound.snap();
    setTourIndex(0);
    animateCameraTo(computeZoneCamera(tourZones[0], viewport));
  }, [animateCameraTo, notify, tourZones, viewport]);

  const stepTour = useCallback(
    (dir: -1 | 1) => {
      if (tourIndex === null || tourZones.length === 0) return;
      const nextIdx = (tourIndex + dir + tourZones.length) % tourZones.length;
      sound.click(660);
      setTourIndex(nextIdx);
      animateCameraTo(computeZoneCamera(tourZones[nextIdx], viewport));
    },
    [animateCameraTo, tourIndex, tourZones, viewport]
  );

  const exitTour = useCallback(() => {
    setTourIndex(null);
    animateCameraTo(getResponsiveFitCamera(nodes, viewport));
  }, [animateCameraTo, getResponsiveFitCamera, nodes, viewport]);

  const handleUndo = useCallback(() => {
    const pendingSnap = clearPendingTypingUndo();
    setHistory((prev) => {
      const committed = pendingSnap ? commitCheckpoint(prev, pendingSnap) : prev;
      const next = undoHistory(committed);
      if (next !== prev) {
        sound.click(520);
        broadcastState(next.present.nodes, next.present.wires, true);
      }
      return next;
    });
  }, [broadcastState, clearPendingTypingUndo]);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      const next = redoHistory(prev);
      if (next !== prev) {
        sound.click(680);
        broadcastState(next.present.nodes, next.present.wires, true);
      }
      return next;
    });
  }, [broadcastState]);

  const handleDeleteNodes = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      setHistory((prev) => {
        const nextSnap = {
          nodes: prev.present.nodes.filter((n) => !idSet.has(n.id)),
          wires: prev.present.wires.filter(
            (w) => !idSet.has(w.fromNodeId) && !idSet.has(w.toNodeId)
          ),
        };
        broadcastState(nextSnap.nodes, nextSnap.wires, true);
        return pushHistory(prev, nextSnap);
      });
      setSelectedIds((prev) => prev.filter((sid) => !idSet.has(sid)));
    },
    [broadcastState]
  );

  const handleDuplicateNodes = useCallback(
    (ids: string[]) => {
      const copies: CanvasNode[] = [];
      const copyIds: string[] = [];
      ids.forEach((id, idx) => {
        const src = nodes.find((n) => n.id === id);
        if (!src) return;
        const copyId = `node-${src.kind}-${Date.now()}-${idx}`;
        copyIds.push(copyId);
        copies.push({
          ...JSON.parse(JSON.stringify(src)),
          id: copyId,
          title: `${src.title} (Copy)`,
          x: src.x + 36,
          y: src.y + 36,
        });
      });
      if (copies.length === 0) return;
      sound.snap();
      setHistory((prev) => {
        const nextSnap = {
          ...prev.present,
          nodes: [...prev.present.nodes, ...copies],
        };
        broadcastState(nextSnap.nodes, nextSnap.wires, true);
        return pushHistory(prev, nextSnap);
      });
      setSelectedIds(copyIds);
    },
    [broadcastState, nodes]
  );

  const handleAlignSelected = useCallback(
    (mode: 'row' | 'col') => {
      const targets = nodes
        .filter((n) => selectedIds.includes(n.id) && n.kind !== 'zone')
        .sort((a, b) => (mode === 'row' ? a.x - b.x : a.y - b.y));
      if (targets.length < 2) return;

      sound.snap();
      const gap = 28;
      let cursor = mode === 'row' ? targets[0].x : targets[0].y;
      const anchor = mode === 'row' ? targets[0].y : targets[0].x;
      const updatedMap = new Map<string, { x: number; y: number }>();

      targets.forEach((n) => {
        if (mode === 'row') {
          updatedMap.set(n.id, { x: cursor, y: anchor });
          cursor += n.width + gap;
        } else {
          const h = nodeHeightsRef.current[n.id] || 170;
          updatedMap.set(n.id, { x: anchor, y: cursor });
          cursor += h + gap;
        }
      });

      setHistory((prev) => {
        const nextNodes = prev.present.nodes.map((n) => {
          const pos = updatedMap.get(n.id);
          return pos ? { ...n, x: pos.x, y: pos.y } : n;
        });
        const nextSnap = { ...prev.present, nodes: nextNodes };
        broadcastState(nextSnap.nodes, nextSnap.wires, true);
        return pushHistory(prev, nextSnap);
      });
      notify(`Aligned ${targets.length} cards in a ${mode === 'row' ? 'row' : 'column'}`);
    },
    [broadcastState, nodes, notify, selectedIds]
  );

  const handleTidyLayout = useCallback(() => {
    if (nodes.length === 0) return;
    sound.snap();
    const gridStep = snapToGrid ? 24 : 0;
    const previewArranged = autoArrangeWorkspace(
      nodes,
      wires,
      nodeHeightsRef.current,
      gridStep
    );
    setHistory((prev) => {
      const nextNodes = autoArrangeWorkspace(
        prev.present.nodes,
        prev.present.wires,
        nodeHeightsRef.current,
        gridStep
      );
      const nextSnap = { ...prev.present, nodes: nextNodes };
      broadcastState(nextSnap.nodes, nextSnap.wires, true);
      return pushHistory(prev, nextSnap);
    });
    animateCameraTo(getResponsiveFitCamera(previewArranged, viewport));
    notify('Tidied canvas layout by wire flow');
  }, [
    animateCameraTo,
    broadcastState,
    getResponsiveFitCamera,
    nodes,
    notify,
    snapToGrid,
    viewport,
    wires,
  ]);

  const handleDisconnectNode = useCallback(
    (id: string) => {
      sound.click(400);
      setHistory((prev) => {
        const nextSnap = {
          ...prev.present,
          wires: prev.present.wires.filter(
            (w) => w.fromNodeId !== id && w.toNodeId !== id
          ),
        };
        broadcastState(nextSnap.nodes, nextSnap.wires, true);
        return pushHistory(prev, nextSnap);
      });
    },
    [broadcastState]
  );

  const handleMeasureNode = useCallback((nodeId: string, height: number) => {
    setNodeHeights((prev) =>
      prev[nodeId] === height ? prev : { ...prev, [nodeId]: height }
    );
  }, []);

  const handleSelectNode = useCallback((id: string, additive = false) => {
    setSelectedIds((prev) => {
      if (!additive) return prev.includes(id) ? prev : [id];
      return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    });
  }, []);

  const handleUpdateNode = useCallback(
    (id: string, patch: Partial<CanvasNode>, recordHistory = true) => {
      if (recordHistory) {
        const pendingSnap = clearPendingTypingUndo();
        setHistory((prev) => {
          const base = pendingSnap ? commitCheckpoint(prev, pendingSnap) : prev;
          const nextSnap = {
            ...base.present,
            nodes: base.present.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
          };
          broadcastState(nextSnap.nodes, nextSnap.wires, true);
          return pushHistory(base, nextSnap);
        });
        return;
      }

      if (typingUndoTimerRef.current !== null) {
        window.clearTimeout(typingUndoTimerRef.current);
      }

      setHistory((prev) => {
        if (!typingUndoSnapshotRef.current) {
          typingUndoSnapshotRef.current = prev.present;
        }
        const nextSnap = {
          ...prev.present,
          nodes: prev.present.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
        };
        broadcastState(nextSnap.nodes, nextSnap.wires, false);
        return { ...prev, present: nextSnap };
      });

      typingUndoTimerRef.current = window.setTimeout(() => {
        typingUndoTimerRef.current = null;
        const pendingSnap = typingUndoSnapshotRef.current;
        typingUndoSnapshotRef.current = null;
        if (pendingSnap) {
          setHistory((prev) => commitCheckpoint(prev, pendingSnap));
          const latest = historyRef.current.present;
          broadcastState(latest.nodes, latest.wires, true);
        }
      }, 650);
    },
    [broadcastState, clearPendingTypingUndo]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (viewMode !== 'workbench') return;

      const tag = (e.target as HTMLElement)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      if (isTyping) return;

      // Keyboard numbers & math symbols drive a selected Calculator card directly
      if (
        selectedIds.length === 1 &&
        !paletteOpen &&
        !shareOpen &&
        !helpOpen &&
        !contextMenu &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        const selectedNode = nodes.find((n) => n.id === selectedIds[0]);
        if (selectedNode?.kind === 'calculator') {
          let calcKey: string | null = null;
          if (/^[0-9+\-*/().%]$/.test(e.key)) {
            calcKey = e.key;
          } else if (e.key === 'Enter' || e.key === '=') {
            calcKey = '=';
          } else if (e.key === 'Backspace') {
            calcKey = 'BACK';
          }

          if (calcKey !== null) {
            e.preventDefault();
            const sig = computeNodeSignals(selectedNode.id, nodes, wires);
            const inVal = resolveCalculatorInputValue(sig);
            const out = applyCalculatorInput(
              selectedNode.calcExpression || '0',
              calcKey,
              inVal,
              selectedNode.calcResult ?? 0
            );
            if (out.error) {
              notify(`Calculator: ${out.error}`, 'error');
              return;
            }
            sound.click(calcKey === '=' ? 840 : 620);
            if (out.commit) sound.snap();
            handleUpdateNode(
              selectedNode.id,
              { calcExpression: out.calcExpression, calcResult: out.calcResult },
              out.commit
            );
            return;
          }
        }
      }

      if (e.key === '?') {
        e.preventDefault();
        setHelpOpen((v) => !v);
        return;
      }

      if (tourIndex !== null) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          stepTour(1);
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stepTour(-1);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          exitTour();
          return;
        }
      }

      if (e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (tourIndex === null) startTour();
        else exitTour();
      } else if (
        e.shiftKey &&
        e.key.toLowerCase() === 'l' &&
        mobileLayoutPref !== 'stack' &&
        !(mobileLayoutPref === 'auto' && viewport.width < 768)
      ) {
        e.preventDefault();
        handleTidyLayout();
      } else if (e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setSnapToGrid((v) => {
          const next = !v;
          sound.click(next ? 780 : 520);
          notify(`Grid snap ${next ? 'enabled (24px)' : 'disabled'}`);
          return next;
        });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedIds.length > 0) {
        e.preventDefault();
        handleDuplicateNodes(selectedIds);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        sound.click(400);
        handleDeleteNodes(selectedIds);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
        setShareOpen(false);
        setHelpOpen(false);
        setBoardMenuOpen(false);
        setContextMenu(null);
        setSelectedIds([]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    contextMenu,
    exitTour,
    handleDeleteNodes,
    handleDuplicateNodes,
    handleRedo,
    handleTidyLayout,
    handleUndo,
    handleUpdateNode,
    helpOpen,
    mobileLayoutPref,
    nodes,
    notify,
    paletteOpen,
    selectedIds,
    shareOpen,
    startTour,
    stepTour,
    tourIndex,
    viewMode,
    viewport.width,
    wires,
  ]);

  const handleSpawnNode = (kind: NodeKind, worldPos?: { x: number; y: number }) => {
    sound.snap();
    const centerWorld =
      worldPos || screenToWorld(viewport.width / 2, viewport.height / 2, camera);
    const id = `node-${kind}-${Date.now()}`;
    const offset = worldPos ? 0 : (nodes.length % 5) * 18;

    let rawX = Math.round(centerWorld.x - (worldPos ? 20 : 130) + offset);
    let rawY = Math.round(centerWorld.y - (worldPos ? 20 : 80) + offset);
    if (snapToGrid) {
      rawX = Math.round(rawX / GRID_STEP) * GRID_STEP;
      rawY = Math.round(rawY / GRID_STEP) * GRID_STEP;
    }

    const titleMap: Record<NodeKind, string> = {
      note: 'Note & Brief',
      checklist: 'Quick Tasks',
      ledger: 'Quick Expenses',
      calculator: 'Formula Calc',
      gauge: 'Goal Monitor',
      chrono: 'Focus Timer',
      upi: 'UPI Split QR',
      chart: 'Spend Chart',
      rule: 'Auto Rule',
      board: 'Sprint Board',
      sheet: 'Cost Sheet',
      portal: 'Tab Vault',
      zone: 'NEW SECTION FRAME',
    };

    const spawnWidth =
      kind === 'zone'
        ? 600
        : kind === 'board'
          ? 520
          : kind === 'sheet'
            ? 480
            : kind === 'portal'
              ? 420
              : 308;

    let newNode: CanvasNode = {
      id,
      kind,
      title: titleMap[kind],
      x: rawX,
      y: rawY,
      width: spawnWidth,
      height: kind === 'zone' ? 420 : undefined,
      tag:
        kind === 'upi'
          ? 'SPLIT QR'
          : kind === 'calculator'
            ? 'CALC'
            : kind === 'rule'
              ? 'RULE'
              : kind === 'gauge'
                ? 'MONITOR'
                : kind === 'chrono'
                  ? 'TIMER'
                  : kind === 'portal'
                    ? 'WEB'
                    : kind.toUpperCase(),
    };

    if (kind === 'note') {
      newNode.body = '';
    } else if (kind === 'checklist') {
      newNode.items = [
        { id: `i-${Date.now()}-1`, label: 'First milestone', done: false },
        { id: `i-${Date.now()}-2`, label: 'Second milestone', done: false },
      ];
    } else if (kind === 'ledger') {
      newNode.currency = '₹';
      newNode.entries = [{ id: `l-${Date.now()}`, label: 'Base item', amount: 1200 }];
    } else if (kind === 'calculator') {
      newNode.calcExpression = '0';
      newNode.calcResult = 0;
    } else if (kind === 'chrono') {
      newNode.chronoSeconds = 1500;
      newNode.chronoRemaining = 1500;
      newNode.chronoRunning = false;
    } else if (kind === 'upi') {
      newNode.upiVpa = 'yourname@okaxis';
      newNode.upiName = '';
      newNode.splitCount = 2;
      newNode.fallbackAmount = 500;
      newNode.upiLockAmount = true;
    } else if (kind === 'rule') {
      newNode.ruleMetric = 'value';
      newNode.ruleOp = '>';
      newNode.ruleThreshold = 10000;
    } else if (kind === 'board') {
      const ts = Date.now();
      newNode.kanbanCards = [
        { id: `kb-${ts}-1`, title: 'Scope requirements & architecture', stage: 'todo' },
        { id: `kb-${ts}-2`, title: 'Build core integration & state flow', stage: 'doing' },
        { id: `kb-${ts}-3`, title: 'Verify workspace layout & signals', stage: 'done' },
      ];
    } else if (kind === 'sheet') {
      const ts = Date.now();
      newNode.currency = '₹';
      newNode.sheetRows = [
        { id: `sr-${ts}-1`, item: 'Cloud Hosting & Compute', qty: 2, rate: 2500 },
        { id: `sr-${ts}-2`, item: 'Design & API Seat', qty: 3, rate: 1400 },
      ];
    } else if (kind === 'portal') {
      const ts = Date.now();
      newNode.portalLinks = [
        { id: `pl-${ts}-1`, label: 'Project Repository', url: 'https://github.com', embed: false },
        { id: `pl-${ts}-2`, label: 'MDN Web Docs', url: 'https://developer.mozilla.org', embed: false },
      ];
    }

    setHistory((prev) => {
      const nextNodes =
        kind === 'zone' ? [newNode, ...prev.present.nodes] : [...prev.present.nodes, newNode];
      const nextSnap = { ...prev.present, nodes: nextNodes };
      broadcastState(nextSnap.nodes, nextSnap.wires, true);
      return pushHistory(prev, nextSnap);
    });
    setSelectedIds([id]);
  };

  const handleReset = () => {
    sound.click(600);
    const nextSnap = { nodes: INITIAL_NODES, wires: INITIAL_WIRES };
    setHistory((prev) => pushHistory(prev, nextSnap));
    broadcastState(nextSnap.nodes, nextSnap.wires, true);
    animateCameraTo(getResponsiveFitCamera(INITIAL_NODES, viewport));
    notify('Board reset to starter template');
  };

  const handleSelectPreset = (preset: WorkspacePreset) => {
    sound.snap();
    setTourIndex(null);
    setSelectedIds([]);
    setBoardMenuOpen(false);
    setStore((prev) => {
      const withCurrent = {
        ...prev,
        boards: prev.boards.map((b) =>
          b.id === prev.activeId ? { ...b, nodes, wires, updatedAt: Date.now() } : b
        ),
      };
      const next = createBoard(withCurrent, preset.name, preset.nodes, preset.wires);
      saveWorkspaceStore(next);
      return next;
    });
    prevRulePassedRef.current = null;
    setHistory(createHistory({ nodes: preset.nodes, wires: preset.wires }));
    animateCameraTo(getResponsiveFitCamera(preset.nodes, viewport));
    notify(`Created board: ${preset.name}`);
  };

  const handleExportJson = () => {
    const payload = JSON.stringify({ version: 1, name: activeBoard.name, nodes, wires }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sutra-${activeBoard.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.sutra.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported .sutra.json snapshot');
  };

  const handleExportPng = () => {
    const ok = exportWorkspaceAsPng(activeBoard.name, nodes, wires, nodeHeights, theme);
    if (ok) notify('Downloaded 2x PNG blueprint');
    else notify('Could not generate PNG export', 'error');
  };

  const handleImportJson = async (file: File) => {
    try {
      if (file.size > 2_000_000) {
        notify('Import rejected: file exceeds 2MB limit', 'error');
        return;
      }
      const text = await file.text();
      const parsed = JSON.parse(text);
      const valid = validateWorkspacePayload(parsed);
      if (!valid.ok) {
        notify(`Invalid file: ${valid.error}`, 'error');
        return;
      }
      setHistory((prev) => pushHistory(prev, valid.data));
      broadcastState(valid.data.nodes, valid.data.wires, true);
      animateCameraTo(getResponsiveFitCamera(valid.data.nodes, viewport));
      sound.snap();
      notify(`Imported ${valid.data.nodes.length} cards safely`);
    } catch {
      notify('Failed to parse JSON file', 'error');
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    setContextMenu(null);
    setBoardMenuOpen(false);
    setIsCameraAnimating(false);

    if (e.pointerType === 'touch') {
      activeTouchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchPointsRef.current.size === 2) {
        panState.current.active = false;
        const pts = Array.from(activeTouchPointsRef.current.values());
        const dist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const mx = (pts[0].x + pts[1].x) / 2;
        const my = (pts[0].y + pts[1].y) / 2;
        pinchStartRef.current = {
          dist,
          zoom: camera.zoom,
          worldX: (mx - camera.x) / camera.zoom,
          worldY: (my - camera.y) / camera.zoom,
        };
        return;
      }
    }

    if (e.shiftKey && e.button === 0) {
      const w = screenToWorld(e.clientX, e.clientY, camera);
      setMarquee({ startX: w.x, startY: w.y, currX: w.x, currY: w.y });
      return;
    }

    setSelectedIds([]);

    if (e.button === 0 || e.button === 1) {
      panState.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        camStartX: camera.x,
        camStartY: camera.y,
      };
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' && activeTouchPointsRef.current.has(e.pointerId)) {
      activeTouchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchPointsRef.current.size === 2 && pinchStartRef.current) {
        const pts = Array.from(activeTouchPointsRef.current.values());
        const dist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const mx = (pts[0].x + pts[1].x) / 2;
        const my = (pts[0].y + pts[1].y) / 2;
        const start = pinchStartRef.current;
        const nextZoom = clampZoom(start.zoom * (dist / start.dist));
        setCamera({
          zoom: nextZoom,
          x: mx - start.worldX * nextZoom,
          y: my - start.worldY * nextZoom,
        });
        return;
      }
    }

    const worldPt = screenToWorld(e.clientX, e.clientY, camera);

    const now = performance.now();
    if (now - lastCursorSentRef.current >= 33) {
      lastCursorSentRef.current = now;
      channelRef.current?.postMessage({
        type: 'CURSOR',
        senderId: tabId,
        name: peerName,
        color: peerColor,
        x: worldPt.x,
        y: worldPt.y,
      });
    }

    if (marquee) {
      const nextBox = { ...marquee, currX: worldPt.x, currY: worldPt.y };
      setMarquee(nextBox);

      const minX = Math.min(nextBox.startX, nextBox.currX);
      const maxX = Math.max(nextBox.startX, nextBox.currX);
      const minY = Math.min(nextBox.startY, nextBox.currY);
      const maxY = Math.max(nextBox.startY, nextBox.currY);

      const inside = nodes
        .filter((n) => {
          if (n.kind === 'zone') return false;
          const nh = nodeHeights[n.id] ?? 160;
          return (
            n.x + n.width >= minX &&
            n.x <= maxX &&
            n.y + nh >= minY &&
            n.y <= maxY
          );
        })
        .map((n) => n.id);
      setSelectedIds(inside);
      return;
    }

    if (panState.current.active) {
      const dx = e.clientX - panState.current.startX;
      const dy = e.clientY - panState.current.startY;
      setCamera((prev) => ({
        ...prev,
        x: panState.current.camStartX + dx,
        y: panState.current.camStartY + dy,
      }));
      return;
    }

    if (resizeNodeState.current.nodeId) {
      const dx = (e.clientX - resizeNodeState.current.startMouseX) / camera.zoom;
      const dy = (e.clientY - resizeNodeState.current.startMouseY) / camera.zoom;
      const targetId = resizeNodeState.current.nodeId;
      resizeNodeState.current.resized = true;
      setHistory((prev) => {
        const nextNodes = prev.present.nodes.map((n) => {
          if (n.id !== targetId) return n;
          if (n.kind === 'zone') {
            let zW = Math.max(320, Math.min(2400, Math.round(resizeNodeState.current.startW + dx)));
            let zH = Math.max(240, Math.min(2000, Math.round(resizeNodeState.current.startH + dy)));
            if (snapToGrid) {
              zW = Math.round(zW / GRID_STEP) * GRID_STEP;
              zH = Math.round(zH / GRID_STEP) * GRID_STEP;
            }
            return { ...n, width: zW, height: zH };
          }
          let cW = Math.max(240, Math.min(820, Math.round(resizeNodeState.current.startW + dx)));
          if (snapToGrid) {
            cW = Math.round(cW / GRID_STEP) * GRID_STEP;
          }
          return { ...n, width: cW };
        });
        broadcastState(nextNodes, prev.present.wires, false);
        return {
          ...prev,
          present: { ...prev.present, nodes: nextNodes },
        };
      });
      return;
    }

    if (dragNodeState.current.active) {
      const dx = (e.clientX - dragNodeState.current.startMouseX) / camera.zoom;
      const dy = (e.clientY - dragNodeState.current.startMouseY) / camera.zoom;
      const initialPositions = dragNodeState.current.initialPositions;
      dragNodeState.current.moved = true;

      setHistory((prev) => {
        const nextNodes = prev.present.nodes.map((n) => {
          const init = initialPositions[n.id];
          if (!init) return n;
          let nx = Math.round(init.x + dx);
          let ny = Math.round(init.y + dy);
          if (snapToGrid) {
            nx = Math.round(nx / GRID_STEP) * GRID_STEP;
            ny = Math.round(ny / GRID_STEP) * GRID_STEP;
          }
          return { ...n, x: nx, y: ny };
        });
        broadcastState(nextNodes, prev.present.wires, false);
        return {
          ...prev,
          present: { ...prev.present, nodes: nextNodes },
        };
      });
      return;
    }

    if (wiringFrom) {
      setWiringFrom((prev) =>
        prev ? { ...prev, currX: worldPt.x, currY: worldPt.y } : null
      );
    }
  };

  const handleCanvasContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const world = screenToWorld(e.clientX, e.clientY, camera);
    sound.click(640);
    setContextMenu({
      screenX: e.clientX,
      screenY: e.clientY,
      worldX: world.x,
      worldY: world.y,
      targetNodeId: null,
    });
  };

  const handleNodeContextMenu = useCallback(
    (e: React.MouseEvent, nodeId: string) => {
      const world = screenToWorld(e.clientX, e.clientY, camera);
      sound.click(640);
      setContextMenu({
        screenX: e.clientX,
        screenY: e.clientY,
        worldX: world.x,
        worldY: world.y,
        targetNodeId: nodeId,
      });
    },
    [camera]
  );

  const handleDoubleClick = (e: React.MouseEvent) => {
    // Only spawn a Note when double-clicking the bare canvas background—never on cards, wires, or controls
    if (e.target !== canvasRef.current) return;
    const world = screenToWorld(e.clientX, e.clientY, camera);
    handleSpawnNode('note', { x: world.x - 115, y: world.y - 45 });
  };

  const handleNodeDragStart = useCallback(
    (e: React.PointerEvent, id: string) => {
      const idsToDrag =
        selectedIds.includes(id) && selectedIds.length > 1 ? selectedIds : [id];
      const initialPositions: Record<string, { x: number; y: number }> = {};

      idsToDrag.forEach((targetId) => {
        const node = nodes.find((n) => n.id === targetId);
        if (node) initialPositions[targetId] = { x: node.x, y: node.y };
      });

      dragNodeState.current = {
        active: true,
        startMouseX: e.clientX,
        startMouseY: e.clientY,
        initialPositions,
        moved: false,
        preDragSnapshot: { nodes, wires },
      };
    },
    [nodes, selectedIds, wires]
  );

  const handleNodeResizeStart = useCallback(
    (e: React.PointerEvent, id: string) => {
      const node = nodes.find((n) => n.id === id);
      if (!node) return;
      resizeNodeState.current = {
        nodeId: id,
        startMouseX: e.clientX,
        startMouseY: e.clientY,
        startW: node.width,
        startH: node.height || 420,
        resized: false,
        preResizeSnapshot: { nodes, wires },
      };
    },
    [nodes, wires]
  );

  const handlePortMouseDown = useCallback(
    (e: React.PointerEvent, nodeId: string, portType: 'in' | 'out') => {
      if (portType !== 'out') return;
      const world = screenToWorld(e.clientX, e.clientY, camera);
      sound.click(780);
      setWiringFrom({
        nodeId,
        startX: world.x,
        startY: world.y,
        currX: world.x,
        currY: world.y,
      });
    },
    [camera]
  );

  const handleConnectNodes = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) {
        notify('Cannot wire a card to itself', 'error');
        return;
      }

      if (wouldCreateCycle(wires, fromId, toId)) {
        sound.click(300);
        notify('Circular wire blocked (DAG protection)', 'error');
        return;
      }

      const exists = wires.some(
        (w) => w.fromNodeId === fromId && w.toNodeId === toId
      );
      if (!exists) {
        sound.snap();
        const newWire: Wire = {
          id: `wire-${Date.now()}`,
          fromNodeId: fromId,
          toNodeId: toId,
        };
        setHistory((prev) => {
          const nextSnap = {
            ...prev.present,
            wires: [...prev.present.wires, newWire],
          };
          broadcastState(nextSnap.nodes, nextSnap.wires, true);
          return pushHistory(prev, nextSnap);
        });
        const srcTitle = nodes.find((n) => n.id === fromId)?.title || 'Card';
        const dstTitle = nodes.find((n) => n.id === toId)?.title || 'Card';
        notify(`Connected ${srcTitle} → ${dstTitle}`);
      }
    },
    [broadcastState, nodes, notify, wires]
  );

  const handlePortMouseUp = useCallback(
    (_e: React.PointerEvent, targetNodeId: string, portType: 'in' | 'out') => {
      if (!wiringFrom || portType !== 'in') return;
      handleConnectNodes(wiringFrom.nodeId, targetNodeId);
      setWiringFrom(null);
    },
    [handleConnectNodes, wiringFrom]
  );

  const handleRemoveWire = useCallback(
    (wireId: string) => {
      sound.click(380);
      setHistory((prev) => {
        const nextSnap = {
          ...prev.present,
          wires: prev.present.wires.filter((w) => w.id !== wireId),
        };
        broadcastState(nextSnap.nodes, nextSnap.wires, true);
        return pushHistory(prev, nextSnap);
      });
    },
    [broadcastState]
  );

  const isPaper = theme === 'paper';
  const isCompactViewport = viewport.width < 768;
  const isStackMode =
    mobileLayoutPref === 'stack' || (mobileLayoutPref === 'auto' && isCompactViewport);
  const bgStyle = isPaper ? '#F3F1EC' : '#0E0E0D';
  const dotColor = isPaper ? '#D4D0C7' : '#262622';
  const gridSpacing = GRID_STEP * camera.zoom;
  const peerList = Object.values(peers);
  const storageBytes = new Blob([JSON.stringify({ nodes, wires })]).size;
  const focusedNodeIds: Set<string> | null = (() => {
    if (selectedIds.length === 0) return null;
    const set = new Set(selectedIds);
    for (const w of wires) {
      if (set.has(w.fromNodeId)) set.add(w.toNodeId);
      if (set.has(w.toNodeId)) set.add(w.fromNodeId);
    }
    return set;
  })();

  const contextTargetNode = contextMenu?.targetNodeId
    ? nodes.find((n) => n.id === contextMenu.targetNodeId) || null
    : null;
  const contextTargetHasWires = contextTargetNode
    ? wires.some(
        (w) => w.fromNodeId === contextTargetNode.id || w.toNodeId === contextTargetNode.id
      )
    : false;

  return (
    <>
    <div
      ref={canvasRef}
      style={{
        colorScheme: isPaper ? 'light' : 'dark',
        backgroundColor: bgStyle,
        backgroundImage: `radial-gradient(${dotColor} 1.2px, transparent 1.2px)`,
        backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
        backgroundPosition: `${camera.x}px ${camera.y}px`,
      }}
      onPointerDown={
        viewMode === 'workbench' && !isStackMode ? handleCanvasPointerDown : undefined
      }
      onPointerMove={
        viewMode === 'workbench' && !isStackMode ? handleCanvasPointerMove : undefined
      }
      onContextMenu={
        viewMode === 'workbench' && !isStackMode ? handleCanvasContextMenu : undefined
      }
      onDoubleClick={
        viewMode === 'workbench' && !isStackMode ? handleDoubleClick : undefined
      }
      className={`no-print relative w-full h-full overflow-hidden transition-colors duration-200 ${
        viewMode === 'workbench' && !isStackMode
          ? 'touch-none cursor-grab active:cursor-grabbing'
          : ''
      }`}
    >
      {viewMode === 'landing' && (
        <LandingPage
          theme={theme}
          canInstallPwa={Boolean(installPromptEvent)}
          onInstallPwa={handleInstallPwa}
          onToggleTheme={() => {
            sound.click(640);
            setTheme((t) => (t === 'paper' ? 'carbon' : 'paper'));
          }}
          onEnterWorkbench={(preset) => {
            if (preset) {
              handleSelectPreset(preset);
            }
            navigateView('workbench');
          }}
        />
      )}

      {viewMode === 'workbench' && (
        <>
          {/* TOP BAR */}
          <header
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            className={`fixed top-2.5 left-2.5 right-2.5 z-30 flex items-center justify-between gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-lg border backdrop-blur-md transition-colors ${
              isPaper
                ? 'bg-[#FFFFFF]/92 border-[#DCD8CE] text-[#141412] shadow-[0_1px_4px_rgba(20,20,18,0.06)]'
                : 'bg-[#161614]/92 border-[#2A2A26] text-[#F2EFE9] shadow-[0_2px_10px_rgba(0,0,0,0.35)]'
            }`}
          >
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button
                onClick={() => {
                  sound.click(640);
                  navigateView('landing');
                }}
                className="flex items-center gap-2 hover:opacity-80 transition-opacity shrink-0"
                title="Back to Home"
              >
                <div className="w-2.5 h-2.5 rounded-sm bg-[#E64815]" />
                <span className="hidden sm:inline font-bold tracking-tight text-sm">SUTRA</span>
              </button>

              {/* Multi-Board Switcher */}
              <div ref={boardMenuRef} className="relative min-w-0 flex-1 sm:flex-initial">
                <button
                  onClick={() => {
                    sound.click(600);
                    setBoardMenuOpen((v) => !v);
                  }}
                  className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors max-w-full sm:max-w-[210px] ${
                    isPaper
                      ? 'border-[#E0DDD4] bg-[#F7F5F0] hover:border-[#E64815]'
                      : 'border-[#2E2E29] bg-[#1D1D1A] hover:border-[#E64815]'
                  }`}
                >
                  <span className="truncate">{activeBoard.name}</span>
                  <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
                </button>

                {boardMenuOpen && (
                  <div
                    className={`absolute left-0 mt-2 w-64 max-w-[calc(100vw-24px)] rounded-xl border shadow-2xl p-2 z-50 ${
                      isPaper
                        ? 'bg-white border-[#D5D1C7] text-[#141412]'
                        : 'bg-[#161614] border-[#2E2E29] text-[#F2EFE9]'
                    }`}
                  >
                    <div className="px-2 py-1 flex items-center justify-between">
                      <span className="font-mono-tech text-[10px] uppercase opacity-60">
                        Boards ({store.boards.length})
                      </span>
                      <button
                        onClick={handleCreateBlankBoard}
                        className="flex items-center gap-1 text-[11px] font-medium text-[#E64815] hover:underline"
                      >
                        <Plus className="w-3 h-3" /> New Board
                      </button>
                    </div>

                    <div className="px-1.5 py-1.5 mb-1">
                      <input
                        value={activeBoard.name}
                        onChange={(e) =>
                          setStore((prev) =>
                            renameBoard(prev, prev.activeId, e.target.value)
                          )
                        }
                        placeholder="Rename current board..."
                        className={`w-full text-xs px-2 py-1 rounded border outline-none bg-transparent ${
                          isPaper ? 'border-[#E0DDD4]' : 'border-[#2E2E29]'
                        }`}
                      />
                    </div>

                    <div className="max-h-48 overflow-y-auto space-y-0.5">
                      {store.boards.map((b) => (
                        <div
                          key={b.id}
                          className={`group flex items-center justify-between px-2 py-1.5 rounded-lg text-xs cursor-pointer ${
                            b.id === store.activeId
                              ? isPaper
                                ? 'bg-[#F3F1EC] font-semibold'
                                : 'bg-[#23231F] font-semibold'
                              : isPaper
                                ? 'hover:bg-[#F7F5F0]'
                                : 'hover:bg-[#1E1E1B]'
                          }`}
                          onClick={() => handleSelectBoard(b.id)}
                        >
                          <span className="truncate flex-1">{b.name}</span>
                          {store.boards.length > 1 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteBoard(b.id);
                              }}
                              className="opacity-0 group-hover:opacity-70 hover:!opacity-100 hover:text-[#DC2626] ml-2"
                              title="Delete board"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div
                className={`hidden lg:flex items-center gap-2.5 font-mono-tech text-[11px] ${
                  isPaper ? 'text-[#737068]' : 'text-[#8E8B82]'
                }`}
              >
                <span>{Math.round(camera.zoom * 100)}%</span>
                {snapToGrid && <span className="text-[#E64815]">SNAP</span>}
                {camera.zoom < 0.42 && (
                  <span className="text-[#E64815] font-semibold">OVERVIEW</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                onClick={() => {
                  sound.click(640);
                  setMobileLayoutPref((prev) => {
                    const currStack =
                      prev === 'stack' || (prev === 'auto' && isCompactViewport);
                    return currStack ? 'canvas' : 'stack';
                  });
                }}
                className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium transition-colors ${
                  isPaper
                    ? 'border-[#E0DDD4] hover:bg-[#F3F1EC]'
                    : 'border-[#2E2E29] hover:bg-[#22221F]'
                }`}
                title={isStackMode ? 'Switch to 2D Canvas' : 'Switch to Responsive Card Stack'}
              >
                {isStackMode ? (
                  <Layers className="w-3.5 h-3.5 text-[#E64815]" />
                ) : (
                  <LayoutList className="w-3.5 h-3.5 text-[#E64815]" />
                )}
                <span className="hidden md:inline">{isStackMode ? 'Canvas' : 'Stack'}</span>
              </button>

              {!isStackMode && (
                <>
                  <button
                    onClick={handleTidyLayout}
                    className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors ${
                      isPaper
                        ? 'border-[#E0DDD4] hover:bg-[#F3F1EC]'
                        : 'border-[#2E2E29] hover:bg-[#22221F]'
                    }`}
                    title="Tidy Canvas Layout by Wire Flow (Shift+L)"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#E64815]" />
                    <span className="hidden md:inline">Tidy</span>
                  </button>

                  <button
                    onClick={() => (tourIndex === null ? startTour() : exitTour())}
                    className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors ${
                      tourIndex !== null
                        ? isPaper
                          ? 'bg-[#141412] border-[#141412] text-white'
                          : 'bg-[#F2EFE9] border-[#F2EFE9] text-[#141412]'
                        : isPaper
                          ? 'border-[#E0DDD4] hover:bg-[#F3F1EC]'
                          : 'border-[#2E2E29] hover:bg-[#22221F]'
                    }`}
                    title="Surface Tour (Shift+P)"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Tour</span>
                  </button>
                </>
              )}

              <button
                onClick={() => {
                  sound.click(680);
                  setShareOpen(true);
                }}
                className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors ${
                  isPaper
                    ? 'border-[#E0DDD4] hover:bg-[#F3F1EC]'
                    : 'border-[#2E2E29] hover:bg-[#22221F]'
                }`}
                title="Share / Export"
              >
                <Share2 className="w-3.5 h-3.5 text-[#18794E]" />
                <span className="hidden sm:inline">
                  {peerList.length > 0 ? `Share (${peerList.length + 1})` : 'Share'}
                </span>
              </button>

              {!isStackMode && (
                <div
                  className={`hidden md:flex items-center rounded-lg border ${
                    isPaper ? 'border-[#E0DDD4]' : 'border-[#2A2A26]'
                  }`}
                >
                  <button
                    onClick={() =>
                      animateCameraTo({
                        ...camera,
                        zoom: clampZoom(camera.zoom - 0.18),
                      })
                    }
                    className="p-1.5 hover:text-[#E64815] transition-colors"
                    title="Zoom out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => animateCameraTo(getResponsiveFitCamera(nodes, viewport))}
                    className="px-1.5 font-mono-tech text-[10.5px] hover:text-[#E64815]"
                    title="Fit cards to screen"
                  >
                    <Maximize2 className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() =>
                      animateCameraTo({
                        ...camera,
                        zoom: clampZoom(camera.zoom + 0.18),
                      })
                    }
                    className="p-1.5 hover:text-[#E64815] transition-colors"
                    title="Zoom in"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                onClick={() => {
                  sound.click(640);
                  setHelpOpen(true);
                }}
                className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors ${
                  isPaper ? 'border-[#E0DDD4] hover:bg-[#F3F1EC]' : 'border-[#2A2A26] hover:bg-[#22221F]'
                }`}
                title="How SUTRA Works · Workflows & Shortcuts (?)"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#E64815]" />
                <span className="hidden sm:inline">Guide</span>
              </button>

              <button
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  sound.muted = next;
                  if (!next) sound.click(720);
                }}
                className={`hidden sm:inline-flex p-1.5 rounded-lg border transition-colors ${
                  isPaper ? 'border-[#E0DDD4] hover:bg-[#F3F1EC]' : 'border-[#2A2A26] hover:bg-[#22221F]'
                }`}
                title={muted ? 'Unmute sound' : 'Mute sound'}
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              <button
                onClick={() => {
                  sound.click(640);
                  setTheme((t) => (t === 'paper' ? 'carbon' : 'paper'));
                }}
                className={`p-1.5 rounded-lg border transition-colors ${
                  isPaper ? 'border-[#E0DDD4] hover:bg-[#F3F1EC]' : 'border-[#2A2A26] hover:bg-[#22221F]'
                }`}
                title={isPaper ? 'Switch to Carbon Dark' : 'Switch to Daylight Paper'}
              >
                {isPaper ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              </button>
            </div>
          </header>

          {/* MULTI-SELECT CONTEXTUAL ACTION PILL (Visible only when 2+ cards selected) */}
          {selectedIds.length >= 2 && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className={`fixed top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-xl border shadow-lg backdrop-blur-md text-xs ${
                isPaper
                  ? 'bg-[#FFFFFF]/95 border-[#DCD8CE] text-[#141412]'
                  : 'bg-[#161614]/95 border-[#2E2E29] text-[#F2EFE9]'
              }`}
            >
              <span className="font-mono-tech text-[10.5px] font-bold text-[#E64815] px-1">
                {selectedIds.length} SELECTED
              </span>
              <button
                onClick={() => handleAlignSelected('row')}
                className="flex items-center gap-1 px-2 py-1 rounded hover:bg-[#E64815]/10 hover:text-[#E64815]"
                title="Align Row"
              >
                <AlignHorizontalJustifyStart className="w-3.5 h-3.5" />
                <span>Row</span>
              </button>
              <button
                onClick={() => handleAlignSelected('col')}
                className="flex items-center gap-1 px-2 py-1 rounded hover:bg-[#E64815]/10 hover:text-[#E64815]"
                title="Align Column"
              >
                <AlignVerticalJustifyStart className="w-3.5 h-3.5" />
                <span>Column</span>
              </button>
              <button
                onClick={() => handleDuplicateNodes(selectedIds)}
                className="flex items-center gap-1 px-2 py-1 rounded hover:bg-[#E64815]/10 hover:text-[#E64815]"
                title="Duplicate Selected (Ctrl+D)"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Dup</span>
              </button>
              <button
                onClick={() => handleDeleteNodes(selectedIds)}
                className="flex items-center gap-1 px-2 py-1 rounded text-[#DC2626] hover:bg-[#DC2626]/10"
                title="Delete Selected (Del)"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          )}

          {/* SYSTEM DIAGNOSTICS HUD */}
          {showTelemetry && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className={`fixed top-16 left-3 z-30 p-3 rounded-xl border font-mono-tech text-[10.5px] space-y-1 backdrop-blur-md ${
                isPaper
                  ? 'bg-[#FFFFFF]/90 border-[#DCD8CE] text-[#141412]'
                  : 'bg-[#161614]/90 border-[#2A2A26] text-[#F2EFE9]'
              }`}
            >
              <div className="text-[#E64815] font-semibold mb-1">SYSTEM DIAGNOSTICS</div>
              <div>FRAME RATE : {fps} FPS</div>
              <div>CARDS / WIRES : {nodes.length} / {wires.length}</div>
              <div>STATE FOOTPRINT : {(storageBytes / 1024).toFixed(2)} KB</div>
              <div>UNDO DEPTH : {history.past.length}</div>
              <div>LOCAL TAB SYNC : ACTIVE</div>
            </div>
          )}

          {/* TOAST FEEDBACK */}
          {toast && (
            <div
              className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-3.5 py-2 rounded-lg border shadow-lg text-xs font-medium ${
                toast.type === 'error'
                  ? 'bg-[#FEE2E2] border-[#EF4444] text-[#991B1B]'
                  : isPaper
                    ? 'bg-[#141412] border-[#141412] text-[#FFFFFF]'
                    : 'bg-[#F2EFE9] border-[#F2EFE9] text-[#141412]'
              }`}
            >
              {toast.type === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#18794E]" />
              )}
              <span>{toast.msg}</span>
            </div>
          )}

          {/* RESPONSIVE MOBILE/STACK WORKSPACE VIEW OR 2D SPATIAL CANVAS */}
          {isStackMode ? (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="relative z-10 h-full w-full overflow-y-auto touch-pan-y pt-20 pb-24 px-3 sm:px-6"
            >
              <div className="max-w-2xl mx-auto space-y-5">
                {(() => {
                  const zones = nodes.filter((n) => n.kind === 'zone');
                  const cards = nodes.filter((n) => n.kind !== 'zone');
                  const assignedIds = new Set<string>();

                  const sections = zones.map((zone) => {
                    const zoneCards = cards.filter((c) => {
                      const cx = c.x + c.width / 2;
                      const cy = c.y + 40;
                      const inside =
                        cx >= zone.x &&
                        cx <= zone.x + zone.width &&
                        cy >= zone.y &&
                        cy <= zone.y + (zone.height || 420);
                      if (inside) assignedIds.add(c.id);
                      return inside;
                    });
                    return { id: zone.id, title: zone.title, cards: zoneCards };
                  });

                  const ungrouped = cards.filter((c) => !assignedIds.has(c.id));
                  if (ungrouped.length > 0) {
                    sections.push({
                      id: 'ungrouped',
                      title: sections.length > 0 ? 'ADDED CARDS' : 'WORKSPACE MODULES',
                      cards: ungrouped,
                    });
                  }

                  if (cards.length === 0) {
                    return (
                      <div
                        className={`rounded-xl border border-dashed p-8 text-center text-xs ${
                          isPaper
                            ? 'border-[#C9C5BA] text-[#737068]'
                            : 'border-[#33332E] text-[#8E8B82]'
                        }`}
                      >
                        Tap a module in the bottom bar to start building on this workspace.
                      </div>
                    );
                  }

                  const nonEmptySections = sections.filter((s) => s.cards.length > 0);
                  const activeFilter =
                    stackSectionFilter === 'all' ||
                    nonEmptySections.some((s) => s.id === stackSectionFilter)
                      ? stackSectionFilter
                      : 'all';
                  const filteredSections =
                    activeFilter === 'all'
                      ? nonEmptySections
                      : nonEmptySections.filter((s) => s.id === activeFilter);
                  const allVisibleCards = filteredSections.flatMap((s) => s.cards);
                  const allCollapsed =
                    allVisibleCards.length > 0 &&
                    allVisibleCards.every((c) => collapsedNodeIds[c.id]);

                  return (
                    <>
                      <div className="flex items-center justify-between gap-2 pb-1">
                        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 flex-1">
                          {nonEmptySections.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                sound.click(620);
                                setStackSectionFilter('all');
                              }}
                              className={`px-2.5 py-1 rounded-md border font-mono-tech text-[10px] font-semibold shrink-0 transition-colors ${
                                activeFilter === 'all'
                                  ? isPaper
                                    ? 'bg-[#141412] border-[#141412] text-white'
                                    : 'bg-[#F2EFE9] border-[#F2EFE9] text-[#141412]'
                                  : isPaper
                                    ? 'bg-white border-[#DCD8CE] text-[#6F6D66]'
                                    : 'bg-[#161614] border-[#2A2A26] text-[#8E8B82]'
                              }`}
                            >
                              All ({cards.length})
                            </button>
                          )}
                          {nonEmptySections.map((sec) => (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => {
                                sound.click(620);
                                setStackSectionFilter(sec.id);
                              }}
                              className={`px-2.5 py-1 rounded-md border font-mono-tech text-[10px] font-semibold shrink-0 truncate max-w-[170px] transition-colors ${
                                activeFilter === sec.id
                                  ? isPaper
                                    ? 'bg-[#141412] border-[#141412] text-white'
                                    : 'bg-[#F2EFE9] border-[#F2EFE9] text-[#141412]'
                                  : isPaper
                                    ? 'bg-white border-[#DCD8CE] text-[#6F6D66]'
                                    : 'bg-[#161614] border-[#2A2A26] text-[#8E8B82]'
                              }`}
                            >
                              {sec.title.replace(/^\d+\s*\/\s*/, '')} ({sec.cards.length})
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            sound.click(600);
                            const nextState = !allCollapsed;
                            setCollapsedNodeIds((prev) => {
                              const next = { ...prev };
                              for (const c of allVisibleCards) {
                                next[c.id] = nextState;
                              }
                              return next;
                            });
                          }}
                          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border font-mono-tech text-[10px] font-semibold shrink-0 transition-colors ${
                            isPaper
                              ? 'bg-white border-[#DCD8CE] text-[#141412] hover:border-[#E64815]'
                              : 'bg-[#161614] border-[#2A2A26] text-[#F2EFE9] hover:border-[#E64815]'
                          }`}
                          title={allCollapsed ? 'Expand all cards' : 'Collapse all cards'}
                        >
                          <ChevronsUpDown className="w-3 h-3 text-[#E64815]" />
                          <span>{allCollapsed ? 'Expand' : 'Compact'}</span>
                        </button>
                      </div>

                      {filteredSections.map((sec) => (
                        <div key={sec.id} className="space-y-3">
                          <div
                            className={`flex items-center justify-between px-1 font-mono-tech text-[10.5px] font-semibold tracking-wider uppercase ${
                              isPaper ? 'text-[#6F6D66]' : 'text-[#8E8B82]'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#E64815]" />
                              {sec.title}
                            </span>
                            <span>{sec.cards.length}</span>
                          </div>
                          <div className="space-y-3">
                            {sec.cards.map((node) => (
                              <NodeCard
                                key={node.id}
                                node={node}
                                allNodes={nodes}
                                wires={wires}
                                nodeHeights={nodeHeights}
                                zoom={1}
                                theme={theme}
                                layoutMode="flow"
                                collapsed={Boolean(collapsedNodeIds[node.id])}
                                onToggleCollapse={(id) =>
                                  setCollapsedNodeIds((prev) => ({
                                    ...prev,
                                    [id]: !prev[id],
                                  }))
                                }
                                isSelected={selectedIds.includes(node.id)}
                                onSelect={handleSelectNode}
                                onUpdate={handleUpdateNode}
                                onDelete={(id) => handleDeleteNodes([id])}
                                onDragStart={handleNodeDragStart}
                                onResizeStart={handleNodeResizeStart}
                                onPortMouseDown={handlePortMouseDown}
                                onPortMouseUp={handlePortMouseUp}
                                onMeasure={handleMeasureNode}
                                onNotify={notify}
                                onNodeContextMenu={handleNodeContextMenu}
                                onConnectNodes={handleConnectNodes}
                                onRemoveWire={handleRemoveWire}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </>
                  );
                })()}
              </div>
            </div>
          ) : (
            <div
              style={{
                transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`,
                transformOrigin: '0 0',
                transition: isCameraAnimating
                  ? 'transform 480ms cubic-bezier(0.16, 1, 0.3, 1)'
                  : 'none',
              }}
              className="absolute top-0 left-0 w-0 h-0"
            >
              <WireLayer
                nodes={nodes}
                wires={wires}
                nodeHeights={nodeHeights}
                selectedIds={selectedIds}
                theme={theme}
                draftWire={
                  wiringFrom
                    ? {
                        x1: wiringFrom.startX,
                        y1: wiringFrom.startY,
                        x2: wiringFrom.currX,
                        y2: wiringFrom.currY,
                      }
                    : null
                }
                onRemoveWire={handleRemoveWire}
              />

              {[...nodes]
                .sort((a, b) => (a.kind === 'zone' ? -1 : b.kind === 'zone' ? 1 : 0))
                .map((node) => (
                  <NodeCard
                    key={node.id}
                    node={node}
                    allNodes={nodes}
                    wires={wires}
                    nodeHeights={nodeHeights}
                    zoom={camera.zoom}
                    theme={theme}
                    layoutMode="canvas"
                    focusDimmed={
                      node.kind !== 'zone' &&
                      focusedNodeIds !== null &&
                      !focusedNodeIds.has(node.id)
                    }
                    isSelected={selectedIds.includes(node.id)}
                    onSelect={handleSelectNode}
                    onUpdate={handleUpdateNode}
                    onDelete={(id) => handleDeleteNodes([id])}
                    onDragStart={handleNodeDragStart}
                    onResizeStart={handleNodeResizeStart}
                    onPortMouseDown={handlePortMouseDown}
                    onPortMouseUp={handlePortMouseUp}
                    onMeasure={handleMeasureNode}
                    onNotify={notify}
                    onNodeContextMenu={handleNodeContextMenu}
                    onConnectNodes={handleConnectNodes}
                    onRemoveWire={handleRemoveWire}
                  />
                ))}

              {/* Shift+Drag Selection Marquee */}
              {marquee && (
                <div
                  style={{
                    left: Math.min(marquee.startX, marquee.currX),
                    top: Math.min(marquee.startY, marquee.currY),
                    width: Math.abs(marquee.currX - marquee.startX),
                    height: Math.abs(marquee.currY - marquee.startY),
                  }}
                  className="absolute border border-[#E64815] bg-[#E64815]/10 pointer-events-none z-40"
                />
              )}

              {peerList.map((peer) => (
                <div
                  key={peer.id}
                  style={{
                    transform: `translate(${peer.x}px, ${peer.y}px)`,
                  }}
                  className="absolute top-0 left-0 pointer-events-none z-50 transition-transform duration-75"
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <path
                      d="M1 1L6.5 14L8.5 8.5L14 6.5L1 1Z"
                      fill={peer.color}
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                  </svg>
                  <span
                    style={{ backgroundColor: peer.color }}
                    className="ml-3 -mt-1 inline-block px-1.5 py-0.5 rounded text-[10px] font-mono-tech text-white font-medium shadow"
                  >
                    {peer.name}
                  </span>
                </div>
              ))}
            </div>
          )}

          <ContextMenu
            menu={contextMenu}
            targetNode={contextTargetNode}
            hasWires={contextTargetHasWires}
            theme={theme}
            snapToGrid={snapToGrid}
            onClose={() => setContextMenu(null)}
            onSpawnAt={(kind, wx, wy) => handleSpawnNode(kind, { x: wx, y: wy })}
            onDuplicateNode={(id) => handleDuplicateNodes([id])}
            onDisconnectNode={handleDisconnectNode}
            onDeleteNode={(id) => handleDeleteNodes([id])}
            onFitView={() => animateCameraTo(getResponsiveFitCamera(nodes, viewport))}
            onTidyLayout={handleTidyLayout}
            onToggleSnap={() => {
              setSnapToGrid((v) => {
                const next = !v;
                sound.click(next ? 780 : 520);
                notify(`Grid snap ${next ? 'enabled (24px)' : 'disabled'}`);
                return next;
              });
            }}
            onStartTour={startTour}
            onToggleTheme={() => {
              sound.click(640);
              setTheme((t) => (t === 'paper' ? 'carbon' : 'paper'));
            }}
          />

          {tourIndex !== null && tourZones[tourIndex] ? (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2 rounded-xl border shadow-xl backdrop-blur-md max-w-[calc(100vw-24px)] ${
                isPaper
                  ? 'bg-[#FFFFFF]/95 border-[#DCD8CE] text-[#141412]'
                  : 'bg-[#161614]/95 border-[#2A2A26] text-[#F2EFE9]'
              }`}
            >
              <button
                onClick={() => stepTour(-1)}
                className="p-1.5 rounded-lg hover:text-[#E64815] transition-colors"
                title="Previous Surface (←)"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="text-center min-w-[120px] sm:min-w-[180px] flex-1">
                <div className="font-mono-tech text-[10px] text-[#E64815]">
                  SURFACE {tourIndex + 1} OF {tourZones.length}
                </div>
                <div className="text-xs font-semibold truncate">
                  {tourZones[tourIndex].title}
                </div>
              </div>

              <button
                onClick={() => stepTour(1)}
                className="p-1.5 rounded-lg hover:text-[#E64815] transition-colors"
                title="Next Surface (→)"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <div className={`w-[1px] h-5 ${isPaper ? 'bg-[#E2DFD7]' : 'bg-[#2C2C28]'}`} />

              <button
                onClick={exitTour}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs hover:text-[#E64815] transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Exit</span>
              </button>
            </div>
          ) : (
            <Dock
              theme={theme}
              snapToGrid={snapToGrid}
              isStackMode={isStackMode}
              onToggleSnap={() => {
                setSnapToGrid((v) => {
                  const next = !v;
                  sound.click(next ? 780 : 520);
                  notify(`Grid snap ${next ? 'enabled (24px)' : 'disabled'}`);
                  return next;
                });
              }}
              onSpawn={(k) => handleSpawnNode(k)}
              onReset={handleReset}
              onOpenHelp={() => {
                sound.click(640);
                setHelpOpen(true);
              }}
            />
          )}

          {!isStackMode && (
            <Minimap
              nodes={nodes}
              camera={camera}
              viewport={viewport}
              theme={theme}
              onJumpTo={(wx, wy) => {
                sound.click(680);
                animateCameraTo({
                  ...camera,
                  x: viewport.width / 2 - wx * camera.zoom,
                  y: viewport.height / 2 - wy * camera.zoom,
                });
              }}
            />
          )}

          <ShareModal
            open={shareOpen}
            theme={theme}
            boardName={activeBoard.name}
            nodes={nodes}
            wires={wires}
            peerCount={peerList.length}
            onClose={() => setShareOpen(false)}
            onExportPng={handleExportPng}
            onPrintReport={() => setTimeout(() => window.print(), 120)}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onNotify={(msg) => notify(msg)}
          />

          <HelpModal
            open={helpOpen}
            theme={theme}
            onClose={() => setHelpOpen(false)}
            onLoadPresetId={(presetId) => {
              const found = WORKSPACE_PRESETS.find((p) => p.id === presetId);
              if (found) handleSelectPreset(found);
            }}
          />

          <CommandPalette
            open={paletteOpen}
            theme={theme}
            nodes={nodes}
            boards={store.boards}
            activeBoardId={store.activeId}
            canUndo={history.past.length > 0}
            canRedo={history.future.length > 0}
            showTelemetry={showTelemetry}
            snapToGrid={snapToGrid}
            onClose={() => setPaletteOpen(false)}
            onJumpToNode={(n) => {
              sound.click(700);
              setSelectedIds([n.id]);
              const z = Math.max(0.85, camera.zoom);
              animateCameraTo({
                zoom: z,
                x: viewport.width / 2 - (n.x + n.width / 2) * z,
                y: viewport.height / 2 - (n.y + 80) * z,
              });
            }}
            onSelectBoard={handleSelectBoard}
            onCreateBoard={handleCreateBlankBoard}
            onSelectPreset={handleSelectPreset}
            onExportJson={handleExportJson}
            onExportPng={handleExportPng}
            onImportJson={handleImportJson}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onFitView={() => animateCameraTo(getResponsiveFitCamera(nodes, viewport))}
            onTidyLayout={handleTidyLayout}
            onToggleTelemetry={() => setShowTelemetry((v) => !v)}
            onToggleSnap={() => setSnapToGrid((v) => !v)}
            onStartTour={startTour}
            onOpenHelp={() => setHelpOpen(true)}
          />
        </>
      )}
    </div>
    <PrintReportSheet boardName={activeBoard.name} nodes={nodes} wires={wires} />
    </>
  );
}
