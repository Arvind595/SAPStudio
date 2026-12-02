import { describe, expect, it } from "vitest";
import { assemble, createBuiltinRegistry, disassemble, findProfileDirective, formatListing, lexLine } from "../src/index.js";

const registry = createBuiltinRegistry();
const sap1 = registry.get("ben-eater-sap1");
const codes = (src: string) => assemble(src, sap1).diagnostics.map((d) => d.code);
const image = (src: string) => assemble(src, sap1).image;

describe("lexer", () => {
  it("reads every number form", () => {
    const values = lexLine("14, 0x0E, $0E, 0b1110, %1110, 0b0000_1110, 'A'", "t", 1)
      .tokens.filter((t) => t.kind !== "comma")
      .map((t) => t.value);
    expect(values).toEqual([14, 14, 14, 14, 14, 14, 65]);
  });
  it("treats % after a value as modulo", () => {
    const kinds = lexLine("x % 3", "t", 1).tokens.map((t) => t.kind);
    expect(kinds).toEqual(["ident", "op", "number"]);
  });
  it("splits off ; and // comments", () => {
    expect(lexLine("LDA 14 ; load", "t", 1).comment).toBe(" load");
    expect(lexLine("LDA 14 // load", "t", 1).comment).toBe(" load");
  });
  it("reports bad numbers and characters", () => {
    expect(lexLine("12abc", "t", 1).diagnostics[0]?.code).toBe("E103");
    expect(lexLine("LDA @", "t", 1).diagnostics[0]?.code).toBe("E100");
  });
});

describe("Ben-style source", () => {
  it("assembles Ben's first program", () => {
    const src = "0: LDA 14\n1: ADD 15\n2: OUT\n3: HLT\n14: 28\n15: 14";
    expect(image(src)).toEqual([0x1e, 0x2f, 0xe0, 0xf0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 28, 14]);
  });
  it("accepts hex and binary address prefixes", () => {
    expect(image("0x0E: 5")[14]).toBe(5);
  });
});

describe("modern source", () => {
  it("resolves labels, forward references, ORG, EQU and expressions", () => {
    const src = `
ONE EQU 1
start:  LDA value
        ADD value + ONE - 1
        JMP start
        ORG 14
value:  DB 2 * 3, %0001_0000 | ONE`;
    const r = assemble(src, sap1);
    expect(r.ok).toBe(true);
    expect(r.image.slice(0, 3)).toEqual([0x1e, 0x2e, 0x60]);
    expect(r.image.slice(14)).toEqual([6, 17]);
    expect(r.symbols.find((s) => s.name === "value")?.value).toBe(14);
  });
  it("supports $ for the current address", () => {
    expect(image("NOP\nJMP $")[1]).toBe(0x61);
  });
  it("stores negative data as two's complement and strings as characters", () => {
    expect(image("DB -1, 'A', \"hi\"").slice(0, 4)).toEqual([255, 65, 104, 105]);
  });
  it("supports DS with fill", () => {
    expect(image("DS 3, 7\nDB 1").slice(0, 4)).toEqual([7, 7, 7, 1]);
  });
  it("is case-insensitive for mnemonics and directives", () => {
    expect(image("lda 14\n.org 14\n.db 9")[0]).toBe(0x1e);
  });
});

describe("diagnostics", () => {
  it("suggests the closest mnemonic", () => {
    const d = assemble("LAD 14", sap1).diagnostics[0];
    expect(d?.code).toBe("E110");
    expect(d?.hint).toContain("LDA");
    expect(d?.column).toBe(1);
  });
  it("finds undefined and duplicate symbols", () => {
    expect(codes("JMP nowhere")).toContain("E120");
    expect(codes("a: NOP\na: NOP")).toContain("E121");
  });
  it("detects circular constants", () => {
    expect(codes("a EQU b\nb EQU a\nLDA a")).toContain("E122");
  });
  it("checks operand ranges", () => {
    expect(codes("LDI 16")).toContain("E130");
    expect(codes("LDI -1")).toContain("E130");
    expect(codes("DB 256")).toContain("E131");
  });
  it("checks operand presence", () => {
    expect(codes("LDA")).toContain("E111");
    expect(codes("OUT 3")).toContain("E112");
  });
  it("finds overlapping code and memory overflow", () => {
    expect(codes("0: NOP\n0: OUT")).toContain("E133");
    expect(codes("ORG 15\nDB 1, 2")).toContain("E132");
    expect(codes("16: 1")).toContain("E132");
  });
  it("requires ORG values known in pass 1", () => {
    expect(codes("ORG later\nlater: NOP")).toContain("E123");
  });
  it("rejects mnemonics as labels", () => {
    expect(codes("OUT: NOP")).toContain("E124");
  });
  it("reports unused labels as info only", () => {
    const r = assemble("unused: HLT", sap1);
    expect(r.ok).toBe(true);
    expect(r.diagnostics.map((d) => d.code)).toEqual(["I300"]);
  });
  it("warns when .profile names another profile", () => {
    const r = assemble(".profile ben-eater-sap1-noflags\nHLT", sap1, { knownProfile: (id) => registry.has(id) });
    expect(r.diagnostics.map((d) => d.code)).toContain("W200");
    expect(r.profileDirective).toBe("ben-eater-sap1-noflags");
  });
  it("keeps assembling after errors", () => {
    const r = assemble("LAD 1\nOUT\nHLT", sap1);
    expect(r.ok).toBe(false);
    expect(r.image.slice(0, 2)).toEqual([0xe0, 0xf0]);
  });
});

describe("includes", () => {
  it("expands .include through the resolver", () => {
    const files: Record<string, string> = { "lib.asm": "ORG 15\nvalue: DB 9" };
    const r = assemble('LDA value\n.include "lib.asm"', sap1, {
      resolveInclude: (path) => (files[path] ? { file: path, text: files[path] as string } : undefined),
    });
    expect(r.ok).toBe(true);
    expect(r.image[15]).toBe(9);
    expect(r.sourceMap[15]?.file).toBe("lib.asm");
  });
  it("errors without a resolver", () => {
    expect(codes('.include "x.asm"')).toContain("E140");
  });
});

describe("listing, source map and disassembly", () => {
  const src = "start: LDA 14\nOUT\nJMP start\nORG 14\nDB 7";
  const r = assemble(src, sap1);
  it("maps addresses back to lines", () => {
    expect(r.sourceMap[0]?.line).toBe(1);
    expect(r.sourceMap[14]?.line).toBe(5);
    expect(r.kinds.slice(0, 3)).toEqual(["code", "code", "code"]);
    expect(r.kinds[14]).toBe("data");
  });
  it("formats a listing", () => {
    expect(formatListing(r, sap1)).toContain("0001 1110  1E");
  });
  it("round-trips through both disassembly styles", () => {
    for (const style of ["ben", "modern"] as const) {
      const text = disassemble(r.image, sap1, { style, kinds: r.kinds });
      expect(assemble(text, sap1).image).toEqual(r.image);
    }
  });
  it("round-trips arbitrary bytes", () => {
    const bytes = Array.from({ length: 16 }, (_, i) => (i * 37 + 11) & 0xff);
    expect(assemble(disassemble(bytes, sap1), sap1).image).toEqual(bytes);
  });
  it("finds the .profile directive but ignores comments", () => {
    expect(findProfileDirective("; the .profile line\n  .profile ben-eater-sap1-noflags")).toBe("ben-eater-sap1-noflags");
    expect(findProfileDirective("; .profile nope")).toBeUndefined();
  });
});
