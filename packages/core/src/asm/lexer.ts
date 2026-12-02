/**
 * Line lexer for SAP assembly.
 *
 * Assembly is line oriented, so the lexer works one line at a time and never
 * fails: bad characters become diagnostics and lexing continues.
 *
 * Literals:  14   0x0E   $0E   0b1110   %1110   0b0001_1110   'A'   "text"
 * Comments:  ; to end of line, or // to end of line
 */
import { type Diagnostic, diag } from "../diagnostics.js";

export type TokenKind =
  | "ident"
  | "directive"
  | "number"
  | "string"
  | "char"
  | "colon"
  | "comma"
  | "op"
  | "lparen"
  | "rparen"
  | "here";

export interface Token {
  kind: TokenKind;
  text: string;
  /** Numeric value (number, char) or decoded text (string). */
  value?: number | string;
  /** 0-based start column. */
  start: number;
  /** 0-based column just past the token. */
  end: number;
}

export interface LexedLine {
  tokens: Token[];
  /** Comment text without the leading ; or //. */
  comment?: string;
  commentStart?: number;
  diagnostics: Diagnostic[];
}

const IDENT_START = /[A-Za-z_]/;
const IDENT_PART = /[A-Za-z0-9_]/;
const TWO_CHAR_OPS = new Set(["<<", ">>"]);
const ONE_CHAR_OPS = new Set(["+", "-", "*", "/", "%", "&", "|", "^", "~", "="]);

function decodeEscape(ch: string): string {
  switch (ch) {
    case "n":
      return "\n";
    case "t":
      return "\t";
    case "0":
      return "\0";
    default:
      return ch;
  }
}

export function lexLine(text: string, file: string, line: number): LexedLine {
  const tokens: Token[] = [];
  const diagnostics: Diagnostic[] = [];
  let i = 0;
  const at = (start: number, end: number) => ({ file, line, column: start + 1, endColumn: end + 1 });
  const prevIsValue = () => {
    const prev = tokens[tokens.length - 1];
    return prev !== undefined && ["ident", "number", "char", "rparen", "here", "string"].includes(prev.kind);
  };

  while (i < text.length) {
    const ch = text[i] as string;
    if (ch === " " || ch === "\t" || ch === "\r") {
      i++;
      continue;
    }
    if (ch === ";" || (ch === "/" && text[i + 1] === "/")) {
      const skip = ch === ";" ? 1 : 2;
      return { tokens, comment: text.slice(i + skip), commentStart: i, diagnostics };
    }
    const start = i;

    // Numbers -----------------------------------------------------------
    const numberMatch = matchNumber(text, i, prevIsValue());
    if (numberMatch) {
      const { length, value, digits } = numberMatch;
      i += length;
      if (Number.isNaN(value) || digits === "") {
        diagnostics.push(diag("E103", `invalid number '${text.slice(start, i)}'`, at(start, i)));
      }
      tokens.push({ kind: "number", text: text.slice(start, i), value: Number.isNaN(value) ? 0 : value, start, end: i });
      continue;
    }
    if (ch === "$") {
      i++;
      tokens.push({ kind: "here", text: "$", start, end: i });
      continue;
    }

    // Identifiers and directives -----------------------------------------
    if (IDENT_START.test(ch) || (ch === "." && IDENT_START.test(text[i + 1] ?? ""))) {
      i++;
      while (i < text.length && IDENT_PART.test(text[i] as string)) i++;
      const word = text.slice(start, i);
      tokens.push({ kind: word.startsWith(".") ? "directive" : "ident", text: word, start, end: i });
      continue;
    }

    // Strings and characters ---------------------------------------------
    if (ch === '"' || ch === "'") {
      i++;
      let decoded = "";
      let closed = false;
      while (i < text.length) {
        const c = text[i] as string;
        if (c === "\\" && i + 1 < text.length) {
          decoded += decodeEscape(text[i + 1] as string);
          i += 2;
          continue;
        }
        if (c === ch) {
          closed = true;
          i++;
          break;
        }
        decoded += c;
        i++;
      }
      if (!closed) diagnostics.push(diag("E102", "missing closing quote", at(start, i)));
      if (ch === "'") {
        if (decoded.length !== 1) diagnostics.push(diag("E102", "a character literal holds exactly one character", at(start, i)));
        tokens.push({ kind: "char", text: text.slice(start, i), value: decoded.charCodeAt(0) || 0, start, end: i });
      } else {
        tokens.push({ kind: "string", text: text.slice(start, i), value: decoded, start, end: i });
      }
      continue;
    }

    // Punctuation and operators --------------------------------------------
    const two = text.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(two)) {
      i += 2;
      tokens.push({ kind: "op", text: two, start, end: i });
      continue;
    }
    i++;
    if (ch === ":") tokens.push({ kind: "colon", text: ch, start, end: i });
    else if (ch === ",") tokens.push({ kind: "comma", text: ch, start, end: i });
    else if (ch === "(") tokens.push({ kind: "lparen", text: ch, start, end: i });
    else if (ch === ")") tokens.push({ kind: "rparen", text: ch, start, end: i });
    else if (ONE_CHAR_OPS.has(ch)) tokens.push({ kind: "op", text: ch, start, end: i });
    else diagnostics.push(diag("E100", `unexpected character '${ch}'`, at(start, i)));
  }
  return { tokens, diagnostics };
}

interface NumberMatch {
  length: number;
  value: number;
  digits: string;
}

function matchNumber(text: string, i: number, afterValue: boolean): NumberMatch | undefined {
  const rest = text.slice(i);
  const forms: Array<[RegExp, number]> = [
    [/^0[xX]([0-9A-Fa-f_]*)/, 16],
    [/^0[bB]([01_]*)(?![0-9A-Za-z])/, 2],
    [/^\$([0-9A-Fa-f][0-9A-Fa-f_]*)/, 16],
    [/^([0-9][0-9_]*)/, 10],
  ];
  // `%1010` is binary only where a value may start; after a value `%` is modulo.
  if (!afterValue) forms.splice(3, 0, [/^%([01][01_]*)/, 2]);
  for (const [re, base] of forms) {
    const m = re.exec(rest);
    if (!m) continue;
    const digits = (m[1] ?? "").replace(/_/g, "");
    // Reject trailing letters such as 12abc so they report as one bad number.
    const tail = /^[0-9A-Za-z_]*/.exec(rest.slice(m[0].length))?.[0] ?? "";
    const length = m[0].length + tail.length;
    const value = tail.length > 0 || digits === "" ? Number.NaN : Number.parseInt(digits, base);
    return { length, value, digits };
  }
  return undefined;
}
