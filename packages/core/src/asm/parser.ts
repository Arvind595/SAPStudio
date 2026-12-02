/**
 * Turns one source line into a `ParsedLine`.
 *
 * Accepted line shapes (all may end with a comment):
 *
 *   14: 28              Ben style: put data 28 at address 14
 *   3: ADD 15           Ben style: put an instruction at address 3
 *   loop: ADD one       label, then a statement
 *   one EQU 1           constant (also `one = 1` or `.equ one, 1`)
 *   ORG 14              directive (with or without a leading dot)
 *   DB 1, 2, 'A', "hi"  data
 *   28                  bare data value
 */
import { type Diagnostic, diag } from "../diagnostics.js";
import { closest } from "../util/text.js";
import { type Expr, parseExpression } from "./expression.js";
import { lexLine, type Token } from "./lexer.js";

export type DataItem = { kind: "expr"; expr: Expr } | { kind: "string"; text: string; start: number; end: number };

export type Statement =
  | { kind: "instruction"; mnemonic: string; operand?: Expr; start: number; end: number }
  | { kind: "data"; items: DataItem[]; start: number; end: number }
  | { kind: "org"; expr: Expr; start: number; end: number }
  | { kind: "reserve"; count: Expr; fill?: Expr; start: number; end: number }
  | { kind: "equ"; name: string; expr: Expr; start: number; end: number; nameStart: number; nameEnd: number }
  | { kind: "profile"; id: string; start: number; end: number }
  | { kind: "include"; path: string; start: number; end: number };

export interface ParsedLine {
  file: string;
  /** 1-based line number. */
  line: number;
  text: string;
  /** Ben-style `N:` address prefix. */
  address?: { value: number; start: number; end: number };
  label?: { name: string; start: number; end: number };
  statement?: Statement;
  comment?: string;
  diagnostics: Diagnostic[];
}

/** Directive keywords, normalised (no dot, upper case) to their meaning. */
export const DIRECTIVES: Record<string, "org" | "data" | "reserve" | "equ" | "profile" | "include"> = {
  ORG: "org",
  DB: "data",
  BYTE: "data",
  DATA: "data",
  DS: "reserve",
  SPACE: "reserve",
  RES: "reserve",
  EQU: "equ",
  SET: "equ",
  PROFILE: "profile",
  INCLUDE: "include",
};

const normalise = (word: string) => word.replace(/^\./, "").toUpperCase();

export function isDirective(word: string): boolean {
  return normalise(word) in DIRECTIVES;
}

/**
 * Profile id named by the first `.profile` directive, ignoring comments.
 * Lets a tool pick the right profile before assembling.
 */
export function findProfileDirective(source: string): string | undefined {
  const lines = source.split(/\r?\n/);
  for (let n = 0; n < lines.length; n++) {
    const text = lines[n] as string;
    const lexed = lexLine(text, "", n + 1);
    const code = text.slice(0, lexed.commentStart ?? text.length);
    const match = /^\s*(?:[A-Za-z_][A-Za-z0-9_]*:\s*)?\.?profile\s+["']?([a-z0-9][a-z0-9-]*)/i.exec(code);
    if (match) return match[1];
  }
  return undefined;
}

/** Parse one line. `mnemonics` is the upper-case set of instruction names from the profile. */
export function parseLine(text: string, file: string, line: number, mnemonics: ReadonlySet<string>): ParsedLine {
  const lexed = lexLine(text, file, line);
  const out: ParsedLine = { file, line, text, diagnostics: lexed.diagnostics, comment: lexed.comment };
  const tokens = lexed.tokens;
  const report = (code: Parameters<typeof diag>[0], message: string, from: Token | undefined, to?: Token, hint?: string) =>
    out.diagnostics.push(
      diag(code, message, {
        file,
        line,
        column: (from?.start ?? 0) + 1,
        endColumn: ((to ?? from)?.end ?? text.length) + 1,
        ...(hint ? { hint } : {}),
      }),
    );

  let i = 0;
  const t0 = tokens[0];
  const t1 = tokens[1];

  // Ben-style address prefix:  14: ...
  if (t0?.kind === "number" && t1?.kind === "colon") {
    out.address = { value: t0.value as number, start: t0.start, end: t0.end };
    i = 2;
  }

  // Label:  name: ...
  const a = tokens[i];
  const b = tokens[i + 1];
  if (a?.kind === "ident" && b?.kind === "colon") {
    if (mnemonics.has(a.text.toUpperCase()) || isDirective(a.text)) {
      report("E124", `'${a.text}' is a mnemonic or directive and cannot be a label`, a);
    } else {
      out.label = { name: a.text, start: a.start, end: a.end };
    }
    i += 2;
  }

  const head = tokens[i];
  if (!head) return out;

  // Constant:  name EQU expr   |   name = expr
  const next = tokens[i + 1];
  if (
    head.kind === "ident" &&
    next &&
    ((next.kind === "ident" && ["EQU", "SET"].includes(next.text.toUpperCase())) || (next.kind === "op" && next.text === "="))
  ) {
    const parsed = parseExpression(tokens, i + 2, out.diagnostics, file, line);
    if (parsed.expr) {
      out.statement = {
        kind: "equ",
        name: head.text,
        expr: parsed.expr,
        start: head.start,
        end: tokens[parsed.next - 1]?.end ?? head.end,
        nameStart: head.start,
        nameEnd: head.end,
      };
    }
    trailing(parsed.next);
    return out;
  }

  // Directive or mnemonic
  if (head.kind === "ident" || head.kind === "directive") {
    const word = normalise(head.text);
    const directive = head.kind === "directive" || !mnemonics.has(word) ? DIRECTIVES[word] : undefined;
    if (directive) {
      parseDirective(directive, head, i + 1);
      return out;
    }
    if (head.kind === "ident" && mnemonics.has(word)) {
      if (i + 1 < tokens.length) {
        const parsed = parseExpression(tokens, i + 1, out.diagnostics, file, line);
        out.statement = {
          kind: "instruction",
          mnemonic: word,
          operand: parsed.expr,
          start: head.start,
          end: tokens[parsed.next - 1]?.end ?? head.end,
        };
        trailing(parsed.next);
      } else {
        out.statement = { kind: "instruction", mnemonic: word, start: head.start, end: head.end };
      }
      return out;
    }
    const suggestion = closest(head.text, [...mnemonics, ...Object.keys(DIRECTIVES)]);
    report(
      "E110",
      head.kind === "directive" ? `unknown directive '${head.text}'` : `unknown mnemonic '${head.text}'`,
      head,
      undefined,
      suggestion ? `did you mean ${suggestion}?` : undefined,
    );
    return out;
  }

  // Bare data:  28   or  -1, 'A'
  const items = parseDataItems(i);
  if (items) out.statement = { kind: "data", items: items.items, start: head.start, end: items.end };
  return out;

  // ---- helpers ------------------------------------------------------------

  function trailing(pos: number) {
    const extra = tokens[pos];
    if (extra) report("E101", `unexpected '${extra.text}'`, extra, tokens[tokens.length - 1]);
  }

  function parseDataItems(pos: number): { items: DataItem[]; end: number } | undefined {
    const items: DataItem[] = [];
    let p = pos;
    let end = tokens[pos]?.end ?? 0;
    while (p < tokens.length) {
      const t = tokens[p] as Token;
      if (t.kind === "string") {
        items.push({ kind: "string", text: t.value as string, start: t.start, end: t.end });
        p++;
        end = t.end;
      } else {
        const parsed = parseExpression(tokens, p, out.diagnostics, file, line);
        if (!parsed.expr) return undefined;
        items.push({ kind: "expr", expr: parsed.expr });
        p = parsed.next;
        end = parsed.expr.end;
      }
      const sep = tokens[p];
      if (!sep) break;
      if (sep.kind !== "comma") {
        report("E101", `expected ',' but found '${sep.text}'`, sep);
        return items.length ? { items, end } : undefined;
      }
      p++;
      if (p >= tokens.length) report("E104", "expected a value after ','", sep);
    }
    return { items, end };
  }

  function parseDirective(kind: (typeof DIRECTIVES)[string], head: Token, pos: number) {
    const rest = tokens.slice(pos);
    const lastEnd = tokens[tokens.length - 1]?.end ?? head.end;
    switch (kind) {
      case "org": {
        const parsed = parseExpression(tokens, pos, out.diagnostics, file, line);
        if (parsed.expr) out.statement = { kind: "org", expr: parsed.expr, start: head.start, end: lastEnd };
        trailing(parsed.next);
        return;
      }
      case "data": {
        if (rest.length === 0) return report("E113", `${normalise(head.text)} needs at least one value`, head);
        const items = parseDataItems(pos);
        if (items) out.statement = { kind: "data", items: items.items, start: head.start, end: items.end };
        return;
      }
      case "reserve": {
        const count = parseExpression(tokens, pos, out.diagnostics, file, line);
        let fill: Expr | undefined;
        let p = count.next;
        if (tokens[p]?.kind === "comma") {
          const parsed = parseExpression(tokens, p + 1, out.diagnostics, file, line);
          fill = parsed.expr;
          p = parsed.next;
        }
        if (count.expr) out.statement = { kind: "reserve", count: count.expr, fill, start: head.start, end: lastEnd };
        trailing(p);
        return;
      }
      case "equ": {
        // .equ name, expr
        const name = tokens[pos];
        if (name?.kind !== "ident") return report("E113", "use '.equ name, value' or 'name EQU value'", head);
        let p = pos + 1;
        if (tokens[p]?.kind === "comma") p++;
        const parsed = parseExpression(tokens, p, out.diagnostics, file, line);
        if (parsed.expr) {
          out.statement = {
            kind: "equ",
            name: name.text,
            expr: parsed.expr,
            start: head.start,
            end: lastEnd,
            nameStart: name.start,
            nameEnd: name.end,
          };
        }
        trailing(parsed.next);
        return;
      }
      case "profile": {
        // .profile ben-eater-sap1  (ids contain dashes, so take the raw text)
        const raw = text
          .slice(head.end, lexed.commentStart ?? text.length)
          .trim()
          .replace(/^["']|["']$/g, "");
        if (!raw) return report("E113", ".profile needs a profile id", head);
        out.statement = { kind: "profile", id: raw, start: head.start, end: lastEnd };
        return;
      }
      case "include": {
        const path = tokens[pos];
        if (path?.kind !== "string") return report("E113", '.include needs a quoted file name, e.g. .include "lib.asm"', head);
        out.statement = { kind: "include", path: path.value as string, start: head.start, end: path.end };
        trailing(pos + 1);
        return;
      }
    }
  }
}
