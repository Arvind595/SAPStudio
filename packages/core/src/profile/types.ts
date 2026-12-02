/**
 * Machine profile types.
 *
 * A profile describes one SAP-style computer completely enough for every tool
 * in SAPStudio: the assembler reads `memory`, `encoding` and `instructions`;
 * the microcode compiler reads `signals` and `microcode`; the simulator runs
 * the control words those produce. The file format is specified in
 * docs/profile-format.md and checked by packages/profiles/schema.
 */

/** How an instruction's operand is interpreted (affects range checks and docs only). */
export type OperandKind = "none" | "address" | "immediate";

/**
 * What a control signal does. The simulator implements roles, not names, so a
 * variant can rename `MI` to `MAI` without touching simulator code. `custom`
 * signals are encoded into the microcode but ignored by the simulator.
 */
export type SignalRole =
  | "halt"
  | "mar-in"
  | "ram-in"
  | "ram-out"
  | "ir-out"
  | "ir-in"
  | "a-in"
  | "a-out"
  | "alu-out"
  | "alu-subtract"
  | "b-in"
  | "out-in"
  | "pc-enable"
  | "pc-out"
  | "pc-in"
  | "flags-in"
  | "custom";

export const SIGNAL_ROLES: readonly SignalRole[] = [
  "halt",
  "mar-in",
  "ram-in",
  "ram-out",
  "ir-out",
  "ir-in",
  "a-in",
  "a-out",
  "alu-out",
  "alu-subtract",
  "b-in",
  "out-in",
  "pc-enable",
  "pc-out",
  "pc-in",
  "flags-in",
  "custom",
];

/** Roles that put a value on the bus. Two of these in one step is bus contention. */
export const BUS_OUTPUT_ROLES: ReadonlySet<SignalRole> = new Set(["ram-out", "ir-out", "a-out", "alu-out", "pc-out"]);

/** Roles that latch the bus value on the clock edge. */
export const BUS_INPUT_ROLES: ReadonlySet<SignalRole> = new Set(["mar-in", "ram-in", "ir-in", "a-in", "b-in", "out-in", "pc-in"]);

export interface ControlSignal {
  /** Name used in microcode steps, e.g. "MI". */
  name: string;
  /** Bit position in the control word (0 = least significant). */
  bit: number;
  role: SignalRole;
  description?: string;
  /** When true the bit is stored inverted in the EEPROM image. */
  activeLow?: boolean;
}

/** One clock step: the names of the signals active during it. */
export type MicroStep = string[];

export interface ConditionalSteps {
  /** Flag values that must all match, e.g. `{ "C": 1 }`. */
  when: Record<string, 0 | 1>;
  /** Steps used instead of the default ones when `when` matches. */
  steps: MicroStep[];
}

export interface InstructionDef {
  mnemonic: string;
  opcode: number;
  operand: OperandKind;
  description?: string;
  flagsAffected?: string[];
  /** Steps executed after the shared fetch steps. */
  steps: MicroStep[];
  /** Alternative steps for particular flag states. First match wins. */
  conditional?: ConditionalSteps[];
}

export interface PackedEncoding {
  /** Opcode and operand share one word: opcode in the high bits. */
  kind: "packed";
  opcodeBits: number;
  operandBits: number;
}

export interface MultiByteEncoding {
  /** Opcode word followed by `operandBytes` operand words (for larger-memory variants). */
  kind: "multi-byte";
  opcodeBits: number;
  operandBytes: number;
  endian?: "big" | "little";
}

export type Encoding = PackedEncoding | MultiByteEncoding;

export interface EepromChip {
  name: string;
  /** Control-word bit driven by each data pin, listed D7 first down to D0. */
  bits: number[];
}

export interface EepromAddressMap {
  /** EEPROM address lines carrying the step counter, LSB first. */
  step: number[];
  /** Address lines carrying the opcode, LSB first. */
  opcode: number[];
  /** Address lines that select which chip's byte is stored (Ben's A7 trick), LSB first. */
  chipSelect?: number[];
  /** Address line carrying each flag. */
  flags: Record<string, number>;
}

export interface EepromLayout {
  part?: string;
  sizeBytes: number;
  chips: EepromChip[];
  address: EepromAddressMap;
}

export interface MicrocodeSpec {
  /** Width of the control word in bits. */
  controlWordBits: number;
  /** Step slots per instruction in the EEPROM (2^step address lines). */
  stepSlots: number;
  /** Steps the hardware executes before the step counter resets. */
  maxSteps: number;
  /** Steps shared by every instruction (instruction fetch). */
  fetch: MicroStep[];
  eeprom: EepromLayout;
}

/** A fully resolved profile: `extends` applied and validated. */
export interface MachineProfile {
  id: string;
  name: string;
  version: string;
  description?: string;
  author?: string;
  references?: string[];
  word: { bits: number };
  memory: { addressBits: number; size: number };
  encoding: Encoding;
  /** Flag names, e.g. ["C", "Z"]. Order is the order of the flag index bits. */
  flags: string[];
  bus?: { floatingValue?: number };
  signals: ControlSignal[];
  microcode: MicrocodeSpec;
  instructions: InstructionDef[];
}
