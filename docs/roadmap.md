# Roadmap and feature catalogue

Checked items are in the current release. Releases follow the plan on the
[SAPStudio roadmap whiteboard](https://claude.ai/artifact/2VqQ6uNUxqaohARTnktq4k); order may change with feedback.

| Version | Theme                                                           | Status                                      |
| ------- | --------------------------------------------------------------- | ------------------------------------------- |
| v0.1    | Core: assembler, profiles, exporters, CLI, golden tests, CI     | done                                        |
| v0.2    | Studio: desktop + web UI, editor, listing, export               | first cut done                              |
| v0.3    | Simulator: breadboard view, clock controls, breakpoints         | first cut done                              |
| v0.4    | Microcode editing, EEPROM burning workflow                      | done (editor, timing, compare, hex display) |
| v0.5    | Web: GitHub Pages, offline PWA, share by URL                    | Pages workflow done                         |
| v0.6    | Variants: 256-byte RAM, 16-bit addressing, profile editor       | format ready                                |
| v0.7    | Hardware bridge: Arduino EEPROM burner, RAM loader, bus monitor | planned                                     |
| v1.0    | Installers, complete docs, polish                               | planned                                     |

## Assembler

- [x] Two-pass assembly, labels, forward references
- [x] Ben-style address prefixes (`14: 28`) mixed freely with modern syntax
- [x] `ORG`, `DB`, `DS`, `EQU` / `=`, `.profile`, `.include`
- [x] Numbers in decimal, hex, binary, characters, digit separators; expressions; `$`
- [x] Coded diagnostics with line/column and "did you mean" hints; keeps going after errors
- [x] Listing file, symbol table, source map
- [x] Disassembler (Ben and modern styles) with round-trip guarantee
- [ ] Macros (`MACRO` / `ENDM`), conditional assembly (`IF` / `ENDIF`), local labels
- [ ] Multi-file projects (`.sapproj`) with a file tree
- [ ] Tiny high-level language that compiles to SAP assembly (for expanded-memory variants)

## Machine profiles

- [x] JSON profile format with schema, runtime validation and `extends`
- [x] Ben Eater final build and pre-flags build
- [x] Load user profiles in the IDE and the CLI
- [x] `packed` and `multi-byte` instruction encodings in the assembler
- [ ] Profile editor UI (signals, instructions, EEPROM wiring)
- [ ] 256-byte RAM variant (8-bit MAR, two-byte instructions)
- [ ] 16-bit addressing variant
- [ ] Stack and CALL/RET, extra registers, 74LS181 ALU operations, input port, interrupts (new simulator roles)

## Microcode

- [x] Control-word table per flag state
- [x] Linter: bus contention, floating bus, step overrun, jump+count, fetch without IR load
- [x] EEPROM images matching Ben's wiring (shared image with chip select), per-chip images otherwise, active-low bits
- [x] Output-display EEPROM (unsigned and two's complement)
- [x] Arduino programmer sketch with verify pass
- [x] Microcode editor: click-to-toggle grid, insert/delete steps, add/edit/delete instructions and conditional variants, undo/redo
- [x] Edits run live in the assembler, simulator and EEPROM exports; saved as small `extends` profiles
- [x] Timing diagram per instruction (SVG export); profile comparison in the IDE and `sapasm diff-profiles`
- [x] Hex display mode for the output EEPROM and the simulator display
- [ ] Editing signals, step limits and EEPROM wiring in the UI (part of the v0.6 profile editor)

## Simulator and debugger

- [x] Clock-cycle accurate, driven by the microcode table
- [x] Breadboard view: bus, registers, ALU, flags, step counter, control word, 7-segment output
- [x] One clock / one instruction / run at 1 Hz to full speed / pause / reset
- [x] Step back (history of manual steps)
- [x] Breakpoints from the editor gutter; execution line highlighted in the editor
- [x] RAM editing as DIP switches; bus contention detection at run time
- [ ] Conditional breakpoints and watch expressions
- [ ] Execution trace export (CSV) from the IDE (available in the CLI with `--trace`)
- [ ] Animated data flow on the bus for teaching

## Editor and IDE

- [x] Syntax highlighting, live diagnostics, autocomplete, hover docs with microcode
- [x] Problems panel, listing with click-to-line, symbol table
- [x] Examples menu, light and dark themes, resizable panes, keyboard shortcuts
- [x] Open/save (native dialogs on desktop, File System Access API in Chrome/Edge)
- [ ] Go to definition, rename symbol, formatter
- [ ] Command palette, settings dialog, keybinding presets
- [ ] Internationalisation

## Output formats

- [x] Binary listing, DIP-switch sheet, listing, hex dump, raw binary, Intel HEX, Logisim, C array, COE, MEM, MIF, CSV
- [ ] Printable PDF programming sheet
- [ ] Logisim circuit (.circ) generation from a profile

## Web

- [x] GitHub Pages deployment workflow
- [ ] Offline PWA (service worker, install prompt)
- [ ] Share a program as a URL
- [ ] Embeddable read-only player for blogs and READMEs

## Hardware bridge

- [ ] Burn and verify EEPROMs from the IDE through the Arduino programmer (Web Serial in Chrome/Edge, native serial on desktop)
- [ ] Arduino RAM loader: write programs into the breadboard's RAM over serial
- [ ] Hardware-in-the-loop: compare the real bus with the simulator cycle by cycle

## Engineering

- [x] pnpm monorepo, TypeScript strict, platform-free core
- [x] Vitest unit and golden tests; Biome lint/format
- [x] CI (lint, typecheck, tests, web build, CLI smoke test, Tauri compile check)
- [x] release-please releases with desktop installers for Windows, macOS, Linux
- [x] AGENTS.md, CONTRIBUTING.md, ADRs, issue and PR templates, Dependabot
- [ ] VS Code extension / language server reusing the core
- [ ] Plugin API for custom exporters and panels
- [ ] VHDL/Verilog generation of the CPU from a profile (run the same program on an FPGA)
- [ ] Code signing for Windows and macOS installers
