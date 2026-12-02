/** Side-by-side comparison of the current machine with another profile. */
import type { MachineProfile, ProfileSummary } from "@sapstudio/core";
import { diffProfiles, type StepDifference } from "@sapstudio/microcode";
import { useMemo, useState } from "react";
import { registry } from "../../lib/registry";

interface Props {
  profile: MachineProfile;
  /** Profile the current one was edited from (offered first). */
  base: MachineProfile;
  modified: boolean;
  profiles: ProfileSummary[];
}

function Changes({ d }: { d: StepDifference }) {
  return (
    <div className="diff-step">
      <span className="mono muted">T{d.step}</span>
      {d.added.map((s) => (
        <span key={`+${s}`} className="chip chip-add">
          +{s}
        </span>
      ))}
      {d.removed.map((s) => (
        <span key={`-${s}`} className="chip chip-remove">
          −{s}
        </span>
      ))}
      {d.when !== "always" && <span className="muted">when {d.when}</span>}
    </div>
  );
}

export function ProfileCompare({ profile, base, modified, profiles }: Props) {
  const others = profiles.filter((p) => p.id !== profile.id || modified);
  const [otherId, setOtherId] = useState(modified ? base.id : (others.find((p) => p.id !== profile.id)?.id ?? base.id));
  const other = registry.resolve(otherId).profile ?? base;
  const diff = useMemo(() => diffProfiles(other, profile), [other, profile]);
  const thisName = modified ? `your edited ${profile.id}` : profile.id;

  return (
    <div className="compare">
      <div className="mc-toolbar">
        <label className="inline-field compare-pick">
          <span>
            Compare <b className="nowrap">{thisName}</b> with
          </span>
          <select value={otherId} onChange={(e) => setOtherId(e.target.value)}>
            {others.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.id === profile.id ? " (saved version)" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      {diff.same ? (
        <p className="ok">Same machine: no differences.</p>
      ) : (
        <>
          <p className="hint">
            Changes going from <span className="mono">{other.id}</span> to <span className="mono">{thisName}</span>.
          </p>
          {diff.other.length > 0 && (
            <section className="diff-section">
              <h4>Machine</h4>
              {diff.other.map((o) => (
                <div key={o} className="mono diff-line">
                  {o}
                </div>
              ))}
            </section>
          )}
          {diff.signals.added.length + diff.signals.removed.length + diff.signals.changed.length > 0 && (
            <section className="diff-section">
              <h4>Signals</h4>
              {diff.signals.added.map((s) => (
                <span key={s} className="chip chip-add">
                  +{s}
                </span>
              ))}
              {diff.signals.removed.map((s) => (
                <span key={s} className="chip chip-remove">
                  −{s}
                </span>
              ))}
              {diff.signals.changed.map((s) => (
                <span key={s} className="chip">
                  {s} changed
                </span>
              ))}
            </section>
          )}
          {diff.fetch.length > 0 && (
            <section className="diff-section">
              <h4>Fetch (every instruction)</h4>
              {diff.fetch.map((d) => (
                <Changes key={`${d.step}`} d={d} />
              ))}
            </section>
          )}
          {diff.instructions.map((ins) => (
            <section key={ins.mnemonic} className="diff-section">
              <h4>
                {ins.mnemonic} <span className={`chip chip-${ins.change}`}>{ins.change}</span>{" "}
                {ins.details.length > 0 && <span className="muted">{ins.details.join("; ")}</span>}
              </h4>
              {ins.steps.map((d) => (
                <Changes key={`${d.step}-${d.when}`} d={d} />
              ))}
            </section>
          ))}
        </>
      )}
    </div>
  );
}
