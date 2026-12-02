/**
 * Live RAM view. Each data bit is a clickable switch, like the DIP switches on
 * the breadboard's RAM module: clicking changes the simulator's RAM directly
 * (the source is not changed; re-assembling reloads the program).
 */
import { decodeInstruction, type MachineProfile, toBin, toHex } from "@sapstudio/core";
import type { Simulator } from "../sim/useSimulator";

interface Props {
  sim: Simulator;
  profile: MachineProfile;
  kinds: ReadonlyArray<string | undefined>;
}

const MAX_ROWS = 256;

export function MemoryPanel({ sim, profile, kinds }: Props) {
  const { ram, pc, mar } = sim.machine.state;
  const bits = profile.word.bits;
  const rows = ram.slice(0, MAX_ROWS);
  return (
    <div className="panel-scroll">
      <p className="hint">Click a bit to flip it in the simulator's RAM, like setting the DIP switches.</p>
      <table className="grid memory">
        <thead>
          <tr>
            <th />
            <th>Addr</th>
            <th>Data (click bits)</th>
            <th>Hex</th>
            <th>Dec</th>
            <th className="wide">Decoded</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((word, address) => {
            const decoded = decodeInstruction(profile, ram, address);
            const asCode = decoded.def
              ? `${decoded.def.mnemonic}${decoded.def.operand === "none" ? "" : ` ${decoded.operand}`}`
              : "";
            const kind = kinds[address];
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows are addresses
              <tr key={address} className={address === pc ? "current" : undefined}>
                <td className="markers">
                  {address === pc && <span className="tag tag-pc">PC</span>}
                  {address === mar && <span className="tag tag-mar">MAR</span>}
                </td>
                <td className="mono">
                  {address} <small className="muted">{toBin(address, profile.memory.addressBits)}</small>
                </td>
                <td className="mono switches">
                  {Array.from({ length: bits }, (_, i) => bits - 1 - i).map((bit) => (
                    <button
                      type="button"
                      key={bit}
                      className={`bit${(word >> bit) & 1 ? " on" : ""}${bit === 3 && bits === 8 ? " gap" : ""}`}
                      onClick={() => sim.toggleRamBit(address, bit)}
                      aria-label={`address ${address} bit ${bit}`}
                    >
                      {(word >> bit) & 1}
                    </button>
                  ))}
                </td>
                <td className="mono">{toHex(word, Math.ceil(bits / 4))}</td>
                <td className="mono">{word}</td>
                <td className="mono">
                  {kind === "data" || kind === "reserved" ? (
                    <span className="muted">data {word}</span>
                  ) : (
                    asCode || <span className="muted">{word}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {ram.length > MAX_ROWS && (
        <p className="hint">
          Showing the first {MAX_ROWS} of {ram.length} words.
        </p>
      )}
    </div>
  );
}
