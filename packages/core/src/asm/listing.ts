/** Plain-text listing (.lst) for an AssemblyResult. */
import type { MachineProfile } from "../profile/types.js";
import { hexDigitsFor, toBin, toHex } from "../util/text.js";
import type { AssemblyResult } from "./assembler.js";

/**
 * Format:
 *   ADDR  BINARY     HEX  LINE  SOURCE
 *   00    0001 1110  1E     1  LDA 14
 */
export function formatListing(result: AssemblyResult, profile: MachineProfile): string {
  const addrDigits = hexDigitsFor(profile.memory.size - 1);
  const wordDigits = hexDigitsFor(2 ** profile.word.bits - 1);
  const binWidth = toBin(0, profile.word.bits).length;
  // Column widths: at least as wide as the heading.
  const aw = Math.max(addrDigits, 4) + 2;
  const bw = Math.max(binWidth, 6) + 2;
  const hw = Math.max(wordDigits, 3) + 2;
  const rows: string[] = [];
  rows.push(`; SAPStudio listing - profile ${profile.id}`);
  rows.push(`${"ADDR".padEnd(aw)}${"BINARY".padEnd(bw)}${"HEX".padEnd(hw)}LINE  SOURCE`);
  for (const entry of result.listing) {
    const lineNo = String(entry.line).padStart(4);
    if (entry.words.length === 0) {
      rows.push(`${"".padEnd(aw + bw + hw)}${lineNo}  ${entry.source}`);
      continue;
    }
    entry.words.forEach((word, i) => {
      const address = (entry.address ?? 0) + i;
      const left = `${toHex(address, addrDigits).padEnd(aw)}${toBin(word, profile.word.bits).padEnd(bw)}${toHex(word, wordDigits).padEnd(hw)}`;
      rows.push(i === 0 ? `${left}${lineNo}  ${entry.source}` : left.trimEnd());
    });
  }
  if (result.symbols.length > 0) {
    rows.push("", "; Symbols");
    for (const s of [...result.symbols].sort((a, b) => a.name.localeCompare(b.name))) {
      rows.push(`;   ${s.name.padEnd(16)} ${String(s.value).padStart(5)}  ${s.kind}`);
    }
  }
  return `${rows.join("\n")}\n`;
}
