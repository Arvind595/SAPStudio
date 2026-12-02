import { createBuiltinRegistry } from "@sapstudio/core";
import { describe, expect, it } from "vitest";
import {
  buildDisplayEeprom,
  buildEepromImages,
  buildMicrocodeTable,
  displayDigits,
  generateArduinoSketch,
  lintMicrocode,
  signalsIn,
} from "../src/index.js";

const registry = createBuiltinRegistry();
const sap1 = registry.get("ben-eater-sap1");

// Ben's control word bits (from his microcode sketch): HLT=15 ... FI=0
const W = {
  HLT: 1 << 15,
  MI: 1 << 14,
  RI: 1 << 13,
  RO: 1 << 12,
  IO: 1 << 11,
  II: 1 << 10,
  AI: 1 << 9,
  AO: 1 << 8,
  EO: 1 << 7,
  SU: 1 << 6,
  BI: 1 << 5,
  OI: 1 << 4,
  CE: 1 << 3,
  CO: 1 << 2,
  J: 1 << 1,
  FI: 1,
};

describe("microcode table", () => {
  const t = buildMicrocodeTable(sap1);
  it("matches Ben's microcode", () => {
    const fetch = [W.MI | W.CO, W.RO | W.II | W.CE];
    expect(t.words[0]?.[1]).toEqual([...fetch, W.IO | W.MI, W.RO | W.AI, 0, 0, 0, 0]); // LDA
    expect(t.words[0]?.[3]).toEqual([...fetch, W.IO | W.MI, W.RO | W.BI, W.EO | W.AI | W.SU | W.FI, 0, 0, 0]); // SUB
    expect(t.words[0]?.[15]?.[2]).toBe(W.HLT);
  });
  it("applies conditional jumps per flag state", () => {
    // flags index: bit0 = C, bit1 = Z
    expect(t.words[0]?.[7]?.[2]).toBe(0);
    expect(t.words[1]?.[7]?.[2]).toBe(W.IO | W.J); // JC with C=1
    expect(t.words[2]?.[8]?.[2]).toBe(W.IO | W.J); // JZ with Z=1
    expect(t.words[1]?.[8]?.[2]).toBe(0); // JZ with only C=1
  });
  it("decodes control words to names", () => {
    expect(signalsIn(sap1, W.RO | W.II | W.CE)).toEqual(["RO", "II", "CE"]);
  });
});

describe("EEPROM image", () => {
  const [img] = buildEepromImages(sap1);
  // Ben's address layout: flags (Z,C) at A9..A8, chip select A7, opcode A6..A3, step A2..A0
  const at = (flags: number, sel: number, op: number, step: number) => img?.data[(flags << 8) | (sel << 7) | (op << 3) | step];
  it("is one 2 KB image shared by both chips", () => {
    expect(buildEepromImages(sap1)).toHaveLength(1);
    expect(img?.data.length).toBe(2048);
  });
  it("puts the high byte at select 0 and the low byte at select 1", () => {
    expect(at(0, 0, 0, 0)).toBe(0x40); // MI|CO >> 8
    expect(at(0, 1, 0, 0)).toBe(0x04);
    expect(at(0, 0, 2, 4)).toBe(0x02); // ADD T4: EO|AI|FI
    expect(at(0, 1, 2, 4)).toBe(0x81);
    expect(at(1, 0, 7, 2)).toBe(0x08); // JC taken
    expect(at(1, 1, 7, 2)).toBe(0x02);
  });
  it("leaves the unused upper half empty", () => {
    expect(img?.data.slice(1024).every((b) => b === 0)).toBe(true);
  });
  it("inverts active-low signals", () => {
    const reg = createBuiltinRegistry();
    reg.add({ id: "inv", extends: "ben-eater-sap1", signals: [{ name: "HLT", activeLow: true }] });
    const [inv] = buildEepromImages(reg.get("inv"));
    expect(inv?.data[0]).toBe(0x40 | 0x80); // HLT bit set when HLT is not active
  });
  it("produces one image per chip without chip-select lines", () => {
    const reg = createBuiltinRegistry();
    reg.add({
      id: "two-images",
      extends: "ben-eater-sap1",
      microcode: { eeprom: { address: { chipSelect: [], flags: { C: 7, Z: 8 } } } },
    });
    const images = buildEepromImages(reg.get("two-images"));
    expect(images.map((i) => i.name)).toEqual(["microcode-left", "microcode-right"]);
    expect(images[0]?.data[0]).toBe(0x40);
    expect(images[1]?.data[0]).toBe(0x04);
  });
});

describe("lint", () => {
  it("passes the stock profile with only info messages", () => {
    expect(lintMicrocode(sap1).filter((d) => d.severity !== "info")).toEqual([]);
  });
  it("finds bus contention, floating latches and long instructions", () => {
    const reg = createBuiltinRegistry();
    reg.add({
      id: "broken",
      extends: "ben-eater-sap1",
      instructions: [
        { mnemonic: "LDA", opcode: 1, operand: "address", steps: [["IO", "MI", "RO"], ["AI"]] },
        { mnemonic: "ADD", opcode: 2, operand: "address", steps: [["IO", "MI"], ["RO", "BI"], ["EO", "AI"], ["CE"]] },
      ],
    });
    const found = lintMicrocode(reg.get("broken")).map((d) => d.code);
    expect(found).toEqual(expect.arrayContaining(["M500", "M501", "M502"]));
  });
});

describe("display EEPROM", () => {
  const data = buildDisplayEeprom();
  it("matches the digit layout", () => {
    expect(data[42]).toBe(0x6d); // ones of 42 = 2
    expect(data[256 + 42]).toBe(0x33); // tens of 42 = 4
    expect(data[512 + 255]).toBe(0x6d); // hundreds of 255 = 2
    expect(data[1792 + 0xff]).toBe(0x01); // -1 shows a minus sign
    expect(data[1024 + 0xff]).toBe(0x30); // |-1| ones = 1
  });
  it("gives the same digits to the UI", () => {
    expect(displayDigits(255, true)).toEqual({ sign: 0x01, hundreds: 0x7e, tens: 0x7e, ones: 0x30 });
  });
});

describe("Arduino sketch", () => {
  it("embeds the image in PROGMEM", () => {
    const sketch = generateArduinoSketch(Uint8Array.from([1, 2, 255]), { title: "test" });
    expect(sketch).toContain("const uint16_t IMAGE_LENGTH = 3;");
    expect(sketch).toContain("0x01, 0x02, 0xff,");
    expect(sketch).toContain("PROGMEM");
  });
});

describe("lint locations", () => {
  it("points at the table cell with the problem", () => {
    const reg = createBuiltinRegistry();
    reg.add({
      id: "fight-loc",
      extends: "ben-eater-sap1",
      instructions: [{ mnemonic: "OUT", opcode: 14, operand: "none", steps: [["AO", "RO", "OI"]] }],
    });
    const issue = lintMicrocode(reg.get("fight-loc")).find((d) => d.code === "M500");
    expect(issue?.microcode).toEqual({ opcode: 14, flagsIndex: 0, step: 2 });
  });
});

describe("hex display", () => {
  it("shows two hex digits", () => {
    const data = buildDisplayEeprom({ layout: "hex" });
    expect(data[0xab]).toBe(0x1f); // ones = b
    expect(data[256 + 0xab]).toBe(0x77); // tens = A
    expect(data[512 + 0xab]).toBe(0);
    expect(data[1024 + 0xab]).toBe(0x1f); // same in the signed half
  });
  it("matches the UI digits", () => {
    expect(displayDigits(0x3f, "hex")).toEqual({ sign: 0, hundreds: 0, tens: 0x79, ones: 0x47 });
    expect(displayDigits(255, "signed").sign).toBe(0x01);
  });
});
