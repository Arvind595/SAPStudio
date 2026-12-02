# 0004. CodeMirror 6 for the editor

Status: Accepted (2026-12-02)

## Context

The editor needs custom highlighting, diagnostics, completion, hover docs and a breakpoint gutter for a small
assembly language, and must work in the web version, including on touch devices.

## Decision

Use CodeMirror 6 with a StreamLanguage tokenizer and extensions in `packages/lang`.

## Consequences

- Small bundle compared with Monaco, modular, and works on mobile.
- No built-in language server; SAPStudio supplies diagnostics and completion from its own assembler, which is simpler
  for a language this size.
