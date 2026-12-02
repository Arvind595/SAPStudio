/**
 * Microcode table: the control word for every (flags, opcode, step).
 *
 * This is the single source of truth the EEPROM images and the simulator are
 * built from, so a microcode bug behaves identically in both.
 */
import { conditionalIndexFor, type InstructionDef, type MachineProfile, type MicroStep } from "@sapstudio/core";

export interface MicrocodeTable {
  profile: MachineProfile;
  /** Number of flag combinations (2^flags). */
  flagCombos: number;
  /** Number of opcodes (2^opcodeBits). */
  opcodeCount: number;
  stepSlots: number;
  /** words[flagsIndex][opcode][step] = control word (logical, active-high). */
  words: number[][][];
}

/** Bit mask of each signal name. */
export function signalMasks(profile: MachineProfile): Map<string, number> {
  return new Map(profile.signals.map((s) => [s.name, 2 ** s.bit]));
}

/** Flags index for a set of flag values: bit i is the value of profile.flags[i]. */
export function flagsIndexOf(profile: MachineProfile, values: Record<string, 0 | 1 | boolean>): number {
  return profile.flags.reduce((acc, name, i) => acc | ((values[name] ? 1 : 0) << i), 0);
}

/** Flag values for a flags index. */
export function flagValues(profile: MachineProfile, flagsIndex: number): Record<string, 0 | 1> {
  return Object.fromEntries(profile.flags.map((name, i) => [name, ((flagsIndex >> i) & 1) as 0 | 1]));
}

/** Steps an instruction runs for a given flag state, fetch included. */
export function stepsFor(profile: MachineProfile, def: InstructionDef | undefined, flagsIndex: number): MicroStep[] {
  const fetch = profile.microcode.fetch;
  if (!def) return fetch;
  const index = conditionalIndexFor(profile, def, flagsIndex);
  const steps = index === undefined ? def.steps : (def.conditional?.[index]?.steps ?? def.steps);
  return [...fetch, ...steps];
}

/** Combine signal names into a control word. Unknown names are ignored (validation reports them). */
export function controlWordOf(step: MicroStep, masks: Map<string, number>): number {
  return step.reduce((word, name) => word + (masks.get(name) ?? 0), 0);
}

/** Names of the signals set in a control word, highest bit first. */
export function signalsIn(profile: MachineProfile, word: number): string[] {
  return [...profile.signals]
    .sort((a, b) => b.bit - a.bit)
    .filter((s) => Math.floor(word / 2 ** s.bit) % 2 === 1)
    .map((s) => s.name);
}

export function buildMicrocodeTable(profile: MachineProfile): MicrocodeTable {
  const enc = profile.encoding;
  const opcodeCount = 2 ** enc.opcodeBits;
  const flagCombos = 2 ** profile.flags.length;
  const stepSlots = profile.microcode.stepSlots;
  const masks = signalMasks(profile);
  const byOpcode = new Map(profile.instructions.map((i) => [i.opcode, i]));
  const words: number[][][] = [];
  for (let f = 0; f < flagCombos; f++) {
    const perOpcode: number[][] = [];
    for (let op = 0; op < opcodeCount; op++) {
      const steps = stepsFor(profile, byOpcode.get(op), f);
      perOpcode.push(Array.from({ length: stepSlots }, (_, s) => (steps[s] ? controlWordOf(steps[s], masks) : 0)));
    }
    words.push(perOpcode);
  }
  return { profile, flagCombos, opcodeCount, stepSlots, words };
}
