/**
 * Two-pass assembler.
 *
 *   parse    every line -> ParsedLine (includes are expanded here)
 *   pass 1   assign addresses, define labels and constants
 *   pass 2   evaluate operands, encode, place words in the memory image
 *
 * The assembler never throws on bad source: everything becomes a Diagnostic and
 * as much of the program as possible is still assembled, so the editor can show
 * all problems at once.
 */
import { type Diagnostic, diag, hasErrors, type SourceRef } from "../diagnostics.js";
import { encodeInstruction, indexProfile, instructionSize } from "../profile/helpers.js";
import type { InstructionDef, MachineProfile } from "../profile/types.js";
import { closest } from "../util/text.js";
import { type EvalContext, type Expr, evaluate } from "./expression.js";
import { type ParsedLine, parseLine, type Statement } from "./parser.js";

export type WordKind = "code" | "operand" | "data" | "reserved";

export interface ListingEntry {
  file: string;
  line: number;
  source: string;
  /** Address of the first word this line produced. */
  address?: number;
  /** Words this line produced, in address order. */
  words: number[];
}

export interface SymbolInfo {
  name: string;
  value: number;
  kind: "label" | "constant";
  file: string;
  line: number;
  references: number;
}

export interface AssemblyResult {
  ok: boolean;
  profileId: string;
  /** Memory image, `profile.memory.size` words. Unused words are 0. */
  image: number[];
  /** What each word holds, undefined where nothing was placed. */
  kinds: Array<WordKind | undefined>;
  /** Source line that produced each word. */
  sourceMap: Array<SourceRef | undefined>;
  diagnostics: Diagnostic[];
  listing: ListingEntry[];
  symbols: SymbolInfo[];
  /** Profile requested by a `.profile` directive, if any. */
  profileDirective?: string;
  /** Number of words placed. */
  wordsUsed: number;
}

export interface IncludeFile {
  file: string;
  text: string;
}

export interface AssembleOptions {
  /** Name used in diagnostics and the source map. Default "main.asm". */
  file?: string;
  /** Lets `.profile` warn about ids that do not exist. */
  knownProfile?: (id: string) => boolean;
  /** Supplies `.include` files. Without it, `.include` is an error. */
  resolveInclude?: (path: string, fromFile: string) => IncludeFile | undefined;
}

const MAX_INCLUDE_DEPTH = 8;

interface SymbolEntry {
  name: string;
  kind: "label" | "constant";
  value?: number;
  expr?: Expr;
  evaluating?: boolean;
  file: string;
  line: number;
  references: number;
  /** Address of the defining line (for `$` inside constants). */
  here: number;
}

interface Placed {
  line: ParsedLine;
  statement: Statement;
  address: number;
  size: number;
  /** Listing entry index. */
  entry: number;
}

export function assemble(source: string, profile: MachineProfile, options: AssembleOptions = {}): AssemblyResult {
  const file = options.file ?? "main.asm";
  const index = indexProfile(profile);
  const mnemonics = new Set(index.byMnemonic.keys());
  const memorySize = profile.memory.size;
  const wordBits = profile.word.bits;
  const wordMask = index.wordMask;
  const diagnostics: Diagnostic[] = [];
  const listing: ListingEntry[] = [];
  let profileDirective: string | undefined;

  // ---- parse (with includes) ------------------------------------------------
  const lines: ParsedLine[] = [];
  const readFile = (text: string, name: string, depth: number) => {
    const rows = text.split(/\r?\n/);
    rows.forEach((row, n) => {
      const parsed = parseLine(row, name, n + 1, mnemonics);
      diagnostics.push(...parsed.diagnostics);
      lines.push(parsed);
      const st = parsed.statement;
      if (st?.kind !== "include") return;
      const where = { file: name, line: n + 1, column: st.start + 1, endColumn: st.end + 1 };
      if (depth >= MAX_INCLUDE_DEPTH) {
        diagnostics.push(diag("E141", `includes nested more than ${MAX_INCLUDE_DEPTH} deep`, where));
        return;
      }
      const included = options.resolveInclude?.(st.path, name);
      if (!included) {
        diagnostics.push(
          diag(
            "E140",
            options.resolveInclude ? `cannot find include file '${st.path}'` : ".include is not available here",
            where,
          ),
        );
        return;
      }
      readFile(included.text, included.file, depth + 1);
    });
  };
  readFile(source, file, 0);

  // ---- pass 1: addresses and symbols ------------------------------------------
  const symbols = new Map<string, SymbolEntry>();
  const placed: Placed[] = [];
  let pc = 0;

  const define = (entry: SymbolEntry, start: number, end: number) => {
    const existing = symbols.get(entry.name);
    if (existing) {
      diagnostics.push(
        diag("E121", `'${entry.name}' is already defined at ${existing.file}:${existing.line}`, {
          file: entry.file,
          line: entry.line,
          column: start + 1,
          endColumn: end + 1,
        }),
      );
      return;
    }
    symbols.set(entry.name, entry);
  };

  // Evaluate with only what is known so far (pass 1) or everything (pass 2).
  const makeContext = (line: ParsedLine, here: number, phase: 1 | 2): EvalContext => ({
    here,
    file: line.file,
    line: line.line,
    report: (d) => diagnostics.push(d),
    lookup: (name, expr) => resolveSymbol(name, expr, line, phase),
  });

  const resolveSymbol = (name: string, expr: Expr, line: ParsedLine, phase: 1 | 2): number | undefined => {
    const sym = symbols.get(name);
    const where = { file: line.file, line: line.line, column: expr.start + 1, endColumn: expr.end + 1 };
    if (!sym) {
      if (phase === 2) {
        const suggestion = closest(name, symbols.keys());
        diagnostics.push(
          diag("E120", `'${name}' is not defined`, { ...where, ...(suggestion ? { hint: `did you mean ${suggestion}?` } : {}) }),
        );
      }
      return undefined;
    }
    if (phase === 2) sym.references++;
    if (sym.value !== undefined) return sym.value;
    if (!sym.expr) return undefined;
    if (sym.evaluating) {
      diagnostics.push(diag("E122", `constant '${name}' depends on itself`, where));
      return undefined;
    }
    sym.evaluating = true;
    const ctx: EvalContext = {
      here: sym.here,
      file: sym.file,
      line: sym.line,
      report: (d) => diagnostics.push(d),
      lookup: (n, e) => resolveSymbol(n, e, { ...line, file: sym.file, line: sym.line }, phase),
    };
    const value = evaluate(sym.expr, ctx);
    sym.evaluating = false;
    if (value !== undefined) sym.value = value;
    return value;
  };

  const requireNow = (expr: Expr, line: ParsedLine, what: string): number | undefined => {
    const value = evaluate(expr, makeContext(line, pc, 1));
    if (value === undefined) {
      diagnostics.push(
        diag("E123", `${what} must use only numbers and symbols defined above it`, {
          file: line.file,
          line: line.line,
          column: expr.start + 1,
          endColumn: expr.end + 1,
        }),
      );
    }
    return value;
  };

  for (const line of lines) {
    const entry = listing.push({ file: line.file, line: line.line, source: line.text, words: [] }) - 1;
    if (line.address) {
      const { value, start, end } = line.address;
      if (value < 0 || value >= memorySize) {
        diagnostics.push(
          diag("E132", `address ${value} is outside the ${memorySize}-word memory`, {
            file: line.file,
            line: line.line,
            column: start + 1,
            endColumn: end + 1,
          }),
        );
      }
      pc = value;
    }
    if (line.label) {
      define(
        { name: line.label.name, kind: "label", value: pc, file: line.file, line: line.line, references: 0, here: pc },
        line.label.start,
        line.label.end,
      );
    }
    const st = line.statement;
    if (!st) continue;
    switch (st.kind) {
      case "equ":
        define(
          { name: st.name, kind: "constant", expr: st.expr, file: line.file, line: line.line, references: 0, here: pc },
          st.nameStart,
          st.nameEnd,
        );
        break;
      case "org": {
        const value = requireNow(st.expr, line, "ORG");
        if (value !== undefined) pc = value;
        break;
      }
      case "profile":
        profileDirective = st.id;
        if (options.knownProfile && !options.knownProfile(st.id)) {
          diagnostics.push(
            diag("W201", `unknown profile '${st.id}'`, {
              file: line.file,
              line: line.line,
              column: st.start + 1,
              endColumn: st.end + 1,
            }),
          );
        } else if (st.id !== profile.id) {
          diagnostics.push(
            diag("W200", `source asks for profile '${st.id}' but '${profile.id}' is selected`, {
              file: line.file,
              line: line.line,
              column: st.start + 1,
              endColumn: st.end + 1,
              hint: `switch the profile to ${st.id}`,
            }),
          );
        }
        break;
      case "include":
        break;
      case "instruction": {
        const def = index.byMnemonic.get(st.mnemonic) as InstructionDef;
        const size = instructionSize(profile, def);
        placed.push({ line, statement: st, address: pc, size, entry });
        pc += size;
        break;
      }
      case "data": {
        const size = st.items.reduce((n, item) => n + (item.kind === "string" ? item.text.length : 1), 0);
        placed.push({ line, statement: st, address: pc, size, entry });
        pc += size;
        break;
      }
      case "reserve": {
        const count = requireNow(st.count, line, "DS");
        if (count === undefined) break;
        if (count < 0) {
          diagnostics.push(
            diag("E130", "DS count cannot be negative", {
              file: line.file,
              line: line.line,
              column: st.start + 1,
              endColumn: st.end + 1,
            }),
          );
          break;
        }
        placed.push({ line, statement: st, address: pc, size: count, entry });
        pc += count;
        break;
      }
    }
  }

  // ---- pass 2: encode and place ------------------------------------------------
  const image = new Array<number>(memorySize).fill(0);
  const kinds = new Array<WordKind | undefined>(memorySize).fill(undefined);
  const sourceMap = new Array<SourceRef | undefined>(memorySize).fill(undefined);
  let wordsUsed = 0;

  const dataMin = -(2 ** (wordBits - 1));

  for (const p of placed) {
    const { line, statement: st } = p;
    const at = (start: number, end: number) => ({ file: line.file, line: line.line, column: start + 1, endColumn: end + 1 });
    const words: Array<{ value: number; kind: WordKind }> = [];

    if (st.kind === "instruction") {
      const def = index.byMnemonic.get(st.mnemonic) as InstructionDef;
      let operand = 0;
      if (def.operand === "none" && st.operand) {
        diagnostics.push(diag("E112", `${def.mnemonic} takes no operand`, at(st.operand.start, st.operand.end)));
      } else if (def.operand !== "none" && !st.operand) {
        diagnostics.push(
          diag("E111", `${def.mnemonic} needs ${def.operand === "address" ? "an address" : "a value"}`, at(st.start, st.end)),
        );
      } else if (st.operand) {
        const value = evaluate(st.operand, makeContext(line, p.address, 2));
        if (value !== undefined) {
          const range = at(st.operand.start, st.operand.end);
          if (value < 0 || value > index.operandMax) {
            diagnostics.push(
              diag("E130", `${def.mnemonic} operand ${value} does not fit (allowed 0..${index.operandMax})`, {
                ...range,
                hint:
                  def.operand === "immediate" && value < 0
                    ? "negative immediates cannot be loaded; store the value in memory and use LDA"
                    : undefined,
              }),
            );
          } else if (def.operand === "address" && value >= memorySize) {
            diagnostics.push(diag("E132", `address ${value} is outside the ${memorySize}-word memory`, range));
          } else {
            operand = value;
          }
        }
      }
      encodeInstruction(profile, def, operand).forEach((value, i) => {
        words.push({ value, kind: i === 0 ? "code" : "operand" });
      });
    } else if (st.kind === "data") {
      let offset = 0;
      for (const item of st.items) {
        if (item.kind === "string") {
          for (const ch of item.text) words.push({ value: (ch.codePointAt(0) ?? 0) & wordMask, kind: "data" });
          offset += item.text.length;
          continue;
        }
        const value = evaluate(item.expr, makeContext(line, p.address + offset, 2));
        offset++;
        if (value === undefined) {
          words.push({ value: 0, kind: "data" });
          continue;
        }
        if (value < dataMin || value > wordMask) {
          diagnostics.push(
            diag(
              "E131",
              `${value} does not fit in one ${wordBits}-bit word (allowed ${dataMin}..${wordMask})`,
              at(item.expr.start, item.expr.end),
            ),
          );
        }
        words.push({ value: value & wordMask, kind: "data" });
      }
    } else if (st.kind === "reserve") {
      let fill = 0;
      if (st.fill) {
        const v = evaluate(st.fill, makeContext(line, p.address, 2));
        if (v !== undefined) fill = v & wordMask;
      }
      for (let i = 0; i < p.size; i++) words.push({ value: fill, kind: "reserved" });
    }

    const entry = listing[p.entry] as ListingEntry;
    entry.address = p.address;
    let reportedOverflow = false;
    words.forEach((w, i) => {
      const address = p.address + i;
      entry.words.push(w.value);
      if (address < 0 || address >= memorySize) {
        if (!reportedOverflow) {
          diagnostics.push(
            diag("E132", `program runs past the end of the ${memorySize}-word memory (address ${address})`, {
              ...at(st.start, st.end),
              hint: "remove code or data, or choose a profile with more memory",
            }),
          );
          reportedOverflow = true;
        }
        return;
      }
      const owner = sourceMap[address];
      if (owner) {
        diagnostics.push(diag("E133", `address ${address} is already used by ${owner.file}:${owner.line}`, at(st.start, st.end)));
        return;
      }
      image[address] = w.value;
      kinds[address] = w.kind;
      sourceMap[address] = { file: line.file, line: line.line };
      wordsUsed++;
    });
  }

  // ---- constants nobody used still get evaluated (reports their errors, fills the symbol table)
  for (const sym of symbols.values()) {
    if (sym.kind !== "constant" || sym.value !== undefined || !sym.expr) continue;
    const line = lines.find((l) => l.file === sym.file && l.line === sym.line);
    if (!line) continue;
    const refs = sym.references;
    resolveSymbol(sym.name, { kind: "sym", name: sym.name, start: 0, end: 0 }, line, 2);
    sym.references = refs;
  }

  // ---- info: unused labels -------------------------------------------------------
  for (const sym of symbols.values()) {
    if (sym.kind === "label" && sym.references === 0) {
      const line = lines.find((l) => l.file === sym.file && l.line === sym.line);
      diagnostics.push(
        diag("I300", `label '${sym.name}' is never used`, {
          file: sym.file,
          line: sym.line,
          column: (line?.label?.start ?? 0) + 1,
          endColumn: (line?.label?.end ?? 0) + 1,
        }),
      );
    }
  }

  diagnostics.sort((a, b) => (a.file === b.file ? (a.line ?? 0) - (b.line ?? 0) : 0));

  return {
    ok: !hasErrors(diagnostics),
    profileId: profile.id,
    image,
    kinds,
    sourceMap,
    diagnostics,
    listing,
    symbols: [...symbols.values()]
      .filter((s) => s.value !== undefined)
      .map((s) => ({
        name: s.name,
        value: s.value as number,
        kind: s.kind,
        file: s.file,
        line: s.line,
        references: s.references,
      })),
    profileDirective,
    wordsUsed,
  };
}
