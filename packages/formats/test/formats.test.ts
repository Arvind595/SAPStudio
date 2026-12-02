import { describe, expect, it } from "vitest";
import { EXPORTERS, getExporter, type MemoryImage } from "../src/index.js";

const program: MemoryImage = { name: "program", width: 8, words: [0x1e, 0x2f, 0xe0, 0xf0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 28, 14] };
const text = (id: string, img = program) => getExporter(id)?.export(img) as string;

describe("every exporter", () => {
  it("produces output for an 8-bit image", () => {
    for (const e of EXPORTERS) {
      expect(e.supports(program), e.id).toBe(true);
      const out = e.export(program);
      expect(out.length, e.id).toBeGreaterThan(0);
      expect(typeof out === "string" ? !e.binary : e.binary, e.id).toBe(true);
    }
  });
  it("have unique ids", () => {
    expect(new Set(EXPORTERS.map((e) => e.id)).size).toBe(EXPORTERS.length);
  });
});

describe("Intel HEX", () => {
  it("writes valid checksums and an EOF record", () => {
    const lines = text("ihex").trim().split("\n");
    expect(lines.at(-1)).toBe(":00000001FF");
    for (const line of lines) {
      const bytes = line
        .slice(1)
        .match(/../g)
        ?.map((h) => Number.parseInt(h, 16)) as number[];
      expect(bytes.reduce((a, b) => a + b, 0) & 0xff).toBe(0);
    }
  });
});

describe("Logisim", () => {
  it("run-length encodes and parses back", () => {
    const out = text("logisim");
    expect(out.startsWith("v2.0 raw\n")).toBe(true);
    const words: number[] = [];
    for (const item of out.split("\n").slice(1).join(" ").trim().split(/\s+/)) {
      const [count, value] = item.includes("*") ? item.split("*") : ["1", item];
      for (let i = 0; i < Number(count); i++) words.push(Number.parseInt(value as string, 16));
    }
    expect(words).toEqual(Array.from(program.words));
  });
});

describe("FPGA formats", () => {
  it("writes a Xilinx COE vector", () => {
    const out = text("coe-bin");
    expect(out).toContain("memory_initialization_radix=2;");
    expect(out).toContain("00011110,");
    expect(out.trim().endsWith("00001110;")).toBe(true);
  });
  it("writes $readmemh lines", () => {
    expect(text("mem-hex").trim().split("\n").slice(0, 2)).toEqual(["1E", "2F"]);
  });
  it("writes a MIF", () => {
    expect(text("mif")).toContain("WIDTH=8;\nDEPTH=16;");
  });
});

describe("raw binary", () => {
  it("is one byte per 8-bit word and two bytes per 16-bit word", () => {
    expect(Array.from(getExporter("bin")?.export(program) as Uint8Array).slice(0, 2)).toEqual([0x1e, 0x2f]);
    const wide = getExporter("bin")?.export({ name: "w", width: 16, words: [0x1234] }) as Uint8Array;
    expect(Array.from(wide)).toEqual([0x12, 0x34]);
  });
});

describe("binary listing", () => {
  it("shows address and data bits", () => {
    expect(text("binary").split("\n")[0]).toBe("0000 : 0001 1110");
  });
});
