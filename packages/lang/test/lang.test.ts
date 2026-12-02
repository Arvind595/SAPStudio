import { EditorState, Text } from "@codemirror/state";
import { assemble, createBuiltinRegistry } from "@sapstudio/core";
import { describe, expect, it } from "vitest";
import { breakpointGutter, breakpointLines, setBreakpoints, toCmDiagnostics, toggleBreakpoint } from "../src/index.js";

const profile = createBuiltinRegistry().get("ben-eater-sap1");

describe("diagnostics bridge", () => {
  it("maps line/column diagnostics to document offsets", () => {
    const source = "OUT\n  LAD 3";
    const doc = Text.of(source.split("\n"));
    const [d] = toCmDiagnostics(doc, assemble(source, profile).diagnostics, "main.asm");
    expect(d?.from).toBe(4 + 2);
    expect(d?.to).toBe(4 + 5);
    expect(d?.severity).toBe("error");
    expect(d?.message).toContain("did you mean LDA?");
  });
  it("ignores diagnostics from other files", () => {
    const doc = Text.of(["NOP"]);
    expect(
      toCmDiagnostics(doc, [{ code: "E110", severity: "error", message: "x", file: "lib.asm", line: 1 }], "main.asm"),
    ).toEqual([]);
  });
});

describe("breakpoints", () => {
  it("toggles, replaces and follows edits", () => {
    let state = EditorState.create({ doc: "NOP\nOUT\nHLT", extensions: breakpointGutter() });
    state = state.update({ effects: toggleBreakpoint.of({ pos: state.doc.line(2).from }) }).state;
    expect(breakpointLines(state)).toEqual([2]);
    state = state.update({ changes: { from: 0, insert: "; comment\n" } }).state;
    expect(breakpointLines(state)).toEqual([3]);
    state = state.update({ effects: toggleBreakpoint.of({ pos: state.doc.line(3).from }) }).state;
    expect(breakpointLines(state)).toEqual([]);
    state = state.update({ effects: setBreakpoints.of([state.doc.line(1).from, state.doc.line(4).from]) }).state;
    expect(breakpointLines(state)).toEqual([1, 4]);
  });
});
