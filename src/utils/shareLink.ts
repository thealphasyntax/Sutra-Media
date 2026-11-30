import { CanvasNode, Wire } from '../types/canvas';
import { validateWorkspacePayload, WorkspacePayload } from './validation';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const buf = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function compactNodeForShare(n: CanvasNode): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: n.id,
    kind: n.kind,
    title: n.title,
    x: Math.round(n.x),
    y: Math.round(n.y),
    width: Math.round(n.width),
  };
  if (n.height !== undefined) out.height = Math.round(n.height);
  if (n.tag) out.tag = n.tag;
  if (n.body) out.body = n.body;
  if (n.items && n.items.length > 0) out.items = n.items;
  if (n.entries && n.entries.length > 0) out.entries = n.entries;
  if (n.currency && n.currency !== '₹') out.currency = n.currency;
  else if (n.currency && (n.kind === 'ledger' || n.kind === 'sheet')) out.currency = n.currency;
  if (n.calcExpression && n.calcExpression !== '0') out.calcExpression = n.calcExpression;
  if (typeof n.calcResult === 'number' && n.calcResult !== 0) out.calcResult = n.calcResult;
  if (typeof n.budgetLimit === 'number') out.budgetLimit = n.budgetLimit;
  if (typeof n.chronoSeconds === 'number') out.chronoSeconds = n.chronoSeconds;
  if (typeof n.chronoRemaining === 'number' && n.chronoRemaining !== n.chronoSeconds) {
    out.chronoRemaining = n.chronoRemaining;
  }
  if (n.chronoRunning) out.chronoRunning = true;
  if (n.upiVpa) out.upiVpa = n.upiVpa;
  if (n.upiName) out.upiName = n.upiName;
  if (typeof n.splitCount === 'number' && n.splitCount !== 1) out.splitCount = n.splitCount;
  if (typeof n.fallbackAmount === 'number' && n.fallbackAmount !== 0) {
    out.fallbackAmount = n.fallbackAmount;
  }
  if (n.upiLockAmount === false) out.upiLockAmount = false;
  if (n.ruleMetric && n.kind === 'rule') out.ruleMetric = n.ruleMetric;
  if (n.ruleOp && n.kind === 'rule') out.ruleOp = n.ruleOp;
  if (typeof n.ruleThreshold === 'number' && n.kind === 'rule') {
    out.ruleThreshold = n.ruleThreshold;
  }
  if (n.kanbanCards && n.kanbanCards.length > 0) out.kanbanCards = n.kanbanCards;
  if (n.sheetRows && n.sheetRows.length > 0) out.sheetRows = n.sheetRows;
  if (typeof n.sheetTaxPct === 'number' && n.sheetTaxPct > 0) out.sheetTaxPct = n.sheetTaxPct;
  if (n.portalLinks && n.portalLinks.length > 0) {
    out.portalLinks = n.portalLinks.map((l) =>
      l.embed ? l : { id: l.id, label: l.label, url: l.url }
    );
  }
  return out;
}

export async function encodeWorkspaceToHash(
  nodes: CanvasNode[],
  wires: Wire[]
): Promise<string> {
  const json = JSON.stringify({
    nodes: nodes.map(compactNodeForShare),
    wires,
  });
  const encoded = new TextEncoder().encode(json);
  const rawBuf = new ArrayBuffer(encoded.byteLength);
  const rawBytes = new Uint8Array(rawBuf);
  rawBytes.set(encoded);

  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    writer.write(rawBytes);
    writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return `#z=${bytesToBase64Url(new Uint8Array(buf))}`;
  }

  return `#r=${bytesToBase64Url(rawBytes)}`;
}

export async function decodeWorkspaceFromHash(
  hash: string
): Promise<WorkspacePayload | null> {
  if (!hash) return null;

  try {
    let jsonStr = '';
    if (hash.startsWith('#z=') && typeof DecompressionStream !== 'undefined') {
      const bytes = base64UrlToBytes(hash.slice(3));
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const buf = await new Response(ds.readable).arrayBuffer();
      jsonStr = new TextDecoder().decode(buf);
    } else if (hash.startsWith('#r=')) {
      const bytes = base64UrlToBytes(hash.slice(3));
      jsonStr = new TextDecoder().decode(bytes);
    } else {
      return null;
    }

    const parsed = JSON.parse(jsonStr);
    const validated = validateWorkspacePayload(parsed);
    return validated.ok ? validated.data : null;
  } catch {
    return null;
  }
}
