/**
 * The control-word table: one row per instruction step, one column per signal,
 * for the selected flag state. In edit mode every cell is a switch.
 *
 * Rows T0..T(fetch-1) are the shared fetch steps: editing them in any
 * instruction edits them for all. Rows past `maxSteps` are shown greyed: the
 * step counter resets before they run.
 */
import { type Diagnostic, getSteps, type InstructionDef, type MachineProfile, targetForCell } from "@sapstudio/core";
import { buildMicrocodeTable, signalsIn, stepsFor } from "@sapstudio/microcode";
import { useMemo } from "react";

interface Props {
  profile: MachineProfile;
  flagsIndex: number;
  editing: boolean;
  issues: readonly Diagnostic[];
  /** Highlight the step the simulator is about to run. */
  current: { opcode: number; step: number; flags: number } | null;
  onToggle(mnemonic: string, absoluteStep: number, signal: string): void;
  onInsertStep(mnemonic: string, absoluteStep: number): void;
  onRemoveStep(mnemonic: string, absoluteStep: number): void;
  onEditInstruction(def: InstructionDef): void;
  onDeleteInstruction(def: InstructionDef): void;
}

export function MicrocodeTable(props: Props) {
  const { profile, flagsIndex, editing, issues, current } = props;
  const table = useMemo(() => buildMicrocodeTable(profile), [profile]);
  const signals = useMemo(() => [...profile.signals].sort((a, b) => b.bit - a.bit), [profile]);
  const instructions = useMemo(() => [...profile.instructions].sort((a, b) => a.opcode - b.opcode), [profile]);
  const { maxSteps, stepSlots, fetch } = profile.microcode;
  const opcodeBits = profile.encoding.opcodeBits;

  // Lint findings for the shown flag state, by "opcode:step".
  const issueAt = useMemo(() => {
    const map = new Map<string, Diagnostic>();
    for (const d of issues) {
      const at = d.microcode;
      if (!at || at.flagsIndex !== flagsIndex) continue;
      const key = `${at.opcode}:${at.step}`;
      if (!map.has(key) || d.severity === "error") map.set(key, d);
    }
    return map;
  }, [issues, flagsIndex]);

  return (
    <table className={`grid mc-table${editing ? " editing" : ""}`}>
      <thead>
        <tr>
          <th>Instr</th>
          <th>Step</th>
          {signals.map((s) => (
            <th key={s.name} title={`${s.description ?? ""} (bit ${s.bit}, ${s.role})`} className="sig">
              {s.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {instructions.map((def) => {
          const steps = stepsFor(profile, def, flagsIndex);
          const rows = Math.max(maxSteps, steps.length);
          const cell = targetForCell(profile, def.mnemonic, flagsIndex, fetch.length);
          const variant = cell.target.kind === "instruction" ? cell.target.conditional : undefined;
          const variantLabel =
            variant === undefined
              ? undefined
              : Object.entries(def.conditional?.[variant]?.when ?? {})
                  .map(([f, v]) => `${f}=${v}`)
                  .join(" ");
          const ownSteps = getSteps(profile, cell.target).length;
          const stepNumbers = Array.from({ length: rows }, (_, i) => i);
          return stepNumbers.map((step) => {
            const word = table.words[flagsIndex]?.[def.opcode]?.[step] ?? 0;
            const on = new Set(step < stepSlots ? signalsIn(profile, word) : (steps[step] ?? []));
            const isFetch = step < fetch.length;
            const beyond = step >= maxSteps;
            const issue =
              issueAt.get(`${def.opcode}:${step}`) ??
              (beyond && steps[step] ? issueAt.get(`${def.opcode}:${maxSteps}`) : undefined);
            const isCurrent = current?.opcode === def.opcode && current.step === step && current.flags === flagsIndex;
            const canInsert = fetch.length + ownSteps < stepSlots && (isFetch || step - fetch.length < ownSteps);
            const className = [
              step === 0 ? "group-start" : "",
              isFetch ? "fetch-row" : "",
              beyond ? "beyond" : "",
              isCurrent ? "current" : "",
              issue ? `issue issue-${issue.severity}` : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <tr key={`${def.mnemonic}-${step}`} className={className} title={issue?.message}>
                {step === 0 && (
                  <td rowSpan={rows} className="mc-name" title={def.description}>
                    <b>{def.mnemonic}</b>
                    <small>{def.opcode.toString(2).padStart(opcodeBits, "0")}</small>
                    {variantLabel && <span className="variant-tag">when {variantLabel}</span>}
                    {editing && (
                      <span className="mc-name-actions">
                        <button type="button" title={`Edit ${def.mnemonic}`} onClick={() => props.onEditInstruction(def)}>
                          ✎
                        </button>
                        <button type="button" title={`Delete ${def.mnemonic}`} onClick={() => props.onDeleteInstruction(def)}>
                          ✕
                        </button>
                      </span>
                    )}
                  </td>
                )}
                <td
                  className="mono step-label"
                  title={
                    isFetch
                      ? "Fetch step: shared by every instruction"
                      : beyond
                        ? "Never runs: the step counter resets first"
                        : undefined
                  }
                >
                  T{step}
                  {editing && !beyond && (
                    <span className="step-actions">
                      <button
                        type="button"
                        title="Insert an empty step here"
                        disabled={!canInsert}
                        onClick={() => props.onInsertStep(def.mnemonic, step)}
                      >
                        +
                      </button>
                      <button type="button" title="Delete this step" onClick={() => props.onRemoveStep(def.mnemonic, step)}>
                        −
                      </button>
                    </span>
                  )}
                </td>
                {signals.map((s) =>
                  editing && !beyond ? (
                    <td key={s.name} className={on.has(s.name) ? "dot on" : "dot"}>
                      <button
                        type="button"
                        className="cell"
                        aria-pressed={on.has(s.name)}
                        aria-label={`${def.mnemonic} T${step} ${s.name}`}
                        onClick={() => props.onToggle(def.mnemonic, step, s.name)}
                      >
                        {on.has(s.name) ? "●" : ""}
                      </button>
                    </td>
                  ) : (
                    <td key={s.name} className={on.has(s.name) ? "dot on" : "dot"}>
                      {on.has(s.name) ? "●" : ""}
                    </td>
                  ),
                )}
              </tr>
            );
          });
        })}
      </tbody>
    </table>
  );
}
