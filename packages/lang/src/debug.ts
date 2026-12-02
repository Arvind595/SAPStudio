/**
 * Debugger decorations: a breakpoint gutter and the "executing now" line.
 *
 * Breakpoints are stored in editor state as line markers so they move with the
 * text while editing. Read them with `breakpointLines(state)`.
 */
import { type EditorState, RangeSet, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, GutterMarker, gutter } from "@codemirror/view";

/** Toggle the breakpoint on the line starting at `pos`. */
export const toggleBreakpoint = StateEffect.define<{ pos: number }>({
  map: (value, mapping) => ({ pos: mapping.mapPos(value.pos) }),
});

/** Replace all breakpoints (positions are line starts). */
export const setBreakpoints = StateEffect.define<number[]>();

class BreakpointMarker extends GutterMarker {
  override toDOM() {
    const dot = document.createElement("span");
    dot.className = "cm-breakpoint-dot";
    dot.title = "Breakpoint (click to remove)";
    return dot;
  }
}
const marker = new BreakpointMarker();

export const breakpointField = StateField.define<RangeSet<GutterMarker>>({
  create: () => RangeSet.empty,
  update(set, tr) {
    let next = set.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setBreakpoints)) {
        next = RangeSet.of(
          [...new Set(effect.value)].sort((a, b) => a - b).map((pos) => marker.range(pos)),
          true,
        );
      } else if (effect.is(toggleBreakpoint)) {
        let exists = false;
        next.between(effect.value.pos, effect.value.pos, () => {
          exists = true;
        });
        next = exists
          ? next.update({ filter: (from) => from !== effect.value.pos })
          : next.update({ add: [marker.range(effect.value.pos)] });
      }
    }
    return next;
  },
});

/** 1-based line numbers that carry a breakpoint. */
export function breakpointLines(state: EditorState): number[] {
  const lines: number[] = [];
  const iter = state.field(breakpointField, false)?.iter();
  if (!iter) return lines;
  for (; iter.value; iter.next()) lines.push(state.doc.lineAt(iter.from).number);
  return [...new Set(lines)];
}

export function breakpointGutter() {
  return [
    breakpointField,
    gutter({
      class: "cm-breakpoint-gutter",
      markers: (view) => view.state.field(breakpointField),
      initialSpacer: () => marker,
      domEventHandlers: {
        mousedown(view, line) {
          view.dispatch({ effects: toggleBreakpoint.of({ pos: line.from }) });
          return true;
        },
      },
    }),
  ];
}

/** Highlight the line being executed (null clears). 1-based line number. */
export const setExecutionLine = StateEffect.define<number | null>();

const executionDecoration = Decoration.line({ class: "cm-execution-line" });

export const executionLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(set, tr) {
    let next = set.map(tr.changes);
    for (const effect of tr.effects) {
      if (!effect.is(setExecutionLine)) continue;
      const line = effect.value;
      next =
        line && line <= tr.state.doc.lines
          ? Decoration.set([executionDecoration.range(tr.state.doc.line(line).from)])
          : Decoration.none;
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});
