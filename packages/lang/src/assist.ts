/**
 * Editor assistance: autocompletion, hover documentation and diagnostics.
 *
 * Every function takes getters rather than values so the editor can keep one
 * set of extensions while the profile and the latest assembly result change.
 */
import { autocompletion, type Completion, type CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import type { Diagnostic as CmDiagnostic } from "@codemirror/lint";
import type { Extension, Text } from "@codemirror/state";
import { hoverTooltip } from "@codemirror/view";
import {
  DIRECTIVES,
  type Diagnostic,
  type InstructionDef,
  type MachineProfile,
  type SymbolInfo,
  toBin,
  toHex,
} from "@sapstudio/core";

const DIRECTIVE_DOCS: Record<string, string> = {
  ORG: "ORG addr: continue placing code/data at addr",
  DB: "DB v, v, ...: place data words (numbers, 'c', \"text\")",
  DS: "DS count[, fill]: reserve count words",
  EQU: "name EQU value: define a constant",
  PROFILE: ".profile id: choose the machine this program targets",
  INCLUDE: '.include "file": insert another source file',
};

export interface AssistSources {
  profile: () => MachineProfile;
  symbols: () => readonly SymbolInfo[];
}

function instructionInfo(profile: MachineProfile, def: InstructionDef): string {
  const enc = profile.encoding;
  const opBits = enc.kind === "packed" ? enc.opcodeBits : enc.opcodeBits;
  const operand = def.operand === "none" ? "" : def.operand === "address" ? " addr" : " value";
  const lines = [`${def.mnemonic}${operand}    opcode ${toBin(def.opcode, opBits, 0)} (${def.opcode})`];
  if (def.description) lines.push(def.description);
  const fetch = profile.microcode.fetch;
  const steps = [...fetch, ...def.steps];
  lines.push("", "Microcode:");
  steps.forEach((s, i) => {
    lines.push(`  T${i}  ${s.length ? s.join(" ") : "-"}${i < fetch.length ? "   (fetch)" : ""}`);
  });
  for (const c of def.conditional ?? []) {
    const when = Object.entries(c.when)
      .map(([f, v]) => `${f}=${v}`)
      .join(" ");
    lines.push(`  when ${when}:`);
    c.steps.forEach((s, i) => {
      lines.push(`  T${fetch.length + i}  ${s.join(" ")}`);
    });
  }
  if (def.flagsAffected?.length) lines.push("", `Sets flags: ${def.flagsAffected.join(", ")}`);
  return lines.join("\n");
}

export function sapCompletion(sources: AssistSources): Extension {
  const complete = (ctx: CompletionContext): CompletionResult | null => {
    const word = ctx.matchBefore(/\.?[A-Za-z_][A-Za-z0-9_]*/);
    if (!word || (word.from === word.to && !ctx.explicit)) return null;
    const profile = sources.profile();
    const lineText = ctx.state.doc.lineAt(ctx.pos).text;
    const before = lineText.slice(0, word.from - ctx.state.doc.lineAt(ctx.pos).from);
    // At statement position (nothing, a label or an address prefix before the word)?
    const statement = /^\s*(?:(?:[A-Za-z_][A-Za-z0-9_]*|[0-9A-Fa-fxXbB$%_]+):\s*)?$/.test(before);
    const options: Completion[] = [];
    if (statement) {
      for (const def of profile.instructions) {
        options.push({
          label: def.mnemonic,
          type: "keyword",
          detail: def.operand === "none" ? "" : def.operand,
          info: instructionInfo(profile, def),
          boost: 2,
        });
      }
      for (const key of Object.keys(DIRECTIVES)) {
        const doc = DIRECTIVE_DOCS[key];
        options.push({
          label: key === "PROFILE" || key === "INCLUDE" ? `.${key.toLowerCase()}` : key,
          type: "function",
          info: doc,
          boost: 0,
        });
      }
    } else {
      for (const s of sources.symbols()) {
        options.push({ label: s.name, type: s.kind === "label" ? "variable" : "constant", detail: String(s.value), boost: 1 });
      }
    }
    return { from: word.from, options, validFor: /^\.?[A-Za-z_][A-Za-z0-9_]*$/ };
  };
  return autocompletion({ override: [complete], icons: true });
}

export function sapHover(sources: AssistSources): Extension {
  return hoverTooltip((view, pos) => {
    const line = view.state.doc.lineAt(pos);
    const text = line.text;
    let start = pos - line.from;
    let end = start;
    while (start > 0 && /[A-Za-z0-9_.]/.test(text[start - 1] as string)) start--;
    while (end < text.length && /[A-Za-z0-9_]/.test(text[end] as string)) end++;
    if (start === end) return null;
    const word = text.slice(start, end);
    const commentAt = text.indexOf(";");
    if (commentAt >= 0 && start > commentAt) return null;
    const profile = sources.profile();
    const def = profile.instructions.find((i) => i.mnemonic.toUpperCase() === word.toUpperCase());
    const sym = sources.symbols().find((s) => s.name === word);
    const key = word.replace(/^\./, "").toUpperCase();
    let body: string | undefined;
    if (def) body = instructionInfo(profile, def);
    else if (sym)
      body = `${sym.kind} ${sym.name} = ${sym.value}  (0x${toHex(sym.value, 2)}, ${toBin(sym.value, profile.word.bits)})\ndefined on line ${sym.line}`;
    else if (DIRECTIVE_DOCS[key]) body = DIRECTIVE_DOCS[key];
    if (!body) return null;
    const content = body;
    return {
      pos: line.from + start,
      end: line.from + end,
      above: true,
      create: () => {
        const dom = document.createElement("pre");
        dom.className = "cm-sap-hover";
        dom.textContent = content;
        return { dom };
      },
    };
  });
}

/** Convert SAPStudio diagnostics for `file` into CodeMirror lint diagnostics. */
export function toCmDiagnostics(doc: Text, diagnostics: readonly Diagnostic[], file: string): CmDiagnostic[] {
  const out: CmDiagnostic[] = [];
  for (const d of diagnostics) {
    if (d.file !== file || !d.line || d.line > doc.lines) continue;
    const line = doc.line(d.line);
    const from = Math.min(line.from + Math.max(0, (d.column ?? 1) - 1), line.to);
    let to = Math.min(line.from + Math.max(0, (d.endColumn ?? (d.column ?? 1) + 1) - 1), line.to);
    if (to <= from) to = Math.min(from + 1, line.to);
    out.push({
      from,
      to: Math.max(to, from),
      severity: d.severity,
      source: d.code,
      message: d.hint ? `${d.message} (${d.hint})` : d.message,
    });
  }
  return out;
}
