/**
 * Pure editing operations on a resolved MachineProfile.
 *
 * Every function returns a NEW profile and leaves its input untouched, so the
 * UI can keep undo history and compare drafts with their base. Nothing here
 * validates: run `validateProfile` on the result (the editors call it after
 * every change) and `lintMicrocode` for hardware checks.
 *
 * Step addressing: a `StepTarget` names one list of steps, either the shared
 * fetch steps or the steps of one instruction (its default steps, or one of its
 * conditional variants). Step indexes are relative to that list, so step 0 of an
 * instruction is the first step after fetch.
 */
import type { ConditionalSteps, InstructionDef, MachineProfile, MicroStep } from "./types.js";

export type StepTarget =
  | { kind: "fetch" }
  | {
      kind: "instruction";
      mnemonic: string;
      /** Index into `conditional`; undefined edits the default steps. */
      conditional?: number;
    };

/** Deep copy of plain JSON data (profiles contain nothing else). */
export function cloneProfile(profile: MachineProfile): MachineProfile {
  return JSON.parse(JSON.stringify(profile)) as MachineProfile;
}

const sameMnemonic = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();

function findInstruction(profile: MachineProfile, mnemonic: string): InstructionDef | undefined {
  return profile.instructions.find((i) => sameMnemonic(i.mnemonic, mnemonic));
}

/** Remove empty steps at the end: they behave exactly like missing steps. */
function trimSteps(steps: MicroStep[]): MicroStep[] {
  let end = steps.length;
  while (end > 0 && (steps[end - 1]?.length ?? 0) === 0) end--;
  return steps.slice(0, end);
}

/** Order a step's signals by control-word bit (high first), like the EEPROM table. */
function sortStep(profile: MachineProfile, step: MicroStep): MicroStep {
  const bit = new Map(profile.signals.map((s) => [s.name, s.bit]));
  return [...new Set(step)].sort((a, b) => (bit.get(b) ?? -1) - (bit.get(a) ?? -1));
}

/** The steps a target points at (empty array if it does not exist). */
export function getSteps(profile: MachineProfile, target: StepTarget): MicroStep[] {
  if (target.kind === "fetch") return profile.microcode.fetch;
  const def = findInstruction(profile, target.mnemonic);
  if (!def) return [];
  if (target.conditional === undefined) return def.steps;
  return def.conditional?.[target.conditional]?.steps ?? [];
}

/** Replace the steps a target points at. Duplicate signals and trailing empty steps are dropped. */
export function setSteps(profile: MachineProfile, target: StepTarget, steps: MicroStep[]): MachineProfile {
  const next = cloneProfile(profile);
  const clean = trimSteps(steps.map((s) => [...new Set(s)]));
  if (target.kind === "fetch") {
    next.microcode.fetch = clean;
    return next;
  }
  const def = findInstruction(next, target.mnemonic);
  if (!def) return profile;
  if (target.conditional === undefined) def.steps = clean;
  else {
    const variant = def.conditional?.[target.conditional];
    if (!variant) return profile;
    variant.steps = clean;
  }
  return next;
}

/** Turn one signal on or off in one step (its signals are then ordered by bit). Steps past the end are created as needed. */
export function toggleSignal(profile: MachineProfile, target: StepTarget, step: number, signal: string): MachineProfile {
  const steps = getSteps(profile, target).map((s) => [...s]);
  while (steps.length <= step) steps.push([]);
  const current = steps[step] as MicroStep;
  steps[step] = sortStep(profile, current.includes(signal) ? current.filter((n) => n !== signal) : [...current, signal]);
  return setSteps(profile, target, steps);
}

/** Insert an empty step before `index`, moving later steps down by one. */
export function insertStep(profile: MachineProfile, target: StepTarget, index: number): MachineProfile {
  const steps = getSteps(profile, target).map((s) => [...s]);
  if (index >= steps.length) return profile; // nothing to move: an empty trailing step has no effect
  steps.splice(index, 0, []);
  return setSteps(profile, target, steps);
}

/** Delete the step at `index`, moving later steps up by one. */
export function removeStep(profile: MachineProfile, target: StepTarget, index: number): MachineProfile {
  const steps = getSteps(profile, target).map((s) => [...s]);
  if (index >= steps.length) return profile;
  steps.splice(index, 1);
  return setSteps(profile, target, steps);
}

/**
 * Add or replace an instruction. `originalMnemonic` identifies the instruction
 * being edited (so renaming works); omit it to add a new one.
 */
export function upsertInstruction(profile: MachineProfile, def: InstructionDef, originalMnemonic?: string): MachineProfile {
  const next = cloneProfile(profile);
  const copy = JSON.parse(JSON.stringify(def)) as InstructionDef;
  copy.mnemonic = copy.mnemonic.toUpperCase();
  const index = originalMnemonic ? next.instructions.findIndex((i) => sameMnemonic(i.mnemonic, originalMnemonic)) : -1;
  if (index >= 0) next.instructions[index] = copy;
  else next.instructions.push(copy);
  return next;
}

export function removeInstruction(profile: MachineProfile, mnemonic: string): MachineProfile {
  const next = cloneProfile(profile);
  next.instructions = next.instructions.filter((i) => !sameMnemonic(i.mnemonic, mnemonic));
  return next;
}

/** Add a conditional variant that starts as a copy of the default steps. Returns the new profile and the variant's index. */
export function addConditional(
  profile: MachineProfile,
  mnemonic: string,
  when: ConditionalSteps["when"],
): { profile: MachineProfile; index: number } {
  const next = cloneProfile(profile);
  const def = findInstruction(next, mnemonic);
  if (!def) return { profile, index: -1 };
  def.conditional = [...(def.conditional ?? []), { when: { ...when }, steps: def.steps.map((s) => [...s]) }];
  return { profile: next, index: def.conditional.length - 1 };
}

export function removeConditional(profile: MachineProfile, mnemonic: string, index: number): MachineProfile {
  const next = cloneProfile(profile);
  const def = findInstruction(next, mnemonic);
  if (!def?.conditional?.[index]) return profile;
  def.conditional.splice(index, 1);
  if (def.conditional.length === 0) delete def.conditional;
  return next;
}

/** Opcodes no instruction uses. */
export function freeOpcodes(profile: MachineProfile): number[] {
  const used = new Set(profile.instructions.map((i) => i.opcode));
  return Array.from({ length: 2 ** profile.encoding.opcodeBits }, (_, i) => i).filter((op) => !used.has(op));
}

/** Index of the conditional variant that runs for a flag state, or undefined for the default steps. */
export function conditionalIndexFor(profile: MachineProfile, def: InstructionDef, flagsIndex: number): number | undefined {
  const values = Object.fromEntries(profile.flags.map((name, i) => [name, (flagsIndex >> i) & 1]));
  const index = def.conditional?.findIndex((c) => Object.entries(c.when).every(([flag, v]) => values[flag] === v)) ?? -1;
  return index >= 0 ? index : undefined;
}

/**
 * Map a cell of the microcode table (instruction, flag state, step counted from
 * T0) to what editing that cell changes. Fetch steps are shared by every
 * instruction, so editing one edits them all.
 */
export function targetForCell(
  profile: MachineProfile,
  mnemonic: string,
  flagsIndex: number,
  absoluteStep: number,
): { target: StepTarget; step: number } {
  const fetchLength = profile.microcode.fetch.length;
  if (absoluteStep < fetchLength) return { target: { kind: "fetch" }, step: absoluteStep };
  const def = findInstruction(profile, mnemonic);
  const conditional = def ? conditionalIndexFor(profile, def, flagsIndex) : undefined;
  return { target: { kind: "instruction", mnemonic, conditional }, step: absoluteStep - fetchLength };
}
