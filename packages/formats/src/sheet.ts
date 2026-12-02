/**
 * Programming sheet: a printable table for entering a program by hand on the
 * breadboard's DIP switches, one row per address, with the source line beside it.
 */
import { type AssemblyResult, type MachineProfile, toBin, toHex } from "@sapstudio/core";

export function programSheet(result: AssemblyResult, profile: MachineProfile, title = "Program"): string {
  const ab = profile.memory.addressBits;
  const sourceOf = new Map<number, string>();
  for (const entry of result.listing) {
    if (entry.address !== undefined && entry.words.length > 0) sourceOf.set(entry.address, entry.source.trim());
  }
  const rows = result.image.map((word, address) => {
    const used = result.kinds[address] !== undefined;
    const switches = toBin(word, profile.word.bits)
      .split("")
      .map((c) => (c === "1" ? "■" : c === "0" ? "□" : " "))
      .join("");
    return `| ${toBin(address, ab)} | ${toBin(word, profile.word.bits)} | ${switches} | ${toHex(word, 2)} | ${used ? (sourceOf.get(address) ?? "") : ""} |`;
  });
  return `# ${title}

Profile: ${profile.name} (\`${profile.id}\`). ■ = switch on (1), □ = off (0).

| Address | Data | Switches | Hex | Source |
|---|---|---|---|---|
${rows.join("\n")}
`;
}
