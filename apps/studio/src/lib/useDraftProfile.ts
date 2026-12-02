/**
 * Draft edits of the active machine profile (the microcode editor's working copy).
 *
 * - The draft belongs to one base profile id and is ignored when another profile is active.
 * - Every change is validated; the rest of the app runs the draft only while it is valid.
 * - Undo/redo history lives in memory; the draft itself is kept in local storage so
 *   unsaved microcode edits survive a reload.
 */
import { type Diagnostic, type MachineProfile, sameMachine, validateProfile } from "@sapstudio/core";
import { useCallback, useMemo, useRef, useState } from "react";
import { load, save } from "./storage";

interface StoredDraft {
  baseId: string;
  profile: MachineProfile;
}

const HISTORY_LIMIT = 100;

export interface DraftProfile {
  /** What the app should run: the valid draft, or the base profile. */
  effective: MachineProfile;
  /** The draft being edited, if any (may be invalid). */
  draft: MachineProfile | null;
  /** The draft differs from the base profile. */
  modified: boolean;
  /** Validation problems of the draft (empty when valid or no draft). */
  errors: Diagnostic[];
  apply(next: MachineProfile): void;
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
  /** Throw the draft away. */
  revert(): void;
}

export function useDraftProfile(base: MachineProfile): DraftProfile {
  const [stored, setStored] = useState<StoredDraft | null>(() => load<StoredDraft | null>("draft", null));
  const past = useRef<MachineProfile[]>([]);
  const future = useRef<MachineProfile[]>([]);
  const [, setTick] = useState(0);

  const draft = stored && stored.baseId === base.id ? stored.profile : null;

  const write = useCallback(
    (profile: MachineProfile | null) => {
      const next = profile ? { baseId: base.id, profile } : null;
      setStored(next);
      save("draft", next);
    },
    [base.id],
  );

  const validation = useMemo(() => (draft ? validateProfile(draft) : null), [draft]);
  const errors = validation?.diagnostics ?? [];
  const modified = draft !== null && !sameMachine(draft, base);
  const effective = draft && validation?.profile ? draft : base;

  const apply = useCallback(
    (next: MachineProfile) => {
      past.current = [...past.current, draft ?? base].slice(-HISTORY_LIMIT);
      future.current = [];
      write(sameMachine(next, base) ? null : next);
      setTick((t) => t + 1);
    },
    [draft, base, write],
  );

  const undo = useCallback(() => {
    const previous = past.current.pop();
    if (!previous) return;
    future.current.push(draft ?? base);
    write(sameMachine(previous, base) ? null : previous);
    setTick((t) => t + 1);
  }, [draft, base, write]);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(draft ?? base);
    write(sameMachine(next, base) ? null : next);
    setTick((t) => t + 1);
  }, [draft, base, write]);

  const revert = useCallback(() => {
    if (draft) past.current.push(draft);
    future.current = [];
    write(null);
    setTick((t) => t + 1);
  }, [draft, write]);

  return {
    effective,
    draft,
    modified,
    errors,
    apply,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    revert,
  };
}
