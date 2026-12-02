/**
 * Microstep-accurate SAP simulator.
 *
 * Each `tick()` is one clock cycle: the control word for (flags, opcode, step)
 * is looked up in the microcode table, modules with an active *out* signal drive
 * the bus, and on the clock edge every active *in* signal latches the bus.
 * Because the simulator runs the same control words that go into the EEPROMs,
 * a microcode mistake shows up here exactly as it would on the breadboard.
 *
 * The simulator implements signal ROLES (see SignalRole), not names, so a
 * profile can rename signals freely. To support new hardware (a stack pointer,
 * a second output port, ...) add a role in core/profile/types.ts and handle it
 * in `tick()` below.
 */
import { BUS_OUTPUT_ROLES, type MachineProfile, opcodeOf, type SignalRole } from "@sapstudio/core";
import { buildMicrocodeTable, flagValues, type MicrocodeTable, signalsIn } from "@sapstudio/microcode";

export interface MachineState {
  a: number;
  b: number;
  ir: number;
  pc: number;
  mar: number;
  out: number;
  /** Flags register as a bit field: bit i = profile.flags[i]. */
  flags: number;
  /** Step counter (0 = first fetch step). */
  step: number;
  ram: number[];
  halted: boolean;
  /** Clock cycles executed since reset. */
  cycle: number;
  /** Address the current instruction was fetched from (PC at its step 0). */
  instructionAddress: number;
}

export interface TickInfo {
  cycle: number;
  step: number;
  instructionAddress: number;
  opcode: number;
  controlWord: number;
  signals: string[];
  /** Value on the bus during this cycle. */
  bus: number;
  /** Signals that drove the bus. */
  drivers: string[];
  /** Nothing drove the bus (value is the profile's floatingValue). */
  floating: boolean;
  /** More than one module drove the bus. */
  contention: boolean;
  alu: AluResult;
  /** New output-register value when OUT latched this cycle. */
  output?: number;
  /** RAM write this cycle. */
  ramWrite?: { address: number; value: number };
  /** The machine is halted after this cycle. */
  halted: boolean;
}

export interface AluResult {
  result: number;
  carry: 0 | 1;
  zero: 0 | 1;
}

export type StopReason = "halted" | "breakpoint" | "limit";

export interface RunOptions {
  /** Stop after this many clock cycles. */
  maxCycles: number;
  /** Instruction addresses to stop at (before the instruction is fetched). */
  breakpoints?: ReadonlySet<number>;
  /** Called for every cycle; return true to stop. */
  onTick?: (info: TickInfo) => boolean | undefined;
}

export interface RunResult {
  reason: StopReason;
  cycles: number;
  outputs: number[];
}

export class Machine {
  readonly profile: MachineProfile;
  readonly table: MicrocodeTable;
  state: MachineState;

  private readonly roleMask = new Map<SignalRole, number>();
  private readonly roleSignals = new Map<SignalRole, string[]>();
  private readonly wordMask: number;
  private readonly addressMask: number;
  private readonly operandMask: number;
  private readonly floatingValue: number;

  constructor(profile: MachineProfile, table: MicrocodeTable = buildMicrocodeTable(profile)) {
    this.profile = profile;
    this.table = table;
    for (const s of profile.signals) {
      this.roleMask.set(s.role, (this.roleMask.get(s.role) ?? 0) + 2 ** s.bit);
      this.roleSignals.set(s.role, [...(this.roleSignals.get(s.role) ?? []), s.name]);
    }
    this.wordMask = 2 ** profile.word.bits - 1;
    this.addressMask = 2 ** profile.memory.addressBits - 1;
    const enc = profile.encoding;
    this.operandMask = enc.kind === "packed" ? 2 ** enc.operandBits - 1 : 0;
    this.floatingValue = (profile.bus?.floatingValue ?? 0) & this.wordMask;
    this.state = Machine.blankState(profile.memory.size);
  }

  private static blankState(size: number): MachineState {
    return {
      a: 0,
      b: 0,
      ir: 0,
      pc: 0,
      mar: 0,
      out: 0,
      flags: 0,
      step: 0,
      ram: new Array<number>(size).fill(0),
      halted: false,
      cycle: 0,
      instructionAddress: 0,
    };
  }

  /** Press the reset button: clear registers, flags and step counter. RAM is kept. */
  reset(): void {
    const ram = this.state.ram;
    this.state = { ...Machine.blankState(ram.length), ram };
  }

  /** Copy an image into RAM and reset. */
  load(image: ArrayLike<number>): void {
    const ram = new Array<number>(this.profile.memory.size).fill(0);
    for (let i = 0; i < ram.length && i < image.length; i++) ram[i] = (image[i] ?? 0) & this.wordMask;
    this.state = { ...Machine.blankState(ram.length), ram };
  }

  /** Copy of the current state (safe to keep, e.g. for history). */
  snapshot(): MachineState {
    return { ...this.state, ram: [...this.state.ram] };
  }

  restore(state: MachineState): void {
    this.state = { ...state, ram: [...state.ram] };
  }

  get opcode(): number {
    return opcodeOf(this.profile, this.state.ir);
  }

  /** Control word for the coming clock cycle. */
  get controlWord(): number {
    const s = this.state;
    return this.table.words[s.flags]?.[this.opcode]?.[s.step] ?? 0;
  }

  flagValues(): Record<string, 0 | 1> {
    return flagValues(this.profile, this.state.flags);
  }

  /** What the ALU outputs right now (it computes continuously from A and B). */
  alu(subtract = this.has(this.controlWord, "alu-subtract")): AluResult {
    const { a, b } = this.state;
    const m = this.wordMask;
    const raw = subtract ? a + (~b & m) + 1 : a + b;
    const result = raw & m;
    return { result, carry: raw > m ? 1 : 0, zero: result === 0 ? 1 : 0 };
  }

  private has(word: number, role: SignalRole): boolean {
    const mask = this.roleMask.get(role);
    return mask !== undefined && (word & mask) !== 0;
  }

  /** Value a bus-output role would drive. */
  private driveValue(role: SignalRole, alu: AluResult): number {
    const s = this.state;
    switch (role) {
      case "ram-out":
        return s.ram[s.mar % s.ram.length] ?? 0;
      case "ir-out":
        return s.ir & this.operandMask;
      case "a-out":
        return s.a;
      case "alu-out":
        return alu.result;
      case "pc-out":
        return s.pc;
      default:
        return 0;
    }
  }

  /**
   * What the machine looks like right now, between clock edges: the control
   * word for the current step, the value on the bus and the ALU output. This is
   * what the LEDs on a real breadboard show. Does not change any state.
   */
  peek(): TickInfo {
    const s = this.state;
    const word = this.controlWord;
    const alu = this.alu(this.has(word, "alu-subtract"));
    const signals = signalsIn(this.profile, word);
    const drivers: string[] = [];
    let bus = 0;
    for (const role of BUS_OUTPUT_ROLES) {
      if (!this.has(word, role)) continue;
      bus |= this.driveValue(role, alu);
      drivers.push(...(this.roleSignals.get(role) ?? []).filter((n) => signals.includes(n)));
    }
    const floating = drivers.length === 0;
    return {
      cycle: s.cycle,
      step: s.step,
      instructionAddress: s.step === 0 ? s.pc : s.instructionAddress,
      opcode: this.opcode,
      controlWord: word,
      signals,
      bus: (floating ? this.floatingValue : bus) & this.wordMask,
      drivers,
      floating,
      contention: drivers.length > 1,
      alu,
      halted: s.halted,
    };
  }

  /** Execute one clock cycle. */
  tick(): TickInfo {
    const s = this.state;
    if (s.step === 0) s.instructionAddress = s.pc;
    const info = this.peek();
    const word = info.controlWord;
    const alu = info.alu;
    if (s.halted) return info;

    // HLT stops the clock before the edge: nothing latches.
    if (this.has(word, "halt")) {
      s.halted = true;
      info.halted = true;
      return info;
    }

    // Clock edge: compute every latch from the values before the edge.
    const v = info.bus;
    const before = { mar: s.mar, pc: s.pc };
    if (this.has(word, "ram-in")) {
      const address = before.mar % s.ram.length;
      s.ram[address] = v;
      info.ramWrite = { address, value: v };
    }
    if (this.has(word, "mar-in")) s.mar = v & this.addressMask;
    if (this.has(word, "ir-in")) s.ir = v;
    if (this.has(word, "a-in")) s.a = v;
    if (this.has(word, "b-in")) s.b = v;
    if (this.has(word, "out-in")) {
      s.out = v;
      info.output = v;
    }
    if (this.has(word, "pc-in")) s.pc = v & this.addressMask;
    else if (this.has(word, "pc-enable")) s.pc = (before.pc + 1) & this.addressMask;
    if (this.has(word, "flags-in")) {
      // Flags the ALU can produce, by name. A profile's `flags` picks which exist.
      const values: Record<string, number> = {
        C: alu.carry,
        Z: alu.zero,
        N: (alu.result >> (this.profile.word.bits - 1)) & 1,
      };
      s.flags = this.profile.flags.reduce((acc, name, i) => acc | ((values[name] ?? 0) << i), 0);
    }

    s.step = s.step + 1 >= this.profile.microcode.maxSteps ? 0 : s.step + 1;
    s.cycle++;
    return info;
  }

  /** Run until the current instruction finishes (step counter back at 0) or the machine halts. */
  stepInstruction(): TickInfo[] {
    const ticks: TickInfo[] = [];
    do {
      ticks.push(this.tick());
    } while (this.state.step !== 0 && !this.state.halted && ticks.length <= this.profile.microcode.stepSlots);
    return ticks;
  }

  /** Run until halt, a breakpoint, `onTick` asks to stop, or `maxCycles`. */
  run(options: RunOptions): RunResult {
    const outputs: number[] = [];
    let cycles = 0;
    while (cycles < options.maxCycles) {
      if (this.state.halted) return { reason: "halted", cycles, outputs };
      if (cycles > 0 && this.state.step === 0 && options.breakpoints?.has(this.state.pc)) {
        return { reason: "breakpoint", cycles, outputs };
      }
      const info = this.tick();
      cycles++;
      if (info.output !== undefined) outputs.push(info.output);
      if (options.onTick?.(info)) break;
    }
    return { reason: this.state.halted ? "halted" : "limit", cycles, outputs };
  }
}
