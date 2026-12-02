/**
 * Breadboard view: modules laid out like Ben Eater's build (clock, RAM, IR and
 * control logic on the left, PC, A, ALU, B, output and flags on the right, the
 * bus in the middle). LEDs show the machine between clock edges, exactly as the
 * real LEDs would.
 */
import { indexProfile, type MachineProfile, toBin, toHex, toSigned } from "@sapstudio/core";
import { type DisplayMode, displayDigits } from "@sapstudio/microcode";
import type { ReactNode } from "react";
import { type Simulator, SPEEDS } from "../sim/useSimulator";
import { Led, Leds, SevenSegmentDigit } from "./Leds";

interface Props {
  sim: Simulator;
  profile: MachineProfile;
  displayMode: DisplayMode;
  onDisplayModeChange(mode: DisplayMode): void;
}

const speedLabel = (hz: number) => (hz === Number.POSITIVE_INFINITY ? "Max" : hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`);

function Module({
  title,
  value,
  children,
  className,
}: {
  title: string;
  value?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`module ${className ?? ""}`}>
      <header>
        <span className="module-title">{title}</span>
        {value !== undefined && <span className="module-value">{value}</span>}
      </header>
      <div className="module-body">{children}</div>
    </section>
  );
}

export function SimulatorPanel({ sim, profile, displayMode, onDisplayModeChange }: Props) {
  const m = sim.machine;
  const s = m.state;
  const now = m.peek();
  const wordBits = profile.word.bits;
  const addrBits = profile.memory.addressBits;
  const enc = profile.encoding;
  const operandBits = enc.kind === "packed" ? enc.operandBits : 0;
  const def = indexProfile(profile).byOpcode.get(m.opcode);
  const flagValues = m.flagValues();
  const digits = displayDigits(s.out, displayMode);
  const showValue = (v: number) =>
    displayMode === "hex" ? `0x${toHex(v, Math.ceil(wordBits / 4))}` : displayMode === "signed" ? toSigned(v, wordBits) : v;
  const fmt = (v: number, bits: number) => (
    <>
      {v} <small>0x{toHex(v, Math.ceil(bits / 4))}</small>
    </>
  );
  const active = new Set(now.signals);
  const subtracting = profile.signals.some((sig) => sig.role === "alu-subtract" && active.has(sig.name));
  const signalsByBit = [...profile.signals].sort((a, b) => b.bit - a.bit);
  const status = s.halted ? "Halted" : sim.running ? "Running" : sim.stopReason === "breakpoint" ? "Breakpoint" : "Stopped";

  return (
    <div className="sim-panel">
      <div className="sim-controls">
        <button type="button" onClick={sim.reset} title="Reset (Shift+F5)">
          ⟲ Reset
        </button>
        <button type="button" onClick={sim.stepBack} disabled={!sim.canStepBack} title="Undo the last step">
          ↶ Back
        </button>
        <button type="button" onClick={sim.stepMicro} disabled={s.halted} title="One clock cycle (F6)">
          Clock ⎍
        </button>
        <button type="button" onClick={sim.stepInstruction} disabled={s.halted} title="One instruction (F10)">
          Step ⤼
        </button>
        <button
          type="button"
          className="primary"
          onClick={sim.toggleRun}
          disabled={s.halted && !sim.running}
          title="Run / pause (F5)"
        >
          {sim.running ? "❚❚ Pause" : "▶ Run"}
        </button>
        <label className="speed">
          <span>Clock</span>
          <select value={String(sim.speed)} onChange={(e) => sim.setSpeed(Number(e.target.value))}>
            {SPEEDS.map((hz) => (
              <option key={hz} value={String(hz)}>
                {speedLabel(hz)}
              </option>
            ))}
          </select>
        </label>
        <span className={`sim-status status-${status.toLowerCase()}`}>{status}</span>
        <span className="sim-cycles">cycle {s.cycle}</span>
      </div>

      <div className="breadboard">
        <div className="bb-col">
          <Module title="Clock / step" value={s.halted ? "HLT" : `T${s.step}`}>
            <div className="led-row">
              {Array.from({ length: profile.microcode.maxSteps }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed list of step LEDs
                <Led key={i} on={s.step === i} color="green" label={`T${i}`} />
              ))}
              <Led on={s.halted} color="red" label="HLT" />
            </div>
          </Module>
          <Module title="Memory address" value={fmt(s.mar, addrBits)}>
            <Leds value={s.mar} bits={addrBits} color="yellow" />
          </Module>
          <Module title={`RAM [${s.mar}]`} value={fmt(s.ram[s.mar] ?? 0, wordBits)}>
            <Leds value={s.ram[s.mar] ?? 0} bits={wordBits} color="red" />
          </Module>
          <Module
            title="Instruction register"
            value={def ? `${def.mnemonic}${def.operand === "none" ? "" : ` ${s.ir & (2 ** operandBits - 1)}`}` : "?"}
          >
            <Leds value={s.ir} bits={wordBits} color="blue" lowColor="yellow" splitAt={operandBits} />
          </Module>
        </div>

        <div className="bb-bus">
          <div className="bus-title">Bus</div>
          <div className="bus-leds">
            {Array.from({ length: wordBits }, (_, i) => wordBits - 1 - i).map((bit) => (
              <span key={bit} className={`led led-red${(now.bus >> bit) & 1 ? " on" : ""}`} title={`bus bit ${bit}`} />
            ))}
          </div>
          <div className="bus-value">{now.bus}</div>
          <div
            className={`bus-driver${now.contention ? " warn" : ""}`}
            title={now.contention ? "Bus contention" : "Driving the bus"}
          >
            {now.floating ? "—" : now.drivers.join("+")}
          </div>
        </div>

        <div className="bb-col">
          <Module title="Program counter" value={fmt(s.pc, addrBits)}>
            <Leds value={s.pc} bits={addrBits} color="green" />
          </Module>
          <Module title="A register" value={fmt(s.a, wordBits)}>
            <Leds value={s.a} bits={wordBits} color="red" />
          </Module>
          <Module title={`ALU ${subtracting ? "A−B" : "A+B"}`} value={fmt(now.alu.result, wordBits)}>
            <Leds value={now.alu.result} bits={wordBits} color="red" />
            <span className="alu-flags">
              carry {now.alu.carry} · zero {now.alu.zero}
            </span>
          </Module>
          <Module title="B register" value={fmt(s.b, wordBits)}>
            <Leds value={s.b} bits={wordBits} color="red" />
          </Module>
          <Module title="Output" className="output-module" value={showValue(s.out)}>
            <div className="seg-display" title={toBin(s.out, wordBits)}>
              <SevenSegmentDigit pattern={digits.sign} />
              <SevenSegmentDigit pattern={digits.hundreds} />
              <SevenSegmentDigit pattern={digits.tens} />
              <SevenSegmentDigit pattern={digits.ones} />
            </div>
            <nav className="seg-tabs small" aria-label="Display mode">
              {(["unsigned", "signed", "hex"] as const).map((m) => (
                <button
                  type="button"
                  key={m}
                  className={displayMode === m ? "active" : undefined}
                  onClick={() => onDisplayModeChange(m)}
                >
                  {m === "unsigned" ? "unsigned" : m === "signed" ? "two's compl." : "hex"}
                </button>
              ))}
            </nav>
          </Module>
          {profile.flags.length > 0 && (
            <Module title="Flags">
              <div className="led-row">
                {profile.flags.map((f) => (
                  <Led key={f} on={flagValues[f] === 1} color="green" label={f} />
                ))}
              </div>
            </Module>
          )}
        </div>
      </div>

      <Module title="Control word" className="control-module" value={now.signals.length ? now.signals.join(" ") : "—"}>
        <div className="control-leds">
          {signalsByBit.map((sig) => (
            <Led key={sig.name} on={active.has(sig.name)} color="blue" label={sig.name} title={sig.description} />
          ))}
        </div>
      </Module>

      <Module title="Output history" className="history-module">
        <div className="output-history">
          {sim.outputs.length === 0 ? (
            <span className="muted">No output yet</span>
          ) : (
            sim.outputs.slice(-24).map((v, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: append-only history
              <span key={i}>{showValue(v)}</span>
            ))
          )}
        </div>
      </Module>
    </div>
  );
}
