import { createBuiltinRegistry, type InstructionDef, removeInstruction, toggleSignal, upsertInstruction } from "@sapstudio/core";
import { describe, expect, it } from "vitest";
import { diffProfiles, formatProfileDiff } from "../src/index.js";

const registry = createBuiltinRegistry();
const sap1 = registry.get("ben-eater-sap1");
const noflags = registry.get("ben-eater-sap1-noflags");

describe("diffProfiles", () => {
  it("finds nothing between a profile and itself", () => {
    expect(diffProfiles(sap1, sap1).same).toBe(true);
  });
  it("describes the flags-register change", () => {
    const d = diffProfiles(noflags, sap1);
    expect(d.signals.added).toEqual(["FI"]);
    expect(d.instructions.map((i) => `${i.mnemonic}:${i.change}`)).toEqual(
      expect.arrayContaining(["JC:added", "JZ:added", "ADD:changed", "SUB:changed"]),
    );
    const add = d.instructions.find((i) => i.mnemonic === "ADD");
    expect(add?.steps).toEqual([{ step: 4, added: ["FI"], removed: [], when: "always" }]);
    expect(d.other).toEqual(expect.arrayContaining([expect.stringContaining("flags")]));
  });
  it("merges identical differences across flag states and labels conditional ones", () => {
    const edited = toggleSignal(sap1, { kind: "instruction", mnemonic: "JC", conditional: 0 }, 1, "OI");
    const jc = diffProfiles(sap1, edited).instructions.find((i) => i.mnemonic === "JC");
    expect(jc?.steps).toEqual([{ step: 3, added: ["OI"], removed: [], when: "C=1 Z=0, C=1 Z=1" }]);
  });
  it("reports opcode changes and removals", () => {
    const lda = sap1.instructions.find((i) => i.mnemonic === "LDA");
    const edited = removeInstruction(upsertInstruction(sap1, { ...(lda as InstructionDef), opcode: 9 }, "LDA"), "HLT");
    const d = diffProfiles(sap1, edited);
    expect(d.instructions.find((i) => i.mnemonic === "LDA")?.details).toEqual(["opcode 1 -> 9"]);
    expect(d.instructions.find((i) => i.mnemonic === "HLT")?.change).toBe("removed");
    expect(formatProfileDiff(d, "a", "b")).toContain("LDA changed (opcode 1 -> 9)");
  });
});
