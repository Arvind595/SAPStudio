/**
 * @sapstudio/core: profiles, assembler and disassembler.
 *
 * This package must stay free of DOM, Node and Tauri APIs so it runs unchanged
 * in the desktop app, the browser, the CLI and tests. See docs/architecture.md.
 */

export {
  type AssembleOptions,
  type AssemblyResult,
  assemble,
  type IncludeFile,
  type ListingEntry,
  type SymbolInfo,
  type WordKind,
} from "./asm/assembler.js";
export { type DisassembleOptions, type DisassemblyLine, disassemble, disassembleLines } from "./asm/disassembler.js";
export { type EvalContext, type Expr, evaluate, parseExpression, symbolsIn } from "./asm/expression.js";
export { type LexedLine, lexLine, type Token, type TokenKind } from "./asm/lexer.js";
export { formatListing } from "./asm/listing.js";
export {
  type DataItem,
  DIRECTIVES,
  findProfileDirective,
  isDirective,
  type ParsedLine,
  parseLine,
  type Statement,
} from "./asm/parser.js";
export * from "./diagnostics.js";
export {
  addConditional,
  cloneProfile,
  conditionalIndexFor,
  freeOpcodes,
  getSteps,
  insertStep,
  removeConditional,
  removeInstruction,
  removeStep,
  type StepTarget,
  setSteps,
  targetForCell,
  toggleSignal,
  upsertInstruction,
} from "./profile/edit.js";
export {
  type Decoded,
  decodeInstruction,
  encodeInstruction,
  indexProfile,
  instructionSize,
  opcodeOf,
  type ProfileIndex,
} from "./profile/helpers.js";
export {
  createBuiltinRegistry,
  DEFAULT_PROFILE_ID,
  ProfileRegistry,
  type ProfileSummary,
  type ResolveResult,
} from "./profile/registry.js";
export { mergeProfiles } from "./profile/resolve.js";
export * from "./profile/types.js";
export { type ValidationResult, validateProfile } from "./profile/validate.js";
export { createVariantDocument, jsonEqual, sameMachine, type VariantMeta } from "./profile/variant.js";

export { closest, editDistance, hexDigitsFor, toBin, toHex, toSigned } from "./util/text.js";

/** SAPStudio version, kept in step with the root package.json by release-please. */
export const SAPSTUDIO_VERSION = "0.2.0"; // x-release-please-version
