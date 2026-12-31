import { BGD_LIMITS } from './limits';

export type ExprValue = number | boolean | string;

type TokenKind =
  | 'number'
  | 'ident'
  | 'bool'
  | 'string'
  | 'plus'
  | 'minus'
  | 'star'
  | 'slash'
  | 'caret'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'lt'
  | 'lte'
  | 'gt'
  | 'gte'
  | 'eq'
  | 'neq'
  | 'and'
  | 'or'
  | 'not'
  | 'eof';

interface Token {
  kind: TokenKind;
  value: string;
  numValue?: number;
  boolValue?: boolean;
  pos: number;
}

export type AstNode =
  | { kind: 'number'; value: number }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'string'; value: string }
  | { kind: 'ident'; name: string }
  | { kind: 'unary'; op: '+' | '-' | '!'; operand: AstNode }
  | {
      kind: 'binary';
      op: '+' | '-' | '*' | '/' | '^' | '<' | '<=' | '>' | '>=' | '==' | '!=' | '&&' | '||';
      left: AstNode;
      right: AstNode;
    }
  | { kind: 'call'; name: string; args: AstNode[] };

export class ExpressionError extends Error {
  readonly code: string;
  readonly position?: number;

  constructor(code: string, message: string, position?: number) {
    super(message);
    this.name = 'ExpressionError';
    this.code = code;
    this.position = position;
  }
}

const ALLOWED_FUNCTIONS: Record<string, { minArgs: number; maxArgs: number; fn: (...args: number[]) => number }> = {
  min: { minArgs: 1, maxArgs: 16, fn: (...a) => Math.min(...a) },
  max: { minArgs: 1, maxArgs: 16, fn: (...a) => Math.max(...a) },
  abs: { minArgs: 1, maxArgs: 1, fn: (a) => Math.abs(a) },
  round: { minArgs: 1, maxArgs: 1, fn: (a) => Math.round(a) },
  floor: { minArgs: 1, maxArgs: 1, fn: (a) => Math.floor(a) },
  ceil: { minArgs: 1, maxArgs: 1, fn: (a) => Math.ceil(a) },
  sqrt: {
    minArgs: 1,
    maxArgs: 1,
    fn: (a) => {
      if (a < 0) throw new ExpressionError('EXPR_DOMAIN_ERROR', 'sqrt() argument must be non-negative');
      return Math.sqrt(a);
    },
  },
  pow: { minArgs: 2, maxArgs: 2, fn: (a, b) => Math.pow(a, b) },
  clamp: { minArgs: 3, maxArgs: 3, fn: (v, lo, hi) => Math.min(Math.max(v, lo), hi) },
  // Trigonometric functions use canonical BGD angle unit: degrees.
  sin: { minArgs: 1, maxArgs: 1, fn: (deg) => Math.sin((deg * Math.PI) / 180) },
  cos: { minArgs: 1, maxArgs: 1, fn: (deg) => Math.cos((deg * Math.PI) / 180) },
  tan: { minArgs: 1, maxArgs: 1, fn: (deg) => Math.tan((deg * Math.PI) / 180) },
};

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  PI: Math.PI,
};

const FORBIDDEN_IDENTIFIERS = new Set([
  'eval',
  'Function',
  'constructor',
  'prototype',
  '__proto__',
  'globalThis',
  'window',
  'document',
  'process',
  'require',
  'import',
  'fetch',
  'Object',
  'Array',
  'Math',
]);

export function isReservedExpressionIdentifier(name: string): boolean {
  return name === 'true' || name === 'false' || name === 'select'
    || name in CONSTANTS || name in ALLOWED_FUNCTIONS || FORBIDDEN_IDENTIFIERS.has(name);
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isIdentStart(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || isDigit(ch);
}

export function tokenizeExpression(source: string): Token[] {
  if (typeof source !== 'string') {
    throw new ExpressionError('EXPR_INVALID_TYPE', 'Expression must be a string');
  }
  if (source.length === 0) {
    throw new ExpressionError('EXPR_EMPTY', 'Expression cannot be empty');
  }
  if (source.length > BGD_LIMITS.maxExpressionLength) {
    throw new ExpressionError(
      'EXPR_TOO_LONG',
      `Expression exceeds maximum length (${BGD_LIMITS.maxExpressionLength} chars)`
    );
  }

  const tokens: Token[] = [];
  let i = 0;

  while (i < source.length) {
    const ch = source[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i += 1;
      continue;
    }

    // Single-quoted safe enum literal (allowed strictly for == / != comparisons)
    if (ch === "'") {
      const start = i;
      i += 1;
      let val = '';
      while (i < source.length && source[i] !== "'") {
        val += source[i];
        i += 1;
      }
      if (i >= source.length || source[i] !== "'") {
        throw new ExpressionError('EXPR_UNTERMINATED_STRING', 'Unterminated string literal', start);
      }
      i += 1; // closing quote
      if (val.length > 64 || !/^[a-zA-Z0-9._ -]*$/.test(val)) {
        throw new ExpressionError(
          'EXPR_INVALID_STRING',
          `String literal '${val}' contains disallowed characters or exceeds 64 chars`,
          start
        );
      }
      tokens.push({ kind: 'string', value: val, pos: start });
      continue;
    }

    // Reject member access, indexing, statements, double quotes, backticks, etc.
    if (ch === '.' && (i + 1 >= source.length || !isDigit(source[i + 1]))) {
      throw new ExpressionError('EXPR_FORBIDDEN_TOKEN', `Member access '.' is not allowed in expressions`, i);
    }
    if (ch === '[' || ch === ']' || ch === '{' || ch === '}' || ch === ';' || ch === '"' || ch === '`') {
      throw new ExpressionError('EXPR_FORBIDDEN_TOKEN', `Character '${ch}' is not allowed in expressions`, i);
    }

    // Multi-char operators
    const two = source.slice(i, i + 2);
    if (two === '<=') {
      tokens.push({ kind: 'lte', value: two, pos: i });
      i += 2;
      continue;
    }
    if (two === '>=') {
      tokens.push({ kind: 'gte', value: two, pos: i });
      i += 2;
      continue;
    }
    if (two === '==') {
      tokens.push({ kind: 'eq', value: two, pos: i });
      i += 2;
      continue;
    }
    if (two === '!=') {
      tokens.push({ kind: 'neq', value: two, pos: i });
      i += 2;
      continue;
    }
    if (two === '&&') {
      tokens.push({ kind: 'and', value: two, pos: i });
      i += 2;
      continue;
    }
    if (two === '||') {
      tokens.push({ kind: 'or', value: two, pos: i });
      i += 2;
      continue;
    }

    // Single-char operators & punctuation
    switch (ch) {
      case '+':
        tokens.push({ kind: 'plus', value: ch, pos: i });
        i += 1;
        continue;
      case '-':
        tokens.push({ kind: 'minus', value: ch, pos: i });
        i += 1;
        continue;
      case '*':
        tokens.push({ kind: 'star', value: ch, pos: i });
        i += 1;
        continue;
      case '/':
        tokens.push({ kind: 'slash', value: ch, pos: i });
        i += 1;
        continue;
      case '^':
        tokens.push({ kind: 'caret', value: ch, pos: i });
        i += 1;
        continue;
      case '(':
        tokens.push({ kind: 'lparen', value: ch, pos: i });
        i += 1;
        continue;
      case ')':
        tokens.push({ kind: 'rparen', value: ch, pos: i });
        i += 1;
        continue;
      case ',':
        tokens.push({ kind: 'comma', value: ch, pos: i });
        i += 1;
        continue;
      case '<':
        tokens.push({ kind: 'lt', value: ch, pos: i });
        i += 1;
        continue;
      case '>':
        tokens.push({ kind: 'gt', value: ch, pos: i });
        i += 1;
        continue;
      case '!':
        tokens.push({ kind: 'not', value: ch, pos: i });
        i += 1;
        continue;
      default:
        break;
    }

    // Number literal
    if (isDigit(ch) || (ch === '.' && i + 1 < source.length && isDigit(source[i + 1]))) {
      const start = i;
      let hasDot = false;
      while (i < source.length && (isDigit(source[i]) || (!hasDot && source[i] === '.'))) {
        if (source[i] === '.') hasDot = true;
        i += 1;
      }
      if (i < source.length && (source[i] === 'e' || source[i] === 'E')) {
        i += 1;
        if (i < source.length && (source[i] === '+' || source[i] === '-')) i += 1;
        if (i >= source.length || !isDigit(source[i])) {
          throw new ExpressionError('EXPR_INVALID_NUMBER', `Invalid scientific notation at position ${start}`, start);
        }
        while (i < source.length && isDigit(source[i])) i += 1;
      }
      const raw = source.slice(start, i);
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) {
        throw new ExpressionError('EXPR_INVALID_NUMBER', `Invalid numeric literal '${raw}'`, start);
      }
      tokens.push({ kind: 'number', value: raw, numValue: parsed, pos: start });
      continue;
    }

    // Identifier or boolean literal
    if (isIdentStart(ch)) {
      const start = i;
      while (i < source.length && isIdentPart(source[i])) i += 1;
      const ident = source.slice(start, i);
      if (FORBIDDEN_IDENTIFIERS.has(ident)) {
        throw new ExpressionError('EXPR_FORBIDDEN_IDENTIFIER', `Identifier '${ident}' is forbidden in BGD expressions`, start);
      }
      if (ident === 'true' || ident === 'false') {
        tokens.push({ kind: 'bool', value: ident, boolValue: ident === 'true', pos: start });
      } else {
        tokens.push({ kind: 'ident', value: ident, pos: start });
      }
      continue;
    }

    throw new ExpressionError('EXPR_UNEXPECTED_CHAR', `Unexpected character '${ch}' at position ${i}`, i);
  }

  tokens.push({ kind: 'eof', value: '', pos: source.length });
  return tokens;
}

class Parser {
  private readonly tokens: Token[];
  private pos = 0;
  private nodeCount = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.pos] ?? this.tokens[this.tokens.length - 1];
  }

  private consume(): Token {
    const tok = this.peek();
    if (tok.kind !== 'eof') this.pos += 1;
    return tok;
  }

  private bumpNode(depth: number): void {
    this.nodeCount += 1;
    if (depth > BGD_LIMITS.maxAstDepth) {
      throw new ExpressionError(
        'EXPR_TOO_DEEP',
        `Expression nesting exceeds limit (${BGD_LIMITS.maxAstDepth})`
      );
    }
    if (this.nodeCount > BGD_LIMITS.maxAstNodes) {
      throw new ExpressionError(
        'EXPR_TOO_COMPLEX',
        `Expression complexity exceeds limit (${BGD_LIMITS.maxAstNodes} AST nodes)`
      );
    }
  }

  parse(): AstNode {
    const expr = this.parseOr(0);
    if (this.peek().kind !== 'eof') {
      throw new ExpressionError(
        'EXPR_UNEXPECTED_TOKEN',
        `Unexpected token '${this.peek().value}' at position ${this.peek().pos}`,
        this.peek().pos
      );
    }
    return expr;
  }

  private parseOr(depth: number): AstNode {
    let left = this.parseAnd(depth);
    while (this.peek().kind === 'or') {
      this.consume();
      this.bumpNode(depth);
      const right = this.parseAnd(depth);
      left = { kind: 'binary', op: '||', left, right };
    }
    return left;
  }

  private parseAnd(depth: number): AstNode {
    let left = this.parseEquality(depth);
    while (this.peek().kind === 'and') {
      this.consume();
      this.bumpNode(depth);
      const right = this.parseEquality(depth);
      left = { kind: 'binary', op: '&&', left, right };
    }
    return left;
  }

  private parseEquality(depth: number): AstNode {
    let left = this.parseComparison(depth);
    while (this.peek().kind === 'eq' || this.peek().kind === 'neq') {
      const op = this.consume().value as '==' | '!=';
      this.bumpNode(depth);
      const right = this.parseComparison(depth);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseComparison(depth: number): AstNode {
    let left = this.parseAdditive(depth);
    while (
      this.peek().kind === 'lt' ||
      this.peek().kind === 'lte' ||
      this.peek().kind === 'gt' ||
      this.peek().kind === 'gte'
    ) {
      const op = this.consume().value as '<' | '<=' | '>' | '>=';
      this.bumpNode(depth);
      const right = this.parseAdditive(depth);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseAdditive(depth: number): AstNode {
    let left = this.parseMultiplicative(depth);
    while (this.peek().kind === 'plus' || this.peek().kind === 'minus') {
      const op = this.consume().value as '+' | '-';
      this.bumpNode(depth);
      const right = this.parseMultiplicative(depth);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseMultiplicative(depth: number): AstNode {
    let left = this.parsePower(depth);
    while (this.peek().kind === 'star' || this.peek().kind === 'slash') {
      const op = this.consume().value as '*' | '/';
      this.bumpNode(depth);
      const right = this.parsePower(depth);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parsePower(depth: number): AstNode {
    const base = this.parseUnary(depth);
    if (this.peek().kind === 'caret') {
      this.consume();
      this.bumpNode(depth);
      const exponent = this.parsePower(depth + 1);
      return { kind: 'binary', op: '^', left: base, right: exponent };
    }
    return base;
  }

  private parseUnary(depth: number): AstNode {
    const tok = this.peek();
    if (tok.kind === 'plus' || tok.kind === 'minus' || tok.kind === 'not') {
      this.consume();
      this.bumpNode(depth);
      const operand = this.parseUnary(depth + 1);
      return { kind: 'unary', op: tok.value as '+' | '-' | '!', operand };
    }
    return this.parsePrimary(depth);
  }

  private parsePrimary(depth: number): AstNode {
    const tok = this.peek();
    this.bumpNode(depth);

    if (tok.kind === 'number' && tok.numValue !== undefined) {
      this.consume();
      return { kind: 'number', value: tok.numValue };
    }

    if (tok.kind === 'bool' && tok.boolValue !== undefined) {
      this.consume();
      return { kind: 'boolean', value: tok.boolValue };
    }

    if (tok.kind === 'string') {
      this.consume();
      return { kind: 'string', value: tok.value };
    }

      if (tok.kind === 'ident') {
      this.consume();
      if (this.peek().kind === 'lparen') {
        const fnName = tok.value;
        const spec = ALLOWED_FUNCTIONS[fnName];
        if (!spec && fnName !== 'select') {
          throw new ExpressionError(
            'EXPR_UNKNOWN_FUNCTION',
            `Function '${fnName}' is not allowed in BGD expressions`,
            tok.pos
          );
        }
        this.consume(); // '('
        const args: AstNode[] = [];
        if (this.peek().kind !== 'rparen') {
          args.push(this.parseOr(depth + 1));
          while (this.peek().kind === 'comma') {
            this.consume();
            args.push(this.parseOr(depth + 1));
          }
        }
        if (this.peek().kind !== 'rparen') {
          throw new ExpressionError(
            'EXPR_MISSING_PAREN',
            `Expected ')' closing call to '${fnName}'`,
            this.peek().pos
          );
        }
        this.consume(); // ')'
        const minArgs = fnName === 'select' ? 3 : spec!.minArgs;
        const maxArgs = fnName === 'select' ? 3 : spec!.maxArgs;
        if (args.length < minArgs || args.length > maxArgs) {
          throw new ExpressionError(
            'EXPR_ARITY_ERROR',
            `Function '${fnName}' expects ${minArgs}..${maxArgs} arguments, got ${args.length}`,
            tok.pos
          );
        }
        return { kind: 'call', name: fnName, args };
      }
      return { kind: 'ident', name: tok.value };
    }

    if (tok.kind === 'lparen') {
      this.consume();
      const expr = this.parseOr(depth + 1);
      if (this.peek().kind !== 'rparen') {
        throw new ExpressionError('EXPR_MISSING_PAREN', `Expected ')' at position ${this.peek().pos}`, this.peek().pos);
      }
      this.consume();
      return expr;
    }

    throw new ExpressionError(
      'EXPR_UNEXPECTED_TOKEN',
      `Unexpected token '${tok.value || 'end of expression'}' at position ${tok.pos}`,
      tok.pos
    );
  }
}

export function parseExpression(source: string): AstNode {
  const tokens = tokenizeExpression(source);
  const parser = new Parser(tokens);
  return parser.parse();
}

export function extractExpressionDependencies(ast: AstNode): string[] {
  const deps = new Set<string>();
  const walk = (node: AstNode): void => {
    switch (node.kind) {
      case 'ident':
        if (!(node.name in CONSTANTS)) {
          deps.add(node.name);
        }
        break;
      case 'unary':
        walk(node.operand);
        break;
      case 'binary':
        walk(node.left);
        walk(node.right);
        break;
      case 'call':
        for (const arg of node.args) walk(arg);
        break;
      default:
        break;
    }
  };
  walk(ast);
  return Array.from(deps).sort();
}

function assertNumber(val: ExprValue, ctx: string): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new ExpressionError('EXPR_TYPE_MISMATCH', `Expected finite number for ${ctx}, got ${typeof val} (${String(val)})`);
  }
  return val;
}

function assertBoolean(val: ExprValue, ctx: string): boolean {
  if (typeof val !== 'boolean') {
    throw new ExpressionError('EXPR_TYPE_MISMATCH', `Expected boolean for ${ctx}, got ${typeof val} (${String(val)})`);
  }
  return val;
}

export function evaluateAst(ast: AstNode, env: Record<string, ExprValue>): ExprValue {
  switch (ast.kind) {
    case 'number':
      if (!Number.isFinite(ast.value)) {
        throw new ExpressionError('EXPR_NON_FINITE', 'Non-finite numeric literal');
      }
      return ast.value;
    case 'boolean':
      return ast.value;
    case 'string':
      return ast.value;
    case 'ident': {
      if (ast.name in CONSTANTS) return CONSTANTS[ast.name];
      if (!Object.prototype.hasOwnProperty.call(env, ast.name)) {
        throw new ExpressionError('EXPR_UNKNOWN_IDENTIFIER', `Unknown parameter '${ast.name}'`);
      }
      return env[ast.name];
    }
    case 'unary': {
      const val = evaluateAst(ast.operand, env);
      if (ast.op === '!') {
        return !assertBoolean(val, "unary '!'");
      }
      const num = assertNumber(val, `unary '${ast.op}'`);
      return ast.op === '-' ? -num : num;
    }
    case 'binary': {
      if (ast.op === '&&') {
        const l = assertBoolean(evaluateAst(ast.left, env), "operator '&&'");
        const r = assertBoolean(evaluateAst(ast.right, env), "operator '&&'");
        return l && r;
      }
      if (ast.op === '||') {
        const l = assertBoolean(evaluateAst(ast.left, env), "operator '||'");
        const r = assertBoolean(evaluateAst(ast.right, env), "operator '||'");
        return l || r;
      }
      if (ast.op === '==' || ast.op === '!=') {
        const l = evaluateAst(ast.left, env);
        const r = evaluateAst(ast.right, env);
        if (typeof l !== typeof r) {
          throw new ExpressionError('EXPR_TYPE_MISMATCH', `Cannot compare ${typeof l} and ${typeof r} with '${ast.op}'`);
        }
        return ast.op === '==' ? l === r : l !== r;
      }

      const l = assertNumber(evaluateAst(ast.left, env), `left side of '${ast.op}'`);
      const r = assertNumber(evaluateAst(ast.right, env), `right side of '${ast.op}'`);

      switch (ast.op) {
        case '+': {
          const res = l + r;
          if (!Number.isFinite(res)) throw new ExpressionError('EXPR_NON_FINITE', 'Addition overflow');
          return res;
        }
        case '-': {
          const res = l - r;
          if (!Number.isFinite(res)) throw new ExpressionError('EXPR_NON_FINITE', 'Subtraction overflow');
          return res;
        }
        case '*': {
          const res = l * r;
          if (!Number.isFinite(res)) throw new ExpressionError('EXPR_NON_FINITE', 'Multiplication overflow');
          return res;
        }
        case '/': {
          if (Math.abs(r) < 1e-12) {
            throw new ExpressionError('EXPR_DIV_ZERO', 'Division by zero');
          }
          const res = l / r;
          if (!Number.isFinite(res)) throw new ExpressionError('EXPR_NON_FINITE', 'Division produced non-finite value');
          return res;
        }
        case '^': {
          const res = Math.pow(l, r);
          if (!Number.isFinite(res)) throw new ExpressionError('EXPR_NON_FINITE', 'Exponentiation produced non-finite value');
          return res;
        }
        case '<':
          return l < r;
        case '<=':
          return l <= r;
        case '>':
          return l > r;
        case '>=':
          return l >= r;
        default:
          throw new ExpressionError('EXPR_UNKNOWN_OP', `Unsupported operator '${String(ast.op)}'`);
      }
    }
    case 'call': {
      // Pure conditional select(cond, thenVal, elseVal) introduced in BGD 0.5.0
      if (ast.name === 'select') {
        if (ast.args.length !== 3) {
          throw new ExpressionError('EXPR_ARITY_ERROR', `select() expects 3 arguments, got ${ast.args.length}`);
        }
        const cond = assertBoolean(evaluateAst(ast.args[0], env), 'select() condition');
        const chosen = evaluateAst(cond ? ast.args[1] : ast.args[2], env);
        if (typeof chosen === 'number' && !Number.isFinite(chosen)) {
          throw new ExpressionError('EXPR_NON_FINITE', 'select() returned non-finite number');
        }
        return chosen;
      }
      const spec = ALLOWED_FUNCTIONS[ast.name];
      if (!spec) {
        throw new ExpressionError('EXPR_UNKNOWN_FUNCTION', `Disallowed function '${ast.name}'`);
      }
      const args = ast.args.map((arg, idx) => assertNumber(evaluateAst(arg, env), `${ast.name}() arg #${idx + 1}`));
      const result = spec.fn(...args);
      if (!Number.isFinite(result)) {
        throw new ExpressionError('EXPR_NON_FINITE', `Function '${ast.name}' returned non-finite value`);
      }
      return result;
    }
  }
}

export function evaluateNumericScalar(expr: number | string, env: Record<string, ExprValue>): number {
  if (typeof expr === 'number') {
    if (!Number.isFinite(expr)) {
      throw new ExpressionError('EXPR_NON_FINITE', 'Numeric value must be finite');
    }
    return expr;
  }
  const ast = parseExpression(expr);
  const val = evaluateAst(ast, env);
  return assertNumber(val, `expression '${expr}'`);
}

export function evaluateBooleanExpression(expr: string, env: Record<string, ExprValue>): boolean {
  const ast = parseExpression(expr);
  const val = evaluateAst(ast, env);
  return assertBoolean(val, `constraint '${expr}'`);
}

export function evaluateExprValue(expr: number | boolean | string, env: Record<string, ExprValue>): ExprValue {
  if (typeof expr === 'number') {
    if (!Number.isFinite(expr)) {
      throw new ExpressionError('EXPR_NON_FINITE', 'Numeric value must be finite');
    }
    return expr;
  }
  if (typeof expr === 'boolean') return expr;
  const ast = parseExpression(expr);
  return evaluateAst(ast, env);
}

export function extractScalarDependencies(expr: number | string): string[] {
  if (typeof expr === 'number') return [];
  const ast = parseExpression(expr);
  return extractExpressionDependencies(ast);
}
