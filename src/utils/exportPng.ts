import QRCode from 'qrcode';
import { CanvasNode, ThemeMode, Wire } from '../types/canvas';
import { computeNodeSignals, computeSheetTotals, evaluateRuleComparison } from './graph';
import { safeEvaluateExpression } from './mathEngine';
import { buildUpiUri, isValidUpiVpa } from './upi';

function getCardFallbackHeight(node: CanvasNode): number {
  if (node.kind === 'zone') return node.height || 420;
  if (node.kind === 'checklist') return 64 + Math.max(1, Math.min(8, node.items?.length || 0)) * 29;
  if (node.kind === 'ledger') return 86 + Math.max(1, Math.min(7, node.entries?.length || 0)) * 28;
  if (node.kind === 'board') {
    const cards = node.kanbanCards || [];
    const maxCol = Math.max(
      1,
      cards.filter((c) => c.stage === 'todo').length,
      cards.filter((c) => c.stage === 'doing').length,
      cards.filter((c) => c.stage === 'done').length
    );
    return 112 + Math.min(4, maxCol) * 42;
  }
  if (node.kind === 'sheet') return 110 + Math.max(1, Math.min(6, node.sheetRows?.length || 0)) * 26;
  if (node.kind === 'portal') return 66 + Math.max(1, Math.min(5, node.portalLinks?.length || 0)) * 34;
  if (node.kind === 'calculator') return 260;
  if (node.kind === 'upi') return node.upiName?.trim() ? 290 : 274;
  if (node.kind === 'chrono') return 155;
  if (node.kind === 'rule') return 128;
  if (node.kind === 'gauge') return 165;
  if (node.kind === 'chart') return 175;
  return 165;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

function cleanMarkdownText(raw: string): string {
  return raw
    .replace(/^#{1,3}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
}

export function computeExportBounds(
  nodes: CanvasNode[],
  nodeHeights: Record<string, number>
) {
  if (nodes.length === 0) {
    return { minX: -200, minY: -150, width: 800, height: 500 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    const h = n.kind === 'zone' ? n.height || 420 : nodeHeights[n.id] || getCardFallbackHeight(n);
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + h);
  }

  const pad = 64;
  return {
    minX: minX - pad,
    minY: minY - pad,
    width: Math.max(400, maxX - minX + pad * 2),
    height: Math.max(300, maxY - minY + pad * 2),
  };
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
        if (lines.length >= maxLines) return lines;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    if (lines.length >= maxLines) return lines;
  }
  return lines.slice(0, maxLines);
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function exportWorkspaceAsPng(
  boardName: string,
  nodes: CanvasNode[],
  wires: Wire[],
  nodeHeights: Record<string, number>,
  theme: ThemeMode
): boolean {
  if (typeof document === 'undefined') return false;

  const bounds = computeExportBounds(nodes, nodeHeights);
  // Fit cleanly under 8192px texture cap while preserving high-DPI crispness
  const scale = Math.min(2, 8192 / bounds.width, 8192 / bounds.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bounds.width * scale);
  canvas.height = Math.round(bounds.height * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.scale(scale, scale);
  const isPaper = theme === 'paper';

  const bgCol = isPaper ? '#F3F1EC' : '#0E0E0D';
  const dotCol = isPaper ? '#D4D0C7' : '#262622';
  const cardBg = isPaper ? '#FFFFFF' : '#161614';
  const cardBorder = isPaper ? '#DCD8CE' : '#2E2E29';
  const subtleBg = isPaper ? '#F7F5F0' : '#1F1F1C';
  const inkPrimary = isPaper ? '#141412' : '#F2EFE9';
  const inkMuted = isPaper ? '#6F6D66' : '#8E8B82';
  const dividerCol = isPaper ? '#ECE9E1' : '#242420';

  // Background
  ctx.fillStyle = bgCol;
  ctx.fillRect(0, 0, bounds.width, bounds.height);

  // Drafting dots
  ctx.fillStyle = dotCol;
  for (let x = 24; x < bounds.width; x += 24) {
    for (let y = 24; y < bounds.height; y += 24) {
      ctx.beginPath();
      ctx.arc(x, y, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const ox = -bounds.minX;
  const oy = -bounds.minY;

  const getHeight = (n: CanvasNode) => {
    if (n.kind === 'zone') return n.height || 420;
    const sig = computeNodeSignals(n.id, nodes, wires);
    if (n.kind === 'gauge') {
      let gh = 54;
      if (sig.sourceCount === 0) return 112;
      if (sig.totalTasks > 0) gh += 50;
      if (sig.totalBudget > 0) gh += 42;
      if (sig.hasChronoSource) gh += 36;
      return gh + 10;
    }
    if (n.kind === 'note') {
      const approxLines = Math.max(3, (n.body || '').split('\n').length + 2);
      const minNoteH = approxLines * 17 + (sig.sourceCount > 0 ? 88 : 58);
      return nodeHeights[n.id] ? Math.min(nodeHeights[n.id], minNoteH + 40) : minNoteH;
    }
    const contentH = getCardFallbackHeight(n);
    return nodeHeights[n.id] ? Math.min(nodeHeights[n.id], contentH + 16) : contentH;
  };

  // 1. Draw Zones
  nodes
    .filter((n) => n.kind === 'zone')
    .forEach((z) => {
      const h = getHeight(z);
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = isPaper ? '#C9C5BA' : '#33332E';
      ctx.fillStyle = isPaper ? 'rgba(234,231,223,0.42)' : 'rgba(26,26,23,0.42)';
      ctx.beginPath();
      ctx.roundRect(z.x + ox, z.y + oy, z.width, h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = inkMuted;
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillText(z.title.toUpperCase(), z.x + ox + 16, z.y + oy + 23);
    });

  // 2. Draw Cubic Bezier Cables
  wires.forEach((w) => {
    const src = nodes.find((n) => n.id === w.fromNodeId);
    const dst = nodes.find((n) => n.id === w.toNodeId);
    if (!src || !dst) return;

    const srcH = getHeight(src);
    const dstH = getHeight(dst);
    const x1 = src.x + ox + src.width;
    const y1 = src.y + oy + srcH / 2;
    const x2 = dst.x + ox;
    const y2 = dst.y + oy + dstH / 2;
    const cOff = Math.max(55, Math.abs(x2 - x1) * 0.45);

    ctx.strokeStyle = isPaper ? '#BDB9AE' : '#3C3C36';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.bezierCurveTo(x1 + cOff, y1, x2 - cOff, y2, x2, y2);
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([5, 10]);
    ctx.strokeStyle = '#E64815';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.bezierCurveTo(x1 + cOff, y1, x2 - cOff, y2, x2, y2);
    ctx.stroke();
    ctx.restore();
  });

  // 3. Draw Cards with Full Internal Content
  nodes
    .filter((n) => n.kind !== 'zone')
    .forEach((n) => {
      const h = getHeight(n);
      const x = n.x + ox;
      const y = n.y + oy;
      const pad = 14;
      const innerW = n.width - pad * 2;
      const sig = computeNodeSignals(n.id, nodes, wires);

      // Card elevation & frame
      ctx.save();
      ctx.shadowColor = isPaper ? 'rgba(20, 20, 18, 0.06)' : 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = cardBg;
      ctx.beginPath();
      ctx.roundRect(x, y, n.width, h, 8);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = cardBorder;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(x, y, n.width, h, 8);
      ctx.stroke();

      // Header divider
      ctx.strokeStyle = dividerCol;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + 36);
      ctx.lineTo(x + n.width, y + 36);
      ctx.stroke();

      // Tag pill
      const tagLabel = (n.tag || n.kind).toUpperCase().slice(0, 10);
      ctx.font = '600 9px "JetBrains Mono", monospace';
      const tagW = ctx.measureText(tagLabel).width + 12;
      ctx.fillStyle = subtleBg;
      ctx.beginPath();
      ctx.roundRect(x + n.width - pad - tagW, y + 10, tagW, 17, 4);
      ctx.fill();
      ctx.fillStyle = inkMuted;
      ctx.fillText(tagLabel, x + n.width - pad - tagW + 6, y + 21.5);

      // Card Title
      ctx.fillStyle = inkPrimary;
      ctx.font = '600 13px "Instrument Sans", sans-serif';
      const maxTitleW = n.width - pad * 2 - tagW - 10;
      let titleText = n.title;
      while (ctx.measureText(titleText).width > maxTitleW && titleText.length > 3) {
        titleText = `${titleText.slice(0, -4)}...`;
      }
      ctx.fillText(titleText, x + pad, y + 23);

      let cy = y + 52;

      // NOTE
      if (n.kind === 'note') {
        ctx.fillStyle = inkPrimary;
        ctx.font = '400 12px "Instrument Sans", sans-serif';
        const allLines = wrapTextLines(ctx, cleanMarkdownText(n.body || ''), innerW, 40);
        const maxNoteLines = Math.max(
          5,
          Math.floor((h - (sig.sourceCount > 0 ? 102 : 70)) / 17)
        );
        const shownLines = allLines.slice(0, maxNoteLines);
        shownLines.forEach((line) => {
          ctx.fillText(line, x + pad, cy);
          cy += 17;
        });
        if (allLines.length > shownLines.length) {
          ctx.fillStyle = inkMuted;
          ctx.font = '500 10px "JetBrains Mono", monospace';
          ctx.fillText(`+${allLines.length - shownLines.length} more lines`, x + pad, cy);
          cy += 16;
        }
        if (sig.sourceCount > 0) {
          cy = Math.max(cy, y + h - 32);
          ctx.strokeStyle = dividerCol;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.roundRect(x + pad, cy, innerW, 20, 4);
          ctx.stroke();
          ctx.setLineDash([]);

          const tags: string[] = [];
          if (sig.totalBudget > 0) tags.push(`₹${sig.totalBudget.toLocaleString('en-IN')}`);
          if (sig.hasTaskSource) tags.push(`${sig.completionPct}% DONE`);
          if (sig.hasChronoSource) tags.push(`${sig.activeTimerSecs}s`);
          if (sig.hasRuleSource) tags.push(sig.ruleTriggerActive ? 'PASS' : 'HOLD');

          ctx.fillStyle = '#18794E';
          ctx.font = '600 9.5px "JetBrains Mono", monospace';
          ctx.fillText(`● LINKED: ${tags.join(' • ')}`.slice(0, 34), x + pad + 6, cy + 13);
        }
      }

      // CHECKLIST
      else if (n.kind === 'checklist') {
        const items = n.items || [];
        const maxItems = Math.max(6, Math.min(8, items.length));
        items.slice(0, maxItems).forEach((item) => {
          ctx.fillStyle = subtleBg;
          ctx.beginPath();
          ctx.roundRect(x + pad, cy - 11, innerW, 24, 4);
          ctx.fill();

          // Checkbox
          if (item.done) {
            ctx.fillStyle = '#18794E';
            ctx.beginPath();
            ctx.roundRect(x + pad + 6, cy - 6, 13, 13, 3);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(x + pad + 9, cy + 0.5);
            ctx.lineTo(x + pad + 11.5, cy + 3);
            ctx.lineTo(x + pad + 16, cy - 2.5);
            ctx.stroke();
          } else {
            ctx.strokeStyle = isPaper ? '#C5C2B8' : '#3E3E38';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(x + pad + 6, cy - 6, 13, 13, 3);
            ctx.stroke();
          }

          ctx.fillStyle = item.done ? inkMuted : inkPrimary;
          ctx.font = '400 11.5px "Instrument Sans", sans-serif';
          ctx.fillText(item.label.slice(0, 28), x + pad + 26, cy + 4);
          cy += 29;
        });
        if (items.length > maxItems) {
          ctx.fillStyle = inkMuted;
          ctx.font = '500 10px "JetBrains Mono", monospace';
          ctx.fillText(`+${items.length - maxItems} more items`, x + pad + 4, cy + 2);
        }
      }

      // LEDGER
      else if (n.kind === 'ledger') {
        const cur = n.currency || '₹';
        const entries = n.entries || [];
        let ownSum = 0;
        entries.forEach((entry) => {
          ownSum += Number.isFinite(entry.amount) ? entry.amount : 0;
        });
        const maxEntries = Math.max(5, Math.min(7, entries.length));

        entries.slice(0, maxEntries).forEach((entry) => {
          ctx.fillStyle = subtleBg;
          ctx.beginPath();
          ctx.roundRect(x + pad, cy - 11, innerW, 24, 4);
          ctx.fill();

          ctx.fillStyle = inkPrimary;
          ctx.font = '400 11.5px "Instrument Sans", sans-serif';
          ctx.fillText(entry.label.slice(0, 20), x + pad + 7, cy + 4);

          const amtText = `${cur}${entry.amount.toLocaleString('en-IN')}`;
          ctx.font = '500 11.5px "JetBrains Mono", monospace';
          const amtW = ctx.measureText(amtText).width;
          ctx.fillText(amtText, x + n.width - pad - 7 - amtW, cy + 4);
          cy += 28;
        });

        if (entries.length > maxEntries) {
          ctx.fillStyle = inkMuted;
          ctx.font = '500 10px "JetBrains Mono", monospace';
          ctx.fillText(`+${entries.length - maxEntries} more entries`, x + pad + 4, cy);
          cy += 16;
        }

        if (sig.totalBudget > 0) {
          ctx.fillStyle = '#18794E';
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillText('+ PIPED SIGNAL', x + pad + 4, cy + 2);
          const pipedStr = `+${cur}${sig.totalBudget.toLocaleString('en-IN')}`;
          const pw = ctx.measureText(pipedStr).width;
          ctx.fillText(pipedStr, x + n.width - pad - 4 - pw, cy + 2);
          cy += 20;
        }

        ctx.strokeStyle = dividerCol;
        ctx.beginPath();
        ctx.moveTo(x + pad, cy - 4);
        ctx.lineTo(x + n.width - pad, cy - 4);
        ctx.stroke();

        ctx.fillStyle = inkMuted;
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillText('TOTAL', x + pad, cy + 12);

        const totalStr = `${cur}${(ownSum + sig.totalBudget).toLocaleString('en-IN')}`;
        ctx.fillStyle = '#E64815';
        ctx.font = '700 13px "JetBrains Mono", monospace';
        const tw = ctx.measureText(totalStr).width;
        ctx.fillText(totalStr, x + n.width - pad - tw, cy + 12);
      }

      // CALCULATOR
      else if (n.kind === 'calculator') {
        const inVal =
          sig.totalBudget > 0
            ? sig.totalBudget
            : sig.hasChronoSource
              ? sig.activeTimerSecs
              : sig.hasTaskSource
                ? sig.completionPct
                : 0;
        const evalRes = safeEvaluateExpression(n.calcExpression ?? '0', { IN: inVal });
        const displayVal = evalRes.ok ? evalRes.value : n.calcResult ?? 0;

        if (sig.sourceCount > 0) {
          ctx.fillStyle = 'rgba(24, 121, 78, 0.12)';
          ctx.beginPath();
          ctx.roundRect(x + pad, cy - 10, innerW, 20, 4);
          ctx.fill();
          ctx.fillStyle = '#18794E';
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillText(`PIPED IN: ${inVal.toLocaleString('en-IN')}`, x + pad + 8, cy + 4);
          cy += 26;
        }

        // Display Screen
        ctx.fillStyle = subtleBg;
        ctx.beginPath();
        ctx.roundRect(x + pad, cy - 8, innerW, 50, 6);
        ctx.fill();

        ctx.fillStyle = inkMuted;
        ctx.font = '500 11px "JetBrains Mono", monospace';
        const exprText = (n.calcExpression ?? '0').slice(0, 24);
        const ew = ctx.measureText(exprText).width;
        ctx.fillText(exprText, x + n.width - pad - 10 - ew, cy + 8);

        ctx.fillStyle = inkPrimary;
        ctx.font = '700 20px "JetBrains Mono", monospace';
        const valText = displayVal.toLocaleString('en-IN');
        const vw = ctx.measureText(valText).width;
        ctx.fillText(valText, x + n.width - pad - 10 - vw, cy + 33);
        cy += 50;

        // Formula Quick Chips Row
        const chips = [
          { label: 'IN', w: 32, accent: true },
          { label: '+18% GST', w: (innerW - 44) / 2, accent: false },
          { label: '-10% DISC', w: (innerW - 44) / 2, accent: false },
        ];
        let chipX = x + pad;
        chips.forEach((ch) => {
          ctx.fillStyle = ch.accent ? 'rgba(24, 121, 78, 0.14)' : subtleBg;
          ctx.beginPath();
          ctx.roundRect(chipX, cy, ch.w, 19, 4);
          ctx.fill();
          ctx.fillStyle = ch.accent ? '#18794E' : inkMuted;
          ctx.font = '600 9.5px "JetBrains Mono", monospace';
          const tw = ctx.measureText(ch.label).width;
          ctx.fillText(ch.label, chipX + ch.w / 2 - tw / 2, cy + 13);
          chipX += ch.w + 6;
        });
        cy += 25;

        // Compact Keypad Grid
        const keys = [
          'C', '(', ')', '/',
          '7', '8', '9', '*',
          '4', '5', '6', '-',
          '1', '2', '3', '+',
          '0', '.', '⌫', '=',
        ];
        const colW = (innerW - 18) / 4;
        keys.forEach((k, idx) => {
          const r = Math.floor(idx / 4);
          const c = idx % 4;
          const kx = x + pad + c * (colW + 6);
          const ky = cy + r * 30;
          ctx.fillStyle = k === '=' ? '#E64815' : subtleBg;
          ctx.beginPath();
          ctx.roundRect(kx, ky, colW, 24, 4);
          ctx.fill();

          ctx.fillStyle = k === '=' ? '#FFFFFF' : k === 'C' ? '#DC2626' : inkPrimary;
          ctx.font = '600 11px "JetBrains Mono", monospace';
          const kw = ctx.measureText(k).width;
          ctx.fillText(k, kx + colW / 2 - kw / 2, ky + 16);
        });
      }

      // GAUGE
      else if (n.kind === 'gauge') {
        if (sig.totalTasks > 0) {
          ctx.fillStyle = subtleBg;
          ctx.beginPath();
          ctx.roundRect(x + pad, cy - 10, innerW, 40, 6);
          ctx.fill();

          ctx.fillStyle = inkMuted;
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillText('COMPLETION', x + pad + 8, cy + 4);

          const pctStr = `${sig.completionPct}% (${sig.completedTasks}/${sig.totalTasks})`;
          ctx.fillStyle = inkPrimary;
          const pw = ctx.measureText(pctStr).width;
          ctx.fillText(pctStr, x + n.width - pad - 8 - pw, cy + 4);

          ctx.fillStyle = isPaper ? '#E2DFD7' : '#2C2C28';
          ctx.beginPath();
          ctx.roundRect(x + pad + 8, cy + 14, innerW - 16, 6, 3);
          ctx.fill();

          ctx.fillStyle = '#18794E';
          ctx.beginPath();
          ctx.roundRect(
            x + pad + 8,
            cy + 14,
            Math.max(4, ((innerW - 16) * sig.completionPct) / 100),
            6,
            3
          );
          ctx.fill();
          cy += 50;
        }

        if (sig.totalBudget > 0) {
          const over =
            typeof n.budgetLimit === 'number' &&
            n.budgetLimit > 0 &&
            sig.totalBudget > n.budgetLimit;
          ctx.fillStyle = over ? 'rgba(220, 38, 38, 0.1)' : subtleBg;
          ctx.beginPath();
          ctx.roundRect(x + pad, cy - 10, innerW, 34, 6);
          ctx.fill();

          ctx.fillStyle = inkMuted;
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillText('WIRED TOTAL', x + pad + 8, cy + 10);

          const budStr = `₹${sig.totalBudget.toLocaleString('en-IN')}`;
          ctx.fillStyle = over ? '#DC2626' : '#E64815';
          ctx.font = '700 14px "JetBrains Mono", monospace';
          const bw = ctx.measureText(budStr).width;
          ctx.fillText(budStr, x + n.width - pad - 8 - bw, cy + 11);
          cy += 42;
        }

        if (sig.hasChronoSource) {
          ctx.fillStyle = subtleBg;
          ctx.beginPath();
          ctx.roundRect(x + pad, cy - 10, innerW, 28, 6);
          ctx.fill();
          ctx.fillStyle = inkMuted;
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillText('FOCUS ELAPSED', x + pad + 8, cy + 8);
          const tStr = formatSec(sig.activeTimerSecs);
          ctx.fillStyle = inkPrimary;
          const tw = ctx.measureText(tStr).width;
          ctx.fillText(tStr, x + n.width - pad - 8 - tw, cy + 8);
        }
      }

      // CHRONO
      else if (n.kind === 'chrono') {
        ctx.fillStyle = subtleBg;
        ctx.beginPath();
        ctx.roundRect(x + pad, cy - 8, innerW, 56, 6);
        ctx.fill();

        ctx.fillStyle = inkMuted;
        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        ctx.fillText(n.chronoRunning ? 'RUNNING' : 'STANDBY', x + pad + 10, cy + 8);

        ctx.fillStyle = inkPrimary;
        ctx.font = '700 22px "JetBrains Mono", monospace';
        ctx.fillText(formatSec(n.chronoRemaining ?? 1500), x + pad + 10, cy + 36);

        // Play indicator box
        ctx.fillStyle = n.chronoRunning ? '#E64815' : inkPrimary;
        ctx.beginPath();
        ctx.roundRect(x + n.width - pad - 38, cy + 6, 28, 28, 5);
        ctx.fill();
        ctx.fillStyle = isPaper ? '#FFFFFF' : '#141412';
        ctx.font = '700 12px sans-serif';
        ctx.fillText(n.chronoRunning ? '❚❚' : '▶', x + n.width - pad - 29, cy + 25);

        cy += 60;
        const presets = [
          { label: '15m', sec: 900 },
          { label: '25m', sec: 1500 },
          { label: '45m', sec: 2700 },
        ];
        const pw = (innerW - 12) / 3;
        presets.forEach((p, idx) => {
          const px = x + pad + idx * (pw + 6);
          ctx.strokeStyle = n.chronoSeconds === p.sec ? '#E64815' : cardBorder;
          ctx.beginPath();
          ctx.roundRect(px, cy, pw, 22, 4);
          ctx.stroke();
          ctx.fillStyle = n.chronoSeconds === p.sec ? '#E64815' : inkMuted;
          ctx.font = '600 10px "JetBrains Mono", monospace';
          const lw = ctx.measureText(p.label).width;
          ctx.fillText(p.label, px + pw / 2 - lw / 2, cy + 15);
        });

        if (sig.sourceCount > 0) {
          cy += 28;
          ctx.strokeStyle = sig.ruleTriggerActive ? '#18794E' : dividerCol;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.roundRect(x + pad, cy, innerW, 20, 4);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = sig.ruleTriggerActive ? '#18794E' : inkMuted;
          ctx.font = '600 9.5px "JetBrains Mono", monospace';
          ctx.fillText('AUTO-TRIGGER', x + pad + 8, cy + 13);
          const trigStr = sig.ruleTriggerActive ? '● ACTIVE' : '○ WAITING';
          const tw = ctx.measureText(trigStr).width;
          ctx.fillText(trigStr, x + n.width - pad - 8 - tw, cy + 13);
        }
      }

      // RULE GATE
      else if (n.kind === 'rule') {
        const metric = n.ruleMetric || 'value';
        const op = n.ruleOp || '>';
        const thresh = n.ruleThreshold ?? 0;
        const actual =
          metric === 'tasks'
            ? sig.completionPct
            : metric === 'time'
              ? sig.activeTimerSecs
              : sig.totalBudget;
        const passed =
          sig.sourceCount > 0 && evaluateRuleComparison(actual, op, thresh);

        ctx.fillStyle = subtleBg;
        ctx.beginPath();
        ctx.roundRect(x + pad, cy - 8, innerW, 28, 5);
        ctx.fill();

        const condText = `IF ${
          metric === 'tasks' ? 'Tasks (%)' : metric === 'time' ? 'Elapsed (s)' : 'Value (₹)'
        }  ${op}  ${thresh}`;
        ctx.fillStyle = inkPrimary;
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillText(condText, x + pad + 8, cy + 10);
        cy += 30;

        ctx.fillStyle = passed ? 'rgba(24, 121, 78, 0.12)' : subtleBg;
        ctx.beginPath();
        ctx.roundRect(x + pad, cy, innerW, 32, 6);
        ctx.fill();

        ctx.fillStyle = passed ? '#18794E' : inkMuted;
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillText(
          sig.sourceCount === 0 ? 'NO INPUT' : passed ? 'PASS // TRUE' : 'HOLD // FALSE',
          x + pad + 10,
          cy + 20
        );

        const actStr =
          metric === 'tasks'
            ? `${actual}%`
            : metric === 'time'
              ? `${actual}s`
              : `₹${actual.toLocaleString('en-IN')}`;
        ctx.fillStyle = inkPrimary;
        const aw = ctx.measureText(actStr).width;
        ctx.fillText(actStr, x + n.width - pad - 10 - aw, cy + 20);
      }

      // BREAKDOWN CHART
      else if (n.kind === 'chart') {
        if (sig.breakdown.length === 0) {
          ctx.fillStyle = inkMuted;
          ctx.font = '400 11px "Instrument Sans", sans-serif';
          ctx.fillText('No wired numeric sources', x + pad, cy + 12);
        } else {
          let bx = x + pad;
          sig.breakdown.forEach((slice) => {
            const sw = Math.max(6, (innerW * slice.pct) / 100);
            ctx.fillStyle = slice.color;
            ctx.beginPath();
            ctx.roundRect(bx, cy - 6, sw - 2, 12, 3);
            ctx.fill();
            bx += sw;
          });
          cy += 18;

          sig.breakdown.slice(0, 4).forEach((slice) => {
            ctx.fillStyle = subtleBg;
            ctx.beginPath();
            ctx.roundRect(x + pad, cy, innerW, 24, 4);
            ctx.fill();

            ctx.fillStyle = slice.color;
            ctx.beginPath();
            ctx.arc(x + pad + 10, cy + 12, 3.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = inkPrimary;
            ctx.font = '400 11px "Instrument Sans", sans-serif';
            ctx.fillText(slice.title.slice(0, 16), x + pad + 18, cy + 16);

            const valStr = `${slice.pct}%  ₹${slice.amount.toLocaleString('en-IN')}`;
            ctx.font = '600 10.5px "JetBrains Mono", monospace';
            const vw = ctx.measureText(valStr).width;
            ctx.fillText(valStr, x + n.width - pad - 8 - vw, cy + 16);
            cy += 28;
          });
          if (sig.breakdown.length > 4) {
            ctx.fillStyle = inkMuted;
            ctx.font = '500 10px "JetBrains Mono", monospace';
            ctx.fillText(`+${sig.breakdown.length - 4} more sources`, x + pad + 4, cy + 4);
          }
        }
      }

      // UPI SPLIT + REAL QR MATRIX
      else if (n.kind === 'upi') {
        const splitCount = Math.max(1, n.splitCount ?? 1);
        const gross = sig.totalBudget > 0 ? sig.totalBudget : n.fallbackAmount ?? 0;
        const perPerson = Math.round((gross / splitCount) * 100) / 100;
        const lockAmt = n.upiLockAmount !== false;

        ctx.fillStyle = subtleBg;
        ctx.beginPath();
        ctx.roundRect(x + pad, cy - 8, innerW, 24, 4);
        ctx.fill();
        ctx.fillStyle = inkPrimary;
        ctx.font = '500 11px "JetBrains Mono", monospace';
        ctx.fillText((n.upiVpa || 'yourname@okaxis').slice(0, 26), x + pad + 8, cy + 8);
        cy += 24;

        if (n.upiName && n.upiName.trim()) {
          ctx.fillStyle = inkMuted;
          ctx.font = '500 10px "Instrument Sans", sans-serif';
          ctx.fillText(n.upiName.trim().slice(0, 28), x + pad + 4, cy + 6);
          cy += 16;
        }

        ctx.fillStyle = subtleBg;
        ctx.beginPath();
        ctx.roundRect(x + pad, cy, innerW, 30, 5);
        ctx.fill();
        ctx.fillStyle = inkMuted;
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillText(`SPLIT ${splitCount}x`, x + pad + 8, cy + 19);

        const shareStr = `₹${perPerson.toLocaleString('en-IN')}`;
        ctx.fillStyle = '#E64815';
        ctx.font = '700 14px "JetBrains Mono", monospace';
        const sw = ctx.measureText(shareStr).width;
        ctx.fillText(shareStr, x + n.width - pad - 8 - sw, cy + 20);
        cy += 38;

        if (isValidUpiVpa(n.upiVpa || '') && perPerson > 0) {
          try {
            const uri = buildUpiUri(
              n.upiVpa || '',
              n.upiName || '',
              perPerson,
              '',
              lockAmt
            );
            const qr = QRCode.create(uri, { errorCorrectionLevel: 'M' });
            const size = qr.modules.size;
            const qrPx = 104;
            const qx = x + n.width / 2 - qrPx / 2;
            const qy = cy;

            // Quiet zone white box
            ctx.fillStyle = '#FFFFFF';
            ctx.strokeStyle = '#E0DDD4';
            ctx.beginPath();
            ctx.roundRect(qx - 8, qy - 8, qrPx + 16, qrPx + 16, 6);
            ctx.fill();
            ctx.stroke();

            const mod = qrPx / size;
            ctx.fillStyle = '#000000';
            for (let r = 0; r < size; r++) {
              for (let c = 0; c < size; c++) {
                if (qr.modules.get(r, c)) {
                  ctx.fillRect(qx + c * mod, qy + r * mod, mod + 0.2, mod + 0.2);
                }
              }
            }

            const statusStr = lockAmt
              ? `FIXED SPLIT • ₹${perPerson.toLocaleString('en-IN')}`
              : `OPEN AMOUNT • ENTER ₹${perPerson.toLocaleString('en-IN')}`;
            ctx.fillStyle = inkMuted;
            ctx.font = '600 9px "JetBrains Mono", monospace';
            const stw = ctx.measureText(statusStr).width;
            ctx.fillText(statusStr, x + n.width / 2 - stw / 2, qy + qrPx + 20);
          } catch {}
        }
      }

      // KANBAN BOARD
      else if (n.kind === 'board') {
        const cards = n.kanbanCards || [];
        const cols: { key: 'todo' | 'doing' | 'done'; label: string }[] = [
          { key: 'todo', label: 'TO DO' },
          { key: 'doing', label: 'DOING' },
          { key: 'done', label: 'DONE' },
        ];
        const colW = (innerW - 16) / 3;
        const colH = Math.max(92, h - 98);
        cols.forEach((col, ci) => {
          const cx = x + pad + ci * (colW + 8);
          const colCards = cards.filter((c) => c.stage === col.key);
          ctx.fillStyle = subtleBg;
          ctx.beginPath();
          ctx.roundRect(cx, cy - 6, colW, colH, 5);
          ctx.fill();

          ctx.fillStyle = col.key === 'done' ? '#18794E' : col.key === 'doing' ? '#E64815' : inkMuted;
          ctx.font = '700 9.5px "JetBrains Mono", monospace';
          ctx.fillText(`${col.label} (${colCards.length})`, cx + 8, cy + 10);

          let cardY = cy + 20;
          colCards.slice(0, 4).forEach((card) => {
            ctx.font = '500 10px "Instrument Sans", sans-serif';
            const wrapped = wrapTextLines(ctx, card.title, colW - 22, 2);
            const boxH = wrapped.length > 1 ? 35 : 24;
            if (cardY + boxH > cy - 6 + colH - 4) return;
            ctx.fillStyle = cardBg;
            ctx.beginPath();
            ctx.roundRect(cx + 6, cardY, colW - 12, boxH, 4);
            ctx.fill();
            ctx.fillStyle = card.stage === 'done' ? inkMuted : inkPrimary;
            wrapped.forEach((line, li) => {
              ctx.fillText(line, cx + 11, cardY + 15 + li * 12);
            });
            cardY += boxH + 5;
          });
        });

        const doneCount = cards.filter((c) => c.stage === 'done').length;
        const pct = cards.length > 0 ? Math.round((doneCount / cards.length) * 100) : 0;
        ctx.fillStyle = inkMuted;
        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        ctx.fillText(`${doneCount}/${cards.length} SHIPPED`, x + pad, y + h - 14);
        const pctStr = `${pct}% DONE`;
        ctx.fillStyle = pct === 100 ? '#18794E' : '#E64815';
        const pw = ctx.measureText(pctStr).width;
        ctx.fillText(pctStr, x + n.width - pad - pw, y + h - 14);
      }

      // COST SHEET TABLE
      else if (n.kind === 'sheet') {
        const rows = n.sheetRows || [];
        const cur = n.currency || '₹';
        const { taxPct, taxAmount, total: ownTotal } = computeSheetTotals(n);
        const combined = Math.round((ownTotal + sig.totalBudget) * 100) / 100;

        ctx.fillStyle = subtleBg;
        ctx.beginPath();
        ctx.roundRect(x + pad, cy - 8, innerW, 22, 4);
        ctx.fill();
        ctx.fillStyle = inkMuted;
        ctx.font = '700 9.5px "JetBrains Mono", monospace';
        ctx.fillText('ITEM', x + pad + 8, cy + 7);
        const totHeadW = ctx.measureText('TOTAL').width;
        ctx.fillText('TOTAL', x + n.width - pad - 8 - totHeadW, cy + 7);
        cy += 24;

        rows.slice(0, 6).forEach((r) => {
          const amtStr = `${cur}${Math.round(r.qty * r.rate).toLocaleString('en-IN')}`;
          ctx.font = '600 10.5px "JetBrains Mono", monospace';
          const aw = ctx.measureText(amtStr).width;
          ctx.fillStyle = inkPrimary;
          ctx.fillText(amtStr, x + n.width - pad - 8 - aw, cy + 10);

          ctx.font = '400 11px "Instrument Sans", sans-serif';
          const labelStr = fitText(ctx, `${r.item} (${r.qty}×)`, innerW - aw - 24);
          ctx.fillText(labelStr, x + pad + 8, cy + 10);
          cy += 25;
        });

        ctx.strokeStyle = dividerCol;
        ctx.beginPath();
        ctx.moveTo(x + pad, y + h - 32);
        ctx.lineTo(x + n.width - pad, y + h - 32);
        ctx.stroke();

        ctx.fillStyle = inkMuted;
        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        const footerLeft =
          taxPct > 0
            ? `${rows.length} ROWS • +${taxPct}% TAX (${cur}${taxAmount.toLocaleString('en-IN')})`
            : `${rows.length} ROW${rows.length === 1 ? '' : 'S'}`;
        ctx.fillText(footerLeft, x + pad, y + h - 13);

        ctx.fillStyle = '#E64815';
        ctx.font = '700 12.5px "JetBrains Mono", monospace';
        const totStr = `${cur}${combined.toLocaleString('en-IN')}`;
        const tw = ctx.measureText(totStr).width;
        ctx.fillText(totStr, x + n.width - pad - tw, y + h - 12);
      }

      // TAB VAULT / PORTAL
      else if (n.kind === 'portal') {
        const links = n.portalLinks || [];
        links.slice(0, 5).forEach((l) => {
          ctx.fillStyle = subtleBg;
          ctx.beginPath();
          ctx.roundRect(x + pad, cy - 6, innerW, 28, 4);
          ctx.fill();

          let host = l.url;
          try {
            host = new URL(l.url).hostname.replace(/^www\./, '');
          } catch {}
          ctx.fillStyle = inkMuted;
          ctx.font = '500 9.5px "JetBrains Mono", monospace';
          const cleanHost = fitText(ctx, host, innerW * 0.44);
          const hw = ctx.measureText(cleanHost).width;
          ctx.fillText(cleanHost, x + n.width - pad - 8 - hw, cy + 12);

          ctx.fillStyle = inkPrimary;
          ctx.font = '600 11px "Instrument Sans", sans-serif';
          const cleanLabel = fitText(ctx, l.label, innerW - hw - 22);
          ctx.fillText(cleanLabel, x + pad + 8, cy + 12);
          cy += 34;
        });
      }

      // Draw Port Dots on Left & Right Edges
      const hasIn = wires.some((w) => w.toNodeId === n.id);
      const hasOut = wires.some((w) => w.fromNodeId === n.id);

      // Left port
      ctx.fillStyle = hasIn ? '#E64815' : cardBg;
      ctx.strokeStyle = hasIn ? '#E64815' : isPaper ? '#9E9B93' : '#66635C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y + h / 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Right port
      ctx.fillStyle = hasOut ? '#18794E' : cardBg;
      ctx.strokeStyle = hasOut ? '#18794E' : '#E64815';
      ctx.beginPath();
      ctx.arc(x + n.width, y + h / 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

  // Watermark
  ctx.fillStyle = inkMuted;
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillText(`SUTRA // ${boardName.toUpperCase()}`, 18, bounds.height - 16);

  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `sutra-${boardName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  a.click();
  return true;
}
