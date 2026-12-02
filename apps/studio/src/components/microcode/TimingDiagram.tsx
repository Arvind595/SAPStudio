/**
 * Logic-analyser style timing diagram of one instruction: the clock, then one
 * trace per control signal across the steps, for the selected flag state.
 * Can be saved as an SVG for documentation.
 */
import { BUS_INPUT_ROLES, BUS_OUTPUT_ROLES, type MachineProfile } from "@sapstudio/core";
import { stepsFor } from "@sapstudio/microcode";
import { useMemo, useRef, useState } from "react";

interface Props {
  profile: MachineProfile;
  flagsIndex: number;
  onExport(fileName: string, content: string, extension: string): void;
}

const LABEL_W = 64;
const STEP_W = 64;
const ROW_H = 22;
const TOP = 26;

export function TimingDiagram({ profile, flagsIndex, onExport }: Props) {
  const instructions = useMemo(() => [...profile.instructions].sort((a, b) => a.opcode - b.opcode), [profile]);
  const [mnemonic, setMnemonic] = useState(instructions[1]?.mnemonic ?? instructions[0]?.mnemonic ?? "");
  const [allSignals, setAllSignals] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const def = instructions.find((i) => i.mnemonic === mnemonic) ?? instructions[0];
  const roleOf = new Map(profile.signals.map((s) => [s.name, s.role]));
  const steps = def ? stepsFor(profile, def, flagsIndex) : profile.microcode.fetch;
  const columns = Math.max(profile.microcode.maxSteps, steps.length);
  const used = new Set(steps.flat());
  const signals = [...profile.signals].sort((a, b) => b.bit - a.bit).filter((s) => allSignals || used.has(s.name));
  const cols = Array.from({ length: columns }, (_, i) => i);
  const width = LABEL_W + columns * STEP_W + 8;
  const height = TOP + (signals.length + 2) * ROW_H + 8;
  const colour = (role: string | undefined) =>
    BUS_OUTPUT_ROLES.has(role as never)
      ? "var(--led-yellow)"
      : BUS_INPUT_ROLES.has(role as never)
        ? "var(--led-blue)"
        : "var(--led-green)";

  // One trace: high (y0) where active, low (y1) elsewhere, with vertical edges.
  const trace = (active: boolean[], y: number) => {
    const hi = y + 4;
    const lo = y + ROW_H - 6;
    let d = `M ${LABEL_W} ${active[0] ? hi : lo}`;
    active.forEach((on, i) => {
      const x = LABEL_W + i * STEP_W;
      const prev = i > 0 ? active[i - 1] : on;
      if (prev !== on) d += ` L ${x} ${on ? hi : lo}`;
      d += ` L ${x + STEP_W} ${on ? hi : lo}`;
    });
    return d;
  };

  const clock = () => {
    let d = `M ${LABEL_W} ${TOP + ROW_H - 6}`;
    for (let i = 0; i < columns; i++) {
      const x = LABEL_W + i * STEP_W;
      d += ` L ${x + STEP_W / 2} ${TOP + ROW_H - 6} L ${x + STEP_W / 2} ${TOP + 4} L ${x + STEP_W} ${TOP + 4} L ${x + STEP_W} ${TOP + ROW_H - 6}`;
    }
    return d;
  };

  const exportSvg = () => {
    if (!svgRef.current) return;
    // Resolve CSS variables so the file looks the same outside the app.
    const style = getComputedStyle(document.documentElement);
    const text = svgRef.current.outerHTML.replace(
      /var\((--[\w-]+)\)/g,
      (_, name: string) => style.getPropertyValue(name).trim() || "#888",
    );
    onExport(`${profile.id}-${mnemonic}-timing.svg`, `<?xml version="1.0" encoding="UTF-8"?>\n${text}\n`, "svg");
  };

  return (
    <div className="timing">
      <div className="mc-toolbar">
        <label className="inline-field">
          Instruction
          <select value={def?.mnemonic} onChange={(e) => setMnemonic(e.target.value)}>
            {instructions.map((i) => (
              <option key={i.mnemonic} value={i.mnemonic}>
                {i.mnemonic}
              </option>
            ))}
          </select>
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={allSignals} onChange={(e) => setAllSignals(e.target.checked)} /> show every signal
        </label>
        <span className="legend">
          <i style={{ background: "var(--led-yellow)" }} /> drives bus <i style={{ background: "var(--led-blue)" }} /> latches bus{" "}
          <i style={{ background: "var(--led-green)" }} /> control
        </span>
        <button type="button" onClick={exportSvg}>
          Save SVG
        </button>
      </div>
      <div className="timing-scroll">
        <svg
          ref={svgRef}
          xmlns="http://www.w3.org/2000/svg"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Timing diagram of ${mnemonic}`}
          fontFamily="monospace"
          fontSize="11"
        >
          <title>{`${profile.name}: ${mnemonic} timing`}</title>
          <rect x="0" y="0" width={width} height={height} fill="var(--bg-panel)" />
          {cols.map((i) => (
            <g key={i}>
              <rect
                x={LABEL_W + i * STEP_W}
                y={TOP}
                width={STEP_W}
                height={(signals.length + 2) * ROW_H}
                fill={
                  i < profile.microcode.fetch.length
                    ? "var(--current)"
                    : i >= profile.microcode.maxSteps
                      ? "rgba(127,127,127,0.12)"
                      : "none"
                }
              />
              <line x1={LABEL_W + i * STEP_W} x2={LABEL_W + i * STEP_W} y1={TOP - 6} y2={height - 8} stroke="var(--border)" />
              <text x={LABEL_W + i * STEP_W + STEP_W / 2} y={TOP - 10} textAnchor="middle" fill="var(--text-dim)">
                T{i}
              </text>
            </g>
          ))}
          <text x="6" y={TOP + 15} fill="var(--text-dim)">
            CLK
          </text>
          <path d={clock()} fill="none" stroke="var(--text-dim)" strokeWidth="1.5" />
          <text x="6" y={TOP + ROW_H + 15} fill="var(--text-dim)">
            BUS
          </text>
          {cols.map((i) => {
            const driver = (steps[i] ?? []).filter((n) => BUS_OUTPUT_ROLES.has(roleOf.get(n) as never)).join("+");
            return (
              <text
                key={i}
                x={LABEL_W + i * STEP_W + STEP_W / 2}
                y={TOP + ROW_H + 15}
                textAnchor="middle"
                fill="var(--led-yellow)"
              >
                {driver || "—"}
              </text>
            );
          })}
          {signals.map((s, r) => {
            const y = TOP + (r + 2) * ROW_H;
            const active = Array.from({ length: columns }, (_, i) => (steps[i] ?? []).includes(s.name));
            return (
              <g key={s.name}>
                <text x="6" y={y + 15} fill="var(--text)">
                  {s.name}
                </text>
                <path d={trace(active, y)} fill="none" stroke={colour(s.role)} strokeWidth="2" />
              </g>
            );
          })}
        </svg>
      </div>
      <p className="hint">
        Shaded columns are the shared fetch steps; grey columns never run because the step counter resets after T
        {profile.microcode.maxSteps - 1}. Signals take effect on the rising clock edge at the middle of each step.
      </p>
    </div>
  );
}
