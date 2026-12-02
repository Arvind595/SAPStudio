import { builtinProfiles, profileSchema } from "@sapstudio/profiles";
import Ajv from "ajv";
import { describe, expect, it } from "vitest";
import { createBuiltinRegistry, mergeProfiles, ProfileRegistry, validateProfile } from "../src/index.js";

const registry = createBuiltinRegistry();

describe("built-in profiles", () => {
  it("all match the JSON Schema", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const check = ajv.compile(profileSchema);
    for (const doc of builtinProfiles) {
      const ok = check(doc);
      expect(ok, JSON.stringify(check.errors)).toBe(true);
    }
  });
  it("all resolve and validate", () => {
    for (const summary of registry.list()) {
      expect(registry.resolve(summary.id).diagnostics).toEqual([]);
    }
  });
  it("stock profile has Ben's 11 instructions", () => {
    const p = registry.get("ben-eater-sap1");
    expect(p.instructions.map((i) => i.mnemonic)).toEqual([
      "NOP",
      "LDA",
      "ADD",
      "SUB",
      "STA",
      "LDI",
      "JMP",
      "JC",
      "JZ",
      "OUT",
      "HLT",
    ]);
    expect(p.signals).toHaveLength(16);
  });
});

describe("extends", () => {
  it("removes, replaces and inherits entries", () => {
    const p = registry.get("ben-eater-sap1-noflags");
    expect(p.flags).toEqual([]);
    expect(p.signals.map((s) => s.name)).not.toContain("FI");
    expect(p.instructions.map((i) => i.mnemonic)).not.toContain("JC");
    expect(p.instructions.find((i) => i.mnemonic === "ADD")?.steps.at(-1)).toEqual(["EO", "AI"]);
    expect(p.microcode.eeprom.address.flags).toEqual({});
    expect(p.microcode.eeprom.address.step).toEqual([0, 1, 2]);
  });
  it("null deletes keys, arrays replace", () => {
    expect(mergeProfiles({ a: { x: 1, y: 2 }, list: [1, 2] }, { a: { x: null }, list: [3] })).toEqual({ a: { y: 2 }, list: [3] });
  });
  it("adds instructions in a child profile", () => {
    const reg = createBuiltinRegistry();
    reg.add({
      id: "with-out-b",
      extends: "ben-eater-sap1",
      instructions: [
        {
          mnemonic: "LDB",
          opcode: 9,
          operand: "address",
          steps: [
            ["IO", "MI"],
            ["RO", "BI"],
          ],
        },
      ],
    });
    const p = reg.get("with-out-b");
    expect(p.instructions.find((i) => i.mnemonic === "LDB")?.opcode).toBe(9);
  });
  it("reports unknown parents and loops", () => {
    const reg = new ProfileRegistry([
      { id: "a", extends: "b" },
      { id: "b", extends: "a" },
      { id: "c", extends: "missing" },
    ]);
    expect(reg.resolve("a").diagnostics[0]?.code).toBe("P402");
    expect(reg.resolve("c").diagnostics[0]?.code).toBe("P401");
  });
});

describe("validation", () => {
  // biome-ignore lint/suspicious/noExplicitAny: tests mutate deep fields of a cloned profile
  const base = () => JSON.parse(JSON.stringify(registry.get("ben-eater-sap1"))) as Record<string, any>;
  const codes = (doc: unknown) => validateProfile(doc).diagnostics.map((d) => d.code);

  it("catches unknown signals in microcode", () => {
    const doc = base();
    doc.instructions[1].steps[0] = ["IO", "XX"];
    expect(codes(doc)).toContain("P404");
  });
  it("catches duplicate opcodes and bits", () => {
    const doc = base();
    doc.instructions[2].opcode = 1;
    doc.signals[1].bit = 15;
    expect(codes(doc)).toEqual(expect.arrayContaining(["P403"]));
  });
  it("catches opcodes that do not fit", () => {
    const doc = base();
    doc.instructions[0].opcode = 16;
    expect(codes(doc)).toContain("P405");
  });
  it("catches conditionals on unknown flags", () => {
    const doc = base();
    doc.instructions[7].conditional[0].when = { Q: 1 };
    expect(codes(doc)).toContain("P406");
  });
  it("catches flags without an EEPROM address line", () => {
    const doc = base();
    delete doc.microcode.eeprom.address.flags.Z;
    expect(codes(doc)).toContain("P406");
  });
  it("catches instructions longer than the step slots", () => {
    const doc = base();
    doc.instructions[1].steps = Array.from({ length: 7 }, () => ["IO", "MI"]);
    expect(codes(doc)).toContain("P407");
  });
});
