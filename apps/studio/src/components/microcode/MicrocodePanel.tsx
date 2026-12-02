/**
 * Microcode tab: view and edit the control-word table, see an instruction's
 * timing diagram, compare machines, check the microcode for hardware problems,
 * and export EEPROM images.
 *
 * Editing never changes a saved profile directly: changes go into a draft
 * (lib/useDraftProfile) that the whole IDE runs immediately, until it is saved
 * as a profile or reverted.
 */
import {
  type InstructionDef,
  insertStep,
  type MachineProfile,
  type ProfileSummary,
  removeInstruction,
  removeStep,
  SAPSTUDIO_VERSION,
  targetForCell,
  toggleSignal,
  type VariantMeta,
} from "@sapstudio/core";
import { getExporter } from "@sapstudio/formats";
import { buildDisplayEeprom, buildEepromImages, flagsIndexOf, generateArduinoSketch, lintMicrocode } from "@sapstudio/microcode";
import { useMemo, useState } from "react";
import type { DraftProfile } from "../../lib/useDraftProfile";
import { getPlatform } from "../../platform";
import type { Simulator } from "../../sim/useSimulator";
import { InstructionDialog } from "./InstructionDialog";
import { MicrocodeTable } from "./MicrocodeTable";
import { ProfileCompare } from "./ProfileCompare";
import { SaveProfileDialog } from "./SaveProfileDialog";
import { TimingDiagram } from "./TimingDiagram";

type View = "table" | "timing" | "compare";

interface Props {
  /** The profile as saved in the registry. */
  base: MachineProfile;
  draft: DraftProfile;
  profiles: ProfileSummary[];
  sim: Simulator;
  onExport(fileName: string, content: string | Uint8Array, extension: string): void;
  onSaveProfile(meta: VariantMeta): void;
  onExportProfileJson(): void;
}

export function MicrocodePanel({ base, draft, profiles, sim, onExport, onSaveProfile, onExportProfileJson }: Props) {
  const [view, setView] = useState<View>("table");
  const [editing, setEditing] = useState(false);
  const [flagState, setFlagState] = useState<Record<string, 0 | 1>>({});
  const [dialog, setDialog] = useState<{ kind: "instruction"; def?: InstructionDef } | { kind: "save" } | null>(null);

  // Show the draft while editing, even if it is currently invalid, so it can be fixed.
  const profile = draft.draft ?? base;
  const lint = useMemo(() => lintMicrocode(profile), [profile]);
  const images = useMemo(() => buildEepromImages(draft.effective), [draft.effective]);
  const flagsIndex = flagsIndexOf(profile, flagState);
  const state = sim.machine.state;
  const problems = lint.filter((d) => d.severity !== "info" && (!d.microcode || d.microcode.flagsIndex === flagsIndex));
  const hiddenProblems = lint.filter((d) => d.severity !== "info" && d.microcode && d.microcode.flagsIndex !== flagsIndex).length;
  const nops = lint.filter((d) => d.code === "M503").length;

  const map = draft.effective.microcode.eeprom.address;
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
    const fileBase = `${draft.effective.id}${draft.modified ? "-edited" : ""}-${name}`;
    if (format === "arduino") {
      onExport(
        `${fileBase}.ino`,
        generateArduinoSketch(data, {
          title: `SAPStudio ${name} for ${draft.effective.name}`,
          notes: [note],
          generator: `SAPStudio ${SAPSTUDIO_VERSION}`,
        }),
        "ino",
      );
      return;
    }
    const exporter = getExporter(format);
    if (exporter)
      onExport(
        `${fileBase}.${exporter.extension}`,
        exporter.export({ name, width: 8, words: data }, { comment: note }),
        exporter.extension,
      );
  };

  const edit = (fn: (p: MachineProfile) => MachineProfile) => draft.apply(fn(profile));
  const cellTarget = (mnemonic: string, step: number) => targetForCell(profile, mnemonic, flagsIndex, step);

  const deleteInstruction = async (def: InstructionDef) => {
    if (await (await getPlatform()).confirm(`Delete instruction ${def.mnemonic}? Programs using it will stop assembling.`)) {
      edit((p) => removeInstruction(p, def.mnemonic));
    }
  };

  return (
    <div className="panel-scroll microcode-panel">
      <div className="mc-header">
        <nav className="seg-tabs">
          {(["table", "timing", "compare"] as const).map((v) => (
            <button type="button" key={v} className={view === v ? "active" : undefined} onClick={() => setView(v)}>
              {v === "table" ? "Table" : v === "timing" ? "Timing" : "Compare"}
            </button>
          ))}
        </nav>
        {profile.flags.length > 0 && view !== "compare" && (
          <span className="mc-flags">
            Flags:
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
        {view === "table" && (
          <button
            type="button"
            className={editing ? "primary" : undefined}
            onClick={() => setEditing(!editing)}
            title="Edit the microcode in the table"
          >
            {editing ? "✓ Done editing" : "✎ Edit microcode"}
          </button>
        )}
      </div>

      {(draft.modified || draft.draft || editing) && (
        <div className={`draft-bar${draft.errors.length ? " invalid" : ""}`}>
          <span>
            {draft.modified ? (
              <>
                <b>Edited</b> from <span className="mono">{base.id}</span>: the simulator, assembler and EEPROM exports use your
                changes.
              </>
            ) : (
              <>No changes yet. Click cells in the table to switch signals on or off.</>
            )}
          </span>
          <span className="buttons">
            <button type="button" onClick={draft.undo} disabled={!draft.canUndo} title="Undo">
              ↶ Undo
            </button>
            <button type="button" onClick={draft.redo} disabled={!draft.canRedo} title="Redo">
              ↷ Redo
            </button>
            <button type="button" onClick={draft.revert} disabled={!draft.draft}>
              Revert
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => setDialog({ kind: "save" })}
              disabled={!draft.modified || draft.errors.length > 0}
            >
              Save as profile…
            </button>
          </span>
        </div>
      )}
      {draft.errors.length > 0 && (
        <div className="mc-lint">
          <div className="diag diag-error">
            <b>Not applied:</b> these problems must be fixed first. The IDE keeps running the last valid version.
          </div>
          {draft.errors.slice(0, 6).map((d) => (
            <div key={d.message} className="diag diag-error">
              <b>{d.code}</b> {d.message}
            </div>
          ))}
        </div>
      )}

      {view === "table" && (
        <>
          <div className="mc-lint">
            {problems.length === 0 ? (
              <span className="ok">
                ✓ No bus conflicts or timing problems{hiddenProblems ? ` here (${hiddenProblems} in other flag states)` : ""}
                {nops ? `. ${nops} unused opcodes run as NOP.` : "."}
              </span>
            ) : (
              problems.map((d) => (
                <div key={`${d.code}${d.message}`} className={`diag diag-${d.severity}`}>
                  <b>{d.code}</b> {d.message}
                  {d.hint && <span className="muted"> ({d.hint})</span>}
                </div>
              ))
            )}
          </div>
          <div className="mc-table-wrap">
            <MicrocodeTable
              profile={profile}
              flagsIndex={flagsIndex}
              editing={editing}
              issues={lint}
              current={{ opcode: sim.machine.opcode, step: state.step, flags: state.flags }}
              onToggle={(mnemonic, step, signal) => {
                const { target, step: s } = cellTarget(mnemonic, step);
                edit((p) => toggleSignal(p, target, s, signal));
              }}
              onInsertStep={(mnemonic, step) => {
                const { target, step: s } = cellTarget(mnemonic, step);
                edit((p) => insertStep(p, target, s));
              }}
              onRemoveStep={(mnemonic, step) => {
                const { target, step: s } = cellTarget(mnemonic, step);
                edit((p) => removeStep(p, target, s));
              }}
              onEditInstruction={(def) => setDialog({ kind: "instruction", def })}
              onDeleteInstruction={(def) => void deleteInstruction(def)}
            />
          </div>
          {editing && (
            <div className="mc-edit-footer">
              <button type="button" onClick={() => setDialog({ kind: "instruction" })}>
                + Add instruction
              </button>
              <span className="hint">
                Fetch rows (shaded) are shared by every instruction. For JC/JZ-style instructions, tick the flags above to edit
                the variant that runs in that state.
              </span>
            </div>
          )}

          <h3 className="panel-heading">Control EEPROM{draft.modified ? " (from your edited microcode)" : ""}</h3>
          <p className="hint">
            {draft.effective.microcode.eeprom.part ?? "EEPROM"} · {layout}
          </p>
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
            <span className="muted">7-segment decoder. Decimal: unsigned and two's complement (A10). Hex: two hex digits.</span>
            <span className="buttons">
              <button
                type="button"
                onClick={() => exportImage("display", buildDisplayEeprom(), "bin", "Output display decoder (decimal)")}
              >
                Decimal .bin
              </button>
              <button
                type="button"
                onClick={() => exportImage("display", buildDisplayEeprom(), "arduino", "Output display decoder (decimal)")}
              >
                Decimal sketch
              </button>
              <button
                type="button"
                onClick={() =>
                  exportImage("display-hex", buildDisplayEeprom({ layout: "hex" }), "bin", "Output display decoder (hex)")
                }
              >
                Hex .bin
              </button>
            </span>
          </div>
          <h3 className="panel-heading">Profile file</h3>
          <div className="export-row">
            <span className="muted">
              {draft.modified
                ? "Save your changes as a profile first, then export it."
                : `The JSON document for ${base.id}, to share, version or use with sapasm -p.`}
            </span>
            <span className="buttons">
              <button type="button" onClick={onExportProfileJson} disabled={draft.modified}>
                Export profile JSON
              </button>
            </span>
          </div>
        </>
      )}

      {view === "timing" && <TimingDiagram profile={profile} flagsIndex={flagsIndex} onExport={onExport} />}
      {view === "compare" && <ProfileCompare profile={profile} base={base} modified={draft.modified} profiles={profiles} />}

      {dialog?.kind === "instruction" && (
        <InstructionDialog profile={profile} instruction={dialog.def} onApply={draft.apply} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "save" && (
        <SaveProfileDialog
          base={base}
          onClose={() => setDialog(null)}
          onSave={(meta) => {
            setDialog(null);
            setEditing(false);
            onSaveProfile(meta);
          }}
        />
      )}
    </div>
  );
}
