/**
 * Diagnostics shared by every SAPStudio tool.
 *
 * Every message has a stable code so docs, tests and the UI can refer to it.
 * The full table with explanations is in docs/errors.md. When adding a code,
 * add it to `DIAGNOSTIC_CODES` and to docs/errors.md in the same change.
 *
 * Code ranges:
 *   E1xx  assembler errors          W2xx  assembler warnings      I3xx  assembler info
 *   P4xx  profile validation        M5xx  microcode lint (in @sapstudio/microcode)
 */

export type Severity = "error" | "warning" | "info";

export interface SourceRef {
  /** File name as given to the assembler (e.g. "main.asm"). */
  file: string;
  /** 1-based line number. */
  line: number;
}

export interface Diagnostic {
  code: string;
  severity: Severity;
  message: string;
  /** Location in source, when the diagnostic comes from source text. */
  file?: string;
  line?: number;
  /** 1-based column of the first character. */
  column?: number;
  /** 1-based column just past the last character. */
  endColumn?: number;
  /** Optional suggestion, e.g. "did you mean LDA?". */
  hint?: string;
  /** Microcode lint: the table cell the problem is in (flags index, opcode, step from T0). */
  microcode?: { opcode: number; flagsIndex: number; step: number };
}

export const DIAGNOSTIC_CODES = {
  E100: "Unexpected character",
  E101: "Unexpected token",
  E102: "Unterminated string or character literal",
  E103: "Invalid number",
  E104: "Invalid expression",
  E110: "Unknown mnemonic or directive",
  E111: "Missing operand",
  E112: "Unexpected operand",
  E113: "Wrong number of arguments for directive",
  E120: "Undefined symbol",
  E121: "Duplicate symbol",
  E122: "Circular constant definition",
  E123: "Value must be known in the first pass",
  E124: "Invalid label name",
  E130: "Operand out of range",
  E131: "Data value out of range",
  E132: "Address outside memory",
  E133: "Memory location already used",
  E134: "Division by zero",
  E140: "Include not available",
  E141: "Include nested too deeply",
  W200: "Source asks for a different profile",
  W201: "Unknown profile in .profile directive",
  I300: "Label is never used",
  P400: "Profile structure is invalid",
  P401: "Unknown base profile",
  P402: "Circular profile inheritance",
  P403: "Duplicate name or value",
  P404: "Unknown signal in microcode",
  P405: "Value out of range",
  P406: "Unknown flag",
  P407: "Too many steps for the step slots",
  M500: "Bus contention: more than one module drives the bus",
  M501: "A register latches the bus while nothing drives it",
  M502: "Instruction needs more steps than the step counter allows",
  M503: "Opcode has no instruction (runs as NOP)",
  M504: "Jump and count-up in the same step",
  M505: "Fetch does not load the instruction register",
} as const;

export type DiagnosticCode = keyof typeof DIAGNOSTIC_CODES;

export function severityOf(code: string): Severity {
  if (code.startsWith("W")) return "warning";
  if (code.startsWith("I")) return "info";
  return "error";
}

/** Build a diagnostic, filling severity from the code. */
export function diag(code: DiagnosticCode, message: string, where: Partial<Diagnostic> = {}): Diagnostic {
  return { code, severity: severityOf(code), message, ...where };
}

export function hasErrors(diagnostics: readonly Diagnostic[]): boolean {
  return diagnostics.some((d) => d.severity === "error");
}

/** "main.asm:3:5: error E110: Unknown mnemonic 'LAD' (did you mean LDA?)" */
export function formatDiagnostic(d: Diagnostic): string {
  const where = d.file ? `${d.file}:${d.line ?? 0}:${d.column ?? 1}: ` : "";
  const hint = d.hint ? ` (${d.hint})` : "";
  return `${where}${d.severity} ${d.code}: ${d.message}${hint}`;
}
