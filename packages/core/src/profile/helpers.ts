/**
 * Lookups and encoding helpers derived from a profile. Build a `ProfileIndex`
 * once per profile and reuse it; it is cheap but not free.
 */
import type { ControlSignal, InstructionDef, MachineProfile } from "./types.js";

export interface ProfileIndex {
  profile: MachineProfile;
  byMnemonic: Map<string, InstructionDef>;
  byOpcode: Map<number, InstructionDef>;
  signalByName: Map<string, ControlSignal>;
  /** Mask for one memory word, e.g. 0xFF. */
  wordMask: number;
  /** Largest operand value an instruction can carry. */
  operandMax: number;
}

const cache = new WeakMap<MachineProfile, ProfileIndex>();

export function indexProfile(profile: MachineProfile): ProfileIndex {
  const hit = cache.get(profile);
  if (hit) return hit;
  const enc = profile.encoding;
  const operandBits = enc.kind === "packed" ? enc.operandBits : enc.operandBytes * profile.word.bits;
  const index: ProfileIndex = {
    profile,
    byMnemonic: new Map(profile.instructions.map((i) => [i.mnemonic.toUpperCase(), i])),
    byOpcode: new Map(profile.instructions.map((i) => [i.opcode, i])),
    signalByName: new Map(profile.signals.map((s) => [s.name, s])),
    wordMask: 2 ** profile.word.bits - 1,
    operandMax: 2 ** operandBits - 1,
  };
  cache.set(profile, index);
  return index;
}

/** Number of memory words an instruction occupies. */
export function instructionSize(profile: MachineProfile, def: InstructionDef): number {
  const enc = profile.encoding;
  if (enc.kind === "packed") return 1;
  return def.operand === "none" ? 1 : 1 + enc.operandBytes;
}

/** Encode one instruction into memory words. `operand` must already be range-checked. */
export function encodeInstruction(profile: MachineProfile, def: InstructionDef, operand = 0): number[] {
  const enc = profile.encoding;
  if (enc.kind === "packed") {
    const operandMask = 2 ** enc.operandBits - 1;
    return [(def.opcode << enc.operandBits) | (operand & operandMask)];
  }
  if (def.operand === "none") return [def.opcode];
  const bits = profile.word.bits;
  const mask = 2 ** bits - 1;
  const parts: number[] = [];
  for (let i = enc.operandBytes - 1; i >= 0; i--) parts.push(Math.floor(operand / 2 ** (bits * i)) & mask);
  if (enc.endian === "little") parts.reverse();
  return [def.opcode, ...parts];
}

export interface Decoded {
  def?: InstructionDef;
  operand?: number;
  /** Words consumed (1 when the opcode is unknown). */
  size: number;
}

/** Decode the instruction starting at `address`. Unknown opcodes decode with `def` undefined. */
export function decodeInstruction(profile: MachineProfile, memory: ArrayLike<number>, address: number): Decoded {
  const index = indexProfile(profile);
  const enc = profile.encoding;
  const word = memory[address] ?? 0;
  if (enc.kind === "packed") {
    const opcode = word >> enc.operandBits;
    const def = index.byOpcode.get(opcode);
    return { def, operand: word & (2 ** enc.operandBits - 1), size: 1 };
  }
  const def = index.byOpcode.get(word & (2 ** enc.opcodeBits - 1));
  if (!def) return { size: 1 };
  if (def.operand === "none") return { def, size: 1 };
  const parts: number[] = [];
  for (let i = 1; i <= enc.operandBytes; i++) parts.push(memory[(address + i) % memory.length] ?? 0);
  if (enc.endian === "little") parts.reverse();
  const operand = parts.reduce((acc, p) => acc * 2 ** profile.word.bits + p, 0);
  return { def, operand, size: 1 + enc.operandBytes };
}

/** Opcode field of an instruction-register value. */
export function opcodeOf(profile: MachineProfile, ir: number): number {
  const enc = profile.encoding;
  return enc.kind === "packed" ? ir >> enc.operandBits : ir & (2 ** enc.opcodeBits - 1);
}
