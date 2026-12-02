/**
 * CodeMirror editor for SAP assembly.
 *
 * The EditorView is created once. Props flow in through effects:
 *   - `docVersion` changing means "replace the whole document" (open, new, example)
 *   - profile changes reconfigure the language compartment
 *   - diagnostics, execution line and breakpoints are dispatched as effects
 */
import { closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, indentOnInput, syntaxHighlighting } from "@codemirror/language";
import { lintKeymap, setDiagnostics } from "@codemirror/lint";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { Annotation, Compartment, EditorState } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
} from "@codemirror/view";
import type { AssemblyResult, MachineProfile } from "@sapstudio/core";
import {
  breakpointGutter,
  breakpointLines,
  executionLineField,
  sapAsm,
  sapCompletion,
  sapHighlightStyle,
  sapHover,
  setBreakpoints,
  setExecutionLine,
  toCmDiagnostics,
  toggleBreakpoint,
} from "@sapstudio/lang";
import { useEffect, useRef } from "react";

export interface EditorApi {
  focus(): void;
  gotoLine(line: number): void;
  toggleBreakpointAtCursor(): void;
}

interface Props {
  doc: string;
  docVersion: number;
  fileName: string;
  profile: MachineProfile;
  result: AssemblyResult;
  executionLine: number | null;
  initialBreakpoints: number[];
  onChange(text: string): void;
  onCursor(line: number, column: number): void;
  onBreakpointsChange(lines: number[]): void;
  onReady(api: EditorApi): void;
}

/** Editor look, driven by the app's CSS variables so it follows the light/dark theme. */
const editorTheme = EditorView.theme({
  "&": { height: "100%", backgroundColor: "var(--bg)", color: "var(--text)", fontSize: "14px" },
  ".cm-scroller": { fontFamily: "var(--mono)", lineHeight: "1.55" },
  ".cm-gutters": { backgroundColor: "var(--bg)", borderRight: "1px solid var(--border)", color: "var(--text-dim)" },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "rgba(127, 127, 127, 0.07)" },
  ".cm-content": { caretColor: "var(--accent)" },
  ".cm-cursor": { borderLeftColor: "var(--accent)" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": { backgroundColor: "rgba(74, 163, 255, 0.25)" },
  ".cm-execution-line": { backgroundColor: "rgba(255, 192, 77, 0.16)", boxShadow: "inset 3px 0 0 var(--warning)" },
  ".cm-tooltip": {
    backgroundColor: "var(--bg-panel)",
    border: "1px solid var(--border)",
    color: "var(--text)",
    borderRadius: "6px",
  },
  ".cm-tooltip-autocomplete ul li[aria-selected]": { backgroundColor: "var(--accent)", color: "var(--accent-text)" },
  ".cm-panels": { backgroundColor: "var(--bg-elev)", color: "var(--text)" },
});

/** Marks document replacements that come from props, so they are not reported as edits. */
const external = Annotation.define<boolean>();

const mnemonicSet = (p: MachineProfile) => new Set(p.instructions.map((i) => i.mnemonic.toUpperCase()));

export function Editor(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const language = useRef(new Compartment());
  // Latest props for callbacks created once.
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    if (!host.current) return;
    const sources = {
      profile: () => latest.current.profile,
      symbols: () => latest.current.result.symbols,
    };
    let lastBreakpoints = "";
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: latest.current.doc,
        extensions: [
          breakpointGutter(),
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightSpecialChars(),
          history(),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          rectangularSelection(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          language.current.of(sapAsm(mnemonicSet(latest.current.profile))),
          syntaxHighlighting(sapHighlightStyle),
          editorTheme,
          sapCompletion(sources),
          sapHover(sources),
          executionLineField,
          keymap.of([
            indentWithTab,
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...completionKeymap,
            ...lintKeymap,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !update.transactions.some((tr) => tr.annotation(external))) {
              latest.current.onChange(update.state.doc.toString());
            }
            if (update.selectionSet || update.docChanged) {
              const head = update.state.selection.main.head;
              const line = update.state.doc.lineAt(head);
              latest.current.onCursor(line.number, head - line.from + 1);
            }
            const lines = breakpointLines(update.state);
            const key = lines.join(",");
            if (key !== lastBreakpoints) {
              lastBreakpoints = key;
              latest.current.onBreakpointsChange(lines);
            }
          }),
        ],
      }),
    });
    view.current = v;
    const initial = latest.current.initialBreakpoints.filter((l) => l <= v.state.doc.lines).map((l) => v.state.doc.line(l).from);
    if (initial.length) v.dispatch({ effects: setBreakpoints.of(initial) });
    latest.current.onReady({
      focus: () => v.focus(),
      gotoLine: (line) => {
        const target = v.state.doc.line(Math.min(Math.max(line, 1), v.state.doc.lines));
        v.dispatch({ selection: { anchor: target.from }, scrollIntoView: true });
        v.focus();
      },
      toggleBreakpointAtCursor: () => {
        const line = v.state.doc.lineAt(v.state.selection.main.head);
        v.dispatch({ effects: toggleBreakpoint.of({ pos: line.from }) });
      },
    });
    return () => {
      v.destroy();
      view.current = null;
    };
  }, []);

  // Replace the document when a new file/example is loaded.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only docVersion signals a replacement
  useEffect(() => {
    const v = view.current;
    if (!v || v.state.doc.toString() === props.doc) return;
    v.dispatch({
      changes: { from: 0, to: v.state.doc.length, insert: props.doc },
      selection: { anchor: 0 },
      effects: setBreakpoints.of([]),
      annotations: external.of(true),
    });
  }, [props.docVersion]);

  useEffect(() => {
    view.current?.dispatch({ effects: language.current.reconfigure(sapAsm(mnemonicSet(props.profile))) });
  }, [props.profile]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    v.dispatch(setDiagnostics(v.state, toCmDiagnostics(v.state.doc, props.result.diagnostics, props.fileName)));
  }, [props.result, props.fileName]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    v.dispatch({ effects: setExecutionLine.of(props.executionLine) });
    if (props.executionLine && props.executionLine <= v.state.doc.lines) {
      const pos = v.state.doc.line(props.executionLine).from;
      v.dispatch({ effects: EditorView.scrollIntoView(pos, { y: "nearest" }) });
    }
  }, [props.executionLine]);

  return <div className="editor-host" ref={host} />;
}
