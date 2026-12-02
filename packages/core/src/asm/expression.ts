/**
 * Expression parsing and evaluation for operands, data and directives.
 *
 * Precedence, lowest first:  |   ^   &   << >>   + -   * / %   unary - ~ +
 * Primaries: numbers, 'c' characters, symbols, $ (address of this line), ( expr )
 */
import { type Diagnostic, diag } from "../diagnostics.js";
import type { Token } from "./lexer.js";

export type Expr =
  | { kind: "num"; value: number; start: number; end: number }
  | { kind: "sym"; name: string; start: number; end: number }
  | { kind: "here"; start: number; end: number }
  | { kind: "unary"; op: string; arg: Expr; start: number; end: number }
  | { kind: "binary"; op: string; left: Expr; right: Expr; start: number; end: number };

const BINARY_LEVELS: string[][] = [["|"], ["^"], ["&"], ["<<", ">>"], ["+", "-"], ["*", "/", "%"]];

export interface ParsedExpr {
  expr?: Expr;
  /** Index of the first token not consumed. */
  next: number;
}

/**
 * Parse one expression from `tokens` starting at `pos`. Stops at a comma or at
 * the end. Reports problems into `out` using `file`/`line` for locations.
 */
export function parseExpression(tokens: Token[], pos: number, out: Diagnostic[], file: string, line: number): ParsedExpr {
  let i = pos;
  const where = (t: Token | undefined) => (t ? { file, line, column: t.start + 1, endColumn: t.end + 1 } : { file, line });

  const primary = (): Expr | undefined => {
    const t = tokens[i];
    if (!t) {
      out.push(diag("E104", "expected a value", where(tokens[i - 1])));
      return undefined;
    }
    if (t.kind === "number" || t.kind === "char") {
      i++;
      return { kind: "num", value: t.value as number, start: t.start, end: t.end };
    }
    if (t.kind === "ident") {
      i++;
      return { kind: "sym", name: t.text, start: t.start, end: t.end };
    }
    if (t.kind === "here") {
      i++;
      return { kind: "here", start: t.start, end: t.end };
    }
    if (t.kind === "lparen") {
      i++;
      const inner = level(0);
      const close = tokens[i];
      if (close?.kind !== "rparen") {
        out.push(diag("E104", "missing ')'", where(close ?? t)));
        return inner;
      }
      i++;
      return inner;
    }
    if (t.kind === "op" && (t.text === "-" || t.text === "~" || t.text === "+")) {
      i++;
      const arg = primary();
      if (!arg) return undefined;
      return { kind: "unary", op: t.text, arg, start: t.start, end: arg.end };
    }
    out.push(diag("E104", `unexpected '${t.text}' in expression`, where(t)));
    i++;
    return undefined;
  };

  const level = (n: number): Expr | undefined => {
    if (n >= BINARY_LEVELS.length) return primary();
    let left = level(n + 1);
    while (left) {
      const t = tokens[i];
      if (t?.kind !== "op" || !(BINARY_LEVELS[n] as string[]).includes(t.text)) break;
      i++;
      const right = level(n + 1);
      if (!right) return undefined;
      left = { kind: "binary", op: t.text, left, right, start: left.start, end: right.end };
    }
    return left;
  };

  const expr = level(0);
  return { expr, next: i };
}

export interface EvalContext {
  /** Address of the statement being assembled (value of `$`). */
  here: number;
  /** Look up a symbol. Return undefined when it is not (yet) known. */
  lookup(name: string, expr: Expr): number | undefined;
  /** Report a problem (division by zero). */
  report(d: Diagnostic): void;
  file: string;
  line: number;
}

/** Evaluate an expression. Returns undefined if any symbol is unknown. */
export function evaluate(expr: Expr, ctx: EvalContext): number | undefined {
  switch (expr.kind) {
    case "num":
      return expr.value;
    case "here":
      return ctx.here;
    case "sym":
      return ctx.lookup(expr.name, expr);
    case "unary": {
      const v = evaluate(expr.arg, ctx);
      if (v === undefined) return undefined;
      if (expr.op === "-") return -v;
      if (expr.op === "~") return ~v;
      return v;
    }
    case "binary": {
      const l = evaluate(expr.left, ctx);
      const r = evaluate(expr.right, ctx);
      if (l === undefined || r === undefined) return undefined;
      switch (expr.op) {
        case "+":
          return l + r;
        case "-":
          return l - r;
        case "*":
          return l * r;
        case "/":
        case "%":
          if (r === 0) {
            ctx.report(
              diag("E134", "division by zero", {
                file: ctx.file,
                line: ctx.line,
                column: expr.start + 1,
                endColumn: expr.end + 1,
              }),
            );
            return 0;
          }
          return expr.op === "/" ? Math.trunc(l / r) : l % r;
        case "&":
          return l & r;
        case "|":
          return l | r;
        case "^":
          return l ^ r;
        case "<<":
          return l << r;
        case ">>":
          return l >> r;
        default:
          return undefined;
      }
    }
  }
}

/** Names of all symbols referenced by an expression. */
export function symbolsIn(expr: Expr): string[] {
  switch (expr.kind) {
    case "sym":
      return [expr.name];
    case "unary":
      return symbolsIn(expr.arg);
    case "binary":
      return [...symbolsIn(expr.left), ...symbolsIn(expr.right)];
    default:
      return [];
  }
}
