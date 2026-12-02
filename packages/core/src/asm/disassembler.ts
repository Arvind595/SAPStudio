/**
 * Disassembler: memory image -> assembly text that re-assembles to the same image.
 *
 * Two styles:
 *   "ben"     address-prefixed lines, exactly like the programs in the videos
 *   "modern"  labels for jump/data targets, ORG for gaps, DB for data
 *
 * A word is shown as an instruction only if re-encoding it gives the same word
 * (e.g. `OUT` with junk in the operand bits is shown as data), so the round trip
 * assemble(disassemble(image)) == image always holds.
 */
import { decodeInstruction, encodeInstruction, indexProfile } from "../profile/helpers.js";
import type { MachineProfile } from "../profile/types.js";
import type { WordKind } from "./assembler.js";

export interface DisassemblyLine {
  address: number;
  words: number[];
  /** Instruction or data text without address or label. */
  text: string;
  kind: "instruction" | "data";
}

export interface DisassembleOptions {
  style?: "ben" | "modern";
  /** Word kinds from an AssemblyResult. When given, data words are never decoded as code. */
  kinds?: ReadonlyArray<WordKind | undefined>;
  /** Omit trailing zero words. Default true. */
  trimTrailingZeros?: boolean;
}

/** Decode the image into instructions and data, in address order. */
export function disassembleLines(
  image: ArrayLike<number>,
  profile: MachineProfile,
  options: DisassembleOptions = {},
): DisassemblyLine[] {
  const lines: DisassemblyLine[] = [];
  let end = image.length;
  if (options.trimTrailingZeros !== false) {
    while (end > 0 && (image[end - 1] ?? 0) === 0 && !options.kinds?.[end - 1]) end--;
  }
  let address = 0;
  while (address < end) {
    const kind = options.kinds?.[address];
    const word = image[address] ?? 0;
    if (options.kinds && kind === undefined && word === 0) {
      address++; // nothing was placed here: leave a gap
      continue;
    }
    if (kind !== "data" && kind !== "reserved") {
      const decoded = decodeInstruction(profile, image, address);
      if (decoded.def && address + decoded.size <= image.length) {
        const words = Array.from({ length: decoded.size }, (_, i) => image[address + i] ?? 0);
        const operand = decoded.def.operand === "none" ? undefined : decoded.operand;
        const reencoded = encodeInstruction(profile, decoded.def, operand ?? 0);
        if (reencoded.every((w, i) => w === words[i])) {
          const text = operand === undefined ? decoded.def.mnemonic : `${decoded.def.mnemonic} ${operand}`;
          lines.push({ address, words, text, kind: "instruction" });
          address += decoded.size;
          continue;
        }
      }
    }
    lines.push({ address, words: [word], text: String(word), kind: "data" });
    address++;
  }
  return lines;
}

/** Disassemble to source text in the chosen style. */
export function disassemble(image: ArrayLike<number>, profile: MachineProfile, options: DisassembleOptions = {}): string {
  const lines = disassembleLines(image, profile, options);
  const header = `; Disassembled by SAPStudio\n.profile ${profile.id}\n`;
  if ((options.style ?? "ben") === "ben") {
    return `${header}${lines.map((l) => `${l.address}: ${l.text}`).join("\n")}\n`;
  }

  // Modern style: label every address an instruction refers to.
  const index = indexProfile(profile);
  const targets = new Map<number, string>();
  for (const l of lines) {
    if (l.kind !== "instruction") continue;
    const [mnemonic, operand] = l.text.split(" ");
    const def = index.byMnemonic.get(mnemonic ?? "");
    if (def?.operand === "address" && operand !== undefined) targets.set(Number(operand), "");
  }
  const sorted = [...targets.keys()].sort((a, b) => a - b);
  for (const address of sorted) {
    const isCode = lines.some((l) => l.address === address && l.kind === "instruction");
    targets.set(address, `${isCode ? "L" : "D"}${address}`);
  }
  const out: string[] = [header.trimEnd()];
  let expected = 0;
  for (const l of lines) {
    if (l.address !== expected) out.push(`        ORG ${l.address}`);
    const label = targets.get(l.address);
    let text = l.text;
    if (l.kind === "instruction") {
      const [mnemonic, operand] = text.split(" ");
      const def = index.byMnemonic.get(mnemonic ?? "");
      if (def?.operand === "address" && operand !== undefined) text = `${mnemonic} ${targets.get(Number(operand)) ?? operand}`;
    } else {
      text = `DB ${text}`;
    }
    out.push(`${label ? `${label}:`.padEnd(8) : "        "}${text}`);
    expected = l.address + l.words.length;
  }
  // Labels pointing at addresses that hold nothing (outside trimmed range).
  for (const [address, label] of targets) {
    if (!lines.some((l) => l.address === address)) {
      out.push(`${label} EQU ${address}`);
    }
  }
  return `${out.join("\n")}\n`;
}
