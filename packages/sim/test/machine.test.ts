import { assemble, createBuiltinRegistry } from "@sapstudio/core";
import { describe, expect, it } from "vitest";
import { Machine } from "../src/index.js";

const registry = createBuiltinRegistry();
const sap1 = registry.get("ben-eater-sap1");

function machineFor(src: string, profile = sap1): Machine {
  const r = assemble(src, profile);
  expect(r.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  const m = new Machine(profile);
  m.load(r.image);
  return m;
}

describe("instruction behaviour", () => {
  it("fetches in two steps and pads to five", () => {
    const m = machineFor("LDA 15\nORG 15\nDB 9");
    const ticks = m.stepInstruction();
    expect(ticks.map((t) => t.signals)).toEqual([["MI", "CO"], ["RO", "II", "CE"], ["MI", "IO"], ["RO", "AI"], []]);
    expect(m.state.a).toBe(9);
    expect(m.state.pc).toBe(1);
  });
  it("adds and sets carry and zero", () => {
    const m = machineFor("LDA 14\nADD 15\nHLT\nORG 14\nDB 200, 56");
    m.run({ maxCycles: 100 });
    expect(m.state.a).toBe(0);
    expect(m.flagValues()).toEqual({ C: 1, Z: 1 });
  });
  it("subtracts with carry meaning 'no borrow'", () => {
    const m = machineFor("LDA 14\nSUB 15\nHLT\nORG 14\nDB 5, 3");
    m.run({ maxCycles: 100 });
    expect(m.state.a).toBe(2);
    expect(m.flagValues()).toEqual({ C: 1, Z: 0 });
    const n = machineFor("LDA 14\nSUB 15\nHLT\nORG 14\nDB 3, 5");
    n.run({ maxCycles: 100 });
    expect(n.state.a).toBe(254);
    expect(n.flagValues().C).toBe(0);
  });
  it("stores, loads immediates and outputs", () => {
    const m = machineFor("LDI 7\nSTA 15\nOUT\nHLT");
    const r = m.run({ maxCycles: 100 });
    expect(m.state.ram[15]).toBe(7);
    expect(r.outputs).toEqual([7]);
    expect(r.reason).toBe("halted");
  });
  it("takes JC/JZ only when the flag is set", () => {
    const m = machineFor("LDA 15\nADD 15\nJZ 5\nOUT\nHLT\nLDI 1\nOUT\nHLT\nORG 15\nDB 0");
    expect(m.run({ maxCycles: 200 }).outputs).toEqual([1]);
  });
});

describe("clock and debugging", () => {
  it("halts without latching anything in the HLT step", () => {
    const m = machineFor("HLT");
    m.run({ maxCycles: 50 });
    expect(m.state.halted).toBe(true);
    expect(m.state.pc).toBe(1);
    expect(m.tick().halted).toBe(true);
  });
  it("stops at breakpoints before fetching", () => {
    const m = machineFor("NOP\nNOP\nloop: OUT\nJMP loop");
    const r = m.run({ maxCycles: 1000, breakpoints: new Set([2]) });
    expect(r.reason).toBe("breakpoint");
    expect(m.state.pc).toBe(2);
    expect(m.state.step).toBe(0);
    // Continuing runs past the breakpoint it is sitting on.
    expect(m.run({ maxCycles: 3, breakpoints: new Set([2]) }).reason).toBe("limit");
  });
  it("reset keeps RAM", () => {
    const m = machineFor("LDI 3\nSTA 15\nHLT");
    m.run({ maxCycles: 100 });
    m.reset();
    expect(m.state.ram[15]).toBe(3);
    expect(m.state.halted).toBe(false);
    expect(m.state.pc).toBe(0);
  });
  it("snapshot/restore supports stepping back", () => {
    const m = machineFor("LDI 3\nOUT\nHLT");
    const before = m.snapshot();
    m.stepInstruction();
    expect(m.state.a).toBe(3);
    m.restore(before);
    expect(m.state.a).toBe(0);
  });
  it("reports bus contention from bad microcode", () => {
    const reg = createBuiltinRegistry();
    reg.add({
      id: "fight",
      extends: "ben-eater-sap1",
      instructions: [{ mnemonic: "OUT", opcode: 14, operand: "none", steps: [["AO", "RO", "OI"]] }],
    });
    const m = machineFor("OUT", reg.get("fight"));
    const ticks = m.stepInstruction();
    expect(ticks[2]?.contention).toBe(true);
    expect(ticks[2]?.drivers.sort()).toEqual(["AO", "RO"]);
  });
});
