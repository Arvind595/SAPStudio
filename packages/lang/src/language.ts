/**
 * SAP assembly language for CodeMirror 6: tokenizer and highlight style.
 *
 * Token names are @lezer/highlight tag names, so themes can style them:
 *   keyword        instruction mnemonic (from the active profile)
 *   meta           directive (ORG, DB, .profile, ...)
 *   labelName      label definition or Ben-style "14:" address prefix
 *   variableName   symbol reference
 *   number, string, comment, operator, punctuation
 */
import { HighlightStyle, LanguageSupport, StreamLanguage } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { DIRECTIVES } from "@sapstudio/core";

interface State {
  /** Nothing but whitespace (and an address prefix or label) seen on this line. */
  atStatementStart: boolean;
}

const NUMBER = /^(?:0[xX][0-9A-Fa-f_]+|\$[0-9A-Fa-f][0-9A-Fa-f_]*|0[bB][01_]+|%[01][01_]*|[0-9][0-9_]*)/;

export function sapAsm(mnemonics: ReadonlySet<string>): LanguageSupport {
  const language = StreamLanguage.define<State>({
    name: "sap-asm",
    startState: () => ({ atStatementStart: true }),
    token(stream, state) {
      if (stream.sol()) state.atStatementStart = true;
      if (stream.eatSpace()) return null;
      if (stream.match(";") || stream.match("//")) {
        stream.skipToEnd();
        return "comment";
      }
      if (stream.match(/^"(?:[^"\\]|\\.)*"?/) || stream.match(/^'(?:[^'\\]|\\.)'?/)) {
        state.atStatementStart = false;
        return "string";
      }
      if (stream.match(NUMBER)) {
        if (state.atStatementStart && stream.peek() === ":") return "labelName";
        state.atStatementStart = false;
        return "number";
      }
      if (stream.match(/^\.?[A-Za-z_][A-Za-z0-9_]*/)) {
        const word = stream.current();
        const upper = word.replace(/^\./, "").toUpperCase();
        if (state.atStatementStart && stream.peek() === ":") return "labelName";
        const statementStart = state.atStatementStart;
        state.atStatementStart = false;
        if (word.startsWith(".") || (upper in DIRECTIVES && !mnemonics.has(upper))) {
          if (upper === "PROFILE") {
            stream.skipTo(";") || stream.skipToEnd();
          }
          return "meta";
        }
        if (statementStart && mnemonics.has(upper)) return "keyword";
        return "variableName";
      }
      if (stream.match(":")) return "punctuation";
      if (stream.match(",")) return "punctuation";
      if (stream.match(/^(?:<<|>>|[-+*/%&|^~=()])/)) return "operator";
      stream.next();
      return null;
    },
    languageData: {
      commentTokens: { line: ";" },
    },
  });
  return new LanguageSupport(language);
}

/** Colours come from CSS variables so light and dark themes can share one style. */
export const sapHighlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: "var(--syn-mnemonic)", fontWeight: "600" },
  { tag: t.meta, color: "var(--syn-directive)" },
  { tag: t.labelName, color: "var(--syn-label)", fontWeight: "600" },
  { tag: t.variableName, color: "var(--syn-symbol)" },
  { tag: t.number, color: "var(--syn-number)" },
  { tag: t.string, color: "var(--syn-string)" },
  { tag: t.comment, color: "var(--syn-comment)", fontStyle: "italic" },
  { tag: t.operator, color: "var(--syn-operator)" },
  { tag: t.punctuation, color: "var(--syn-operator)" },
]);
