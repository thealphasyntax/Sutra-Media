const PLACEHOLDER_VPAS = new Set([
  'studio.pune@okaxis',
  'flatmates@okicici',
  'yourname@okaxis',
  'merchant@okbizaxis',
]);

export function isValidUpiVpa(vpa: string): boolean {
  const trimmed = vpa.trim();
  return /^[a-zA-Z0-9._-]{2,40}@[a-zA-Z0-9]{2,30}$/.test(trimmed);
}

/** Identifies starter template placeholder VPAs that are not real bank-registered handles. */
export function isPlaceholderUpiVpa(vpa: string): boolean {
  return PLACEHOLDER_VPAS.has(vpa.trim().toLowerCase());
}

/** Sanitizes optional UPI metadata text to strict ASCII safe for PSP QR parsers. */
function sanitizeUpiText(raw: string, fallback: string, maxLen: number): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9 ._-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

/**
 * Builds an NPCI-compliant UPI payment URI (`upi://pay?pa=...&am=...&cu=INR`).
 * - Keeps literal `@` in `pa` (some Indian PSP parsers reject `%40`).
 * - Only appends `pn=` when a payee name is explicitly provided (never fabricates
 *   a dummy `pn` from the VPA prefix or card title, which can mismatch CBS bank lookup).
 * - Only appends `tn=` for explicit custom notes (omits default card label to keep QR sparse).
 * - Includes fixed `am=` by default (`includeAmount = true`) so scanners pre-fill the split.
 */
export function buildUpiUri(
  vpa: string,
  payeeName: string,
  amount: number,
  note = '',
  includeAmount = true
): string {
  const cleanVpa = vpa.trim();
  const safeName = sanitizeUpiText(payeeName, '', 40);
  const safeNote =
    note && note.trim() !== 'UPI Split QR' ? sanitizeUpiText(note, '', 40) : '';

  const parts = [`pa=${cleanVpa}`];

  if (safeName) {
    parts.push(`pn=${encodeURIComponent(safeName)}`);
  }

  if (includeAmount && Number.isFinite(amount) && amount > 0) {
    const safeAmt = Math.max(0.01, Math.round(amount * 100) / 100).toFixed(2);
    parts.push(`am=${safeAmt}`);
  }

  parts.push('cu=INR');

  if (safeNote) {
    parts.push(`tn=${encodeURIComponent(safeNote)}`);
  }

  return `upi://pay?${parts.join('&')}`;
}
