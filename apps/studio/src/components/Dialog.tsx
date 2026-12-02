/** Modal dialog shell: backdrop click or Escape closes it. */
import { type ReactNode, useEffect } from "react";

interface Props {
  title: string;
  onClose(): void;
  children: ReactNode;
  /** Buttons shown at the bottom right. */
  actions?: ReactNode;
  width?: number;
}

export function Dialog({ title, onClose, children, actions, width = 520 }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: clicking the backdrop closes the dialog; Escape also closes it
    <div className="dialog-backdrop" onMouseDown={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-label={title}
        style={{ width: `min(${width}px, 92vw)` }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="dialog-body">{children}</div>
        {actions && <footer className="dialog-actions">{actions}</footer>}
      </div>
    </div>
  );
}
