/**
 * Microcode viewer: the control-word table for each flag state, hardware lint,
 * and EEPROM exports (control logic and output display).
 * Editing microcode in the grid is planned for v0.4 (see docs/roadmap.md).
 */
import { type MachineProfile, SAPSTUDIO_VERSION } from "@sapstudio/core";
import { getExporter } from "@sapstudio/formats";
import {
  buildDisplayEeprom,
  buildEepromImages,
  buildMicrocodeTable,
  flagsIndexOf,
  generateArduinoSketch,
  lintMicrocode,
  signalsIn,
} from "@sapstudio/microcode";
import { useMemo, useState } from "react";
import type { Simulator } from "../sim/useSimulator";

interface Props {
  profile: MachineProfile;
  sim: Simulator;
  onExport(fileName: string, content: string | Uint8Array, extension: string): void;
}

export function MicrocodePanel({ profile, sim, onExport }: Props) {
  const [flagState, setFlagState] = useState<Record<string, 0 | 1>>({});
  const table = useMemo(() => buildMicrocodeTable(profile), [profile]);
  const lint = useMemo(() => lintMicrocode(profile), [profile]);
  const images = useMemo(() => buildEepromImages(profile, table), [profile, table]);
  const flagsIndex = flagsIndexOf(profile, flagState);
  const signals = [...profile.signals].sort((a, b) => b.bit - a.bit);
  const { maxSteps } = profile.microcode;
  const stepNumbers = Array.from({ length: maxSteps }, (_, i) => i);
  const state = sim.machine.state;
  const instructions = [...profile.instructions].sort((a, b) => a.opcode - b.opcode);
  const problems = lint.filter((d) => d.severity !== "info");
  const infos = lint.length - problems.length;
  const map = profile.microcode.eeprom.address;
  const lines = (name: string, list: readonly number[] | undefined) =>
    list?.length ? `${name} A${list[0]}${list.length > 1 ? `–A${list[list.length - 1]}` : ""}` : null;
  const layout = [
    lines("step", map.step),
    lines("opcode", map.opcode),
    lines("chip select", map.chipSelect),
    ...Object.entries(map.flags).map(([f, l]) => `${f} A${l}`),
  ]
    .filter(Boolean)
    .join(" · ");

  const exportImage = (name: string, data: Uint8Array, format: "bin" | "ihex" | "logisim" | "arduino", note: string) => {
    const base = `${profile.id}-${name}`;
    if (format === "arduino") {
      onExport(
        `${base}.ino`,
        generateArduinoSketch(data, {
          title: `SAPStudio ${name} for ${profile.name}`,
          notes: [note],
          generator: `SAPStudio ${SAPSTUDIO_VERSION}`,
        }),
        "ino",
      );
      return;
    }
    const exporter = getExporter(format);
    if (!exporter) return;
    onExport(
      `${base}.${exporter.extension}`,
      exporter.export({ name, width: 8, words: data }, { comment: note }),
      exporter.extension,
    );
  };

  return (
    <div className="panel-scroll microcode-panel">
      <div className="mc-toolbar">
        {profile.flags.length > 0 && (
          <span className="mc-flags">
            Show steps for flags:
            {profile.flags.map((f) => (
              <label key={f} className="checkbox">
                <input
                  type="checkbox"
                  checked={flagState[f] === 1}
                  onChange={(e) => setFlagState({ ...flagState, [f]: e.target.checked ? 1 : 0 })}
                />
                {f}
              </label>
            ))}
          </span>
        )}
        <span className="muted">
          {profile.microcode.eeprom.part ?? "EEPROM"} · {layout}
        </span>
      </div>

      <div className="mc-lint">
        {problems.length === 0 ? (
          <span className="ok">✓ No bus conflicts or timing problems{infos ? ` (${infos} unused opcodes run as NOP)` : ""}</span>
        ) : (
          problems.map((d) => (
            <div key={`${d.code}${d.message}`} className={`diag diag-${d.severity}`}>
              <b>{d.code}</b> {d.message}
            </div>
          ))
        )}
      </div>

      <div className="mc-table-wrap">
        <table className="grid mc-table">
          <thead>
            <tr>
              <th>Instr</th>
              <th>Step</th>
              {signals.map((s) => (
                <th key={s.name} title={s.description} className="sig">
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {instructions.map((def) =>
              stepNumbers.map((step) => {
                const word = table.words[flagsIndex]?.[def.opcode]?.[step] ?? 0;
                const on = new Set(signalsIn(profile, word));
                const current = sim.machine.opcode === def.opcode && state.step === step && state.flags === flagsIndex;
                return (
                  <tr
                    key={`${def.mnemonic}-${step}`}
                    className={`${step === 0 ? "group-start" : ""}${current ? " current" : ""}`}
                  >
                    {step === 0 && (
                      <td rowSpan={maxSteps} className="mc-name" title={def.description}>
                        <b>{def.mnemonic}</b>
                        <small>{def.opcode.toString(2).padStart(profile.encoding.opcodeBits, "0")}</small>
                      </td>
                    )}
                    <td className="mono muted">T{step}</td>
                    {signals.map((s) => (
                      <td key={s.name} className={on.has(s.name) ? "dot on" : "dot"}>
                        {on.has(s.name) ? "●" : ""}
                      </td>
                    ))}
                  </tr>
                );
              }),
            )}
          </tbody>
        </table>
      </div>

      <h3 className="panel-heading">Control EEPROM</h3>
      {images.map((img) => (
        <div key={img.name} className="export-row">
          <span>
            <b>{img.name}</b> <span className="muted">{img.description}</span>
          </span>
          <span className="buttons">
            <button type="button" onClick={() => exportImage(img.name, img.data, "bin", img.description)}>
              .bin
            </button>
            <button type="button" onClick={() => exportImage(img.name, img.data, "ihex", img.description)}>
              Intel HEX
            </button>
            <button type="button" onClick={() => exportImage(img.name, img.data, "logisim", img.description)}>
              Logisim
            </button>
            <button type="button" onClick={() => exportImage(img.name, img.data, "arduino", img.description)}>
              Arduino sketch
            </button>
          </span>
        </div>
      ))}
      <h3 className="panel-heading">Output display EEPROM</h3>
      <div className="export-row">
        <span className="muted">7-segment decoder: unsigned and two's-complement modes (A10).</span>
        <span className="buttons">
          <button type="button" onClick={() => exportImage("display", buildDisplayEeprom(), "bin", "Output display decoder")}>
            .bin
          </button>
          <button type="button" onClick={() => exportImage("display", buildDisplayEeprom(), "arduino", "Output display decoder")}>
            Arduino sketch
          </button>
        </span>
      </div>
    </div>
  );
}
