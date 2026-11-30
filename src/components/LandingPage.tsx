import React, { useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Check,
  ChevronDown,
  Download,
  GitBranch,
  Layers,
  Minus,
  Moon,
  Plus,
  QrCode,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Zap,
} from 'lucide-react';
import { ThemeMode } from '../types/canvas';
import { WORKSPACE_PRESETS, WorkspacePreset } from '../data/presets';
import { QrCodeSvg } from './QrCodeSvg';
import { buildUpiUri } from '../utils/upi';
import { safeEvaluateExpression } from '../utils/mathEngine';
import { sound } from '../utils/sound';

interface LandingPageProps {
  theme: ThemeMode;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onToggleTheme: () => void;
  onEnterWorkbench: (preset?: WorkspacePreset) => void;
}

type StageTab = 'workflow' | 'allocation' | 'split';

export const LandingPage: React.FC<LandingPageProps> = ({
  theme,
  canInstallPwa,
  onInstallPwa,
  onToggleTheme,
  onEnterWorkbench,
}) => {
  const [stageTab, setStageTab] = useState<StageTab>('workflow');
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'teams' | 'everyday'>('all');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [splitCount, setSplitCount] = useState(3);
  const [heroGstEnabled, setHeroGstEnabled] = useState(true);
  const [mathInput, setMathInput] = useState('13500 + 3200 + 3600');
  const [sampleTasks, setSampleTasks] = useState([
    { id: 't1', label: 'Audit UI layout & specs', done: true },
    { id: 't2', label: 'Wire Cost Sheet -> UPI QR', done: true },
    { id: 't3', label: 'Ship final production link', done: false },
  ]);

  const isPaper = theme === 'paper';
  const pageBg = isPaper ? 'bg-[#F8F7F4] text-[#111110]' : 'bg-[#0B0B0A] text-[#F4F3EF]';
  const surface = isPaper ? 'bg-[#FFFFFF]' : 'bg-[#131311]';
  const surfaceAlt = isPaper ? 'bg-[#F3F2EE]' : 'bg-[#191916]';
  const borderCol = isPaper ? 'border-[#E5E3DC]' : 'border-[#252521]';
  const muted = isPaper ? 'text-[#66645E]' : 'text-[#96938A]';
  const subtleDot = isPaper ? '#DFDDD5' : '#242420';

  const doneCount = sampleTasks.filter((t) => t.done).length;
  const donePct = Math.round((doneCount / sampleTasks.length) * 100);
  const ruleUnlocked = donePct === 100;

  const mathEval = safeEvaluateExpression(mathInput);
  const sheetSubtotal = 20300;
  const heroSheetTotal = heroGstEnabled ? Math.round(sheetSubtotal * 1.18) : sheetSubtotal;
  const totalBudget =
    stageTab === 'workflow'
      ? heroSheetTotal
      : mathEval.ok
        ? Math.max(0, mathEval.value)
        : 20300;
  const perPersonShare = Math.round((totalBudget / splitCount) * 100) / 100;
  const previewUpiUri =
    perPersonShare > 0
      ? buildUpiUri('studio.pune@okaxis', '', perPersonShare, '', true)
      : '';

  const pillars = [
    {
      num: '01',
      icon: <GitBranch className="w-4 h-4 text-[#E64815]" />,
      title: 'Unified Kanban, Tabs & Graphs',
      desc: 'Keep Sprint Boards, Cost Sheets, Notes, and pinned Tab Vaults side-by-side. Connect cards with 1 tap or drag wires—circular loops are blocked automatically.',
    },
    {
      num: '02',
      icon: <Calculator className="w-4 h-4 text-[#E64815]" />,
      title: 'Live Qty×Rate Sheets & Auto Rules',
      desc: 'Calculate line items, toggle GST slabs, export CSV spreadsheets, and arm conditional Rules that automatically release UPI split QRs only when milestones finish.',
    },
    {
      num: '03',
      icon: <Zap className="w-4 h-4 text-[#18794E]" />,
      title: 'Offline PWA, Mobile Stack & Exports',
      desc: 'Adapts into a collapsible Mobile Stack view on phones, saves locally with zero accounts, and exports 2x PNG blueprints, printable PDF client briefs, or compressed QR links.',
    },
  ];

  const faqs = [
    {
      q: 'Does SUTRA require sign-up or external cloud accounts?',
      a: 'No. Every workspace runs directly inside your browser and persists locally on your device. You can start planning immediately and back up boards as portable files or share links anytime.',
    },
    {
      q: 'How does sharing work without storing user data on a server?',
      a: 'When you generate a Share link, SUTRA compresses the workspace state—cards, values, checklists, and connections—into the URL itself alongside a scannable mobile QR code.',
    },
    {
      q: 'How do UPI Split QR codes handle personal vs. merchant accounts?',
      a: 'SUTRA generates standard UPI QR links pre-filled with the exact split amount. If a specific consumer UPI app restricts pre-filled amounts on personal handles, one click toggles Open Amount mode.',
    },
    {
      q: 'Who is SUTRA designed for?',
      a: 'Both structured teams and everyday planners. Engineering and operations teams use Surfaces, Rule Gates, and automated timers, while households and groups use linked budgets and split calculators without technical setup.',
    },
  ];

  const filteredPresets = WORKSPACE_PRESETS.filter((p) => {
    if (audienceFilter === 'all') return true;
    if (audienceFilter === 'teams') {
      return p.id === 'launch' || p.id === 'escrow' || p.id === 'studio';
    }
    return p.id === 'household' || p.id === 'studio' || p.id === 'blank';
  });

  return (
    <div
      className={`h-full w-full overflow-y-auto scroll-smooth select-text ${pageBg} transition-colors duration-200`}
    >
      {/* NAVIGATION */}
      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-md ${borderCol} ${
          isPaper ? 'bg-[#F8F7F4]/90' : 'bg-[#0B0B0A]/90'
        }`}
      >
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-10">
            <a href="#top" className="flex items-center gap-2.5">
              <div className="w-2.5 h-2.5 rounded-[3px] bg-[#E64815]" />
              <span className="font-bold tracking-tight text-sm">SUTRA</span>
            </a>

            <nav
              aria-label="Primary navigation"
              className={`hidden md:flex items-center gap-7 text-[13px] font-medium ${muted}`}
            >
              <a href="#capabilities" className="hover:text-[#E64815] transition-colors">
                Capabilities
              </a>
              <a href="#templates" className="hover:text-[#E64815] transition-colors">
                Templates
              </a>
              <a href="#readiness" className="hover:text-[#E64815] transition-colors">
                Edition &amp; Roadmap
              </a>
              <a href="#faq" className="hover:text-[#E64815] transition-colors">
                FAQ
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {canInstallPwa && (
              <button
                onClick={() => {
                  sound.snap();
                  onInstallPwa();
                }}
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${surface} ${borderCol} hover:border-[#E64815] transition-colors`}
              >
                <Download className="w-3.5 h-3.5 text-[#E64815]" />
                <span>Install App</span>
              </button>
            )}

            <button
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className={`p-2 rounded-lg border ${surface} ${borderCol} hover:border-[#E64815] transition-colors`}
            >
              {isPaper ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>

            <button
              onClick={() => {
                sound.snap();
                onEnterWorkbench();
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                isPaper
                  ? 'bg-[#111110] text-white hover:bg-[#E64815]'
                  : 'bg-[#F4F3EF] text-[#0B0B0A] hover:bg-[#E64815] hover:text-white'
              }`}
            >
              <span>Open Workbench</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main>
      {/* HERO */}
      <section id="top" className="max-w-6xl mx-auto px-6 pt-16 sm:pt-24 pb-16">
        <div className="max-w-3xl mx-auto text-center">
          <h1 className="text-4xl sm:text-6xl font-bold tracking-[-0.035em] leading-[1.06]">
            Plans, budgets, and rules.
            <br />
            Connected on one canvas.
          </h1>
          <p className={`mt-5 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed ${muted}`}>
            Replace fragmented documents and spreadsheets with live modular cards—tasks, expense ledgers, formulas, approval gates, and payment splits that update together in real time.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => {
                sound.snap();
                onEnterWorkbench();
              }}
              className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold transition-colors ${
                isPaper
                  ? 'bg-[#111110] text-white hover:bg-[#E64815]'
                  : 'bg-[#E64815] text-white hover:opacity-92'
              }`}
            >
              <span>Launch Workbench</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <a
              href="#templates"
              className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl border text-sm font-medium ${surface} ${borderCol} hover:border-[#E64815] transition-colors`}
            >
              <span>Browse Templates</span>
            </a>
          </div>
        </div>

        {/* ARCHITECTURAL INTERACTIVE STAGE (No fake OS chrome, live wired SVG topology) */}
        <div className="mt-14">
          <div className={`rounded-2xl border overflow-hidden shadow-xl ${surface} ${borderCol}`}>
            {/* Subtle Architectural Mode Selector */}
            <div className={`px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${borderCol} ${surfaceAlt}`}>
              <div className="flex items-center gap-1.5">
                {[
                  { id: 'workflow' as StageTab, label: 'Connected Rule Flow' },
                  { id: 'allocation' as StageTab, label: 'Formula & Allocation' },
                  { id: 'split' as StageTab, label: 'Bill Split Output' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => {
                      sound.click(660);
                      setStageTab(tab.id);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      stageTab === tab.id
                        ? isPaper
                          ? 'bg-white text-[#111110] shadow-xs border border-[#E5E3DC]'
                          : 'bg-[#262622] text-[#F4F3EF] border border-[#35352F]'
                        : muted
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                onClick={() => {
                  sound.snap();
                  onEnterWorkbench();
                }}
                className={`text-xs font-medium inline-flex items-center gap-1.5 hover:text-[#E64815] transition-colors ${muted}`}
              >
                <span>Open interactive board</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Interactive Stage Viewport */}
            <div
              style={{
                backgroundImage: `radial-gradient(${subtleDot} 1px, transparent 1px)`,
                backgroundSize: '22px 22px',
              }}
              className={`p-6 sm:p-10 min-h-[380px] flex items-center justify-center ${
                isPaper ? 'bg-[#FAF9F6]' : 'bg-[#0F0F0D]'
              }`}
            >
              {stageTab === 'workflow' && (
                <div className="relative w-full">
                  {/* Live SVG Connecting Wires (visible on desktop layout between columns) */}
                  <svg
                    viewBox="0 0 1000 280"
                    preserveAspectRatio="none"
                    className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none z-0"
                  >
                    {/* Tasks (col1) -> Rule Gate (col3) */}
                    <path
                      d="M 225 78 C 360 78, 390 120, 515 120"
                      fill="none"
                      stroke={ruleUnlocked ? '#18794E' : isPaper ? '#CFCBC0' : '#35352F'}
                      strokeWidth="2"
                    />
                    <path
                      d="M 225 78 C 360 78, 390 120, 515 120"
                      fill="none"
                      stroke={ruleUnlocked ? '#18794E' : '#E64815'}
                      strokeWidth="2"
                      className="animate-wire-flow"
                    />

                    {/* Ledger (col2) -> Rule Gate (col3) */}
                    <path
                      d="M 480 205 C 500 205, 495 160, 515 160"
                      fill="none"
                      stroke={isPaper ? '#CFCBC0' : '#35352F'}
                      strokeWidth="2"
                    />
                    <path
                      d="M 480 205 C 500 205, 495 160, 515 160"
                      fill="none"
                      stroke="#E64815"
                      strokeWidth="2"
                      className="animate-wire-flow"
                    />

                    {/* Rule Gate (col3) -> Payout Output (col4) */}
                    <path
                      d="M 730 140 C 755 140, 755 140, 775 140"
                      fill="none"
                      stroke={ruleUnlocked ? '#18794E' : isPaper ? '#CFCBC0' : '#35352F'}
                      strokeWidth="2"
                    />
                    {ruleUnlocked && (
                      <path
                        d="M 730 140 C 755 140, 755 140, 775 140"
                        fill="none"
                        stroke="#18794E"
                        strokeWidth="2.5"
                        className="animate-wire-flow"
                      />
                    )}
                  </svg>

                  <div className="relative z-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-5 items-center">
                    {/* Node 1: Interactive Sprint Board */}
                    <div className={`rounded-xl border p-4 shadow-sm space-y-3 ${surface} ${borderCol}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">Launch Sprint Board</span>
                        <span className={`font-mono-tech text-[10px] font-medium px-1.5 py-0.5 rounded ${surfaceAlt} ${muted}`}>
                          BOARD
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {sampleTasks.map((t) => (
                          <button
                            key={t.id}
                            onClick={() => {
                              sound.click(t.done ? 520 : 820);
                              setSampleTasks((prev) =>
                                prev.map((x) =>
                                  x.id === t.id ? { ...x, done: !x.done } : x
                                )
                              );
                            }}
                            className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left transition-colors ${surfaceAlt}`}
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center shrink-0 ${
                                t.done
                                  ? 'bg-[#18794E] border-[#18794E] text-white'
                                  : borderCol
                              }`}
                            >
                              {t.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </span>
                            <span
                              className={`text-xs truncate ${
                                t.done ? `line-through opacity-50 ${muted}` : ''
                              }`}
                            >
                              {t.label}
                            </span>
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center justify-between pt-1 text-[11px] font-mono-tech">
                        <span className={muted}>Done Stage</span>
                        <span className={ruleUnlocked ? 'text-[#18794E] font-semibold' : 'font-semibold'}>
                          {donePct}% ({doneCount}/{sampleTasks.length})
                        </span>
                      </div>
                    </div>

                    {/* Node 2: Cost Sheet + Live GST Toggle */}
                    <div className={`rounded-xl border p-4 shadow-sm space-y-3 lg:mt-10 ${surface} ${borderCol}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">Sprint Cost Sheet</span>
                        <button
                          type="button"
                          onClick={() => {
                            sound.click(640);
                            setHeroGstEnabled((v) => !v);
                          }}
                          className={`font-mono-tech text-[10px] font-semibold px-2 py-0.5 rounded border transition-colors ${
                            heroGstEnabled
                              ? 'bg-[#E64815]/12 border-[#E64815]/40 text-[#E64815]'
                              : `${surfaceAlt} ${borderCol} ${muted}`
                          }`}
                        >
                          {heroGstEnabled ? '+18% GST ON' : 'NO TAX'}
                        </button>
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div className={`flex justify-between px-2.5 py-1.5 rounded-lg ${surfaceAlt}`}>
                          <span className={muted}>UI &amp; Eng (3d × 4.5k)</span>
                          <span className="font-mono-tech font-medium">₹13,500</span>
                        </div>
                        <div className={`flex justify-between px-2.5 py-1.5 rounded-lg ${surfaceAlt}`}>
                          <span className={muted}>Cloud Setup (1×)</span>
                          <span className="font-mono-tech font-medium">₹3,200</span>
                        </div>
                        <div className={`flex justify-between px-2.5 py-1.5 rounded-lg ${surfaceAlt}`}>
                          <span className={muted}>QA Review (2×)</span>
                          <span className="font-mono-tech font-medium">₹3,600</span>
                        </div>
                      </div>
                      <div className={`pt-2 border-t flex justify-between items-center ${borderCol}`}>
                        <span className={`text-xs font-medium ${muted}`}>
                          {heroGstEnabled ? 'Incl. 18% GST' : 'Subtotal'}
                        </span>
                        <span className="font-mono-tech text-sm font-bold text-[#E64815]">
                          ₹{heroSheetTotal.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    {/* Node 3: Auto Rule */}
                    <div
                      className={`rounded-xl border p-4 shadow-sm space-y-3 transition-colors ${surface} ${
                        ruleUnlocked ? 'border-[#18794E]' : borderCol
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold flex items-center gap-1.5">
                          <SlidersHorizontal className="w-3.5 h-3.5 text-[#E64815]" />
                          Auto Rule
                        </span>
                        <span className={`font-mono-tech text-[10px] font-medium px-1.5 py-0.5 rounded ${surfaceAlt} ${muted}`}>
                          RULE
                        </span>
                      </div>
                      <div className={`px-3 py-2 rounded-lg text-xs font-mono-tech ${surfaceAlt}`}>
                        IF Done == 100%
                      </div>
                      <div
                        className={`px-3 py-2.5 rounded-lg flex items-center justify-between font-mono-tech text-xs font-semibold ${
                          ruleUnlocked
                            ? 'bg-[#18794E]/12 text-[#18794E]'
                            : `${surfaceAlt} ${muted}`
                        }`}
                      >
                        <span>{ruleUnlocked ? 'UNLOCKED' : 'WAITING'}</span>
                        <span>{donePct}%</span>
                      </div>
                    </div>

                    {/* Node 4: Conditional Settlement Output */}
                    <div className={`rounded-xl border p-4 shadow-sm flex flex-col items-center justify-between text-center space-y-3 ${surface} ${borderCol}`}>
                      <div className="w-full flex items-center justify-between">
                        <span className="text-xs font-semibold">Split Settlement</span>
                        <span className={`font-mono-tech text-[10px] font-medium px-1.5 py-0.5 rounded ${surfaceAlt} ${muted}`}>
                          {splitCount}x
                        </span>
                      </div>
                      <div className={`transition-opacity ${ruleUnlocked ? 'opacity-100' : 'opacity-35'}`}>
                        {previewUpiUri && <QrCodeSvg value={previewUpiUri} size={108} />}
                      </div>
                      <div className="w-full flex items-center justify-between text-xs pt-1">
                        <span className={muted}>Unlocked Share</span>
                        <span className={`font-mono-tech font-bold ${ruleUnlocked ? 'text-[#18794E]' : muted}`}>
                          {ruleUnlocked ? `₹${perPersonShare.toLocaleString('en-IN')}` : '₹0 (Held)'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {stageTab === 'allocation' && (
                <div className="w-full max-w-3xl grid sm:grid-cols-2 gap-6 items-center">
                  <div className={`rounded-xl border p-5 space-y-3.5 ${surface} ${borderCol}`}>
                    <div className="text-xs font-semibold">Cost Allocation</div>
                    <div className="w-full h-2.5 rounded-full overflow-hidden flex gap-0.5">
                      <div className="h-full bg-[#E64815]" style={{ width: '63%' }} />
                      <div className="h-full bg-[#18794E]" style={{ width: '22%' }} />
                      <div className="h-full bg-[#2563EB]" style={{ width: '15%' }} />
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className={`flex justify-between px-3 py-2 rounded-lg ${surfaceAlt}`}>
                        <span>Birch Plywood</span>
                        <span className="font-mono-tech font-medium">63%</span>
                      </div>
                      <div className={`flex justify-between px-3 py-2 rounded-lg ${surfaceAlt}`}>
                        <span>Hardware Fixtures</span>
                        <span className="font-mono-tech font-medium">22%</span>
                      </div>
                      <div className={`flex justify-between px-3 py-2 rounded-lg ${surfaceAlt}`}>
                        <span>LED Lighting</span>
                        <span className="font-mono-tech font-medium">15%</span>
                      </div>
                    </div>
                  </div>

                  <div className={`rounded-xl border p-5 space-y-3.5 ${surface} ${borderCol}`}>
                    <div className="text-xs font-semibold">Formula Evaluator</div>
                    <input
                      value={mathInput}
                      onChange={(e) => setMathInput(e.target.value)}
                      aria-label="Sample formula expression"
                      className={`w-full font-mono-tech text-xs px-3 py-2.5 rounded-lg border outline-none ${surfaceAlt} ${borderCol}`}
                    />
                    <div className={`p-3.5 rounded-lg ${surfaceAlt} flex justify-between items-center`}>
                      <span className={`text-xs ${muted}`}>Evaluated Total</span>
                      <span
                        className={`font-mono-tech text-base font-bold ${
                          mathEval.ok ? 'text-[#E64815]' : 'text-[#DC2626]'
                        }`}
                      >
                        {mathEval.ok ? `₹${mathEval.value.toLocaleString('en-IN')}` : mathEval.error}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {stageTab === 'split' && (
                <div className="w-full max-w-2xl grid sm:grid-cols-2 gap-6 items-center">
                  <div className={`rounded-xl border p-5 space-y-4 ${surface} ${borderCol}`}>
                    <div className="text-sm font-semibold">Shared Expense Split</div>
                    <p className={`text-xs leading-relaxed ${muted}`}>
                      Connect any ledger or calculator output to a UPI Split card, choose participants, and generate a scannable payment QR code.
                    </p>
                    <div className={`flex items-center justify-between px-3 py-2 rounded-lg ${surfaceAlt}`}>
                      <span className="text-xs font-medium">Participants</span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setSplitCount((c) => Math.max(1, c - 1))}
                          className={`w-6 h-6 rounded border flex items-center justify-center ${surface} ${borderCol}`}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono-tech text-xs font-semibold w-5 text-center">
                          {splitCount}
                        </span>
                        <button
                          onClick={() => setSplitCount((c) => Math.min(12, c + 1))}
                          className={`w-6 h-6 rounded border flex items-center justify-center ${surface} ${borderCol}`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-between items-center pt-1">
                      <span className={`text-xs ${muted}`}>Per Person</span>
                      <span className="font-mono-tech text-lg font-bold text-[#E64815]">
                        ₹{perPersonShare.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col items-center">
                    {previewUpiUri && <QrCodeSvg value={previewUpiUri} size={152} />}
                    <span className={`font-mono-tech text-[10px] mt-2.5 ${muted}`}>
                      {splitCount}x Split · Preview QR
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* CORE CAPABILITIES (Architectural 3-Column Bento) */}
      <section id="capabilities" className="max-w-6xl mx-auto px-6 py-16">
        <div className="max-w-xl mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Designed to keep strategy and numbers in the same place.
          </h2>
        </div>

        <div className={`rounded-2xl border grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x ${surface} ${borderCol}`}>
          {pillars.map((p) => (
            <div key={p.num} className={`p-7 space-y-3.5 ${borderCol}`}>
              <div className="flex items-center justify-between">
                <span className={`font-mono-tech text-xs ${muted}`}>{p.num}</span>
                {p.icon}
              </div>
              <h3 className="text-base font-semibold tracking-tight">{p.title}</h3>
              <p className={`text-sm leading-relaxed ${muted}`}>{p.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* TEMPLATES */}
      <section id="templates" className="max-w-6xl mx-auto px-6 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Start with a working surface.
            </h2>
            <p className={`mt-1.5 text-sm ${muted}`}>
              Pre-wired templates for engineering sprints, project budgets, and shared households.
            </p>
          </div>

          <div className={`inline-flex p-1 rounded-xl border ${surfaceAlt} ${borderCol}`}>
            {[
              { id: 'all' as const, label: 'All' },
              { id: 'teams' as const, label: 'Teams & Projects' },
              { id: 'everyday' as const, label: 'Households' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => {
                  sound.click(620);
                  setAudienceFilter(f.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  audienceFilter === f.id
                    ? isPaper
                      ? 'bg-white text-[#111110] shadow-xs'
                      : 'bg-[#262622] text-white shadow-xs'
                    : muted
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filteredPresets.map((preset) => (
            <button
              key={preset.id}
              onClick={() => {
                sound.snap();
                onEnterWorkbench(preset);
              }}
              className={`group text-left rounded-2xl border p-5 transition-all hover:border-[#E64815] flex flex-col justify-between ${surface} ${borderCol}`}
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <Layers className="w-4 h-4 text-[#E64815]" />
                  <span className={`font-mono-tech text-[10.5px] ${muted}`}>
                    {preset.nodes.length} cards
                  </span>
                </div>
                <div className="text-sm font-semibold group-hover:text-[#E64815] transition-colors">
                  {preset.name}
                </div>
                <p className={`text-xs mt-2 leading-relaxed ${muted}`}>
                  {preset.description}
                </p>
              </div>
              <div className={`flex items-center justify-between pt-4 mt-5 border-t ${borderCol} text-xs font-medium text-[#E64815]`}>
                <span>Open Template</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* TRANSPARENCY: AVAILABLE NOW VS ROADMAP */}
      <section id="readiness" className="max-w-5xl mx-auto px-6 py-16">
        <div className="text-center mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Private on your device today.
          </h2>
          <p className={`mt-2 text-sm ${muted}`}>
            Full local workbench functionality with a clear roadmap for multi-user cloud collaboration.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <div className={`rounded-2xl border p-7 flex flex-col justify-between ${surface} ${borderCol}`}>
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="font-semibold text-base">Local-First Workbench</span>
                <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded bg-[#18794E]/12 text-[#18794E] font-semibold">
                  AVAILABLE NOW
                </span>
              </div>
              <ul className={`space-y-2.5 text-sm ${muted}`}>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#18794E] shrink-0 mt-0.5" />
                  <span>Multiple boards saved locally with automatic recovery</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#18794E] shrink-0 mt-0.5" />
                  <span>All 13 workspace modules, Kanban boards, Cost Sheets &amp; Rules</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <QrCode className="w-4 h-4 text-[#18794E] shrink-0 mt-0.5" />
                  <span>High-resolution PNG blueprints, compressed URLs &amp; UPI Splits</span>
                </li>
              </ul>
            </div>
            <button
              onClick={() => {
                sound.snap();
                onEnterWorkbench();
              }}
              className={`mt-7 w-full py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                isPaper
                  ? 'bg-[#111110] text-white hover:bg-[#E64815]'
                  : 'bg-[#F4F3EF] text-[#0B0B0A] hover:bg-[#E64815] hover:text-white'
              }`}
            >
              Launch Workbench
            </button>
          </div>

          <div className={`rounded-2xl border p-7 flex flex-col justify-between ${surface} ${borderCol}`}>
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="font-semibold text-base">Collaborative Cloud Sync</span>
                <span className={`font-mono-tech text-[10px] px-2 py-0.5 rounded ${surfaceAlt} ${muted}`}>
                  ROADMAP
                </span>
              </div>
              <ul className={`space-y-2.5 text-sm ${muted}`}>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#E64815] shrink-0 mt-0.5" />
                  <span>Real-time multi-device team workspaces with conflict resolution</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#E64815] shrink-0 mt-0.5" />
                  <span>Role-based workspace permissions &amp; shared revision history</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#E64815] shrink-0 mt-0.5" />
                  <span>Verified merchant payment gateway links &amp; settlement status</span>
                </li>
              </ul>
            </div>
            <a
              href="#templates"
              className={`mt-7 w-full py-2.5 rounded-xl border text-xs font-semibold text-center ${borderCol} hover:border-[#E64815] transition-colors`}
            >
              Explore Starter Templates
            </a>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="max-w-3xl mx-auto px-6 py-16">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-center mb-10">
          Frequently asked questions
        </h2>

        <div className="space-y-2.5">
          {faqs.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className={`rounded-xl border overflow-hidden ${surface} ${borderCol}`}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => {
                    sound.click(640);
                    setOpenFaq(isOpen ? null : idx);
                  }}
                  className="w-full px-5 py-4 flex items-center justify-between text-left gap-4"
                >
                  <span className="text-sm font-semibold">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180 text-[#E64815]' : muted
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className={`px-5 pb-4 text-sm leading-relaxed ${muted}`}>
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
      </main>

      {/* FOOTER */}
      <footer className={`border-t mt-8 ${borderCol} ${surfaceAlt}`}>
        <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-[3px] bg-[#E64815]" />
              <span className="font-bold tracking-tight text-sm">SUTRA</span>
            </div>
            <p className={`text-xs ${muted}`}>
              Connected visual planning, deterministic calculations, and instant settlement splits.
            </p>
          </div>

          <div className={`flex flex-wrap items-center gap-6 text-xs font-medium ${muted}`}>
            <a href="#capabilities" className="hover:text-[#E64815] transition-colors">
              Capabilities
            </a>
            <a href="#templates" className="hover:text-[#E64815] transition-colors">
              Templates
            </a>
            <a href="#readiness" className="hover:text-[#E64815] transition-colors">
              Roadmap
            </a>
            <a href="#faq" className="hover:text-[#E64815] transition-colors">
              FAQ
            </a>
            <button
              onClick={() => onEnterWorkbench()}
              className="text-[#E64815] font-semibold hover:opacity-80 transition-opacity"
            >
              Open Workbench →
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
