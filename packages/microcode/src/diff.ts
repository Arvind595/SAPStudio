/**
 * Compare two machine profiles: which instructions, signals and microcode
 * steps differ. Used by the IDE's "Compare" view and `sapasm diff-profiles`.
 *
 * Fetch steps are compared once (they are shared by every instruction), and
 * each instruction's own steps are compared for every flag state. Identical
 * differences across flag states are merged, so an LDA change shows once, not
 * once per flag combination.
 */
import { conditionalIndexFor, type InstructionDef, type MachineProfile, type MicroStep } from "@sapstudio/core";

export interface StepDifference {
  /** Step number counted from T0 in the second profile. */
  step: number;
  added: string[];
  removed: string[];
  /** Flag states where this difference applies, e.g. "C=1 Z=0", or "always". */
  when: string;
}

export interface InstructionDifference {
  mnemonic: string;
  change: "added" | "removed" | "changed";
  /** Changes to the instruction itself, e.g. "opcode 9 -> 10". */
  details: string[];
  steps: StepDifference[];
}

export interface ProfileDiff {
  same: boolean;
  signals: { added: string[]; removed: string[]; changed: string[] };
  fetch: StepDifference[];
  instructions: InstructionDifference[];
  /** Other differences: memory, encoding, flags, step limits, EEPROM wiring. */
  other: string[];
}

const upper = (s: string) => s.toUpperCase();

function compareSteps(a: MicroStep[], b: MicroStep[], offset: number, when: string): StepDifference[] {
  const out: StepDifference[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const before = new Set(a[i] ?? []);
    const after = new Set(b[i] ?? []);
    const added = [...after].filter((n) => !before.has(n));
    const removed = [...before].filter((n) => !after.has(n));
    if (added.length || removed.length) out.push({ step: offset + i, added, removed, when });
  }
  return out;
}

function stepsAt(profile: MachineProfile, def: InstructionDef, flags: Record<string, number>): MicroStep[] {
  const index = profile.flags.reduce((acc, name, i) => acc | ((flags[name] ?? 0) << i), 0);
  const variant = conditionalIndexFor(profile, def, index);
  return variant === undefined ? def.steps : (def.conditional?.[variant]?.steps ?? def.steps);
}

export function diffProfiles(a: MachineProfile, b: MachineProfile): ProfileDiff {
  const other: string[] = [];
  // Report the smallest differing parts of nested objects, e.g. "EEPROM wiring address.flags: {} -> {...}".
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
  const note = (label: string, x: unknown, y: unknown, path = "") => {
    if (JSON.stringify(x) === JSON.stringify(y)) return;
    if (isObj(x) && isObj(y)) {
      const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
      const allObjects = [...keys].every((k) => isObj(x[k]) || isObj(y[k]));
      if (!allObjects || path.split(".").length < 3) {
        for (const k of keys) note(label, x[k], y[k], path ? `${path}.${k}` : k);
        return;
      }
    }
    other.push(`${label}${path ? ` ${path}` : ""}: ${JSON.stringify(x) ?? "none"} -> ${JSON.stringify(y) ?? "none"}`);
  };
  note("memory", a.memory, b.memory);
  note("word bits", a.word.bits, b.word.bits);
  note("encoding", a.encoding, b.encoding);
  note("flags", a.flags, b.flags);
  note("max steps", a.microcode.maxSteps, b.microcode.maxSteps);
  note("step slots", a.microcode.stepSlots, b.microcode.stepSlots);
  note("EEPROM wiring", a.microcode.eeprom, b.microcode.eeprom);

  const sigA = new Map(a.signals.map((s) => [s.name, s]));
  const sigB = new Map(b.signals.map((s) => [s.name, s]));
  const signals = {
    added: [...sigB.keys()].filter((n) => !sigA.has(n)),
    removed: [...sigA.keys()].filter((n) => !sigB.has(n)),
    changed: [...sigB.keys()].filter((n) => sigA.has(n) && JSON.stringify(sigA.get(n)) !== JSON.stringify(sigB.get(n))),
  };

  const fetch = compareSteps(a.microcode.fetch, b.microcode.fetch, 0, "always");

  // Every combination of the flags either profile knows.
  const flagNames = [...new Set([...a.flags, ...b.flags])];
  const combos = Array.from({ length: 2 ** flagNames.length }, (_, n) =>
    Object.fromEntries(flagNames.map((f, i) => [f, (n >> i) & 1])),
  );
  const label = (c: Record<string, number>) => flagNames.map((f) => `${f}=${c[f]}`).join(" ");

  const insA = new Map(a.instructions.map((i) => [upper(i.mnemonic), i]));
  const insB = new Map(b.instructions.map((i) => [upper(i.mnemonic), i]));
  const instructions: InstructionDifference[] = [];
  for (const mnemonic of [...new Set([...insA.keys(), ...insB.keys()])]) {
    const x = insA.get(mnemonic);
    const y = insB.get(mnemonic);
    if (!x && y) {
      instructions.push({ mnemonic, change: "added", details: [`opcode ${y.opcode}, operand ${y.operand}`], steps: [] });
      continue;
    }
    if (x && !y) {
      instructions.push({ mnemonic, change: "removed", details: [`was opcode ${x.opcode}`], steps: [] });
      continue;
    }
    if (!x || !y) continue;
    const details: string[] = [];
    if (x.opcode !== y.opcode) details.push(`opcode ${x.opcode} -> ${y.opcode}`);
    if (x.operand !== y.operand) details.push(`operand ${x.operand} -> ${y.operand}`);
    // Merge identical differences across flag states.
    const grouped = new Map<string, StepDifference & { states: string[] }>();
    for (const combo of combos) {
      for (const d of compareSteps(stepsAt(a, x, combo), stepsAt(b, y, combo), b.microcode.fetch.length, "")) {
        const key = `${d.step}|${d.added.join(",")}|${d.removed.join(",")}`;
        const entry = grouped.get(key) ?? { ...d, states: [] };
        entry.states.push(label(combo));
        grouped.set(key, entry);
      }
    }
    const steps = [...grouped.values()]
      .map(({ states, ...d }) => ({ ...d, when: states.length === combos.length ? "always" : states.join(", ") }))
      .sort((p, q) => p.step - q.step);
    if (details.length || steps.length) instructions.push({ mnemonic, change: "changed", details, steps });
  }

  const same =
    other.length === 0 &&
    fetch.length === 0 &&
    instructions.length === 0 &&
    signals.added.length + signals.removed.length + signals.changed.length === 0;
  return { same, signals, fetch, instructions, other };
}

/** Plain-text report, for the CLI. */
export function formatProfileDiff(diff: ProfileDiff, aId: string, bId: string): string {
  if (diff.same) return `${aId} and ${bId} describe the same machine.\n`;
  const lines = [`Differences from ${aId} to ${bId}:`];
  const fmtStep = (d: StepDifference) =>
    `    T${d.step}: ${[...d.added.map((s) => `+${s}`), ...d.removed.map((s) => `-${s}`)].join(" ")}${d.when === "always" ? "" : `   (when ${d.when})`}`;
  for (const o of diff.other) lines.push(`  ${o}`);
  const { added, removed, changed } = diff.signals;
  if (added.length) lines.push(`  signals added: ${added.join(", ")}`);
  if (removed.length) lines.push(`  signals removed: ${removed.join(", ")}`);
  if (changed.length) lines.push(`  signals changed: ${changed.join(", ")}`);
  if (diff.fetch.length) {
    lines.push("  fetch (all instructions):");
    for (const d of diff.fetch) lines.push(fmtStep(d));
  }
  for (const ins of diff.instructions) {
    lines.push(`  ${ins.mnemonic} ${ins.change}${ins.details.length ? ` (${ins.details.join("; ")})` : ""}`);
    for (const d of ins.steps) lines.push(fmtStep(d));
  }
  return `${lines.join("\n")}\n`;
}
