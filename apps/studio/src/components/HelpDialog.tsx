/** Keyboard shortcuts, syntax cheat sheet and about information. */
import { SAPSTUDIO_VERSION } from "@sapstudio/core";
import { useEffect } from "react";
import { isDesktop } from "../platform";

const SHORTCUTS: Array<[string, string]> = [
  ["Ctrl+N", "New program"],
  ["Ctrl+O", "Open"],
  ["Ctrl+S / Ctrl+Shift+S", "Save / Save as"],
  ["F5", "Run / pause"],
  ["Shift+F5", "Reset"],
  ["F6", "One clock cycle"],
  ["F10", "One instruction"],
  ["F9", "Toggle breakpoint on the current line (or click the gutter)"],
  ["Ctrl+Space", "Autocomplete"],
  ["Ctrl+F", "Find / replace"],
];

export function HelpDialog({ onClose }: { onClose(): void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: clicking the backdrop closes the dialog; Escape also closes it
    <div className="dialog-backdrop" onMouseDown={onClose}>
      <div className="dialog" role="dialog" aria-label="Help" onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>SAPStudio {SAPSTUDIO_VERSION}</h2>
          <button type="button" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <p>
          IDE, assembler and simulator for Ben Eater's 8-bit breadboard computer and its variants. Running as the{" "}
          {isDesktop ? "desktop app" : "web app"}.
        </p>
        <h3>Syntax</h3>
        <pre className="cheatsheet">{`0: LDA 14        ; Ben style: address, then instruction or data
14: 28

loop:  ADD one   ; labels end with ':'
       JC  done
one    EQU 1     ; constants (also: one = 1)
       ORG 14    ; place what follows at address 14
       DB  1, -1, 'A', "hi"
       DS  2     ; reserve 2 words
       .profile ben-eater-sap1
Numbers: 14  0x0E  $0E  0b1110  %1110  0b0000_1110   Comments: ; or //`}</pre>
        <h3>Shortcuts</h3>
        <table className="grid">
          <tbody>
            {SHORTCUTS.map(([keys, what]) => (
              <tr key={keys}>
                <td className="mono">{keys}</td>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">
          Source, issues and docs:{" "}
          <a href="https://github.com/Arvind595/SAPStudio" target="_blank" rel="noreferrer">
            github.com/Arvind595/SAPStudio
          </a>
          . MIT licensed.
        </p>
      </div>
    </div>
  );
}
