import { describe, expect, it } from "vitest";
import {
  addConditional,
  createBuiltinRegistry,
  createVariantDocument,
  freeOpcodes,
  getSteps,
  type InstructionDef,
  insertStep,
  type MachineProfile,
  mergeProfiles,
  removeConditional,
  removeInstruction,
  removeStep,
  sameMachine,
  targetForCell,
  toggleSignal,
  upsertInstruction,
  validateProfile,
} from "../src/index.js";

const registry = createBuiltinRegistry();
const sap1 = registry.get("ben-eater-sap1");
const lda = { kind: "instruction", mnemonic: "LDA" } as const;

describe("editing microcode", () => {
  it("toggles a signal on and off without touching the input", () => {
    const on = toggleSignal(sap1, lda, 1, "CE");
    expect(getSteps(on, lda)[1]).toEqual(["RO", "AI", "CE"]);
    expect(getSteps(sap1, lda)[1]).toEqual(["RO", "AI"]);
    expect(getSteps(toggleSignal(on, lda, 1, "CE"), lda)).toEqual(getSteps(sap1, lda));
  });
  it("sorts signals by control-word bit and extends steps on demand", () => {
    const p = toggleSignal(sap1, lda, 2, "OI");
    expect(getSteps(p, lda)).toEqual([["IO", "MI"], ["RO", "AI"], ["OI"]]);
  });
  it("drops trailing empty steps", () => {
    const p = toggleSignal(toggleSignal(sap1, lda, 3, "OI"), lda, 3, "OI");
    expect(getSteps(p, lda)).toHaveLength(2);
  });
  it("edits the shared fetch steps", () => {
    const p = toggleSignal(sap1, { kind: "fetch" }, 0, "HLT");
    expect(p.microcode.fetch[0]).toEqual(["HLT", "MI", "CO"]);
  });
  it("inserts and removes steps", () => {
    const inserted = insertStep(sap1, lda, 0);
    expect(getSteps(inserted, lda)).toEqual([[], ["IO", "MI"], ["RO", "AI"]]);
    expect(getSteps(removeStep(inserted, lda, 0), lda)).toEqual(getSteps(sap1, lda));
  });
  it("adds, renames and removes instructions", () => {
    const added = upsertInstruction(sap1, {
      mnemonic: "ldb",
      opcode: 9,
      operand: "address",
      steps: [
        ["IO", "MI"],
        ["RO", "BI"],
      ],
    });
    expect(added.instructions.at(-1)?.mnemonic).toBe("LDB");
    expect(freeOpcodes(added)).toEqual([10, 11, 12, 13]);
    const renamed = upsertInstruction(added, { ...(added.instructions.at(-1) as InstructionDef), mnemonic: "LDB2" }, "LDB");
    expect(renamed.instructions.map((i) => i.mnemonic)).toContain("LDB2");
    expect(renamed.instructions.map((i) => i.mnemonic)).not.toContain("LDB");
    expect(removeInstruction(renamed, "ldb2").instructions).toHaveLength(sap1.instructions.length);
    expect(validateProfile(added).diagnostics).toEqual([]);
  });
  it("adds and removes conditional variants", () => {
    const { profile, index } = addConditional(sap1, "JMP", { Z: 0 });
    expect(index).toBe(0);
    expect(profile.instructions.find((i) => i.mnemonic === "JMP")?.conditional?.[0]?.steps).toEqual([["IO", "J"]]);
    expect(removeConditional(profile, "JMP", 0).instructions.find((i) => i.mnemonic === "JMP")?.conditional).toBeUndefined();
  });
  it("maps table cells to fetch, default or conditional steps", () => {
    expect(targetForCell(sap1, "JC", 0, 1)).toEqual({ target: { kind: "fetch" }, step: 1 });
    expect(targetForCell(sap1, "JC", 0, 2)).toEqual({
      target: { kind: "instruction", mnemonic: "JC", conditional: undefined },
      step: 0,
    });
    // flags index bit 0 = C
    expect(targetForCell(sap1, "JC", 1, 2)).toEqual({ target: { kind: "instruction", mnemonic: "JC", conditional: 0 }, step: 0 });
  });
});

describe("variant documents", () => {
  const roundTrip = (edited: MachineProfile) => {
    const doc = createVariantDocument(sap1, edited, { id: "my-variant", name: "My variant" });
    const resolved = validateProfile(mergeProfiles(sap1, doc));
    expect(resolved.diagnostics).toEqual([]);
    expect(sameMachine(resolved.profile as MachineProfile, edited)).toBe(true);
    return doc;
  };

  it("writes nothing but identity for an unchanged profile", () => {
    expect(roundTrip(sap1)).toEqual({ id: "my-variant", extends: "ben-eater-sap1", name: "My variant", version: "1.0.0" });
  });
  it("writes only the changed instruction", () => {
    const doc = roundTrip(toggleSignal(sap1, lda, 2, "OI"));
    expect(doc.instructions).toEqual([{ ...sap1.instructions[1], steps: [["IO", "MI"], ["RO", "AI"], ["OI"]] }]);
    expect(doc.microcode).toBeUndefined();
  });
  it("records removed instructions and conditionals", () => {
    const edited = removeInstruction(removeConditional(sap1, "JC", 0), "JZ");
    const doc = roundTrip(edited);
    expect(doc.instructions).toEqual(expect.arrayContaining([{ mnemonic: "JZ", remove: true }]));
  });
  it("records fetch changes as a microcode diff", () => {
    const doc = roundTrip(toggleSignal(sap1, { kind: "fetch" }, 1, "OI"));
    expect(doc.microcode).toEqual({
      fetch: [
        ["CO", "MI"],
        ["RO", "II", "OI", "CE"],
      ],
    });
  });
  it("round-trips a larger set of edits", () => {
    let p = upsertInstruction(sap1, {
      mnemonic: "LDB",
      opcode: 9,
      operand: "address",
      description: "Load B",
      steps: [
        ["IO", "MI"],
        ["RO", "BI"],
      ],
    });
    p = addConditional(p, "LDB", { C: 1 }).profile;
    p = toggleSignal(p, { kind: "instruction", mnemonic: "LDB", conditional: 0 }, 2, "OI");
    p = insertStep(p, { kind: "instruction", mnemonic: "ADD" }, 1);
    roundTrip(p);
  });
  it("registers and resolves like any other profile", () => {
    const reg = createBuiltinRegistry();
    reg.add(createVariantDocument(sap1, toggleSignal(sap1, lda, 2, "OI"), { id: "v2", name: "V2" }));
    expect(reg.resolve("v2").diagnostics).toEqual([]);
  });
});
