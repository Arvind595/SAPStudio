/**
 * Runtime validation of a resolved profile.
 *
 * The JSON Schema in @sapstudio/profiles gives editors autocompletion; this
 * module is what the tools actually trust. It checks structure and the
 * cross-references the schema cannot express (signal names used in steps,
 * opcode ranges, EEPROM address lines, ...). Hardware sanity checks such as
 * bus contention live in @sapstudio/microcode's linter instead.
 */
import { type Diagnostic, diag } from "../diagnostics.js";
import type { MachineProfile, MicroStep } from "./types.js";
import { SIGNAL_ROLES } from "./types.js";

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const isStr = (v: unknown): v is string => typeof v === "string";

export interface ValidationResult {
  profile?: MachineProfile;
  diagnostics: Diagnostic[];
}

export function validateProfile(raw: unknown): ValidationResult {
  const out: Diagnostic[] = [];
  const id = isObj(raw) && isStr(raw.id) ? raw.id : "(unnamed)";
  const fail = (code: Parameters<typeof diag>[0], path: string, message: string): void => {
    out.push(diag(code, `${id}: ${path}: ${message}`));
  };

  if (!isObj(raw)) {
    fail("P400", "(root)", "profile must be a JSON object");
    return { diagnostics: out };
  }

  // ---- top-level shape -------------------------------------------------
  for (const key of ["id", "name", "version"]) {
    if (!isStr(raw[key]) || (raw[key] as string).length === 0) fail("P400", key, "must be a non-empty string");
  }
  if (isStr(raw.id) && !/^[a-z0-9][a-z0-9-]*$/.test(raw.id)) {
    fail("P400", "id", "use lowercase letters, digits and dashes");
  }

  const word = raw.word;
  if (!isObj(word) || !isInt(word.bits) || word.bits < 1 || word.bits > 16) {
    fail("P400", "word.bits", "must be an integer from 1 to 16");
  }
  const memory = raw.memory;
  if (!isObj(memory) || !isInt(memory.addressBits) || !isInt(memory.size)) {
    fail("P400", "memory", "needs integer addressBits and size");
  } else if (memory.size > 2 ** memory.addressBits || memory.size < 1) {
    fail("P405", "memory.size", `must be 1..${2 ** memory.addressBits} for ${memory.addressBits} address bits`);
  }

  const encoding = raw.encoding;
  let opcodeBits = 0;
  if (!isObj(encoding) || !isInt(encoding.opcodeBits)) {
    fail("P400", "encoding", "needs kind and opcodeBits");
  } else {
    opcodeBits = encoding.opcodeBits;
    if (encoding.kind === "packed") {
      if (!isInt(encoding.operandBits)) fail("P400", "encoding.operandBits", "must be an integer");
      else if (isObj(word) && isInt(word.bits) && opcodeBits + encoding.operandBits > word.bits) {
        fail("P405", "encoding", "opcodeBits + operandBits must fit in word.bits");
      }
    } else if (encoding.kind === "multi-byte") {
      if (!isInt(encoding.operandBytes) || encoding.operandBytes < 1) {
        fail("P400", "encoding.operandBytes", "must be an integer >= 1");
      }
      if (encoding.endian !== undefined && encoding.endian !== "big" && encoding.endian !== "little") {
        fail("P400", "encoding.endian", "must be 'big' or 'little'");
      }
    } else {
      fail("P400", "encoding.kind", "must be 'packed' or 'multi-byte'");
    }
  }

  const flags = Array.isArray(raw.flags) ? raw.flags : [];
  if (!Array.isArray(raw.flags) || !flags.every(isStr)) fail("P400", "flags", "must be an array of names");
  if (new Set(flags).size !== flags.length) fail("P403", "flags", "flag names must be unique");

  // ---- signals ----------------------------------------------------------
  const microcode = isObj(raw.microcode) ? raw.microcode : undefined;
  if (!microcode) fail("P400", "microcode", "is required");
  const cwBits = microcode && isInt(microcode.controlWordBits) ? microcode.controlWordBits : 0;
  if (microcode && (cwBits < 1 || cwBits > 32)) fail("P400", "microcode.controlWordBits", "must be 1..32");

  const signalNames = new Set<string>();
  const signals = Array.isArray(raw.signals) ? raw.signals : [];
  if (!Array.isArray(raw.signals)) fail("P400", "signals", "must be an array");
  const usedBits = new Map<number, string>();
  signals.forEach((s, i) => {
    const p = `signals[${i}]`;
    if (!isObj(s) || !isStr(s.name)) {
      fail("P400", p, "needs a name");
      return;
    }
    if (signalNames.has(s.name)) fail("P403", p, `duplicate signal name '${s.name}'`);
    signalNames.add(s.name);
    if (!isInt(s.bit) || s.bit < 0 || (cwBits > 0 && s.bit >= cwBits)) {
      fail("P405", `${p}.bit`, `'${s.name}' bit must be 0..${Math.max(cwBits - 1, 0)}`);
    } else if (usedBits.has(s.bit)) {
      fail("P403", `${p}.bit`, `'${s.name}' uses bit ${s.bit}, already used by '${usedBits.get(s.bit)}'`);
    } else {
      usedBits.set(s.bit, s.name);
    }
    if (!SIGNAL_ROLES.includes(s.role as never)) fail("P400", `${p}.role`, `'${String(s.role)}' is not a known role`);
  });

  const stepSlots = microcode && isInt(microcode.stepSlots) ? microcode.stepSlots : 0;
  const maxSteps = microcode && isInt(microcode.maxSteps) ? microcode.maxSteps : 0;
  if (microcode && stepSlots < 1) fail("P400", "microcode.stepSlots", "must be a positive integer");
  if (microcode && (maxSteps < 1 || maxSteps > stepSlots)) {
    fail("P405", "microcode.maxSteps", "must be 1..stepSlots");
  }

  const checkSteps = (steps: unknown, path: string): MicroStep[] => {
    if (!Array.isArray(steps)) {
      fail("P400", path, "must be an array of steps");
      return [];
    }
    steps.forEach((step, si) => {
      if (!Array.isArray(step) || !step.every(isStr)) {
        fail("P400", `${path}[${si}]`, "must list signal names");
        return;
      }
      for (const name of step) {
        if (!signalNames.has(name)) fail("P404", `${path}[${si}]`, `unknown signal '${name}'`);
      }
    });
    return steps as MicroStep[];
  };

  const fetch = microcode ? checkSteps(microcode.fetch, "microcode.fetch") : [];

  // ---- instructions ------------------------------------------------------
  const instructions = Array.isArray(raw.instructions) ? raw.instructions : [];
  if (!Array.isArray(raw.instructions)) fail("P400", "instructions", "must be an array");
  const mnemonics = new Set<string>();
  const opcodes = new Map<number, string>();
  instructions.forEach((ins, i) => {
    const p = `instructions[${i}]`;
    if (!isObj(ins) || !isStr(ins.mnemonic)) {
      fail("P400", p, "needs a mnemonic");
      return;
    }
    const m = ins.mnemonic.toUpperCase();
    const where = `${p} (${m})`;
    if (mnemonics.has(m)) fail("P403", where, "duplicate mnemonic");
    mnemonics.add(m);
    if (!isInt(ins.opcode) || ins.opcode < 0 || (opcodeBits > 0 && ins.opcode >= 2 ** opcodeBits)) {
      fail("P405", `${where}.opcode`, `must be 0..${2 ** opcodeBits - 1}`);
    } else if (opcodes.has(ins.opcode)) {
      fail("P403", `${where}.opcode`, `opcode ${ins.opcode} already used by ${opcodes.get(ins.opcode)}`);
    } else {
      opcodes.set(ins.opcode, m);
    }
    if (!["none", "address", "immediate"].includes(ins.operand as string)) {
      fail("P400", `${where}.operand`, "must be 'none', 'address' or 'immediate'");
    }
    const steps = checkSteps(ins.steps, `${where}.steps`);
    const variants: MicroStep[][] = [steps];
    if (ins.conditional !== undefined) {
      if (!Array.isArray(ins.conditional)) fail("P400", `${where}.conditional`, "must be an array");
      else
        ins.conditional.forEach((c, ci) => {
          const cp = `${where}.conditional[${ci}]`;
          if (!isObj(c) || !isObj(c.when)) {
            fail("P400", cp, "needs 'when' and 'steps'");
            return;
          }
          for (const [flag, value] of Object.entries(c.when)) {
            if (!flags.includes(flag)) fail("P406", `${cp}.when`, `unknown flag '${flag}'`);
            if (value !== 0 && value !== 1) fail("P400", `${cp}.when.${flag}`, "must be 0 or 1");
          }
          variants.push(checkSteps(c.steps, `${cp}.steps`));
        });
    }
    for (const v of variants) {
      if (stepSlots > 0 && fetch.length + v.length > stepSlots) {
        fail("P407", where, `fetch + instruction = ${fetch.length + v.length} steps, but only ${stepSlots} slots`);
      }
    }
  });

  // ---- EEPROM layout -----------------------------------------------------
  const eeprom = microcode && isObj(microcode.eeprom) ? microcode.eeprom : undefined;
  if (microcode && !eeprom) fail("P400", "microcode.eeprom", "is required");
  if (eeprom) {
    if (!isInt(eeprom.sizeBytes) || eeprom.sizeBytes < 1) fail("P400", "microcode.eeprom.sizeBytes", "must be > 0");
    const addressBits = isInt(eeprom.sizeBytes) ? Math.ceil(Math.log2(eeprom.sizeBytes)) : 0;
    const chips = Array.isArray(eeprom.chips) ? eeprom.chips : [];
    if (chips.length === 0) fail("P400", "microcode.eeprom.chips", "must list at least one chip");
    chips.forEach((chip, i) => {
      if (!isObj(chip) || !Array.isArray(chip.bits) || !chip.bits.every(isInt)) {
        fail("P400", `microcode.eeprom.chips[${i}]`, "needs name and bits");
        return;
      }
      for (const b of chip.bits) {
        if (b < 0 || b >= cwBits) fail("P405", `microcode.eeprom.chips[${i}].bits`, `bit ${b} outside control word`);
      }
    });
    const address = isObj(eeprom.address) ? eeprom.address : undefined;
    if (!address) fail("P400", "microcode.eeprom.address", "is required");
    else {
      const lines = new Map<number, string>();
      const claim = (line: unknown, what: string) => {
        if (!isInt(line) || line < 0 || line >= addressBits) {
          fail("P405", "microcode.eeprom.address", `${what} uses line ${String(line)}, chip has A0..A${addressBits - 1}`);
          return;
        }
        if (lines.has(line)) fail("P403", "microcode.eeprom.address", `A${line} used by both ${lines.get(line)} and ${what}`);
        lines.set(line, what);
      };
      const step = Array.isArray(address.step) ? address.step : [];
      const opcode = Array.isArray(address.opcode) ? address.opcode : [];
      step.forEach((l, i) => {
        claim(l, `step bit ${i}`);
      });
      opcode.forEach((l, i) => {
        claim(l, `opcode bit ${i}`);
      });
      if (2 ** step.length < stepSlots)
        fail("P405", "microcode.eeprom.address.step", `needs ${Math.ceil(Math.log2(stepSlots))} lines for ${stepSlots} slots`);
      if (opcode.length < opcodeBits) fail("P405", "microcode.eeprom.address.opcode", `needs ${opcodeBits} lines`);
      const select = Array.isArray(address.chipSelect) ? address.chipSelect : [];
      select.forEach((l, i) => {
        claim(l, `chip select bit ${i}`);
      });
      if (select.length > 0 && 2 ** select.length < chips.length) {
        fail("P405", "microcode.eeprom.address.chipSelect", `too few lines for ${chips.length} chips`);
      }
      const flagLines = isObj(address.flags) ? address.flags : {};
      for (const [flag, line] of Object.entries(flagLines)) {
        if (!flags.includes(flag)) fail("P406", "microcode.eeprom.address.flags", `unknown flag '${flag}'`);
        claim(line, `flag ${flag}`);
      }
      for (const flag of flags) {
        if (!(flag in flagLines)) fail("P406", "microcode.eeprom.address.flags", `flag '${flag}' has no address line`);
      }
    }
  }

  if (out.length > 0) return { diagnostics: out };
  return { profile: raw as unknown as MachineProfile, diagnostics: out };
}
