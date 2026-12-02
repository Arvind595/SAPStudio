/** Diagnostics list. Clicking a row jumps to the line. */
import type { Diagnostic } from "@sapstudio/core";

interface Props {
  diagnostics: readonly Diagnostic[];
  onGotoLine(line: number): void;
}

const ICON = { error: "✖", warning: "▲", info: "ℹ" } as const;

export function ProblemsPanel({ diagnostics, onGotoLine }: Props) {
  if (diagnostics.length === 0) return <div className="problems-empty">No problems. The program assembles cleanly.</div>;
  return (
    <ul className="problems">
      {diagnostics.map((d, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: diagnostics have no identity
        <li key={i} className={`diag diag-${d.severity}`}>
          <button type="button" onClick={() => d.line && onGotoLine(d.line)}>
            <span className="diag-icon">{ICON[d.severity]}</span>
            <span className="diag-code">{d.code}</span>
            <span className="diag-msg">
              {d.message}
              {d.hint && <span className="diag-hint"> ({d.hint})</span>}
            </span>
            {d.line && (
              <span className="diag-loc">
                {d.file}:{d.line}:{d.column ?? 1}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
