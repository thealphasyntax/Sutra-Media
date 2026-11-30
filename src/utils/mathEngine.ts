// Safe recursive-descent arithmetic evaluator (zero eval(), zero Function())
// Supports optional uppercase variable `IN` for reactive wired pipelines.

export type EvalResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

const MAX_EXPR_LENGTH = 128;

export function safeEvaluateExpression(
  input: string,
  vars?: Record<string, number>
): EvalResult {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: 'Empty expression' };
  if (trimmed.length > MAX_EXPR_LENGTH) {
    return { ok: false, error: 'Expression too long' };
  }

  const expr = trimmed.startsWith('=') ? trimmed.slice(1).trim() : trimmed;
  if (!expr) return { ok: false, error: 'Empty expression' };

  // Strict allowlist: digits, operators, parens, whitespace, and exact `IN` token
  if (!/^[0-9+\-*/().%\sIN]+$/.test(expr)) {
    return { ok: false, error: 'Unsupported characters' };
  }

  let pos = 0;

  const skipWhitespace = () => {
    while (pos < expr.length && /\s/.test(expr[pos])) pos++;
  };

  const parseExpression = (): number => {
    let left = parseTerm();
    while (true) {
      skipWhitespace();
      const ch = expr[pos];
      if (ch === '+') {
        pos++;
        left += parseTerm();
      } else if (ch === '-') {
        pos++;
        left -= parseTerm();
      } else {
        break;
      }
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseFactor();
    while (true) {
      skipWhitespace();
      const ch = expr[pos];
      if (ch === '*') {
        pos++;
        left *= parseFactor();
      } else if (ch === '/') {
        pos++;
        const right = parseFactor();
        if (right === 0) throw new Error('Division by zero');
        left /= right;
      } else if (ch === '%') {
        pos++;
        const right = parseFactor();
        if (right === 0) throw new Error('Modulo by zero');
        left %= right;
      } else {
        break;
      }
    }
    return left;
  };

  const parseFactor = (): number => {
    skipWhitespace();
    const ch = expr[pos];

    if (ch === '+') {
      pos++;
      return parseFactor();
    }
    if (ch === '-') {
      pos++;
      return -parseFactor();
    }

    if (ch === '(') {
      pos++;
      const val = parseExpression();
      skipWhitespace();
      if (expr[pos] !== ')') {
        throw new Error('Unmatched parenthesis');
      }
      pos++;
      return val;
    }

    // Check exact `IN` variable token
    if (expr.slice(pos, pos + 2) === 'IN') {
      const nextCh = expr[pos + 2];
      if (!nextCh || !/[A-Z0-9_]/.test(nextCh)) {
        pos += 2;
        const val = vars && Number.isFinite(vars.IN) ? vars.IN : 0;
        return val;
      }
    }

    const start = pos;
    let hasDot = false;
    while (pos < expr.length) {
      const c = expr[pos];
      if (c >= '0' && c <= '9') {
        pos++;
      } else if (c === '.' && !hasDot) {
        hasDot = true;
        pos++;
      } else {
        break;
      }
    }

    if (start === pos) {
      throw new Error('Unexpected token');
    }

    const num = Number(expr.slice(start, pos));
    if (!Number.isFinite(num)) {
      throw new Error('Numeric overflow');
    }
    return num;
  };

  try {
    const result = parseExpression();
    skipWhitespace();
    if (pos < expr.length) {
      return { ok: false, error: 'Trailing characters' };
    }
    if (!Number.isFinite(result)) {
      return { ok: false, error: 'Result out of range' };
    }
    return { ok: true, value: Math.round(result * 10000) / 10000 };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid expression',
    };
  }
}

/** Strips non-math characters while preserving the wired `IN` token. */
export function sanitizeCalculatorExpression(raw: string): string {
  return raw.replace(/IN|[^0-9+\-*/().%\s]/g, (m) => (m === 'IN' ? 'IN' : ''));
}

export function applyCalculatorInput(
  currentExpr: string,
  key: string,
  inValue: number,
  fallbackResult: number
): { calcExpression: string; calcResult: number; commit: boolean; error?: string } {
  const curr = currentExpr || '0';

  if (key === 'C') {
    return { calcExpression: '0', calcResult: 0, commit: false };
  }

  if (key === 'BACK') {
    const nextExpr = curr.length > 1 ? curr.slice(0, -1) : '0';
    const res = safeEvaluateExpression(nextExpr, { IN: inValue });
    return {
      calcExpression: nextExpr,
      calcResult: res.ok ? res.value : fallbackResult,
      commit: false,
    };
  }

  if (key === '=') {
    const res = safeEvaluateExpression(curr, { IN: inValue });
    if (!res.ok) {
      return {
        calcExpression: curr,
        calcResult: fallbackResult,
        commit: false,
        error: res.error,
      };
    }
    return {
      calcExpression: curr.includes('IN') ? curr : String(res.value),
      calcResult: res.value,
      commit: true,
    };
  }

  const nextExpr =
    curr === '0' && (key === 'IN' || /[0-9(]/.test(key)) ? key : `${curr}${key}`;
  const res = safeEvaluateExpression(nextExpr, { IN: inValue });
  return {
    calcExpression: nextExpr,
    calcResult: res.ok ? res.value : fallbackResult,
    commit: false,
  };
}
