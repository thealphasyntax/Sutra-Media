# SUTRA — Spatial Workbench

**Live Demo:** [sutra-media.vercel.app](https://sutra-media.vercel.app/)

![SUTRA Spatial Workbench Overview](public/og-image.png)

> **One offline-first, zero-server spatial workspace unifying Kanban sprint boards, Qty × Rate cost sheets, pinned reference tabs, conditional automation rules, and live NPCI UPI split QRs.**

Modern projects split state across scattered apps—tasks live in Trello/Jira, budgets live in spreadsheets, links live across dozens of browser tabs, and final splits happen manually in calculator/UPI apps. **SUTRA** brings all 13 primitives onto a single deterministic canvas so updating one task or line item instantaneously updates downstream totals, rules, charts, and scannable payment QRs.

---

## Built-In Real-World Workflows

| Workflow | Live Signal Topology | Outcome |
| :--- | :--- | :--- |
| **Client Delivery & Escrow Payout** | `Sprint Board + Cost Sheet -> Auto Rule -> UPI Split QR` | Tracks project deliverables & invoices with GST; automatically unlocks contractor QR payout only when `Done` reaches `100%`. |
| **Project Budget + Cap Alert** | `Quick Tasks + Quick Expenses -> Goal Monitor -> UPI Split QR` | Compares live project expenses against a defined cap and highlights over-budget stages while keeping participant shares synchronized. |
| **Monthly Shared Expense Split** | `Ledgers -> Spend Chart + 3x UPI Split QR` | Breaks down category percentages dynamically and generates ready-to-scan per-person NPCI payment codes. |

---

## Key Capabilities

- **13 Modular Workspace Primitives**:
  - **Organize & Work**: **Sprint Board** (3-column Kanban with drag-and-drop & shipped %), **Tab Vault** (pinned links & previews), **Note & Brief** (live Markdown editor), **Quick Tasks** (sequential checklist), and **Section Frames** (visual grouping + Tour targets).
  - **Money & Math**: **Cost Sheet** (Item × Qty × Rate table, `0/5/12/18/28%` GST/Tax selector, RFC 4180 CSV export), **Quick Expenses** (inline math via safe parser), **Formula Calc** (pipes upstream values via `IN`), **Spend Chart** (% breakdown), and **UPI Split QR** (`upi://pay` SVG QR codes with `N`-way split & Open Amount mode).
  - **Automate & Track**: **Goal Monitor** (cap & completion bar), **Auto Rule** (conditional approval gate with audio/toast unlock alert), and **Focus Timer** (`15m / 25m / 45m` countdown).
- **Deterministic Signal Wiring & Flow Focus**: Connect cards via port dragging or 1-tap Link panels with `BFS` cycle prevention. Selecting any card highlights its live upstream/downstream signal chain and dims unrelated modules.
- **1-Click Topological Tidy Layout (`Shift+L`)**: Auto-arranges cards left-to-right by wire topology depth, reduces wire crossings, resizes enclosing Section Frames, snaps to the 24px grid when active, and supports full Undo/Redo (`Ctrl+Z`).
- **Adaptive Mobile Stack View**: Automatically switches on compact viewports into a collapsible single-column workflow feed with section filters and progressive disclosure.
- **Zero-Server Sync, Exports & Print**:
  - Compress boards into portable `#z=` URLs via native `CompressionStream` (`deflate-raw`) or LAN-synced mobile QR codes.
  - Export **2× PNG Blueprints**, **Printable PDF Client Briefs**, `.sutra.json` backups, and Cost Sheet CSV files.
  - Real-time multi-tab sync via `BroadcastChannel`.
- **Offline PWA**: Shell caching (`public/sw.js`), Web App Manifest (`public/manifest.webmanifest`), Paper/Carbon themes, and synthesized Web Audio feedback.

---

## Architecture & Project Structure

```text
src/
├── App.tsx                     # Root state engine, camera/canvas, Mobile Stack, shortcuts
├── components/
│   ├── NodeCard.tsx            # Modular renderer for all 13 card primitives & inline wiring
│   ├── WireLayer.tsx           # Bezier SVG signal wires, directional arrows & focus dimming
│   ├── Dock.tsx                # Compact tool rail & categorized module library drawer
│   ├── CommandPalette.tsx      # Ctrl+K command palette, board switcher & quick actions
│   ├── ContextMenu.tsx         # Context menu for spawning, duplicating, tidying & unlinking
│   ├── ShareModal.tsx          # Compressed #z= link, LAN QR, PNG/PDF/JSON export modal
│   ├── PrintReportSheet.tsx    # Print-ready @media print client report layout
│   ├── HelpModal.tsx           # Workflow setups, module catalog & shortcut reference
│   ├── LandingPage.tsx         # Interactive overview stage, presets & PWA installer
│   ├── Minimap.tsx             # Interactive spatial minimap
│   ├── QrCodeSvg.tsx           # Crisp SVG QR renderer
│   └── ErrorBoundary.tsx       # Crash isolation fallback
├── data/
│   ├── moduleCatalog.ts        # Module metadata & workflow recipes
│   ├── initialWorkspace.ts     # Default seeded workspace
│   └── presets.ts              # Multi-domain workspace templates
└── utils/
    ├── graph.ts                # Cycle check, signal rollups, CSV export & autoArrangeWorkspace
    ├── mathEngine.ts           # Zero-eval() recursive-descent arithmetic evaluator
    ├── upi.ts                  # NPCI upi://pay builder & VPA validation
    ├── shareLink.ts            # CompressionStream #z= encode/decode
    ├── history.ts              # 40-step Undo/Redo state snapshots
    ├── workspaces.ts           # Multi-board localStorage store
    ├── validation.ts           # Self-healing payload schema validator
    ├── exportPng.ts            # 2x resolution canvas blueprint exporter
    ├── markdown.ts             # Lightweight Markdown block/inline parser
    └── sound.ts                # Synthesized Web Audio cues
```

---

## Tech Stack

- **Frontend**: React 18, TypeScript 5, Vite 6, Tailwind CSS v4
- **QR & Icons**: `qrcode`, `lucide-react`
- **Testing**: Vitest (`23` automated unit & integration tests) + JSDOM

---

## Quick Start

```bash
npm install
npm run dev
```

Run tests and production build verification:

```bash
npm test
npm run build
```

---

## Keyboard Shortcuts (Canvas Mode)

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+K` / `Cmd+K` | Open Command Menu & Board Switcher |
| `Shift+L` | Tidy Canvas Layout by Wire Flow |
| `Shift+P` | Start / Exit Surface Tour (`← / →` navigation) |
| `G` | Toggle 24px Grid Snap |
| `Shift+Drag` | Box-Select & Align Cards |
| `Right-Click` | Context Menu (Spawn, Duplicate, Tidy, Disconnect) |
| `Double-Click` | Create Note Card at Cursor |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo (40-step history stack) |
| `Ctrl+D` | Duplicate Selected Card(s) |
| `?` | Open Workflows & Shortcuts Guide |

---

## Deployment

Pre-configured with security headers and SPA rewrites for **Vercel** (`vercel.json`) and **Netlify** (`netlify.toml`).
