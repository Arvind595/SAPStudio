/**
 * Add or edit one instruction: mnemonic, opcode, operand kind, description,
 * flags it affects, and its conditional variants. Steps are edited in the table.
 */
import { type InstructionDef, type MachineProfile, type OperandKind, upsertInstruction } from "@sapstudio/core";
import { useState } from "react";
import { Dialog } from "../Dialog";

interface Props {
  profile: MachineProfile;
  /** Instruction being edited; undefined adds a new one. */
  instruction?: InstructionDef;
  onApply(next: MachineProfile): void;
  onClose(): void;
}

const bin = (n: number, bits: number) => n.toString(2).padStart(bits, "0");

export function InstructionDialog({ profile, instruction, onApply, onClose }: Props) {
  const opcodeBits = profile.encoding.opcodeBits;
  const used = new Map(profile.instructions.map((i) => [i.opcode, i.mnemonic]));
  const free = Array.from({ length: 2 ** opcodeBits }, (_, i) => i).filter((op) => !used.has(op) || op === instruction?.opcode);
  const [mnemonic, setMnemonic] = useState(instruction?.mnemonic ?? "");
  const [opcode, setOpcode] = useState(instruction?.opcode ?? free[0] ?? 0);
  const [operand, setOperand] = useState<OperandKind>(instruction?.operand ?? "none");
  const [description, setDescription] = useState(instruction?.description ?? "");
  const [flagsAffected, setFlagsAffected] = useState<string[]>(instruction?.flagsAffected ?? []);
  const [conditional, setConditional] = useState(instruction?.conditional ?? []);
  const [newFlag, setNewFlag] = useState(profile.flags[0] ?? "");
  const [newValue, setNewValue] = useState<0 | 1>(1);

  const name = mnemonic.trim().toUpperCase();
  const clash = profile.instructions.find((i) => i.mnemonic.toUpperCase() === name && i.mnemonic !== instruction?.mnemonic);
  const problem = !name
    ? "Enter a mnemonic."
    : !/^[A-Z][A-Z0-9_]*$/.test(name)
      ? "Letters, digits and _ only, starting with a letter."
      : clash
        ? `${name} already exists.`
        : free.length === 0
          ? "Every opcode is in use."
          : undefined;

  const save = () => {
    if (problem) return;
    const def: InstructionDef = {
      mnemonic: name,
      opcode,
      operand,
      steps: instruction?.steps ?? [],
      ...(description.trim() ? { description: description.trim() } : {}),
      ...(flagsAffected.length ? { flagsAffected } : {}),
      ...(conditional.length ? { conditional } : {}),
    };
    onApply(upsertInstruction(profile, def, instruction?.mnemonic));
    onClose();
  };

  // A new variant starts as a copy of the default steps, like core's addConditional().
  const addVariant = () => {
    if (!newFlag) return;
    const when = { [newFlag]: newValue } as Record<string, 0 | 1>;
    if (conditional.some((c) => JSON.stringify(c.when) === JSON.stringify(when))) return;
    setConditional([...conditional, { when, steps: (instruction?.steps ?? []).map((s) => [...s]) }]);
  };
  const removeVariant = (index: number) => setConditional(conditional.filter((_, i) => i !== index));

  return (
    <Dialog
      title={instruction ? `Edit ${instruction.mnemonic}` : "Add instruction"}
      onClose={onClose}
      actions={
        <>
          {problem && <span className="form-error">{problem}</span>}
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={!!problem} onClick={save}>
            {instruction ? "Apply" : "Add"}
          </button>
        </>
      }
    >
      <div className="form-grid">
        <label htmlFor="ins-mnemonic">Mnemonic</label>
        <input id="ins-mnemonic" value={mnemonic} onChange={(e) => setMnemonic(e.target.value)} placeholder="LDB" />

        <label htmlFor="ins-opcode">Opcode</label>
        <select id="ins-opcode" value={opcode} onChange={(e) => setOpcode(Number(e.target.value))}>
          {free.map((op) => (
            <option key={op} value={op}>
              {bin(op, opcodeBits)} ({op}){op === instruction?.opcode ? " current" : ""}
            </option>
          ))}
        </select>

        <label htmlFor="ins-operand">Operand</label>
        <select id="ins-operand" value={operand} onChange={(e) => setOperand(e.target.value as OperandKind)}>
          <option value="none">none</option>
          <option value="address">address</option>
          <option value="immediate">immediate value</option>
        </select>

        <label htmlFor="ins-desc">Description</label>
        <input
          id="ins-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Load the byte at address into B."
        />

        {profile.flags.length > 0 && (
          <>
            <span>Sets flags</span>
            <span className="inline-checks">
              {profile.flags.map((f) => (
                <label key={f} className="checkbox">
                  <input
                    type="checkbox"
                    checked={flagsAffected.includes(f)}
                    onChange={(e) =>
                      setFlagsAffected(e.target.checked ? [...flagsAffected, f] : flagsAffected.filter((x) => x !== f))
                    }
                  />
                  {f}
                </label>
              ))}
            </span>
          </>
        )}
      </div>

      {profile.flags.length > 0 && (
        <section className="dialog-section">
          <h3>Conditional steps</h3>
          <p className="hint">
            A variant replaces the instruction's steps when its flag matches (this is how JC and JZ work). Edit a variant's steps
            in the table with the flag checkboxes set to match.
          </p>
          {conditional.length === 0 && <p className="muted">None: the same steps run for every flag state.</p>}
          {conditional.map((c, i) => (
            <div key={JSON.stringify(c.when)} className="variant-row">
              <span className="mono">
                when{" "}
                {Object.entries(c.when)
                  .map(([f, v]) => `${f}=${v}`)
                  .join(" ")}
                : {c.steps.length ? c.steps.map((s) => s.join(" ") || "-").join(" | ") : "no extra steps"}
              </span>
              <button type="button" onClick={() => removeVariant(i)}>
                Remove
              </button>
            </div>
          ))}
          <div className="variant-row">
            <span>
              Add variant when{" "}
              <select value={newFlag} onChange={(e) => setNewFlag(e.target.value)}>
                {profile.flags.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>{" "}
              ={" "}
              <select value={newValue} onChange={(e) => setNewValue(Number(e.target.value) as 0 | 1)}>
                <option value={1}>1</option>
                <option value={0}>0</option>
              </select>
            </span>
            <button type="button" onClick={addVariant}>
              Add variant
            </button>
          </div>
        </section>
      )}
    </Dialog>
  );
}
