/**
 * @sapstudio/lang: CodeMirror 6 support for SAP assembly (highlighting,
 * completion, hover docs, diagnostics, breakpoints). Browser-only by nature,
 * but free of any app or platform code so other editors can reuse it.
 */

export { type AssistSources, sapCompletion, sapHover, toCmDiagnostics } from "./assist.js";
export {
  breakpointField,
  breakpointGutter,
  breakpointLines,
  executionLineField,
  setBreakpoints,
  setExecutionLine,
  toggleBreakpoint,
} from "./debug.js";
export { sapAsm, sapHighlightStyle } from "./language.js";
