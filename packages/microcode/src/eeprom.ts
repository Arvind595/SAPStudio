/**
 * EEPROM images for the control logic.
 *
 * The profile's `microcode.eeprom.address` says which address line carries the
 * step counter, the opcode, the flags and (optionally) the chip-select bit.
 * Ben Eater's build ties A7 high on one EEPROM and low on the other, so one image
 * holds both halves of the control word and is programmed into both chips. When a
 * profile has no chip-select lines, one image per chip is produced instead.
 */
import type { MachineProfile } from "@sapstudio/core";
import { buildMicrocodeTable, type MicrocodeTable } from "./table.js";

export interface EepromImage {
  /** File-friendly name, e.g. "microcode" or "microcode-left". */
  name: string;
  /** What to do with it, for UIs and generated sketches. */
  description: string;
  data: Uint8Array;
}

/** Bits of `address` gathered from the given lines (LSB first). */
function gather(address: number, lines: readonly number[]): number {
  return lines.reduce((acc, line, i) => acc | (((address >> line) & 1) << i), 0);
}

export function buildEepromImages(profile: MachineProfile, table: MicrocodeTable = buildMicrocodeTable(profile)): EepromImage[] {
  const { eeprom, stepSlots } = profile.microcode;
  const map = eeprom.address;
  const select = map.chipSelect ?? [];
  const flagLines = profile.flags.map((name) => map.flags[name] as number);
  const used = [...map.step, ...map.opcode, ...select, ...flagLines];
  const unusedMask = (eeprom.sizeBytes - 1) & ~used.reduce((m, l) => m | (1 << l), 0);
  const invertMask = profile.signals.filter((s) => s.activeLow).reduce((m, s) => m + 2 ** s.bit, 0);

  const wordAt = (address: number): number | undefined => {
    if (address & unusedMask) return undefined;
    const step = gather(address, map.step);
    const opcode = gather(address, map.opcode);
    if (step >= stepSlots || opcode >= table.opcodeCount) return undefined;
    const flags = gather(address, flagLines);
    const word = table.words[flags]?.[opcode]?.[step] ?? 0;
    return word ^ invertMask;
  };

  const byteFor = (word: number, bits: readonly number[]): number =>
    bits.reduce((acc, bit, k) => acc | ((Math.floor(word / 2 ** bit) % 2) << (bits.length - 1 - k)), 0);

  if (select.length > 0) {
    const data = new Uint8Array(eeprom.sizeBytes);
    for (let address = 0; address < eeprom.sizeBytes; address++) {
      const word = wordAt(address);
      const chip = eeprom.chips[gather(address, select)];
      if (word === undefined || !chip) continue;
      data[address] = byteFor(word, chip.bits);
    }
    const chipNames = eeprom.chips.map((c) => c.name).join(" and ");
    return [
      {
        name: "microcode",
        description: `Program this same image into every control EEPROM (${chipNames}); each chip's select line picks its byte.`,
        data,
      },
    ];
  }

  return eeprom.chips.map((chip) => {
    const data = new Uint8Array(eeprom.sizeBytes);
    for (let address = 0; address < eeprom.sizeBytes; address++) {
      const word = wordAt(address);
      if (word !== undefined) data[address] = byteFor(word, chip.bits);
    }
    return { name: `microcode-${chip.name}`, description: `Program into the ${chip.name} control EEPROM.`, data };
  });
}
