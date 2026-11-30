import React, { useEffect, useRef } from 'react';
import {
  Copy,
  Unplug,
  Trash2,
  Maximize2,
  Magnet,
  Compass,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';
import { CanvasNode, NodeKind, ThemeMode } from '../types/canvas';
import {
  CATEGORY_META,
  MODULE_CATALOG,
  ModuleCategory,
} from '../data/moduleCatalog';
import { renderModuleIcon } from './Dock';

export interface ContextMenuState {
  screenX: number;
  screenY: number;
  worldX: number;
  worldY: number;
  targetNodeId: string | null;
}

interface ContextMenuProps {
  menu: ContextMenuState | null;
  targetNode: CanvasNode | null;
  hasWires: boolean;
  theme: ThemeMode;
  snapToGrid: boolean;
  onClose: () => void;
  onSpawnAt: (kind: NodeKind, worldX: number, worldY: number) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDisconnectNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onFitView: () => void;
  onTidyLayout?: () => void;
  onToggleSnap: () => void;
  onStartTour: () => void;
  onToggleTheme: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  menu,
  targetNode,
  hasWires,
  theme,
  snapToGrid,
  onClose,
  onSpawnAt,
  onDuplicateNode,
  onDisconnectNode,
  onDeleteNode,
  onFitView,
  onTidyLayout,
  onToggleSnap,
  onStartTour,
  onToggleTheme,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onOutsidePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('pointerdown', onOutsidePointerDown, true);
    return () => window.removeEventListener('pointerdown', onOutsidePointerDown, true);
  }, [menu, onClose]);

  if (!menu) return null;

  const isPaper = theme === 'paper';
  const baseW = targetNode ? 228 : 400;
  const menuW =
    typeof window !== 'undefined' ? Math.min(baseW, Math.max(200, window.innerWidth - 24)) : baseW;
  const menuH = targetNode ? 190 : 375;

  const left =
    typeof window !== 'undefined'
      ? Math.min(menu.screenX, window.innerWidth - menuW - 12)
      : menu.screenX;
  const top =
    typeof window !== 'undefined'
      ? Math.min(menu.screenY, window.innerHeight - menuH - 12)
      : menu.screenY;

  const categories: ModuleCategory[] = ['workspace', 'finance', 'automate'];

  const panelCls = isPaper
    ? 'bg-[#FFFFFF]/96 border-[#D5D1C7] text-[#141412]'
    : 'bg-[#161614]/96 border-[#2E2E29] text-[#F2EFE9]';
  const itemHover = isPaper ? 'hover:bg-[#F3F1EC]' : 'hover:bg-[#22221F]';
  const divider = isPaper ? 'border-[#ECE9E1]' : 'border-[#252520]';
  const muted = isPaper ? 'text-[#737068]' : 'text-[#8E8B82]';

  return (
    <div
      ref={menuRef}
      style={{ left: Math.max(12, left), top: Math.max(12, top), width: menuW }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed z-50 max-h-[82vh] overflow-y-auto rounded-xl border shadow-2xl backdrop-blur-md p-2 text-xs select-none ${panelCls}`}
    >
      {targetNode ? (
        <div className="space-y-0.5">
          <div className={`px-2 py-1 font-mono-tech text-[10px] uppercase truncate ${muted}`}>
            {targetNode.title}
          </div>
          <button
            onClick={() => {
              onDuplicateNode(targetNode.id);
              onClose();
            }}
            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left ${itemHover}`}
          >
            <Copy className="w-3.5 h-3.5 text-[#E64815]" />
            <span>Duplicate Card</span>
            <span className={`ml-auto font-mono-tech text-[10px] ${muted}`}>Ctrl+D</span>
          </button>

          {hasWires && targetNode.kind !== 'zone' && (
            <button
              onClick={() => {
                onDisconnectNode(targetNode.id);
                onClose();
              }}
              className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left ${itemHover}`}
            >
              <Unplug className="w-3.5 h-3.5 text-[#D97706]" />
              <span>Disconnect All Wires</span>
            </button>
          )}

          <div className={`my-1 border-t ${divider}`} />

          <button
            onClick={() => {
              onDeleteNode(targetNode.id);
              onClose();
            }}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-[#DC2626] hover:bg-[#DC2626]/10"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
            <span className="ml-auto font-mono-tech text-[10px] opacity-70">Del</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {categories.map((catKey, idx) => {
            const meta = CATEGORY_META[catKey];
            const items = MODULE_CATALOG.filter((m) => m.category === catKey);
            return (
              <div
                key={catKey}
                className={idx > 0 ? `pt-1.5 border-t ${divider}` : ''}
              >
                <div
                  className="px-1.5 pb-1 font-mono-tech text-[9.5px] font-bold uppercase tracking-wider"
                  style={{ color: meta.accent }}
                >
                  {meta.title}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {items.map((mod) => (
                    <button
                      key={mod.kind}
                      onClick={() => {
                        onSpawnAt(mod.kind, menu.worldX, menu.worldY);
                        onClose();
                      }}
                      className={`flex items-start gap-2 px-2 py-1.5 rounded-lg text-left transition-colors ${itemHover}`}
                    >
                      <span className="mt-0.5 shrink-0" style={{ color: meta.accent }}>
                        {renderModuleIcon(mod.kind, 'w-3.5 h-3.5')}
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium leading-tight truncate">{mod.label}</div>
                        <div className={`text-[9.5px] leading-tight truncate ${muted}`}>
                          {mod.replaces}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}

          <div className={`pt-1.5 border-t ${divider}`}>
            {onTidyLayout && (
              <button
                onClick={() => {
                  onTidyLayout();
                  onClose();
                }}
                className={`w-full flex items-center justify-between px-2 py-1.5 mb-1 rounded-lg text-xs font-medium ${itemHover}`}
                title="Auto-arrange cards cleanly by wire flow (Shift+L)"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#E64815]" />
                  <span>Tidy Canvas Layout</span>
                </span>
                <span className="font-mono-tech text-[10px] opacity-60">⇧L</span>
              </button>
            )}
            <div className="grid grid-cols-4 gap-1">
              <button
                onClick={() => {
                  onFitView();
                  onClose();
                }}
                className={`flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg text-[11px] ${itemHover}`}
                title="Fit All Cards"
              >
                <Maximize2 className="w-3 h-3 opacity-75" />
                <span>Fit</span>
              </button>
              <button
                onClick={() => {
                  onToggleSnap();
                  onClose();
                }}
                className={`flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg text-[11px] ${itemHover}`}
                title="Toggle Grid Snap"
              >
                <Magnet className="w-3 h-3 text-[#E64815]" />
                <span>{snapToGrid ? 'Snap' : 'Free'}</span>
              </button>
              <button
                onClick={() => {
                  onStartTour();
                  onClose();
                }}
                className={`flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg text-[11px] ${itemHover}`}
                title="Start Tour"
              >
                <Compass className="w-3 h-3 opacity-75" />
                <span>Tour</span>
              </button>
              <button
                onClick={() => {
                  onToggleTheme();
                  onClose();
                }}
                className={`flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg text-[11px] ${itemHover}`}
                title="Switch Theme"
              >
                {isPaper ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
                <span>{isPaper ? 'Dark' : 'Light'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
