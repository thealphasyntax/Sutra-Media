export type MdInlineSegment =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; text: string; href: string };

export type MdBlock =
  | { type: 'spacer' }
  | { type: 'heading'; level: 1 | 2 | 3; segments: MdInlineSegment[] }
  | { type: 'bullet'; segments: MdInlineSegment[] }
  | { type: 'paragraph'; segments: MdInlineSegment[] };

const INLINE_RE = /(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s)]+)/g;

/** Parses inline bold, code, and safe http/https URLs into pure data tokens (no HTML). */
export function parseInlineMarkdown(line: string): MdInlineSegment[] {
  const segments: MdInlineSegment[] = [];
  let lastIdx = 0;

  for (const match of line.matchAll(INLINE_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIdx) {
      segments.push({ type: 'text', text: line.slice(lastIdx, idx) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      segments.push({ type: 'bold', text: token.slice(2, -2) });
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      segments.push({ type: 'code', text: token.slice(1, -1) });
    } else if (/^https?:\/\//i.test(token)) {
      segments.push({ type: 'link', text: token, href: token });
    } else {
      segments.push({ type: 'text', text: token });
    }
    lastIdx = idx + token.length;
  }

  if (lastIdx < line.length) {
    segments.push({ type: 'text', text: line.slice(lastIdx) });
  }
  return segments;
}

/** Parses note body lines into lightweight Markdown blocks without using innerHTML. */
export function parseMarkdownBlocks(raw: string): MdBlock[] {
  return raw.split('\n').map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return { type: 'spacer' };

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      return {
        type: 'heading',
        level: headingMatch[1].length as 1 | 2 | 3,
        segments: parseInlineMarkdown(headingMatch[2]),
      };
    }

    const bulletMatch = trimmed.match(/^(?:[-*]|•)\s+(.*)$/);
    if (bulletMatch) {
      return {
        type: 'bullet',
        segments: parseInlineMarkdown(bulletMatch[1]),
      };
    }

    return {
      type: 'paragraph',
      segments: parseInlineMarkdown(line),
    };
  });
}
