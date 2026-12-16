import type { RaWorkbookCell, RaWorkbookSheet } from '../types';

export function colIndexToLetter(col: number): string {
  let n = col;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out || 'A';
}

export function colLetterToIndex(letters: string): number {
  let col = 0;
  const clean = letters.trim().toUpperCase();
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    if (code < 65 || code > 90) return 0;
    col = col * 26 + (code - 64);
  }
  return col;
}

export function parseA1Ref(ref: string): { col: number; row: number } | null {
  const m = /^\$?([A-Z]+)\$?(\d+)$/i.exec(ref.trim());
  if (!m) return null;
  const col = colLetterToIndex(m[1]);
  const row = Number(m[2]);
  if (!col || !Number.isInteger(row) || row < 1) return null;
  return { col, row };
}

export interface ParsedEditableRange {
  sheetName: string | null; // null = any sheet
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

export function parseEditableRanges(spec: string, sheetNames: string[]): ParsedEditableRange[] {
  const cleaned = spec.replace(/\([^)]*\)/g, '').trim();
  if (!cleaned || /^all\b/i.test(cleaned) || /^auto\b/i.test(cleaned)) {
    return [];
  }
  const parts = cleaned
    .split(/[,;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const ranges: ParsedEditableRange[] = [];
  for (const part of parts) {
    let sheetPart: string | null = null;
    let addrPart = part;
    const bangIdx = part.lastIndexOf('!');
    if (bangIdx >= 0) {
      sheetPart = part.slice(0, bangIdx).trim().replace(/^'(.*)'$/, '$1').replace(/''/g, "'");
      addrPart = part.slice(bangIdx + 1).trim();
      const matched = sheetNames.find((s) => s.toLowerCase() === sheetPart!.toLowerCase());
      sheetPart = matched || sheetPart;
    }

    const [startRaw, endRaw] = addrPart.split(':').map((s) => s.trim());
    const start = parseA1Ref(startRaw);
    if (!start) continue;
    const end = endRaw ? parseA1Ref(endRaw) : start;
    if (!end) continue;

    ranges.push({
      sheetName: sheetPart,
      startRow: Math.min(start.row, end.row),
      startCol: Math.min(start.col, end.col),
      endRow: Math.max(start.row, end.row),
      endCol: Math.max(start.col, end.col),
    });
  }
  return ranges;
}

export function isCellInEditableRanges(
  ranges: ParsedEditableRange[],
  sheetName: string,
  row: number,
  col: number
): boolean {
  if (ranges.length === 0) return true;
  return ranges.some(
    (r) =>
      (r.sheetName === null || r.sheetName.toLowerCase() === sheetName.toLowerCase()) &&
      row >= r.startRow &&
      row <= r.endRow &&
      col >= r.startCol &&
      col <= r.endCol
  );
}

export const SAFE_EXCEL_FUNCTIONS: ReadonlySet<string> = new Set([
  'SUM',
  'SUMSQ',
  'AVERAGE',
  'AVG',
  'AVERAGEA',
  'MIN',
  'MAX',
  'COUNT',
  'COUNTA',
  'COUNTBLANK',
  'PRODUCT',
  'ABS',
  'SIGN',
  'INT',
  'TRUNC',
  'SQRT',
  'POWER',
  'MOD',
  'ROUND',
  'ROUNDUP',
  'ROUNDDOWN',
  'MROUND',
  'CEILING',
  'CEILING.MATH',
  'FLOOR',
  'FLOOR.MATH',
  'PI',
  'EXP',
  'LN',
  'LOG',
  'LOG10',
  'IF',
  'IFS',
  'SWITCH',
  'CHOOSE',
  'IFERROR',
  'IFNA',
  'AND',
  'OR',
  'NOT',
  'XOR',
  'TRUE',
  'FALSE',
  'ISBLANK',
  'ISNUMBER',
  'ISTEXT',
  'ISLOGICAL',
  'ISERROR',
  'ISERR',
  'ISNA',
  'N',
  'T',
  'SUBTOTAL',
  'SUMIF',
  'SUMIFS',
  'COUNTIF',
  'COUNTIFS',
  'AVERAGEIF',
  'AVERAGEIFS',
  'MAXIFS',
  'MINIFS',
  'SUMPRODUCT',
  'VLOOKUP',
  'HLOOKUP',
  'XLOOKUP',
  'INDEX',
  'MATCH',
  'ROW',
  'COLUMN',
  'ROWS',
  'COLUMNS',
  'CONCAT',
  'CONCATENATE',
  'TEXTJOIN',
  'LEN',
  'TRIM',
  'UPPER',
  'LOWER',
  'PROPER',
  'LEFT',
  'RIGHT',
  'MID',
  'FIND',
  'SEARCH',
  'REPLACE',
  'SUBSTITUTE',
  'REPT',
  'VALUE',
  'TEXT',
  'EXACT',
  'TODAY',
  'NOW',
  'DATE',
  'YEAR',
  'MONTH',
  'DAY',
  'DAYS',
  'EDATE',
  'EOMONTH',
]);

export type EvalVal = string | number | boolean | null;

const EXCEL_ERRORS = new Set([
  '#DIV/0!',
  '#VALUE!',
  '#N/A',
  '#REF!',
  '#NAME?',
  '#NUM!',
  '#NULL!',
  '#ERROR!',
]);

function isExcelError(v: EvalVal): boolean {
  return typeof v === 'string' && EXCEL_ERRORS.has(v);
}

function isNumLike(v: EvalVal): boolean {
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'string') {
    const cleaned = v.replace(/,/g, '').trim();
    return cleaned !== '' && !isExcelError(cleaned) && Number.isFinite(Number(cleaned));
  }
  return false;
}

function toNum(v: EvalVal): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v === null || v === '') return 0;
  const cleaned = String(v).replace(/,/g, '').trim();
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function isTruthy(v: EvalVal): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (v === null) return false;
  const s = String(v).trim().toLowerCase();
  return s !== '' && s !== 'false' && s !== '0';
}

function parseDateSerial(v: EvalVal): Date | null {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 2958466) {
    // Excel epoch: 1899-12-30 UTC
    const ms = Math.round((v - 25569) * 86400 * 1000);
    return new Date(ms);
  }
  if (typeof v === 'string') {
    const s = v.trim();
    if (!s) return null;
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (iso) {
      return new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    }
    const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
    if (dmy) {
      return new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])));
    }
    const parsed = Date.parse(s);
    if (Number.isFinite(parsed)) return new Date(parsed);
  }
  return null;
}

function dateToExcelSerial(d: Date): number {
  return Math.floor(d.getTime() / 86400000) + 25569;
}

interface Token {
  type: 'num' | 'str' | 'bool' | 'err' | 'ref' | 'func' | 'op' | 'lparen' | 'rparen' | 'comma' | 'colon';
  val: string;
}

export function tokenizeFormula(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = expr.length;

  while (i < n) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    // Quoted string
    if (ch === '"') {
      let s = '';
      i += 1;
      while (i < n) {
        if (expr[i] === '"' && expr[i + 1] === '"') {
          s += '"';
          i += 2;
        } else if (expr[i] === '"') {
          i += 1;
          break;
        } else {
          s += expr[i];
          i += 1;
        }
      }
      tokens.push({ type: 'str', val: s });
      continue;
    }

    // Excel error literal like #DIV/0!, #N/A, #REF!, #VALUE!
    if (ch === '#') {
      let errStr = '#';
      i += 1;
      while (i < n && /[A-Z0-9/!?]/i.test(expr[i])) {
        errStr += expr[i];
        i += 1;
      }
      tokens.push({ type: 'err', val: errStr.toUpperCase() });
      continue;
    }

    // Quoted sheet name prefix `'Sheet Name'!A1` or `'Sheet Name'!C`
    if (ch === "'") {
      let raw = "'";
      i += 1;
      while (i < n) {
        if (expr[i] === "'" && expr[i + 1] === "'") {
          raw += "''";
          i += 2;
        } else if (expr[i] === "'") {
          raw += "'";
          i += 1;
          break;
        } else {
          raw += expr[i];
          i += 1;
        }
      }
      if (expr[i] === '!') {
        raw += '!';
        i += 1;
        while (i < n && /[$A-Za-z0-9]/.test(expr[i])) {
          raw += expr[i];
          i += 1;
        }
      }
      tokens.push({ type: 'ref', val: raw });
      continue;
    }

    // Lookahead for unquoted sheet name with digits/hyphens/dots e.g. `Site-1!A1` or `2026!B2`
    if (/[A-Za-z0-9_.$]/.test(ch)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_.-]/.test(expr[j])) {
        j += 1;
      }
      if (j < n && expr[j] === '!' && j > i) {
        let full = expr.slice(i, j + 1);
        i = j + 1;
        while (i < n && /[$A-Za-z0-9]/.test(expr[i])) {
          full += expr[i];
          i += 1;
        }
        tokens.push({ type: 'ref', val: full });
        continue;
      }
    }

    // Numbers
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < n && /[0-9]/.test(expr[i + 1]))) {
      let numStr = '';
      while (i < n && /[0-9.]/.test(expr[i])) {
        numStr += expr[i];
        i += 1;
      }
      if (i < n && (expr[i] === 'e' || expr[i] === 'E')) {
        numStr += expr[i];
        i += 1;
        if (i < n && (expr[i] === '+' || expr[i] === '-')) {
          numStr += expr[i];
          i += 1;
        }
        while (i < n && /[0-9]/.test(expr[i])) {
          numStr += expr[i];
          i += 1;
        }
      }
      tokens.push({ type: 'num', val: numStr });
      continue;
    }

    // Multi-char comparison operators
    const two = expr.slice(i, i + 2);
    if (two === '<>' || two === '!=' || two === '<=' || two === '>=') {
      tokens.push({ type: 'op', val: two });
      i += 2;
      continue;
    }

    if ('+-*/^&=<>%'.includes(ch)) {
      tokens.push({ type: 'op', val: ch });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen', val: '(' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', val: ')' });
      i += 1;
      continue;
    }
    if (ch === ',' || ch === ';') {
      tokens.push({ type: 'comma', val: ',' });
      i += 1;
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'colon', val: ':' });
      i += 1;
      continue;
    }

    // Identifiers, sheet!cell refs, functions, booleans
    if (/[$A-Za-z_]/.test(ch)) {
      let ident = '';
      while (i < n && /[$A-Za-z0-9_.]/.test(expr[i])) {
        ident += expr[i];
        i += 1;
      }
      if (expr[i] === '!') {
        ident += '!';
        i += 1;
        while (i < n && /[$A-Za-z0-9]/.test(expr[i])) {
          ident += expr[i];
          i += 1;
        }
        tokens.push({ type: 'ref', val: ident });
        continue;
      }
      if (expr[i] === '(') {
        const cleanFn = ident.toUpperCase().replace(/^_XLFN\./, '');
        tokens.push({ type: 'func', val: cleanFn });
        continue;
      }
      const upper = ident.toUpperCase();
      if (upper === 'TRUE' || upper === 'FALSE') {
        tokens.push({ type: 'bool', val: upper });
      } else {
        tokens.push({ type: 'ref', val: ident });
      }
      continue;
    }

    // Skip unrecognized character safely
    i += 1;
  }

  return tokens;
}

export function validateSafeSpreadsheetFormula(rawInput: string): {
  ok: boolean;
  formula?: string;
  error?: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith('=')) {
    return { ok: false, error: 'Formula must start with =.' };
  }
  const clean = trimmed.slice(1).trim();
  if (!clean) {
    return { ok: false, error: 'Formula expression cannot be empty.' };
  }
  if (clean.length > 2000) {
    return { ok: false, error: 'Formula exceeds maximum length (2000 characters).' };
  }
  // Block external DDE pipes, remote workbook bracket links, or URL schemes outside quoted text
  const strippedStrings = clean.replace(/"(?:""|[^"])*"/g, '""');
  if (
    strippedStrings.includes('|') ||
    /\[[^\]]+\]/.test(strippedStrings) ||
    /(https?|ftp|file):\/\//i.test(clean)
  ) {
    return { ok: false, error: 'External workbook links, DDE pipes, and network formulas are blocked.' };
  }

  const tokens = tokenizeFormula(clean);
  if (tokens.length === 0) {
    return { ok: false, error: 'Invalid Excel formula syntax.' };
  }
  let parenBalance = 0;
  for (const tok of tokens) {
    if (tok.type === 'lparen') parenBalance += 1;
    if (tok.type === 'rparen') parenBalance -= 1;
    if (parenBalance < 0) {
      return { ok: false, error: 'Mismatched parentheses in formula.' };
    }
    if (tok.type === 'func' && !SAFE_EXCEL_FUNCTIONS.has(tok.val)) {
      return { ok: false, error: `Unsupported or restricted Excel function: ${tok.val}` };
    }
  }
  if (parenBalance !== 0) {
    return { ok: false, error: 'Unclosed parenthesis in formula.' };
  }

  return { ok: true, formula: clean };
}

interface RangeData {
  vals: EvalVal[];
  grid: EvalVal[][];
  rows: number;
  cols: number;
  startRow: number;
  startCol: number;
}

export function evaluateWorkbookFormulas(
  sheets: RaWorkbookSheet[]
): Record<string, Record<string, EvalVal>> {
  const sheetMap = new Map<string, RaWorkbookSheet>();
  for (const sh of sheets) {
    sheetMap.set(sh.name.toLowerCase(), sh);
  }

  const computed: Record<string, Record<string, EvalVal>> = {};
  for (const sh of sheets) {
    computed[sh.name] = {};
  }

  const visiting = new Set<string>();
  const resolvedCache = new Map<string, EvalVal>();

  const getCellVal = (sheetName: string, cellRef: string): EvalVal => {
    const sh = sheetMap.get(sheetName.toLowerCase());
    if (!sh) return '#REF!';
    const parsed = parseA1Ref(cellRef);
    const normRef = parsed ? `${colIndexToLetter(parsed.col)}${parsed.row}` : cellRef.toUpperCase();
    const cacheKey = `${sh.name}::${normRef}`;
    if (resolvedCache.has(cacheKey)) {
      return resolvedCache.get(cacheKey)!;
    }
    const cell: RaWorkbookCell | undefined = sh.cells[normRef];
    if (!cell) return null;

    if (!cell.formula) {
      return cell.value ?? null;
    }

    if (visiting.has(cacheKey)) {
      return cell.cachedResult ?? 0;
    }
    visiting.add(cacheKey);
    try {
      const val = evalFormulaExpr(cell.formula, sh.name);
      const finalVal = val === undefined ? (cell.cachedResult ?? null) : val;
      resolvedCache.set(cacheKey, finalVal);
      return finalVal;
    } catch {
      const fallback = cell.cachedResult ?? '#ERROR!';
      resolvedCache.set(cacheKey, fallback);
      return fallback;
    } finally {
      visiting.delete(cacheKey);
    }
  };

  const resolveQualifiedPart = (
    raw: string,
    defaultSheet: string
  ): { sheetName: string; addr: string } => {
    let sheetName = defaultSheet;
    let addr = raw.trim();
    const bangIdx = addr.lastIndexOf('!');
    if (bangIdx >= 0) {
      const rawSheet = addr.slice(0, bangIdx).trim().replace(/^'(.*)'$/, '$1').replace(/''/g, "'");
      const matched = sheetMap.get(rawSheet.toLowerCase());
      sheetName = matched ? matched.name : rawSheet;
      addr = addr.slice(bangIdx + 1).trim();
    }
    return { sheetName, addr };
  };

  const resolveQualifiedRef = (
    raw: string,
    defaultSheet: string
  ): { sheetName: string; col: number; row: number } | null => {
    const { sheetName, addr } = resolveQualifiedPart(raw, defaultSheet);
    const parsed = parseA1Ref(addr);
    if (!parsed) return null;
    return { sheetName, col: parsed.col, row: parsed.row };
  };

  const expandRangeData = (
    startRaw: string,
    endRaw: string,
    defaultSheet: string
  ): RangeData => {
    const startPart = resolveQualifiedPart(startRaw, defaultSheet);
    const endPart = resolveQualifiedPart(endRaw, startPart.sheetName);
    const targetSheet = sheetMap.get(startPart.sheetName.toLowerCase());
    const maxSheetRow = Math.max(1, targetSheet?.rowCount || 1);
    const maxSheetCol = Math.max(1, targetSheet?.colCount || 1);

    let r1 = 0;
    let r2 = 0;
    let c1 = 0;
    let c2 = 0;

    const sCell = parseA1Ref(startPart.addr);
    const eCell = parseA1Ref(endPart.addr);
    if (sCell && eCell) {
      r1 = Math.min(sCell.row, eCell.row);
      r2 = Math.max(sCell.row, eCell.row);
      c1 = Math.min(sCell.col, eCell.col);
      c2 = Math.max(sCell.col, eCell.col);
    } else if (/^\$?[A-Z]+$/i.test(startPart.addr) && /^\$?[A-Z]+$/i.test(endPart.addr)) {
      // Whole-column range e.g. C:E
      const colA = colLetterToIndex(startPart.addr.replace(/\$/g, ''));
      const colB = colLetterToIndex(endPart.addr.replace(/\$/g, ''));
      if (!colA || !colB) return { vals: [], grid: [], rows: 0, cols: 0, startRow: 1, startCol: 1 };
      c1 = Math.min(colA, colB);
      c2 = Math.max(colA, colB);
      r1 = 1;
      r2 = maxSheetRow;
    } else if (/^\$?\d+$/.test(startPart.addr) && /^\$?\d+$/.test(endPart.addr)) {
      // Whole-row range e.g. 5:10
      const rowA = Number(startPart.addr.replace(/\$/g, ''));
      const rowB = Number(endPart.addr.replace(/\$/g, ''));
      if (!rowA || !rowB) return { vals: [], grid: [], rows: 0, cols: 0, startRow: 1, startCol: 1 };
      r1 = Math.min(rowA, rowB);
      r2 = Math.max(rowA, rowB);
      c1 = 1;
      c2 = maxSheetCol;
    } else {
      return { vals: [], grid: [], rows: 0, cols: 0, startRow: 1, startCol: 1 };
    }

    const rowSpan = r2 - r1 + 1;
    const colSpan = c2 - c1 + 1;
    if (rowSpan * colSpan > 25000) {
      return { vals: [], grid: [], rows: 0, cols: 0, startRow: r1, startCol: c1 };
    }

    const vals: EvalVal[] = [];
    const grid: EvalVal[][] = [];
    for (let r = r1; r <= r2; r += 1) {
      const rowArr: EvalVal[] = [];
      for (let c = c1; c <= c2; c += 1) {
        const v = getCellVal(startPart.sheetName, `${colIndexToLetter(c)}${r}`);
        vals.push(v);
        rowArr.push(v);
      }
      grid.push(rowArr);
    }
    return { vals, grid, rows: rowSpan, cols: colSpan, startRow: r1, startCol: c1 };
  };

  const wildcardMatch = (text: string, pattern: string): boolean => {
    let rx = '^';
    for (let i = 0; i < pattern.length; i += 1) {
      const ch = pattern[i];
      if (ch === '~' && i + 1 < pattern.length) {
        rx += pattern[i + 1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        i += 1;
      } else if (ch === '*') {
        rx += '.*';
      } else if (ch === '?') {
        rx += '.';
      } else {
        rx += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }
    }
    rx += '$';
    return new RegExp(rx, 'i').test(text);
  };

  const matchesCriteria = (val: EvalVal, criteria: EvalVal): boolean => {
    if (criteria === null) return val === null || val === '';
    if (typeof criteria === 'boolean') return val === criteria;
    const cStr = String(criteria).trim();
    const opMatch = /^(<=|>=|<>|!=|<|>|=)(.*)$/.exec(cStr);
    if (opMatch) {
      const op = opMatch[1];
      const rhsRaw = opMatch[2].trim();
      const rhsNum = Number(rhsRaw);
      const valNum = typeof val === 'number' ? val : Number(val);
      const numericBoth =
        rhsRaw !== '' && Number.isFinite(rhsNum) && val !== null && val !== '' && Number.isFinite(valNum);
      if (op === '=') {
        if (rhsRaw === '') return val === null || val === '';
        return numericBoth ? valNum === rhsNum : wildcardMatch(String(val ?? ''), rhsRaw);
      }
      if (op === '<>' || op === '!=') {
        if (rhsRaw === '') return val !== null && val !== '';
        return numericBoth ? valNum !== rhsNum : !wildcardMatch(String(val ?? ''), rhsRaw);
      }
      if (!numericBoth) return false;
      if (op === '<') return valNum < rhsNum;
      if (op === '<=') return valNum <= rhsNum;
      if (op === '>') return valNum > rhsNum;
      if (op === '>=') return valNum >= rhsNum;
    }
    if (typeof criteria === 'number' || (cStr !== '' && Number.isFinite(Number(cStr)))) {
      return val !== null && val !== '' && Number(val) === Number(cStr);
    }
    return wildcardMatch(String(val ?? '').trim(), cStr);
  };

  const equalsExcel = (a: EvalVal, b: EvalVal): boolean => {
    if (a === b) return true;
    if ((a === null || a === '') && (b === null || b === '')) return true;
    if (isNumLike(a) && isNumLike(b)) return toNum(a) === toNum(b);
    return String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
  };

  const evalFormulaExpr = (formula: string, currentSheet: string): EvalVal | undefined => {
    const clean = formula.trim().replace(/^=/, '');
    if (!clean) return null;
    const tokens = tokenizeFormula(clean);
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    type ArgItem =
      | { kind: 'scalar'; val: EvalVal; rawRef?: string }
      | { kind: 'range'; data: RangeData };

    const flattenArgs = (args: ArgItem[]): EvalVal[] => {
      const out: EvalVal[] = [];
      for (const a of args) {
        if (a.kind === 'range') out.push(...a.data.vals);
        else out.push(a.val);
      }
      return out;
    };

    const firstScalar = (arg?: ArgItem): EvalVal => {
      if (!arg) return null;
      return arg.kind === 'scalar' ? arg.val : arg.data.vals[0] ?? null;
    };

    const asRangeVals = (arg?: ArgItem): EvalVal[] => {
      if (!arg) return [];
      return arg.kind === 'range' ? arg.data.vals : [arg.val];
    };

    const parseArg = (): ArgItem => {
      // Standard range or whole-column range `A1:B10` or `C:E` or `'Sheet 1'!A1:A10`
      if (
        tokens[pos]?.type === 'ref' &&
        tokens[pos + 1]?.type === 'colon' &&
        tokens[pos + 2]?.type === 'ref' &&
        (!tokens[pos + 3] || tokens[pos + 3].type === 'comma' || tokens[pos + 3].type === 'rparen')
      ) {
        const startTok = consume();
        consume(); // colon
        const endTok = consume();
        return { kind: 'range', data: expandRangeData(startTok.val, endTok.val, currentSheet) };
      }
      // Whole-row range `5:10`
      if (
        tokens[pos]?.type === 'num' &&
        tokens[pos + 1]?.type === 'colon' &&
        tokens[pos + 2]?.type === 'num' &&
        (!tokens[pos + 3] || tokens[pos + 3].type === 'comma' || tokens[pos + 3].type === 'rparen')
      ) {
        const startTok = consume();
        consume();
        const endTok = consume();
        return { kind: 'range', data: expandRangeData(startTok.val, endTok.val, currentSheet) };
      }
      const singleRef =
        tokens[pos]?.type === 'ref' &&
        (!tokens[pos + 1] || tokens[pos + 1].type === 'comma' || tokens[pos + 1].type === 'rparen')
          ? tokens[pos].val
          : undefined;
      return { kind: 'scalar', val: parseComparison(), ...(singleRef ? { rawRef: singleRef } : {}) };
    };

    const parseComparison = (): EvalVal => {
      let left = parseConcat();
      while (peek()?.type === 'op' && ['=', '<>', '!=', '<', '<=', '>', '>='].includes(peek()!.val)) {
        const op = consume().val;
        const right = parseConcat();
        if (isExcelError(left)) return left;
        if (isExcelError(right)) return right;
        const lNum = typeof left === 'number' ? left : Number(left);
        const rNum = typeof right === 'number' ? right : Number(right);
        const bothNum =
          left !== null && left !== '' && right !== null && right !== '' && Number.isFinite(lNum) && Number.isFinite(rNum);
        switch (op) {
          case '=':
            left = bothNum ? lNum === rNum : String(left ?? '').toLowerCase() === String(right ?? '').toLowerCase();
            break;
          case '<>':
          case '!=':
            left = bothNum ? lNum !== rNum : String(left ?? '').toLowerCase() !== String(right ?? '').toLowerCase();
            break;
          case '<':
            left = bothNum ? lNum < rNum : String(left ?? '') < String(right ?? '');
            break;
          case '<=':
            left = bothNum ? lNum <= rNum : String(left ?? '') <= String(right ?? '');
            break;
          case '>':
            left = bothNum ? lNum > rNum : String(left ?? '') > String(right ?? '');
            break;
          case '>=':
            left = bothNum ? lNum >= rNum : String(left ?? '') >= String(right ?? '');
            break;
        }
      }
      return left;
    };

    const parseConcat = (): EvalVal => {
      let left = parseAddSub();
      while (peek()?.type === 'op' && peek()!.val === '&') {
        consume();
        const right = parseAddSub();
        if (isExcelError(left)) return left;
        if (isExcelError(right)) return right;
        left = `${left ?? ''}${right ?? ''}`;
      }
      return left;
    };

    const parseAddSub = (): EvalVal => {
      let left = parseMulDiv();
      while (peek()?.type === 'op' && (peek()!.val === '+' || peek()!.val === '-')) {
        const op = consume().val;
        const right = parseMulDiv();
        if (isExcelError(left)) return left;
        if (isExcelError(right)) return right;
        left = op === '+' ? toNum(left) + toNum(right) : toNum(left) - toNum(right);
      }
      return left;
    };

    const parseMulDiv = (): EvalVal => {
      let left = parsePower();
      while (peek()?.type === 'op' && (peek()!.val === '*' || peek()!.val === '/')) {
        const op = consume().val;
        const right = parsePower();
        if (isExcelError(left)) return left;
        if (isExcelError(right)) return right;
        if (op === '*') {
          left = toNum(left) * toNum(right);
        } else {
          const denom = toNum(right);
          left = denom === 0 ? '#DIV/0!' : toNum(left) / denom;
        }
      }
      return left;
    };

    const parsePower = (): EvalVal => {
      let left = parseUnary();
      while (peek()?.type === 'op' && peek()!.val === '^') {
        consume();
        const right = parseUnary();
        if (isExcelError(left)) return left;
        if (isExcelError(right)) return right;
        left = Math.pow(toNum(left), toNum(right));
      }
      return left;
    };

    const parseUnary = (): EvalVal => {
      if (peek()?.type === 'op' && (peek()!.val === '+' || peek()!.val === '-')) {
        const op = consume().val;
        const val = parseUnary();
        if (isExcelError(val)) return val;
        return op === '-' ? -toNum(val) : toNum(val);
      }
      return parsePostfix();
    };

    const parsePostfix = (): EvalVal => {
      let val = parsePrimary();
      while (peek()?.type === 'op' && peek()!.val === '%') {
        consume();
        if (isExcelError(val)) return val;
        val = toNum(val) / 100;
      }
      return val;
    };

    const callFunction = (name: string, args: ArgItem[]): EvalVal => {
      const flat = flattenArgs(args);
      const nums = flat.filter((v) => isNumLike(v)).map((v) => toNum(v));
      switch (name) {
        case 'SUM':
          return nums.reduce((a, b) => a + b, 0);
        case 'SUMSQ':
          return nums.reduce((a, b) => a + b * b, 0);
        case 'AVERAGE':
        case 'AVG':
          return nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : '#DIV/0!';
        case 'AVERAGEA': {
          const aVals = flat
            .filter((v) => v !== null && v !== '')
            .map((v) => (typeof v === 'boolean' ? (v ? 1 : 0) : isNumLike(v) ? toNum(v) : 0));
          return aVals.length > 0 ? aVals.reduce((a, b) => a + b, 0) / aVals.length : '#DIV/0!';
        }
        case 'MIN':
          return nums.length > 0 ? Math.min(...nums) : 0;
        case 'MAX':
          return nums.length > 0 ? Math.max(...nums) : 0;
        case 'COUNT':
          return nums.length;
        case 'COUNTA':
          return flat.filter((v) => v !== null && String(v).trim() !== '').length;
        case 'COUNTBLANK':
          return flat.filter((v) => v === null || String(v) === '').length;
        case 'PRODUCT':
          return nums.length > 0 ? nums.reduce((a, b) => a * b, 1) : 0;
        case 'ABS':
          return Math.abs(toNum(firstScalar(args[0])));
        case 'SIGN': {
          const n = toNum(firstScalar(args[0]));
          return n > 0 ? 1 : n < 0 ? -1 : 0;
        }
        case 'INT':
          return Math.floor(toNum(firstScalar(args[0])));
        case 'TRUNC': {
          const n = toNum(firstScalar(args[0]));
          const d = Math.trunc(toNum(firstScalar(args[1])));
          const f = Math.pow(10, d);
          return Math.trunc(n * f) / f;
        }
        case 'SQRT': {
          const n = toNum(firstScalar(args[0]));
          return n < 0 ? '#NUM!' : Math.sqrt(n);
        }
        case 'POWER':
          return Math.pow(toNum(firstScalar(args[0])), toNum(firstScalar(args[1]) ?? 1));
        case 'MOD': {
          const a = toNum(firstScalar(args[0]));
          const b = toNum(firstScalar(args[1]));
          return b === 0 ? '#DIV/0!' : a - b * Math.floor(a / b);
        }
        case 'PI':
          return Math.PI;
        case 'EXP':
          return Math.exp(toNum(firstScalar(args[0])));
        case 'LN': {
          const n = toNum(firstScalar(args[0]));
          return n <= 0 ? '#NUM!' : Math.log(n);
        }
        case 'LOG': {
          const n = toNum(firstScalar(args[0]));
          const base = args[1] ? toNum(firstScalar(args[1])) : 10;
          return n <= 0 || base <= 0 || base === 1 ? '#NUM!' : Math.log(n) / Math.log(base);
        }
        case 'LOG10': {
          const n = toNum(firstScalar(args[0]));
          return n <= 0 ? '#NUM!' : Math.log10(n);
        }
        case 'ROUND': {
          const val = toNum(firstScalar(args[0]));
          const digits = Math.trunc(toNum(firstScalar(args[1])));
          const f = Math.pow(10, digits);
          return Math.round((val + Math.sign(val) * 1e-12) * f) / f;
        }
        case 'ROUNDUP': {
          const val = toNum(firstScalar(args[0]));
          const digits = Math.trunc(toNum(firstScalar(args[1])));
          const f = Math.pow(10, digits);
          return (val >= 0 ? Math.ceil(val * f) : Math.floor(val * f)) / f;
        }
        case 'ROUNDDOWN': {
          const val = toNum(firstScalar(args[0]));
          const digits = Math.trunc(toNum(firstScalar(args[1])));
          const f = Math.pow(10, digits);
          return Math.trunc(val * f) / f;
        }
        case 'MROUND': {
          const n = toNum(firstScalar(args[0]));
          const mult = toNum(firstScalar(args[1]));
          if (mult === 0) return 0;
          if ((n > 0 && mult < 0) || (n < 0 && mult > 0)) return '#NUM!';
          return Math.round(n / mult) * mult;
        }
        case 'CEILING':
        case 'CEILING.MATH': {
          const n = toNum(firstScalar(args[0]));
          const sig = args[1] ? toNum(firstScalar(args[1])) : 1;
          if (sig === 0) return 0;
          return Math.ceil(n / sig) * sig;
        }
        case 'FLOOR':
        case 'FLOOR.MATH': {
          const n = toNum(firstScalar(args[0]));
          const sig = args[1] ? toNum(firstScalar(args[1])) : 1;
          if (sig === 0) return '#DIV/0!';
          return Math.floor(n / sig) * sig;
        }
        case 'IF': {
          const condVal = firstScalar(args[0]);
          if (isExcelError(condVal)) return condVal;
          if (isTruthy(condVal)) return args[1] ? firstScalar(args[1]) : true;
          return args[2] ? firstScalar(args[2]) : false;
        }
        case 'IFS': {
          for (let k = 0; k + 1 < args.length; k += 2) {
            if (isTruthy(firstScalar(args[k]))) {
              return firstScalar(args[k + 1]);
            }
          }
          return '#N/A';
        }
        case 'SWITCH': {
          const exprVal = firstScalar(args[0]);
          for (let k = 1; k + 1 < args.length; k += 2) {
            if (equalsExcel(exprVal, firstScalar(args[k]))) {
              return firstScalar(args[k + 1]);
            }
          }
          return args.length % 2 === 0 ? firstScalar(args[args.length - 1]) : '#N/A';
        }
        case 'CHOOSE': {
          const idx = Math.trunc(toNum(firstScalar(args[0])));
          if (idx < 1 || idx >= args.length) return '#VALUE!';
          return firstScalar(args[idx]);
        }
        case 'IFERROR': {
          const first = firstScalar(args[0]);
          if (isExcelError(first) || (typeof first === 'number' && !Number.isFinite(first))) {
            return args[1] ? firstScalar(args[1]) : null;
          }
          return first;
        }
        case 'IFNA': {
          const first = firstScalar(args[0]);
          if (first === '#N/A') {
            return args[1] ? firstScalar(args[1]) : null;
          }
          return first;
        }
        case 'AND':
          return flat.every((v) => isTruthy(v));
        case 'OR':
          return flat.some((v) => isTruthy(v));
        case 'XOR':
          return flat.filter((v) => isTruthy(v)).length % 2 === 1;
        case 'NOT':
          return !isTruthy(firstScalar(args[0]));
        case 'TRUE':
          return true;
        case 'FALSE':
          return false;
        case 'ISBLANK': {
          const v = firstScalar(args[0]);
          return v === null || v === '';
        }
        case 'ISNUMBER': {
          const v = firstScalar(args[0]);
          return typeof v === 'number' && Number.isFinite(v);
        }
        case 'ISTEXT': {
          const v = firstScalar(args[0]);
          return typeof v === 'string' && !isExcelError(v);
        }
        case 'ISLOGICAL':
          return typeof firstScalar(args[0]) === 'boolean';
        case 'ISERROR':
          return isExcelError(firstScalar(args[0]));
        case 'ISERR': {
          const v = firstScalar(args[0]);
          return isExcelError(v) && v !== '#N/A';
        }
        case 'ISNA':
          return firstScalar(args[0]) === '#N/A';
        case 'N': {
          const v = firstScalar(args[0]);
          return typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 1 : 0) : 0;
        }
        case 'T': {
          const v = firstScalar(args[0]);
          return typeof v === 'string' && !isExcelError(v) ? v : '';
        }
        case 'SUBTOTAL': {
          const code = Math.trunc(toNum(firstScalar(args[0]))) % 100;
          const rest = flattenArgs(args.slice(1));
          const rNums = rest.filter((v) => isNumLike(v)).map((v) => toNum(v));
          if (code === 1) return rNums.length ? rNums.reduce((a, b) => a + b, 0) / rNums.length : '#DIV/0!';
          if (code === 2) return rNums.length;
          if (code === 3) return rest.filter((v) => v !== null && String(v).trim() !== '').length;
          if (code === 4) return rNums.length ? Math.max(...rNums) : 0;
          if (code === 5) return rNums.length ? Math.min(...rNums) : 0;
          if (code === 6) return rNums.length ? rNums.reduce((a, b) => a * b, 1) : 0;
          return rNums.reduce((a, b) => a + b, 0);
        }
        case 'SUMIF': {
          const rangeVals = asRangeVals(args[0]);
          const criteria = firstScalar(args[1]);
          const sumVals = args[2] ? asRangeVals(args[2]) : rangeVals;
          let total = 0;
          for (let idx = 0; idx < rangeVals.length; idx += 1) {
            if (matchesCriteria(rangeVals[idx], criteria)) {
              total += toNum(sumVals[idx] ?? 0);
            }
          }
          return total;
        }
        case 'SUMIFS': {
          const sumVals = asRangeVals(args[0]);
          let total = 0;
          for (let idx = 0; idx < sumVals.length; idx += 1) {
            let matchAll = true;
            for (let p = 1; p + 1 < args.length; p += 2) {
              const critVals = asRangeVals(args[p]);
              const crit = firstScalar(args[p + 1]);
              if (!matchesCriteria(critVals[idx] ?? null, crit)) {
                matchAll = false;
                break;
              }
            }
            if (matchAll) total += toNum(sumVals[idx] ?? 0);
          }
          return total;
        }
        case 'COUNTIF': {
          const rangeVals = asRangeVals(args[0]);
          const criteria = firstScalar(args[1]);
          return rangeVals.filter((v) => matchesCriteria(v, criteria)).length;
        }
        case 'COUNTIFS': {
          if (args.length < 2) return 0;
          const firstRange = asRangeVals(args[0]);
          let count = 0;
          for (let idx = 0; idx < firstRange.length; idx += 1) {
            let matchAll = true;
            for (let p = 0; p + 1 < args.length; p += 2) {
              const critVals = asRangeVals(args[p]);
              const crit = firstScalar(args[p + 1]);
              if (!matchesCriteria(critVals[idx] ?? null, crit)) {
                matchAll = false;
                break;
              }
            }
            if (matchAll) count += 1;
          }
          return count;
        }
        case 'AVERAGEIF': {
          const rangeVals = asRangeVals(args[0]);
          const criteria = firstScalar(args[1]);
          const avgVals = args[2] ? asRangeVals(args[2]) : rangeVals;
          let sum = 0;
          let cnt = 0;
          for (let idx = 0; idx < rangeVals.length; idx += 1) {
            if (matchesCriteria(rangeVals[idx], criteria) && isNumLike(avgVals[idx] ?? null)) {
              sum += toNum(avgVals[idx]);
              cnt += 1;
            }
          }
          return cnt > 0 ? sum / cnt : '#DIV/0!';
        }
        case 'AVERAGEIFS': {
          const avgVals = asRangeVals(args[0]);
          let sum = 0;
          let cnt = 0;
          for (let idx = 0; idx < avgVals.length; idx += 1) {
            let matchAll = true;
            for (let p = 1; p + 1 < args.length; p += 2) {
              const critVals = asRangeVals(args[p]);
              const crit = firstScalar(args[p + 1]);
              if (!matchesCriteria(critVals[idx] ?? null, crit)) {
                matchAll = false;
                break;
              }
            }
            if (matchAll && isNumLike(avgVals[idx] ?? null)) {
              sum += toNum(avgVals[idx]);
              cnt += 1;
            }
          }
          return cnt > 0 ? sum / cnt : '#DIV/0!';
        }
        case 'MAXIFS':
        case 'MINIFS': {
          const targetVals = asRangeVals(args[0]);
          const matched: number[] = [];
          for (let idx = 0; idx < targetVals.length; idx += 1) {
            let matchAll = true;
            for (let p = 1; p + 1 < args.length; p += 2) {
              const critVals = asRangeVals(args[p]);
              const crit = firstScalar(args[p + 1]);
              if (!matchesCriteria(critVals[idx] ?? null, crit)) {
                matchAll = false;
                break;
              }
            }
            if (matchAll && isNumLike(targetVals[idx] ?? null)) {
              matched.push(toNum(targetVals[idx]));
            }
          }
          if (matched.length === 0) return 0;
          return name === 'MAXIFS' ? Math.max(...matched) : Math.min(...matched);
        }
        case 'SUMPRODUCT': {
          if (args.length === 0) return 0;
          const arrays = args.map((a) => asRangeVals(a));
          const len = arrays[0].length;
          let sum = 0;
          for (let idx = 0; idx < len; idx += 1) {
            let prod = 1;
            for (const arr of arrays) {
              const v = arr[idx] ?? 0;
              prod *= isNumLike(v) ? toNum(v) : 0;
            }
            sum += prod;
          }
          return sum;
        }
        case 'VLOOKUP': {
          const key = firstScalar(args[0]);
          if (args[1]?.kind !== 'range') return '#VALUE!';
          const grid = args[1].data.grid;
          const colIdx = Math.trunc(toNum(firstScalar(args[2])));
          if (colIdx < 1 || colIdx > args[1].data.cols) return '#REF!';
          const approx = args[3] ? isTruthy(firstScalar(args[3])) : true;
          if (!approx) {
            for (const row of grid) {
              if (equalsExcel(row[0] ?? null, key)) {
                return row[colIdx - 1] ?? null;
              }
            }
            return '#N/A';
          }
          let bestRow: EvalVal[] | null = null;
          for (const row of grid) {
            const cellKey = row[0] ?? null;
            if (equalsExcel(cellKey, key)) return row[colIdx - 1] ?? null;
            if (isNumLike(key) && isNumLike(cellKey) && toNum(cellKey) <= toNum(key)) {
              bestRow = row;
            }
          }
          return bestRow ? (bestRow[colIdx - 1] ?? null) : '#N/A';
        }
        case 'HLOOKUP': {
          const key = firstScalar(args[0]);
          if (args[1]?.kind !== 'range') return '#VALUE!';
          const grid = args[1].data.grid;
          const rowIdx = Math.trunc(toNum(firstScalar(args[2])));
          if (rowIdx < 1 || rowIdx > args[1].data.rows) return '#REF!';
          const approx = args[3] ? isTruthy(firstScalar(args[3])) : true;
          const headerRow = grid[0] || [];
          if (!approx) {
            for (let c = 0; c < headerRow.length; c += 1) {
              if (equalsExcel(headerRow[c] ?? null, key)) {
                return grid[rowIdx - 1]?.[c] ?? null;
              }
            }
            return '#N/A';
          }
          let bestCol = -1;
          for (let c = 0; c < headerRow.length; c += 1) {
            const cellKey = headerRow[c] ?? null;
            if (equalsExcel(cellKey, key)) return grid[rowIdx - 1]?.[c] ?? null;
            if (isNumLike(key) && isNumLike(cellKey) && toNum(cellKey) <= toNum(key)) {
              bestCol = c;
            }
          }
          return bestCol >= 0 ? (grid[rowIdx - 1]?.[bestCol] ?? null) : '#N/A';
        }
        case 'XLOOKUP': {
          const key = firstScalar(args[0]);
          const lookupArr = asRangeVals(args[1]);
          const returnArr = asRangeVals(args[2]);
          const ifNotFound = args[3] ? firstScalar(args[3]) : '#N/A';
          for (let idx = 0; idx < lookupArr.length; idx += 1) {
            if (equalsExcel(lookupArr[idx] ?? null, key)) {
              return returnArr[idx] ?? null;
            }
          }
          return ifNotFound;
        }
        case 'INDEX': {
          if (args[0]?.kind !== 'range') return firstScalar(args[0]);
          const data = args[0].data;
          const rNum = Math.trunc(toNum(firstScalar(args[1])));
          const cNum = args[2] ? Math.trunc(toNum(firstScalar(args[2]))) : 1;
          if (data.rows === 1 && !args[2]) {
            if (rNum < 1 || rNum > data.cols) return '#REF!';
            return data.grid[0]?.[rNum - 1] ?? null;
          }
          if (rNum < 1 || rNum > data.rows || cNum < 1 || cNum > data.cols) return '#REF!';
          return data.grid[rNum - 1]?.[cNum - 1] ?? null;
        }
        case 'MATCH': {
          const key = firstScalar(args[0]);
          const arr = asRangeVals(args[1]);
          const matchType = args[2] ? Math.trunc(toNum(firstScalar(args[2]))) : 1;
          if (matchType === 0) {
            for (let idx = 0; idx < arr.length; idx += 1) {
              if (typeof key === 'string' && typeof arr[idx] === 'string') {
                if (wildcardMatch(arr[idx] as string, key)) return idx + 1;
              } else if (equalsExcel(arr[idx] ?? null, key)) {
                return idx + 1;
              }
            }
            return '#N/A';
          }
          let bestIdx = -1;
          for (let idx = 0; idx < arr.length; idx += 1) {
            if (equalsExcel(arr[idx] ?? null, key)) return idx + 1;
            if (isNumLike(key) && isNumLike(arr[idx] ?? null)) {
              if (matchType > 0 && toNum(arr[idx]) <= toNum(key)) bestIdx = idx;
              if (matchType < 0 && toNum(arr[idx]) >= toNum(key)) bestIdx = idx;
            }
          }
          return bestIdx >= 0 ? bestIdx + 1 : '#N/A';
        }
        case 'ROW': {
          if (!args[0]) return 1;
          if (args[0].kind === 'range') return args[0].data.startRow;
          if (args[0].rawRef) {
            const q = resolveQualifiedRef(args[0].rawRef, currentSheet);
            if (q) return q.row;
          }
          return 1;
        }
        case 'COLUMN': {
          if (!args[0]) return 1;
          if (args[0].kind === 'range') return args[0].data.startCol;
          if (args[0].rawRef) {
            const q = resolveQualifiedRef(args[0].rawRef, currentSheet);
            if (q) return q.col;
          }
          return 1;
        }
        case 'ROWS':
          return args[0]?.kind === 'range' ? args[0].data.rows : 1;
        case 'COLUMNS':
          return args[0]?.kind === 'range' ? args[0].data.cols : 1;
        case 'CONCAT':
        case 'CONCATENATE':
          return flat.map((v) => (v === null ? '' : String(v))).join('');
        case 'TEXTJOIN': {
          const delim = String(firstScalar(args[0]) ?? '');
          const ignoreEmpty = isTruthy(firstScalar(args[1]));
          const rest = flattenArgs(args.slice(2)).map((v) => (v === null ? '' : String(v)));
          return (ignoreEmpty ? rest.filter((s) => s !== '') : rest).join(delim);
        }
        case 'LEN':
          return String(firstScalar(args[0]) ?? '').length;
        case 'TRIM':
          return String(firstScalar(args[0]) ?? '').trim().replace(/\s+/g, ' ');
        case 'UPPER':
          return String(firstScalar(args[0]) ?? '').toUpperCase();
        case 'LOWER':
          return String(firstScalar(args[0]) ?? '').toLowerCase();
        case 'PROPER':
          return String(firstScalar(args[0]) ?? '').replace(
            /\w\S*/g,
            (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()
          );
        case 'LEFT': {
          const s = String(firstScalar(args[0]) ?? '');
          const len = args[1] ? Math.max(0, Math.trunc(toNum(firstScalar(args[1])))) : 1;
          return s.slice(0, len);
        }
        case 'RIGHT': {
          const s = String(firstScalar(args[0]) ?? '');
          const len = args[1] ? Math.max(0, Math.trunc(toNum(firstScalar(args[1])))) : 1;
          return len === 0 ? '' : s.slice(-len);
        }
        case 'MID': {
          const s = String(firstScalar(args[0]) ?? '');
          const start = Math.max(1, Math.trunc(toNum(firstScalar(args[1]))));
          const len = Math.max(0, Math.trunc(toNum(firstScalar(args[2]))));
          return s.slice(start - 1, start - 1 + len);
        }
        case 'FIND':
        case 'SEARCH': {
          const needle = String(firstScalar(args[0]) ?? '');
          const hay = String(firstScalar(args[1]) ?? '');
          const start = args[2] ? Math.max(1, Math.trunc(toNum(firstScalar(args[2])))) : 1;
          const idx =
            name === 'FIND'
              ? hay.indexOf(needle, start - 1)
              : hay.toLowerCase().indexOf(needle.toLowerCase(), start - 1);
          return idx >= 0 ? idx + 1 : '#VALUE!';
        }
        case 'REPLACE': {
          const s = String(firstScalar(args[0]) ?? '');
          const start = Math.max(1, Math.trunc(toNum(firstScalar(args[1]))));
          const count = Math.max(0, Math.trunc(toNum(firstScalar(args[2]))));
          const rep = String(firstScalar(args[3]) ?? '');
          return s.slice(0, start - 1) + rep + s.slice(start - 1 + count);
        }
        case 'SUBSTITUTE': {
          const s = String(firstScalar(args[0]) ?? '');
          const oldTxt = String(firstScalar(args[1]) ?? '');
          const newTxt = String(firstScalar(args[2]) ?? '');
          if (!oldTxt) return s;
          if (!args[3]) return s.split(oldTxt).join(newTxt);
          const inst = Math.trunc(toNum(firstScalar(args[3])));
          let cur = 0;
          return s.replace(new RegExp(oldTxt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), (m) => {
            cur += 1;
            return cur === inst ? newTxt : m;
          });
        }
        case 'REPT': {
          const s = String(firstScalar(args[0]) ?? '');
          const times = Math.max(0, Math.min(500, Math.trunc(toNum(firstScalar(args[1])))));
          return s.repeat(times);
        }
        case 'VALUE': {
          const v = firstScalar(args[0]);
          if (isNumLike(v)) return toNum(v);
          return '#VALUE!';
        }
        case 'TEXT': {
          const v = firstScalar(args[0]);
          const fmt = String(firstScalar(args[1]) ?? '');
          if (typeof v === 'number' || isNumLike(v)) {
            return formatExcelCellDisplay(toNum(v), fmt);
          }
          return String(v ?? '');
        }
        case 'EXACT':
          return String(firstScalar(args[0]) ?? '') === String(firstScalar(args[1]) ?? '');
        case 'TODAY': {
          const now = new Date();
          return dateToExcelSerial(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())));
        }
        case 'NOW':
          return dateToExcelSerial(new Date());
        case 'DATE': {
          const y = Math.trunc(toNum(firstScalar(args[0])));
          const m = Math.trunc(toNum(firstScalar(args[1])));
          const d = Math.trunc(toNum(firstScalar(args[2])));
          return dateToExcelSerial(new Date(Date.UTC(y, m - 1, d)));
        }
        case 'YEAR': {
          const dt = parseDateSerial(firstScalar(args[0]));
          return dt ? dt.getUTCFullYear() : '#VALUE!';
        }
        case 'MONTH': {
          const dt = parseDateSerial(firstScalar(args[0]));
          return dt ? dt.getUTCMonth() + 1 : '#VALUE!';
        }
        case 'DAY': {
          const dt = parseDateSerial(firstScalar(args[0]));
          return dt ? dt.getUTCDate() : '#VALUE!';
        }
        case 'DAYS': {
          const d1 = parseDateSerial(firstScalar(args[0]));
          const d2 = parseDateSerial(firstScalar(args[1]));
          return d1 && d2 ? Math.round((d1.getTime() - d2.getTime()) / 86400000) : '#VALUE!';
        }
        case 'EDATE': {
          const dt = parseDateSerial(firstScalar(args[0]));
          const months = Math.trunc(toNum(firstScalar(args[1])));
          if (!dt) return '#VALUE!';
          return dateToExcelSerial(new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + months, dt.getUTCDate())));
        }
        case 'EOMONTH': {
          const dt = parseDateSerial(firstScalar(args[0]));
          const months = Math.trunc(toNum(firstScalar(args[1])));
          if (!dt) return '#VALUE!';
          return dateToExcelSerial(new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + months + 1, 0)));
        }
        default:
          throw new Error(`Unsupported Excel function: ${name}`);
      }
    };

    const parsePrimary = (): EvalVal => {
      const tok = peek();
      if (!tok) return null;
      if (tok.type === 'num') {
        consume();
        const num = Number(tok.val);
        return Number.isFinite(num) ? num : 0;
      }
      if (tok.type === 'str') {
        consume();
        return tok.val;
      }
      if (tok.type === 'bool') {
        consume();
        return tok.val === 'TRUE';
      }
      if (tok.type === 'err') {
        consume();
        return tok.val;
      }
      if (tok.type === 'lparen') {
        consume();
        const inner = parseComparison();
        if (peek()?.type === 'rparen') consume();
        return inner;
      }
      if (tok.type === 'func') {
        const fnName = consume().val;
        if (peek()?.type === 'lparen') consume();
        const args: ArgItem[] = [];
        if (peek()?.type !== 'rparen') {
          while (pos < tokens.length) {
            args.push(parseArg());
            if (peek()?.type === 'comma') {
              consume();
            } else {
              break;
            }
          }
        }
        if (peek()?.type === 'rparen') consume();
        return callFunction(fnName, args);
      }
      if (tok.type === 'ref') {
        const rawRef = consume().val;
        const resolved = resolveQualifiedRef(rawRef, currentSheet);
        if (!resolved) return '#NAME?';
        return getCellVal(resolved.sheetName, `${colIndexToLetter(resolved.col)}${resolved.row}`);
      }
      consume();
      return null;
    };

    return parseComparison();
  };

  for (const sh of sheets) {
    for (const [ref, cell] of Object.entries(sh.cells)) {
      if (cell.formula) {
        computed[sh.name][ref] = getCellVal(sh.name, ref);
      } else {
        computed[sh.name][ref] = cell.value ?? null;
      }
    }
  }

  return computed;
}

export function formatExcelCellDisplay(val: EvalVal, numFmt?: string): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '';
    if (numFmt && numFmt.includes('%')) {
      const decimals = (numFmt.split('.')[1]?.match(/0/g) || []).length;
      return `${(val * 100).toFixed(decimals)}%`;
    }
    if (numFmt && /0\.[0#]+/.test(numFmt)) {
      const decimals = Math.min(4, (numFmt.split('.')[1]?.match(/[0#]/g) || []).length);
      return val.toLocaleString('en-IN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
    }
    if (numFmt && (numFmt.includes(',') || numFmt.includes('₹'))) {
      return Number.isInteger(val)
        ? val.toLocaleString('en-IN')
        : val.toLocaleString('en-IN', { maximumFractionDigits: 2 });
    }
    return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(4)));
  }
  return String(val);
}
