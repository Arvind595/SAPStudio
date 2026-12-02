/** Minimal dropdown menu: closes on outside click, Escape, or choosing an item. */
import { type ReactNode, useEffect, useRef, useState } from "react";

export interface MenuItem {
  id: string;
  label: ReactNode;
  hint?: string;
  separatorBefore?: boolean;
  disabled?: boolean;
}

interface Props {
  label: ReactNode;
  title?: string;
  items: MenuItem[];
  onSelect(id: string): void;
  align?: "left" | "right";
}

export function Menu({ label, title, items, onSelect, align = "left" }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className="menu" ref={root}>
      <button
        type="button"
        className={open ? "active" : undefined}
        title={title}
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {label} <span className="caret">▾</span>
      </button>
      {open && (
        <div className={`menu-list ${align}`} role="menu">
          {items.map((item) => (
            <div key={item.id}>
              {item.separatorBefore && <hr />}
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  onSelect(item.id);
                }}
              >
                <span>{item.label}</span>
                {item.hint && <span className="menu-hint">{item.hint}</span>}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
