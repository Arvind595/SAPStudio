/**
 * SAPStudio main window.
 *
 * Data flow (one direction):
 *   source text + profile --assemble()--> AssemblyResult --> editor diagnostics, listing, memory
 *                                              \--> image --> simulator --> breadboard view
 * Assembling takes well under a millisecond for SAP-sized programs, so it runs
 * on every keystroke. All file access goes through ./platform.
 */
import {
  type AssemblyResult,
  assemble,
  DEFAULT_PROFILE_ID,
  disassemble,
  findProfileDirective,
  formatListing,
  type VariantMeta,
} from "@sapstudio/core";
import { EXPORTERS, programSheet } from "@sapstudio/formats";
import type { DisplayMode } from "@sapstudio/microcode";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Editor, type EditorApi } from "./components/Editor";
import { HelpDialog } from "./components/HelpDialog";
import { ListingPanel } from "./components/ListingPanel";
import { MemoryPanel } from "./components/MemoryPanel";
import { Menu, type MenuItem } from "./components/Menu";
import { MicrocodePanel } from "./components/microcode/MicrocodePanel";
import { ProblemsPanel } from "./components/ProblemsPanel";
import { SimulatorPanel } from "./components/SimulatorPanel";
import { EXAMPLES, NEW_PROGRAM } from "./lib/examples";
import { buildSaveDocument, profileJson } from "./lib/profileDocs";
import { addCustomProfile, registry } from "./lib/registry";
import { load, save } from "./lib/storage";
import { useDraftProfile } from "./lib/useDraftProfile";
import { ASM_FILTER, getPlatform, isDesktop, PROFILE_FILTER, type SavedFile } from "./platform";
import { useSimulator } from "./sim/useSimulator";

type Tab = "simulator" | "memory" | "listing" | "microcode";
type Theme = "dark" | "light";

const TABS: Array<[Tab, string]> = [
  ["simulator", "Simulator"],
  ["memory", "Memory"],
  ["listing", "Listing"],
  ["microcode", "Microcode"],
];

export function App() {
  // ---- document -------------------------------------------------------------
  const [source, setSource] = useState(() => load("source", NEW_PROGRAM));
  const [docVersion, setDocVersion] = useState(0);
  const [fileName, setFileName] = useState(() => load("fileName", "untitled.asm"));
  const [fileTarget, setFileTarget] = useState<SavedFile | undefined>();
  const [dirty, setDirty] = useState(false);
  const [breakpointLines, setBreakpointLines] = useState<number[]>(() => load("breakpoints", []));
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const editor = useRef<EditorApi | null>(null);

  // ---- profile ----------------------------------------------------------------
  const [selectedProfile, setSelectedProfile] = useState(() => load("profile", DEFAULT_PROFILE_ID));
  const [profilesVersion, setProfilesVersion] = useState(0);
  const directive = useMemo(() => findProfileDirective(source), [source]);
  const directiveActive = directive !== undefined && registry.has(directive);
  const profileId = directiveActive ? directive : registry.has(selectedProfile) ? selectedProfile : DEFAULT_PROFILE_ID;
  // biome-ignore lint/correctness/useExhaustiveDependencies: profilesVersion invalidates after a profile file is loaded
  const baseProfile = useMemo(
    () => registry.resolve(profileId).profile ?? registry.get(DEFAULT_PROFILE_ID),
    [profileId, profilesVersion],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: list changes only when profiles are added
  const profiles = useMemo(() => registry.list().filter((p) => p.valid), [profilesVersion]);
  // Microcode edits in progress: the whole IDE runs the (valid) draft until it is saved or reverted.
  const draft = useDraftProfile(baseProfile);
  const profile = draft.effective;

  // ---- assemble ---------------------------------------------------------------
  const result: AssemblyResult = useMemo(
    () => assemble(source, profile, { file: fileName, knownProfile: (id) => registry.has(id) }),
    [source, profile, fileName],
  );
  const errors = result.diagnostics.filter((d) => d.severity === "error").length;
  const warnings = result.diagnostics.filter((d) => d.severity === "warning").length;

  // The simulator keeps running the last program that assembled cleanly.
  const lastGood = useRef<{ key: string; image: number[] } | null>(null);
  const imageKey = result.ok ? `${profile.id}:${result.image.join(",")}` : (lastGood.current?.key ?? null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: imageKey captures the image content
  const image = useMemo(() => {
    if (result.ok) lastGood.current = { key: imageKey ?? "", image: result.image };
    return lastGood.current?.image ?? null;
  }, [imageKey]);

  const breakpointAddresses = useMemo(() => {
    const set = new Set<number>();
    for (const line of breakpointLines) {
      const address = result.sourceMap.findIndex(
        (ref, a) => ref?.file === fileName && ref.line === line && result.kinds[a] === "code",
      );
      if (address >= 0) set.add(address);
    }
    return set;
  }, [breakpointLines, result, fileName]);

  const sim = useSimulator(profile, image, breakpointAddresses);
  const state = sim.machine.state;
  const currentAddress = state.step === 0 ? state.pc : state.instructionAddress;
  const currentRef = result.ok ? result.sourceMap[currentAddress] : undefined;
  const executionLine = currentRef?.file === fileName ? currentRef.line : null;

  // ---- UI state -----------------------------------------------------------------
  const [tab, setTab] = useState<Tab>(() => load("tab", "simulator"));
  const [rightWidth, setRightWidth] = useState(() => load("rightWidth", 560));
  const [problemsOpen, setProblemsOpen] = useState(true);
  const [displayMode, setDisplayMode] = useState<DisplayMode>(() =>
    load<DisplayMode>("displayMode", load("signed", false) ? "signed" : "unsigned"),
  );
  const [theme, setTheme] = useState<Theme>(() => load("theme", "dark"));
  const [helpOpen, setHelpOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; kind: "info" | "error" } | null>(null);

  const notify = useCallback((text: string, kind: "info" | "error" = "info") => {
    setToast({ text, kind });
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 4000);
  }, []);

  // ---- persistence ----------------------------------------------------------------
  useEffect(() => save("source", source), [source]);
  useEffect(() => save("fileName", fileName), [fileName]);
  useEffect(() => save("profile", selectedProfile), [selectedProfile]);
  useEffect(() => save("breakpoints", breakpointLines), [breakpointLines]);
  useEffect(() => save("tab", tab), [tab]);
  useEffect(() => save("rightWidth", rightWidth), [rightWidth]);
  useEffect(() => save("displayMode", displayMode), [displayMode]);
  useEffect(() => {
    save("theme", theme);
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    document.title = `${dirty ? "• " : ""}${fileName} — SAPStudio`;
  }, [dirty, fileName]);
  useEffect(() => {
    if (!dirty || isDesktop) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ---- file actions ------------------------------------------------------------------
  const replaceDocument = useCallback((text: string, name: string, target?: SavedFile) => {
    setSource(text);
    setFileName(name);
    setFileTarget(target);
    setDirty(false);
    setBreakpointLines([]);
    setDocVersion((v) => v + 1);
  }, []);

  const confirmDiscard = useCallback(async () => {
    if (!dirty) return true;
    return (await getPlatform()).confirm(`Discard unsaved changes to ${fileName}?`);
  }, [dirty, fileName]);

  const actions = useMemo(
    () => ({
      async newFile() {
        if (await confirmDiscard()) replaceDocument(NEW_PROGRAM, "untitled.asm");
      },
      async open() {
        if (!(await confirmDiscard())) return;
        try {
          const file = await (await getPlatform()).openText(ASM_FILTER);
          if (file) replaceDocument(file.text, file.name, { name: file.name, path: file.path, handle: file.handle });
        } catch (error) {
          notify(`Could not open the file: ${String(error)}`, "error");
        }
      },
      async save(asNew = false) {
        try {
          const saved = await (await getPlatform()).saveText({
            suggestedName: fileName,
            text: source,
            filter: ASM_FILTER,
            target: asNew ? undefined : fileTarget,
          });
          if (!saved) return;
          setFileTarget(saved);
          setFileName(saved.name);
          setDirty(false);
          notify(`Saved ${saved.name}`);
        } catch (error) {
          notify(`Could not save: ${String(error)}`, "error");
        }
      },
      async loadExample(file: string) {
        const example = EXAMPLES.find((e) => e.file === file);
        if (example && (await confirmDiscard())) replaceDocument(example.source, example.file);
      },
      async loadProfileFile() {
        try {
          const file = await (await getPlatform()).openText(PROFILE_FILTER);
          if (!file) return;
          const added = addCustomProfile(JSON.parse(file.text));
          if (added.errors.length) {
            notify(`Profile problems: ${added.errors.slice(0, 3).join("; ")}`, "error");
            return;
          }
          setProfilesVersion((v) => v + 1);
          if (added.id) setSelectedProfile(added.id);
          notify(`Loaded profile ${added.id}`);
        } catch (error) {
          notify(`Could not load the profile: ${String(error)}`, "error");
        }
      },
      async exportFile(name: string, content: string | Uint8Array, extension: string) {
        try {
          const ok = await (await getPlatform()).saveExport({
            suggestedName: name,
            content,
            filter: { name: extension.toUpperCase(), extensions: [extension] },
          });
          if (ok) notify(`Exported ${name}`);
        } catch (error) {
          notify(`Export failed: ${String(error)}`, "error");
        }
      },
    }),
    [confirmDiscard, replaceDocument, fileName, source, fileTarget, notify],
  );

  /** Save the microcode draft as a profile, select it, and offer to point the program's .profile line at it. */
  const saveDraftAsProfile = useCallback(
    async (meta: VariantMeta) => {
      if (!draft.draft) return;
      try {
        const doc = buildSaveDocument(baseProfile.id, draft.draft, meta);
        const added = addCustomProfile(doc);
        if (added.errors.length) {
          notify(`Could not save the profile: ${added.errors.slice(0, 2).join("; ")}`, "error");
          return;
        }
        draft.revert();
        setProfilesVersion((v) => v + 1);
        setSelectedProfile(meta.id);
        if (directiveActive && directive !== meta.id) {
          const switchIt = await (await getPlatform()).confirm(
            `Saved ${meta.id}. Change this program's ".profile ${directive}" line to ".profile ${meta.id}" so it uses your machine?`,
          );
          if (switchIt) {
            const updated = source.replace(
              /^(\s*(?:[A-Za-z_][A-Za-z0-9_]*:\s*)?\.?profile\s+["']?)[a-z0-9][a-z0-9-]*/im,
              `$1${meta.id}`,
            );
            setSource(updated);
            setDirty(true);
            setDocVersion((v) => v + 1);
          } else {
            notify(`Saved ${meta.id}. The program's .profile line still selects ${directive}.`);
            return;
          }
        }
        notify(`Saved machine profile ${meta.id}`);
      } catch (error) {
        notify(`Could not save the profile: ${String(error)}`, "error");
      }
    },
    [draft, baseProfile.id, notify, directiveActive, directive, source],
  );

  const exportProgram = useCallback(
    (id: string) => {
      if (!result.ok) {
        notify("Fix the errors before exporting.", "error");
        return;
      }
      const base = fileName.replace(/\.[^.]+$/, "");
      if (id === "listing") return actions.exportFile(`${base}.lst`, formatListing(result, profile), "lst");
      if (id === "sheet") return actions.exportFile(`${base}-sheet.md`, programSheet(result, profile, fileName), "md");
      if (id === "disasm")
        return actions.exportFile(
          `${base}.disasm.asm`,
          disassemble(result.image, profile, { style: "ben", kinds: result.kinds }),
          "asm",
        );
      const exporter = EXPORTERS.find((e) => e.id === id);
      if (!exporter) return;
      const content = exporter.export(
        { name: base, width: profile.word.bits, words: result.image },
        { comment: `${fileName} for ${profile.id}` },
      );
      const suffix = exporter.extension === "txt" ? `-${exporter.id}` : "";
      return actions.exportFile(`${base}${suffix}.${exporter.extension}`, content, exporter.extension);
    },
    [result, profile, fileName, actions, notify],
  );

  const exportItems: MenuItem[] = [
    { id: "listing", label: "Listing (.lst)" },
    { id: "sheet", label: "DIP-switch sheet (.md)" },
    { id: "disasm", label: "Disassembly, Ben style (.asm)" },
    ...EXPORTERS.map((e, i) => ({ id: e.id, label: e.label, separatorBefore: i === 0 })),
  ];

  // ---- keyboard shortcuts --------------------------------------------------------------
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandler.current = (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    const run = (fn: () => unknown) => {
      e.preventDefault();
      void fn();
    };
    if (mod && key === "s") return run(() => actions.save(e.shiftKey));
    if (mod && key === "o") return run(actions.open);
    if (mod && !e.shiftKey && key === "n") return run(actions.newFile);
    if (e.key === "F5") return run(e.shiftKey ? sim.reset : sim.toggleRun);
    if (e.key === "F6") return run(sim.stepMicro);
    if (e.key === "F10") return run(sim.stepInstruction);
    if (e.key === "F9") return run(() => editor.current?.toggleBreakpointAtCursor());
    if (e.key === "F1") return run(() => setHelpOpen(true));
  };
  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);

  // ---- splitter ---------------------------------------------------------------------------
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = rightWidth;
    const move = (ev: PointerEvent) =>
      setRightWidth(Math.min(Math.max(startWidth + startX - ev.clientX, 380), window.innerWidth - 360));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const gotoLine = useCallback((line: number) => editor.current?.gotoLine(line), []);

  return (
    <div className="app">
      <header className="toolbar">
        <div className="brand" title="SAPStudio">
          <img src="./favicon.svg" alt="" />
          <span>SAPStudio</span>
        </div>
        <Menu
          label="File"
          items={[
            { id: "new", label: "New", hint: "Ctrl+N" },
            { id: "open", label: "Open…", hint: "Ctrl+O" },
            { id: "save", label: "Save", hint: "Ctrl+S" },
            { id: "saveAs", label: "Save as…", hint: "Ctrl+Shift+S" },
          ]}
          onSelect={(id) => {
            if (id === "new") void actions.newFile();
            if (id === "open") void actions.open();
            if (id === "save") void actions.save();
            if (id === "saveAs") void actions.save(true);
          }}
        />
        <Menu
          label="Examples"
          items={EXAMPLES.map((e) => ({ id: e.file, label: e.file, hint: e.title }))}
          onSelect={(id) => void actions.loadExample(id)}
        />
        <Menu label="Export" items={exportItems} onSelect={(id) => void exportProgram(id)} />
        <label
          className="profile-picker"
          title={directiveActive ? "Chosen by the .profile line in the source" : "Machine profile"}
        >
          <span>Machine</span>
          <select
            value={profileId}
            disabled={directiveActive}
            onChange={(e) => {
              if (e.target.value === "__load__") void actions.loadProfileFile();
              else setSelectedProfile(e.target.value);
            }}
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value="__load__">Load profile file…</option>
          </select>
          {directiveActive && <span className="badge">.profile</span>}
          {draft.modified && (
            <span className="badge badge-edited" title="Microcode edited in the Microcode tab and not saved yet">
              edited
            </span>
          )}
        </label>
        <div className="toolbar-spacer" />
        <span className={`build-state ${result.ok ? "ok" : "bad"}`}>
          {result.ok ? `✓ ${result.wordsUsed}/${profile.memory.size} words` : `✖ ${errors} error${errors === 1 ? "" : "s"}`}
        </span>
        <button
          type="button"
          className="icon"
          title="Toggle light/dark theme"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          {theme === "dark" ? "☀" : "☾"}
        </button>
        <button type="button" className="icon" title="Help and shortcuts (F1)" onClick={() => setHelpOpen(true)}>
          ?
        </button>
      </header>

      <main className="workspace">
        <section className="left-pane">
          <div className="file-tab">
            <span className="file-name">
              {fileName}
              {dirty && <span className="dirty" title="Unsaved changes" />}
            </span>
            <span className="muted">{profile.name}</span>
          </div>
          <Editor
            doc={source}
            docVersion={docVersion}
            fileName={fileName}
            profile={profile}
            result={result}
            executionLine={executionLine}
            initialBreakpoints={breakpointLines}
            onChange={(text) => {
              setSource(text);
              setDirty(true);
            }}
            onCursor={(line, column) => setCursor({ line, column })}
            onBreakpointsChange={setBreakpointLines}
            onReady={(api) => {
              editor.current = api;
            }}
          />
          <div className={`problems-pane${problemsOpen ? " open" : ""}`}>
            <button type="button" className="problems-header" onClick={() => setProblemsOpen(!problemsOpen)}>
              <span>{problemsOpen ? "▾" : "▸"} Problems</span>
              {errors > 0 && <span className="count count-error">{errors}</span>}
              {warnings > 0 && <span className="count count-warning">{warnings}</span>}
            </button>
            {problemsOpen && <ProblemsPanel diagnostics={result.diagnostics} onGotoLine={gotoLine} />}
          </div>
        </section>

        <div className="splitter" onPointerDown={startResize} title="Drag to resize" />

        <section className="right-pane" style={{ width: rightWidth }}>
          <nav className="tabs">
            {TABS.map(([id, label]) => (
              <button type="button" key={id} className={tab === id ? "active" : undefined} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </nav>
          {!result.ok && image && (
            <div className="stale-banner">The source has errors: the simulator is running the last program that assembled.</div>
          )}
          <div className="tab-body">
            {tab === "simulator" && (
              <SimulatorPanel sim={sim} profile={profile} displayMode={displayMode} onDisplayModeChange={setDisplayMode} />
            )}
            {tab === "memory" && <MemoryPanel sim={sim} profile={profile} kinds={result.kinds} />}
            {tab === "listing" && (
              <ListingPanel
                result={result}
                profile={profile}
                fileName={fileName}
                currentAddress={currentAddress}
                onGotoLine={gotoLine}
              />
            )}
            {tab === "microcode" && (
              <MicrocodePanel
                base={baseProfile}
                draft={draft}
                profiles={profiles}
                sim={sim}
                onExport={(n, c, ext) => void actions.exportFile(n, c, ext)}
                onSaveProfile={(meta) => void saveDraftAsProfile(meta)}
                onExportProfileJson={() => {
                  const json = profileJson(baseProfile.id);
                  if (json) void actions.exportFile(`${baseProfile.id}.json`, json, "json");
                }}
              />
            )}
          </div>
        </section>
      </main>

      <footer className="statusbar">
        <span>
          {profile.id}
          {draft.modified ? " (edited)" : ""}
        </span>
        <span>
          Ln {cursor.line}, Col {cursor.column}
        </span>
        <span>
          {errors} error{errors === 1 ? "" : "s"} · {warnings} warning{warnings === 1 ? "" : "s"}
        </span>
        <span>
          PC {state.pc} · T{state.step} · {sim.running ? "running" : state.halted ? "halted" : "stopped"}
        </span>
        <span className="toolbar-spacer" />
        <span>{isDesktop ? "Desktop" : "Web"}</span>
      </footer>

      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      {toast && <div className={`toast toast-${toast.kind}`}>{toast.text}</div>}
    </div>
  );
}
