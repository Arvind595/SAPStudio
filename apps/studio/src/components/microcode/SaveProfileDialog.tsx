/** Name and save the edited microcode as a machine profile. */
import type { MachineProfile, VariantMeta } from "@sapstudio/core";
import { useState } from "react";
import { checkProfileId } from "../../lib/profileDocs";
import { registry } from "../../lib/registry";
import { Dialog } from "../Dialog";

interface Props {
  base: MachineProfile;
  onSave(meta: VariantMeta): void;
  onClose(): void;
}

export function SaveProfileDialog({ base, onSave, onClose }: Props) {
  const baseIsCustom = registry.getDocument(base.id)?.builtin === false;
  const [id, setId] = useState(baseIsCustom ? base.id : `${base.id}-custom`);
  const [name, setName] = useState(baseIsCustom ? base.name : `${base.name} (custom)`);
  const [description, setDescription] = useState(baseIsCustom ? (base.description ?? "") : `Based on ${base.name}.`);
  const problem = checkProfileId(id) ?? (name.trim() ? undefined : "Enter a name.");
  const overwriting = registry.has(id) && !registry.getDocument(id)?.builtin;

  return (
    <Dialog
      title="Save as machine profile"
      onClose={onClose}
      actions={
        <>
          {problem && <span className="form-error">{problem}</span>}
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="primary"
            disabled={!!problem}
            onClick={() => onSave({ id, name: name.trim(), description: description.trim() || undefined })}
          >
            {overwriting ? "Update profile" : "Save profile"}
          </button>
        </>
      }
    >
      <p className="hint">
        Only your changes are stored, as a profile that extends{" "}
        <span className="mono">{baseIsCustom ? "its parent" : base.id}</span>. It appears in the Machine menu, and you can export
        it as JSON for the repository or for <span className="mono">sapasm -p</span>.
      </p>
      <div className="form-grid">
        <label htmlFor="pf-id">Id</label>
        <input id="pf-id" className="mono" value={id} onChange={(e) => setId(e.target.value.toLowerCase())} />
        <label htmlFor="pf-name">Name</label>
        <input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} />
        <label htmlFor="pf-desc">Description</label>
        <input id="pf-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      {overwriting && <p className="hint warn">A custom profile with this id exists and will be replaced.</p>}
    </Dialog>
  );
}
