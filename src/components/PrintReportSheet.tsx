import React from 'react';
import { CanvasNode, Wire } from '../types/canvas';
import { computeNodeSignals, computeSheetTotals } from '../utils/graph';
import { buildUpiUri, isValidUpiVpa } from '../utils/upi';
import { QrCodeSvg } from './QrCodeSvg';

interface PrintReportSheetProps {
  boardName: string;
  nodes: CanvasNode[];
  wires: Wire[];
}

export const PrintReportSheet: React.FC<PrintReportSheetProps> = ({
  boardName,
  nodes,
  wires,
}) => {
  const cards = nodes.filter((n) => n.kind !== 'zone');
  const taskCards = cards.filter((n) => n.kind === 'board' || n.kind === 'checklist');
  const financeCards = cards.filter((n) => n.kind === 'sheet' || n.kind === 'ledger');
  const upiCards = cards.filter((n) => n.kind === 'upi');
  const noteCards = cards.filter((n) => n.kind === 'note' && (n.body || '').trim());
  const portalCards = cards.filter(
    (n) => n.kind === 'portal' && (n.portalLinks || []).length > 0
  );

  return (
    <div
      id="sutra-print-sheet"
      className="hidden bg-white text-[#141412] p-8 max-w-4xl mx-auto space-y-6"
    >
      <div className="flex items-start justify-between border-b-2 border-[#141412] pb-4">
        <div>
          <div className="font-mono-tech text-[11px] font-bold tracking-widest uppercase text-[#E64815]">
            SUTRA // WORKSPACE BRIEF &amp; SUMMARY
          </div>
          <h1 className="text-2xl font-bold tracking-tight mt-1">{boardName}</h1>
        </div>
        <div className="text-right font-mono-tech text-[11px] text-[#6F6D66]">
          <div>Generated {new Date().toLocaleDateString('en-IN')}</div>
          <div>
            {cards.length} modules · {wires.length} live links
          </div>
        </div>
      </div>

      {taskCards.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#6F6D66]">
            Tasks &amp; Sprint Milestones
          </h2>
          <div className="grid grid-cols-1 gap-3">
            {taskCards.map((c) => {
              const isBoard = c.kind === 'board';
              const done = isBoard
                ? (c.kanbanCards || []).filter((k) => k.stage === 'done').length
                : (c.items || []).filter((i) => i.done).length;
              const total = isBoard
                ? (c.kanbanCards || []).length
                : (c.items || []).length;
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;

              return (
                <div key={c.id} className="border border-[#DCD8CE] rounded-lg p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">{c.title}</span>
                    <span className="font-mono-tech text-xs font-bold text-[#18794E]">
                      {done}/{total} DONE ({pct}%)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    {isBoard
                      ? (c.kanbanCards || []).map((k) => (
                          <div key={k.id} className="flex items-center gap-2">
                            <span className="font-mono-tech text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#F3F1EC]">
                              {k.stage}
                            </span>
                            <span className={k.stage === 'done' ? 'line-through text-[#6F6D66]' : ''}>
                              {k.title}
                            </span>
                          </div>
                        ))
                      : (c.items || []).map((it) => (
                          <div key={it.id} className="flex items-center gap-2">
                            <span>{it.done ? '[x]' : '[ ]'}</span>
                            <span className={it.done ? 'line-through text-[#6F6D66]' : ''}>
                              {it.label}
                            </span>
                          </div>
                        ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {financeCards.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#6F6D66]">
            Cost Sheets &amp; Ledgers
          </h2>
          {financeCards.map((c) => {
            const sig = computeNodeSignals(c.id, nodes, wires);
            const cur = c.currency || '₹';

            if (c.kind === 'sheet') {
              const totals = computeSheetTotals(c);
              const grand = Math.round((totals.total + sig.totalBudget) * 100) / 100;
              return (
                <div key={c.id} className="border border-[#DCD8CE] rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between font-semibold text-sm">
                    <span>{c.title}</span>
                    <span className="font-mono-tech text-[#E64815]">
                      {cur}
                      {grand.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#ECE9E1] font-mono-tech text-[10px] text-[#6F6D66] text-left">
                        <th className="py-1">Item</th>
                        <th className="py-1 text-right">Qty</th>
                        <th className="py-1 text-right">Rate</th>
                        <th className="py-1 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(c.sheetRows || []).map((r) => (
                        <tr key={r.id} className="border-b border-[#F3F1EC]">
                          <td className="py-1.5">{r.item}</td>
                          <td className="py-1.5 text-right font-mono-tech">{r.qty}</td>
                          <td className="py-1.5 text-right font-mono-tech">
                            {cur}
                            {r.rate.toLocaleString('en-IN')}
                          </td>
                          <td className="py-1.5 text-right font-mono-tech font-medium">
                            {cur}
                            {Math.round(r.qty * r.rate * 100 / 100).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="flex justify-end gap-4 font-mono-tech text-[11px] text-[#6F6D66] pt-1">
                    <span>
                      Subtotal: {cur}
                      {totals.subtotal.toLocaleString('en-IN')}
                    </span>
                    {totals.taxPct > 0 && (
                      <span>
                        Tax ({totals.taxPct}%): {cur}
                        {totals.taxAmount.toLocaleString('en-IN')}
                      </span>
                    )}
                    {sig.totalBudget > 0 && (
                      <span>
                        Wired In: {cur}
                        {sig.totalBudget.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                </div>
              );
            }

            const own = (c.entries || []).reduce(
              (s, e) => s + (Number.isFinite(e.amount) ? e.amount : 0),
              0
            );
            return (
              <div key={c.id} className="border border-[#DCD8CE] rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between font-semibold text-sm">
                  <span>{c.title}</span>
                  <span className="font-mono-tech text-[#E64815]">
                    {cur}
                    {(own + sig.totalBudget).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="space-y-1 text-xs">
                  {(c.entries || []).map((e) => (
                    <div key={e.id} className="flex justify-between">
                      <span>{e.label}</span>
                      <span className="font-mono-tech">
                        {cur}
                        {e.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {upiCards.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#6F6D66]">
            Settlement &amp; Split Payment
          </h2>
          <div className="grid grid-cols-2 gap-4">
            {upiCards.map((c) => {
              const sig = computeNodeSignals(c.id, nodes, wires);
              const split = Math.max(1, c.splitCount ?? 1);
              const gross = sig.totalBudget > 0 ? sig.totalBudget : c.fallbackAmount ?? 0;
              const share = Math.round((gross / split) * 100) / 100;
              const uri =
                isValidUpiVpa(c.upiVpa || '') && share > 0
                  ? buildUpiUri(
                      c.upiVpa || '',
                      c.upiName || '',
                      share,
                      '',
                      c.upiLockAmount !== false
                    )
                  : '';

              return (
                <div
                  key={c.id}
                  className="border border-[#DCD8CE] rounded-lg p-4 flex items-center justify-between gap-4"
                >
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-sm">{c.title}</div>
                    <div className="font-mono-tech text-[#6F6D66]">{c.upiVpa}</div>
                    <div className="font-mono-tech font-bold text-base text-[#E64815]">
                      ₹{share.toLocaleString('en-IN')} / person ({split}x split)
                    </div>
                  </div>
                  {uri && <QrCodeSvg value={uri} size={104} />}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {(noteCards.length > 0 || portalCards.length > 0) && (
        <section className="space-y-3">
          <h2 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#6F6D66]">
            Notes &amp; Reference Links
          </h2>
          {noteCards.map((c) => (
            <div key={c.id} className="border border-[#DCD8CE] rounded-lg p-3.5 text-xs space-y-1">
              <div className="font-semibold text-sm">{c.title}</div>
              <pre className="whitespace-pre-wrap font-sans text-[#4A4842]">{c.body}</pre>
            </div>
          ))}
          {portalCards.map((c) => (
            <div key={c.id} className="border border-[#DCD8CE] rounded-lg p-3.5 text-xs space-y-1">
              <div className="font-semibold text-sm">{c.title}</div>
              {(c.portalLinks || []).map((l) => (
                <div key={l.id} className="font-mono-tech text-[11px] text-[#4A4842]">
                  • {l.label}: {l.url}
                </div>
              ))}
            </div>
          ))}
        </section>
      )}
    </div>
  );
};
