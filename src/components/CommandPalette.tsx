import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Download,
  Upload,
  Layers,
  Activity,
  Undo2,
  Redo2,
  Maximize2,
  Magnet,
  Compass,
  Image as ImageIcon,
  FolderKanban,
  Plus,
  HelpCircle,
  X,
  Sparkles,
} from 'lucide-react';
import { CanvasNode, ThemeMode } from '../types/canvas';
import { WORKSPACE_PRESETS, WorkspacePreset } from '../data/presets';
import { WorkspaceBoard } from '../utils/workspaces';

interface CommandPaletteProps {
  open: boolean;
  theme: ThemeMode;
  nodes: CanvasNode[];
  boards: WorkspaceBoard[];
  activeBoardId: string;
  canUndo: boolean;
  canRedo: boolean;
  showTelemetry: boolean;
  snapToGrid: boolean;
  onClose: () => void;
  onJumpToNode: (node: CanvasNode) => void;
  onSelectBoard: (boardId: string) => void;
  onCreateBoard: () => void;
  onSelectPreset: (preset: WorkspacePreset) => void;
  onExportJson: () => void;
  onExportPng: () => void;
  onImportJson: (file: File) => void;
  onUndo: () => void;
  onRedo: () => void;
  onFitView: () => void;
  onTidyLayout?: () => void;
  onToggleTelemetry: () => void;
  onToggleSnap: () => void;
  onStartTour: () => void;
  onOpenHelp: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  theme,
  nodes,
  boards,
  activeBoardId,
  canUndo,
  canRedo,
  showTelemetry,
  snapToGrid,
  onClose,
  onJumpToNode,
  onSelectBoard,
  onCreateBoard,
  onSelectPreset,
  onExportJson,
  onExportPng,
  onImportJson,
  onUndo,
  onRedo,
  onFitView,
  onTidyLayout,
  onToggleTelemetry,
  onToggleSnap,
  onStartTour,
  onOpenHelp,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;

  const isPaper = theme === 'paper';
  const q = query.trim().toLowerCase();

  const matchingNodes = nodes.filter(
    (n) =>
      n.title.toLowerCase().includes(q) ||
      n.kind.toLowerCase().includes(q) ||
      (n.tag && n.tag.toLowerCase().includes(q))
  );

  const matchingPresets = WORKSPACE_PRESETS.filter(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      p.audience.toLowerCase().includes(q)
  );

  const matchingBoards = boards.filter((b) =>
    b.name.toLowerCase().includes(q)
  );

  const bgPanel = isPaper
    ? 'bg-[#FFFFFF] border-[#D5D1C7] text-[#141412]'
    : 'bg-[#161614] border-[#2E2E29] text-[#F2EFE9]';
  const muted = isPaper ? 'text-[#737068]' : 'text-[#8E8B82]';
  const hoverItem = isPaper ? 'hover:bg-[#F3F1EC]' : 'hover:bg-[#22221F]';
  const borderCol = isPaper ? 'border-[#ECE9E1]' : 'border-[#242420]';

  return (
    <div
      onPointerDown={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] bg-black/35 backdrop-blur-[2px] px-4"
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className={`w-full max-w-lg rounded-xl border shadow-2xl overflow-hidden ${bgPanel}`}
      >
        <div className={`flex items-center gap-2.5 px-4 py-3 border-b ${borderCol}`}>
          <Search className={`w-4 h-4 ${muted}`} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Switch board, jump to card, load template, or export..."
            className="flex-1 bg-transparent outline-none text-sm"
          />
          <button onClick={onClose} className={`p-1 rounded ${hoverItem} ${muted}`}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[64vh] overflow-y-auto p-2 space-y-3">
          {/* Saved Boards */}
          {matchingBoards.length > 0 && (
            <div>
              <div className={`px-2 py-1 flex items-center justify-between font-mono-tech text-[10px] uppercase ${muted}`}>
                <span>Your Boards ({boards.length})</span>
                <button
                  onClick={() => {
                    onCreateBoard();
                    onClose();
                  }}
                  className="flex items-center gap-1 text-[#E64815] hover:underline"
                >
                  <Plus className="w-3 h-3" /> New Board
                </button>
              </div>
              {matchingBoards.map((b) => (
                <button
                  key={b.id}
                  onClick={() => {
                    onSelectBoard(b.id);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-left ${hoverItem}`}
                >
                  <span className="flex items-center gap-2 truncate font-medium">
                    <FolderKanban
                      className={`w-3.5 h-3.5 shrink-0 ${
                        b.id === activeBoardId ? 'text-[#E64815]' : muted
                      }`}
                    />
                    <span className="truncate">{b.name}</span>
                  </span>
                  <span className={`font-mono-tech text-[10px] ${muted}`}>
                    {b.id === activeBoardId ? 'ACTIVE' : `${b.nodes.length} cards`}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Actions */}
          <div>
            <div className={`px-2 py-1 font-mono-tech text-[10px] uppercase ${muted}`}>
              Actions
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() => {
                  onUndo();
                  onClose();
                }}
                disabled={!canUndo}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left disabled:opacity-35 ${hoverItem}`}
              >
                <Undo2 className="w-3.5 h-3.5 text-[#E64815]" />
                <span>Undo (Ctrl+Z)</span>
              </button>
              <button
                onClick={() => {
                  onRedo();
                  onClose();
                }}
                disabled={!canRedo}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left disabled:opacity-35 ${hoverItem}`}
              >
                <Redo2 className="w-3.5 h-3.5 text-[#E64815]" />
                <span>Redo (Ctrl+Y)</span>
              </button>
              <button
                onClick={() => {
                  onStartTour();
                  onClose();
                }}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left ${hoverItem}`}
              >
                <Compass className="w-3.5 h-3.5 text-[#E64815]" />
                <span>Surface Tour (Shift+P)</span>
              </button>
              <button
                onClick={() => {
                  onToggleSnap();
                  onClose();
                }}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left ${hoverItem}`}
              >
                <Magnet className="w-3.5 h-3.5 text-[#E64815]" />
                <span>Grid Snap: {snapToGrid ? 'ON' : 'OFF'} (G)</span>
              </button>
              <button
                onClick={() => {
                  onFitView();
                  onClose();
                }}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left ${hoverItem}`}
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#E64815]" />
                <span>Fit All Cards</span>
              </button>
              {onTidyLayout && (
                <button
                  onClick={() => {
                    onTidyLayout();
                    onClose();
                  }}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left ${hoverItem}`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#E64815]" />
                  <span>Tidy Layout (⇧L)</span>
                </button>
              )}
              <button
                onClick={() => {
                  onExportPng();
                  onClose();
                }}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left ${hoverItem}`}
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#18794E]" />
                <span>Export PNG Blueprint</span>
              </button>
              <button
                onClick={() => {
                  onExportJson();
                  onClose();
                }}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left ${hoverItem}`}
              >
                <Download className="w-3.5 h-3.5 text-[#E64815]" />
                <span>Export .sutra.json</span>
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left ${hoverItem}`}
              >
                <Upload className="w-3.5 h-3.5 text-[#E64815]" />
                <span>Import .sutra.json</span>
              </button>
              <button
                onClick={() => {
                  onToggleTelemetry();
                  onClose();
                }}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left ${hoverItem}`}
              >
                <Activity className="w-3.5 h-3.5 text-[#18794E]" />
                <span>{showTelemetry ? 'Hide' : 'Show'} Diagnostics</span>
              </button>
              <button
                onClick={() => {
                  onOpenHelp();
                  onClose();
                }}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left ${hoverItem}`}
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#18794E]" />
                <span>Shortcuts & Guide</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onImportJson(file);
                    onClose();
                  }
                }}
              />
            </div>
          </div>

          {/* Templates */}
          {matchingPresets.length > 0 && (
            <div>
              <div className={`px-2 py-1 font-mono-tech text-[10px] uppercase ${muted}`}>
                Load Into New Board
              </div>
              {matchingPresets.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => {
                    onSelectPreset(preset);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left ${hoverItem}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Layers className="w-3.5 h-3.5 text-[#E64815] shrink-0" />
                    <div className="truncate">
                      <div className="text-xs font-medium">{preset.name}</div>
                      <div className={`text-[11px] truncate ${muted}`}>
                        {preset.description}
                      </div>
                    </div>
                  </div>
                  <span className={`font-mono-tech text-[10px] shrink-0 ml-2 ${muted}`}>
                    {preset.audience}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Jump to Nodes */}
          {matchingNodes.length > 0 && (
            <div>
              <div className={`px-2 py-1 font-mono-tech text-[10px] uppercase ${muted}`}>
                Jump to Card ({matchingNodes.length})
              </div>
              {matchingNodes.slice(0, 8).map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    onJumpToNode(n);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-left ${hoverItem}`}
                >
                  <span className="truncate font-medium">{n.title}</span>
                  <span className={`font-mono-tech text-[10px] uppercase ${muted}`}>
                    {n.kind}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
