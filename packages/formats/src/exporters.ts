/**
 * Every built-in exporter. To add a format, write an `Exporter` object here (or
 * in its own file) and add it to `EXPORTERS` in registry.ts. Tests in
 * test/formats.test.ts run every registered exporter, so a new one is covered
 * by the round-trip checks automatically where it applies.
 */
import { commentLines, type Exporter, hexWidth, wordsOf } from "./types.js";

const hex = (v: number, digits: number) => v.toString(16).toUpperCase().padStart(digits, "0");
const bin = (v: number, digits: number) => v.toString(2).padStart(digits, "0");

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export const rawBinary: Exporter = {
  id: "bin",
  label: "Raw binary (.bin)",
  description:
    "One byte per word (two bytes, big-endian, for words wider than 8 bits). For EEPROM programmers such as TL866/T48.",
  extension: "bin",
  binary: true,
  supports: (img) => img.width <= 16,
  export(img) {
    const words = wordsOf(img);
    if (img.width <= 8) return Uint8Array.from(words, (w) => w & 0xff);
    const out = new Uint8Array(words.length * 2);
    words.forEach((w, i) => {
      out[i * 2] = (w >> 8) & 0xff;
      out[i * 2 + 1] = w & 0xff;
    });
    return out;
  },
};

export const hexDump: Exporter = {
  id: "hex",
  label: "Hex dump (.txt)",
  description: "Readable hex dump: address followed by words.",
  extension: "txt",
  binary: false,
  supports: () => true,
  export(img, options = {}) {
    const words = wordsOf(img);
    const per = options.perLine ?? 16;
    const ad = hexWidth(Math.max(1, Math.ceil(Math.log2(Math.max(words.length, 2)))));
    const lines = chunk(words, per).map(
      (row, r) => `${hex(r * per, ad)}: ${row.map((w) => hex(w, hexWidth(img.width))).join(" ")}`,
    );
    return `${commentLines(options.comment, "# ")}${lines.join("\n")}\n`;
  },
};

export const binaryText: Exporter = {
  id: "binary",
  label: "Binary listing (.txt)",
  description: "One line per address in binary: what you set on the DIP switches.",
  extension: "txt",
  binary: false,
  supports: () => true,
  export(img, options = {}) {
    const words = wordsOf(img);
    const ab = Math.max(1, Math.ceil(Math.log2(Math.max(words.length, 2))));
    const group = (s: string) => s.replace(/(?=(?:.{4})+$)/g, " ").trim();
    const lines = words.map((w, a) => `${group(bin(a, ab))} : ${group(bin(w, img.width))}`);
    return `${commentLines(options.comment, "# ")}${lines.join("\n")}\n`;
  },
};

export const intelHex: Exporter = {
  id: "ihex",
  label: "Intel HEX (.hex)",
  description: "Standard Intel HEX records, accepted by most EEPROM programmers.",
  extension: "hex",
  binary: false,
  supports: (img) => img.width <= 8,
  export(img, options = {}) {
    const words = wordsOf(img);
    const per = options.perLine ?? 16;
    const record = (type: number, address: number, data: number[]) => {
      const bytes = [data.length, (address >> 8) & 0xff, address & 0xff, type, ...data];
      const sum = (0x100 - (bytes.reduce((a, b) => a + b, 0) & 0xff)) & 0xff;
      return `:${bytes.map((b) => hex(b, 2)).join("")}${hex(sum, 2)}`;
    };
    const lines = chunk(words, per).map((row, r) =>
      record(
        0,
        r * per,
        row.map((w) => w & 0xff),
      ),
    );
    lines.push(record(1, 0, []));
    return `${lines.join("\n")}\n`;
  },
};

export const logisim: Exporter = {
  id: "logisim",
  label: "Logisim image (v2.0 raw)",
  description: "Load into a Logisim (2.7.x / Evolution) or Digital RAM/ROM component via right-click > Load Image.",
  extension: "txt",
  binary: false,
  supports: (img) => img.width <= 32,
  export(img, options = {}) {
    const words = wordsOf(img);
    // Logisim accepts "count*value" for runs; use it for runs of 4 or more.
    const items: string[] = [];
    for (let i = 0; i < words.length; ) {
      let j = i;
      while (j < words.length && words[j] === words[i]) j++;
      const run = j - i;
      const value = (words[i] as number).toString(16);
      if (run >= 4) items.push(`${run}*${value}`);
      else for (let k = 0; k < run; k++) items.push(value);
      i = j;
    }
    const lines = chunk(items, options.perLine ?? 8).map((row) => row.join(" "));
    return `v2.0 raw\n${commentLines(options.comment, "# ")}${lines.join("\n")}\n`;
  },
};

function coe(radix: 2 | 16): Exporter {
  return {
    id: radix === 2 ? "coe-bin" : "coe-hex",
    label: `Xilinx COE (${radix === 2 ? "binary" : "hex"})`,
    description: "Initialisation file for Vivado Block Memory Generator / Distributed Memory IP.",
    extension: "coe",
    binary: false,
    supports: () => true,
    export(img, options = {}) {
      const words = wordsOf(img);
      const fmt = (w: number) => (radix === 2 ? bin(w, img.width) : hex(w, hexWidth(img.width)));
      const body = words.map((w, i) => `${fmt(w)}${i === words.length - 1 ? ";" : ","}`).join("\n");
      return `${commentLines(options.comment, "; ")}memory_initialization_radix=${radix};\nmemory_initialization_vector=\n${body}\n`;
    },
  };
}

function mem(radix: 2 | 16): Exporter {
  return {
    id: radix === 2 ? "mem-bin" : "mem-hex",
    label: `Verilog/VHDL MEM (${radix === 2 ? "$readmemb" : "$readmemh"})`,
    description: `One word per line for ${radix === 2 ? "$readmemb" : "$readmemh"} or a VHDL textio loader.`,
    extension: "mem",
    binary: false,
    supports: () => true,
    export(img, options = {}) {
      const words = wordsOf(img);
      const fmt = (w: number) => (radix === 2 ? bin(w, img.width) : hex(w, hexWidth(img.width)));
      return `${commentLines(options.comment, "// ")}${words.map(fmt).join("\n")}\n`;
    },
  };
}

export const intelMif: Exporter = {
  id: "mif",
  label: "Intel/Altera MIF (.mif)",
  description: "Memory Initialization File for Quartus.",
  extension: "mif",
  binary: false,
  supports: () => true,
  export(img, options = {}) {
    const words = wordsOf(img);
    const ad = hexWidth(Math.max(1, Math.ceil(Math.log2(Math.max(words.length, 2)))));
    const body = words.map((w, i) => `  ${hex(i, ad)} : ${hex(w, hexWidth(img.width))};`).join("\n");
    return `${commentLines(options.comment, "-- ")}WIDTH=${img.width};\nDEPTH=${words.length};\nADDRESS_RADIX=HEX;\nDATA_RADIX=HEX;\nCONTENT BEGIN\n${body}\nEND;\n`;
  },
};

export const cArray: Exporter = {
  id: "c-array",
  label: "C / Arduino array (.h)",
  description: "A const array (PROGMEM on AVR) for an Arduino RAM loader or EEPROM programmer sketch.",
  extension: "h",
  binary: false,
  supports: (img) => img.width <= 16,
  export(img, options = {}) {
    const words = wordsOf(img);
    const type = img.width <= 8 ? "uint8_t" : "uint16_t";
    const name = img.name.replace(/[^A-Za-z0-9_]/g, "_").toUpperCase() || "IMAGE";
    const rows = chunk(words, options.perLine ?? 16).map(
      (row) => `  ${row.map((w) => `0x${hex(w, hexWidth(img.width))}`).join(", ")},`,
    );
    return `${commentLines(options.comment, "// ")}#include <stdint.h>
#ifdef __AVR__
#include <avr/pgmspace.h>
#else
#define PROGMEM
#endif

#define ${name}_LENGTH ${words.length}
const ${type} ${name}[${name}_LENGTH] PROGMEM = {
${rows.join("\n")}
};
`;
  },
};

export const csv: Exporter = {
  id: "csv",
  label: "CSV (.csv)",
  description: "address, decimal, hex and binary per word, for spreadsheets.",
  extension: "csv",
  binary: false,
  supports: () => true,
  export(img) {
    const words = wordsOf(img);
    const rows = words.map((w, a) => `${a},${w},${hex(w, hexWidth(img.width))},${bin(w, img.width)}`);
    return `address,decimal,hex,binary\n${rows.join("\n")}\n`;
  },
};

export const coeBinary = coe(2);
export const coeHex = coe(16);
export const memBinary = mem(2);
export const memHex = mem(16);
