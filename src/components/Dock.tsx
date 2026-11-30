import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  CheckSquare,
  IndianRupee,
  Calculator,
  Activity,
  Timer,
  QrCode,
  PieChart,
  SlidersHorizontal,
  Kanban,
  Table2,
  Globe,
  SquareDashedBottom,
  Magnet,
  RotateCcw,
  LayoutGrid,
  ChevronUp,
  HelpCircle,
  X,
} from 'lucide-react';
import { NodeKind, ThemeMode } from '../types/canvas';
import {
  CATEGORY_META,
  MODULE_CATALOG,
  ModuleCategory,
} from '../data/moduleCatalog';

interface DockProps {
  theme: ThemeMode;
  snapToGrid: boolean;
  isStackMode?: boolean;
  onToggleSnap: () => void;
  onSpawn: (kind: NodeKind) => void;
  onReset: () => void;
  onOpenHelp?: () => void;
}

export function renderModuleIcon(kind: NodeKind, className = 'w-3.5 h-3.5') {
  switch (kind) {
    case 'note':
      return <FileText className={className} />;
    case 'board':
      return <Kanban className={className} />;
    case 'sheet':
      return <Table2 className={className} />;
    case 'portal':
      return <Globe className={className} />;
    case 'checklist':
      return <CheckSquare className={className} />;
    case 'ledger':
      return <IndianRupee className={className} />;
    case 'calculator':
      return <Calculator className={className} />;
    case 'chrono':
      return <Timer className={className} />;
    case 'gauge':
      return <Activity className={className} />;
    case 'upi':
      return <QrCode className={className} />;
    case 'chart':
      return <PieChart className={className} />;
    case 'rule':
      return <SlidersHorizontal className={className} />;
    case 'zone':
      return <SquareDashedBottom className={className} />;
  }
}

export const Dock: React.FC<DockProps> = ({
  theme,
  snapToGrid,
  isStackMode = false,
  onToggleSnap,
  onSpawn,
  onReset,
  onOpenHelp,
}) => {
  const [libraryOpen, setLibraryOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);
  const isPaper = theme === 'paper';

  useEffect(() => {
    if (!libraryOpen) return;
    const onOutsideDown = (e: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setLibraryOpen(false);
      }
    };
    window.addEventListener('pointerdown', onOutsideDown, true);
    return () => window.removeEventListener('pointerdown', onOutsideDown, true);
  }, [libraryOpen]);

  const primaryTools: { kind: NodeKind; label: string; tip: string; accent: string }[] = [
    { kind: 'board', label: 'Board', tip: 'Sprint Board (Kanban)', accent: 'text-[#E64815]' },
    { kind: 'sheet', label: 'Sheet', tip: 'Cost Sheet (Qty × Rate)', accent: 'text-[#E64815]' },
    { kind: 'portal', label: 'Tabs', tip: 'Tab Vault (Pin & preview links)', accent: 'text-[#E64815]' },
    { kind: 'note', label: 'Note', tip: 'Markdown Brief', accent: 'text-[#E64815]' },
    { kind: 'upi', label: 'UPI Split', tip: 'Live Split QR Payment', accent: 'text-[#18794E]' },
  ];

  const categories: ModuleCategory[] = ['workspace', 'finance', 'automate'];

  const btnCls = isPaper
    ? 'hover:bg-[#F1EFE9] text-[#282824]'
    : 'hover:bg-[#23231F] text-[#E6E3DC]';
  const dividerCls = `w-[1px] h-5 mx-1 shrink-0 ${isPaper ? 'bg-[#E2DFD7]' : 'bg-[#2C2C28]'}`;

  return (
    <div
      ref={dockRef}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center"
    >
      {libraryOpen && (
        <div
          className={`mb-2.5 w-[min(94vw,760px)] rounded-2xl border p-3.5 sm:p-4 shadow-2xl backdrop-blur-xl transition-all ${
            isPaper
              ? 'bg-[#FFFFFF]/98 border-[#D5D1C7] text-[#141412]'
              : 'bg-[#161614]/98 border-[#2E2E29] text-[#F2EFE9]'
          }`}
        >
          <div
            className={`flex flex-wrap items-start justify-between gap-2 mb-3 pb-2.5 border-b ${
              isPaper ? 'border-[#ECE9E1]' : 'border-[#242420]'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold tracking-tight">
                Module Library
              </div>
              <div className={`text-[11px] leading-snug ${isPaper ? 'text-[#6F6D66]' : 'text-[#8E8B82]'}`}>
                {isStackMode
                  ? 'Add a module below, or switch to Canvas view to connect live signals.'
                  : 'Drop a module onto the canvas, then connect right ports to sync live data.'}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenHelp && (
                <button
                  onClick={() => {
                    setLibraryOpen(false);
                    onOpenHelp();
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md border font-mono-tech text-[10.5px] font-medium transition-colors ${
                    isPaper
                      ? 'border-[#E0DDD4] text-[#5C5A53] hover:border-[#141412] hover:text-[#141412]'
                      : 'border-[#2E2E29] text-[#A09D94] hover:border-[#F2EFE9] hover:text-[#F2EFE9]'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Workflows</span>
                </button>
              )}
              <button
                onClick={() => setLibraryOpen(false)}
                title="Close module list"
                className={`p-1 rounded-lg transition-colors ${btnCls}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-h-[50vh] sm:max-h-[58vh] overflow-y-auto pr-0.5">
            {categories.map((catKey) => {
              const meta = CATEGORY_META[catKey];
              const items = MODULE_CATALOG.filter((m) => m.category === catKey);
              return (
                <div key={catKey} className="space-y-1.5">
                  <div className="px-1">
                    <div
                      className="font-mono-tech text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: meta.accent }}
                    >
                      {meta.title}
                    </div>
                    <div className={`text-[10.5px] ${isPaper ? 'text-[#737068]' : 'text-[#8E8B82]'}`}>
                      {meta.subtitle}
                    </div>
                  </div>

                  <div className="space-y-1">
                    {items.map((mod) => (
                      <button
                        key={mod.kind}
                        onClick={() => {
                          onSpawn(mod.kind);
                          setLibraryOpen(false);
                        }}
                        className={`w-full text-left p-2 rounded-lg border transition-colors ${
                          isPaper
                            ? 'bg-[#F8F7F3] border-[#ECE9E1] hover:border-[#E64815] hover:bg-white'
                            : 'bg-[#1D1D1A] border-[#292924] hover:border-[#E64815] hover:bg-[#23231F]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[12px] font-semibold">
                            <span style={{ color: meta.accent }}>
                              {renderModuleIcon(mod.kind, 'w-3.5 h-3.5')}
                            </span>
                            {mod.label}
                          </span>
                          <span
                            className={`font-mono-tech text-[9.5px] uppercase tracking-wider shrink-0 ${
                              isPaper ? 'text-[#8A877E]' : 'text-[#7A776F]'
                            }`}
                          >
                            {mod.shortLabel}
                          </span>
                        </div>
                        <div
                          className={`text-[10.5px] leading-snug mt-1 ${
                            isPaper ? 'text-[#5C5A53]' : 'text-[#A09D94]'
                          }`}
                        >
                          {mod.summary}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div
        className={`flex items-center gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-1 rounded-lg border backdrop-blur-md transition-colors max-w-[calc(100vw-20px)] overflow-x-auto sm:overflow-visible ${
          isPaper
            ? 'bg-[#FFFFFF]/95 border-[#DCD8CE] text-[#141412] shadow-[0_2px_10px_rgba(20,20,18,0.06)]'
            : 'bg-[#161614]/95 border-[#2A2A26] text-[#F2EFE9] shadow-[0_4px_16px_rgba(0,0,0,0.4)]'
        }`}
      >
        {primaryTools.map((tool, idx) => (
          <button
            key={tool.kind}
            onClick={() => {
              onSpawn(tool.kind);
              setLibraryOpen(false);
            }}
            title={tool.tip}
            className={`${
              idx >= 3 ? 'hidden sm:flex' : 'flex'
            } items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-all active:scale-95 shrink-0 ${btnCls}`}
          >
            <span className={tool.accent}>{renderModuleIcon(tool.kind)}</span>
            <span>{tool.label}</span>
          </button>
        ))}

        <div className={dividerCls} />

        <button
          onClick={() => setLibraryOpen((v) => !v)}
          className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md text-[12px] font-semibold transition-all shrink-0 ${
            libraryOpen
              ? isPaper
                ? 'bg-[#141412] text-white'
                : 'bg-[#F2EFE9] text-[#141412]'
              : isPaper
                ? 'bg-[#F3F1EC] text-[#141412] hover:bg-[#EAE7DF]'
                : 'bg-[#23231F] text-[#F2EFE9] hover:bg-[#2C2C27]'
          }`}
          title="Browse all modules"
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">All Tools</span>
          <span className="sm:hidden">Tools</span>
          <ChevronUp
            className={`w-3 h-3 transition-transform ${libraryOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {!isStackMode && (
          <button
            onClick={() => {
              onSpawn('zone');
              setLibraryOpen(false);
            }}
            className={`hidden sm:flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[12px] font-medium transition-all active:scale-95 shrink-0 ${btnCls}`}
            title="Add a Section Frame to group related cards"
          >
            <SquareDashedBottom className="w-3.5 h-3.5 opacity-75" />
            <span className="hidden md:inline">Frame</span>
          </button>
        )}

        <div className={dividerCls} />

        {!isStackMode && (
          <button
            onClick={onToggleSnap}
            title="Toggle 24px Grid Snap (G)"
            className={`p-1.5 rounded-lg transition-colors shrink-0 ${
              snapToGrid
                ? 'bg-[#E64815]/15 text-[#E64815]'
                : isPaper
                  ? 'hover:bg-[#F1EFE9] text-[#737068]'
                  : 'hover:bg-[#23231F] text-[#8E8B82]'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          onClick={onReset}
          title="Reset to sample workspace"
          className={`p-1.5 rounded-lg transition-colors shrink-0 ${
            isPaper
              ? 'hover:bg-[#F1EFE9] text-[#737068] hover:text-[#141412]'
              : 'hover:bg-[#23231F] text-[#8E8B82] hover:text-[#F2EFE9]'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
