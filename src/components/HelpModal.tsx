import React, { useState } from 'react';
import { ArrowRight, BookOpen, HelpCircle, Keyboard, Layers, X } from 'lucide-react';
import { ThemeMode } from '../types/canvas';
import {
  CATEGORY_META,
  MODULE_CATALOG,
  ModuleCategory,
  WORKFLOW_RECIPES,
} from '../data/moduleCatalog';
import { renderModuleIcon } from './Dock';

interface HelpModalProps {
  open: boolean;
  theme: ThemeMode;
  onClose: () => void;
  onLoadPresetId?: (presetId: string) => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({
  open,
  theme,
  onClose,
  onLoadPresetId,
}) => {
  const [tab, setTab] = useState<'workflows' | 'modules'>('workflows');

  if (!open) return null;

  const isPaper = theme === 'paper';
  const panel = isPaper
    ? 'bg-[#FFFFFF] border-[#D5D1C7] text-[#141412]'
    : 'bg-[#161614] border-[#2E2E29] text-[#F2EFE9]';
  const muted = isPaper ? 'text-[#737068]' : 'text-[#8E8B82]';
  const subtle = isPaper ? 'bg-[#F7F5F0] border-[#ECE9E1]' : 'bg-[#1F1F1C] border-[#2B2B26]';
  const borderCol = isPaper ? 'border-[#ECE9E1]' : 'border-[#242420]';

  const shortcuts = [
    { keys: 'Shift + Drag', desc: 'Box-Select & Move / Align Cards' },
    { keys: 'Ctrl + K', desc: 'Command Menu & Switch Boards' },
    { keys: 'Right-Click', desc: 'Quick Add Module Menu' },
    { keys: 'Double-Click', desc: 'Create Note Card at Cursor' },
    { keys: 'G / Shift+L', desc: 'Grid Snap / Tidy Wire Layout' },
    { keys: 'Shift + P', desc: 'Step-by-Step Surface Tour' },
    { keys: 'Ctrl + Z / Y', desc: 'Undo / Redo Edits' },
  ];

  const categories: ModuleCategory[] = ['workspace', 'finance', 'automate'];

  return (
    <div
      onPointerDown={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className={`w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden ${panel}`}
      >
        <div className={`px-4 sm:px-5 py-3.5 border-b ${borderCol} space-y-2.5 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-3`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <HelpCircle className="w-4 h-4 text-[#E64815] shrink-0" />
              <span className="font-semibold text-sm truncate">How SUTRA Works</span>
            </div>
            <button onClick={onClose} className={`sm:hidden p-1 rounded hover:text-[#E64815] shrink-0 ${muted}`}>
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className={`flex-1 sm:flex-initial grid grid-cols-2 sm:inline-flex items-center p-0.5 rounded-lg border ${subtle}`}>
              <button
                onClick={() => setTab('workflows')}
                className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  tab === 'workflows'
                    ? isPaper
                      ? 'bg-[#141412] text-white'
                      : 'bg-[#F2EFE9] text-[#141412]'
                    : muted
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>Workflows</span>
              </button>
              <button
                onClick={() => setTab('modules')}
                className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  tab === 'modules'
                    ? isPaper
                      ? 'bg-[#141412] text-white'
                      : 'bg-[#F2EFE9] text-[#141412]'
                    : muted
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Modules &amp; Keys</span>
              </button>
            </div>

            <button onClick={onClose} className={`hidden sm:inline-flex p-1 rounded hover:text-[#E64815] shrink-0 ${muted}`}>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 max-h-[75vh] overflow-y-auto space-y-5">
          {tab === 'workflows' ? (
            <>
              <div className={`rounded-lg border p-4 ${subtle}`}>
                <div className="text-xs font-bold mb-1">
                  Signal Wiring Overview
                </div>
                <p className={`text-xs leading-relaxed ${muted}`}>
                  Add modules onto one board, then <strong className={isPaper ? 'text-[#141412]' : 'text-[#F2EFE9]'}>drag from any card’s right output terminal into another card’s left input terminal</strong> (or tap the Link icon) to synchronize tasks, spreadsheets, rules, and payments in real time.
                </p>
              </div>

              <div className="space-y-2.5">
                <div className={`font-mono-tech text-[10px] uppercase tracking-wider font-semibold ${muted}`}>
                  Ready-Made Setups
                </div>
                <div className="grid md:grid-cols-3 gap-3">
                  {WORKFLOW_RECIPES.map((recipe) => (
                    <div
                      key={recipe.id}
                      className={`rounded-lg border p-3.5 flex flex-col justify-between gap-3 ${subtle}`}
                    >
                      <div className="space-y-2">
                        <div className="text-xs font-bold">{recipe.title}</div>
                        <div
                          className={`font-mono-tech text-[10px] font-medium px-2 py-1 rounded border leading-snug ${
                            isPaper
                              ? 'bg-white border-[#E0DDD4] text-[#18794E]'
                              : 'bg-[#161614] border-[#2C2C27] text-[#35A872]'
                          }`}
                        >
                          {recipe.flow}
                        </div>
                        <p className={`text-[11.5px] leading-relaxed ${muted}`}>
                          {recipe.benefit}
                        </p>
                      </div>
                      {onLoadPresetId && (
                        <button
                          onClick={() => {
                            onLoadPresetId(recipe.presetId);
                            onClose();
                          }}
                          className={`w-full py-1.5 px-2.5 rounded-md border text-[11px] font-semibold transition-colors flex items-center justify-center gap-1 ${
                            isPaper
                              ? 'bg-[#141412] border-[#141412] text-white hover:bg-[#E64815] hover:border-[#E64815]'
                              : 'bg-[#23231F] border-[#35352F] text-[#F2EFE9] hover:border-[#E64815] hover:text-[#E64815]'
                          }`}
                        >
                          Open Template
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              <div className="grid md:grid-cols-3 gap-3">
                {categories.map((catKey) => {
                  const meta = CATEGORY_META[catKey];
                  const items = MODULE_CATALOG.filter((m) => m.category === catKey);
                  return (
                    <div key={catKey} className="space-y-2">
                      <div
                        className="font-mono-tech text-[10px] font-bold uppercase tracking-wider"
                        style={{ color: meta.accent }}
                      >
                        {meta.title}
                      </div>
                      {items.map((mod) => (
                        <div key={mod.kind} className={`p-2.5 rounded-lg border ${subtle}`}>
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="flex items-center gap-1.5 text-xs font-semibold">
                              <span style={{ color: meta.accent }}>
                                {renderModuleIcon(mod.kind, 'w-3.5 h-3.5')}
                              </span>
                              {mod.label}
                            </span>
                            <span className={`font-mono-tech text-[9.5px] uppercase ${muted}`}>
                              {mod.shortLabel}
                            </span>
                          </div>
                          <p className={`text-[11px] mt-1 leading-snug ${muted}`}>
                            {mod.summary}
                          </p>
                          <div className="font-mono-tech text-[9.5px] text-[#18794E] mt-1">
                            {mod.connectsTo}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>

              <div className={`pt-4 border-t ${borderCol}`}>
                <div className="flex items-center gap-2 font-mono-tech text-[10.5px] uppercase text-[#18794E] font-semibold mb-2">
                  <Keyboard className="w-3.5 h-3.5" />
                  <span>Keyboard & Mouse Shortcuts</span>
                </div>
                <div className="grid sm:grid-cols-2 gap-1.5">
                  {shortcuts.map((s) => (
                    <div
                      key={s.keys}
                      className={`flex items-center justify-between px-3 py-1.5 rounded-lg border text-xs ${subtle}`}
                    >
                      <span className={muted}>{s.desc}</span>
                      <kbd
                        className={`font-mono-tech text-[10px] px-1.5 py-0.5 rounded border shrink-0 ml-2 ${
                          isPaper ? 'bg-white border-[#D5D1C7]' : 'bg-[#161614] border-[#33332E]'
                        }`}
                      >
                        {s.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
