# SAPStudio

**An IDE, assembler, microcode compiler and simulator for Ben Eater's 8-bit SAP breadboard computer and its variants.**

Write programs in Ben's address-prefixed style or with labels, watch them run on a breadboard-style simulator, and export
everything the real hardware needs: DIP-switch sheets, EEPROM images for the control logic and output display, and
Arduino sketches that burn them. SAPStudio runs as a desktop app (Windows, macOS, Linux) and in the browser.

```asm
; Ben style: every line starts with its RAM address
0: LDA 14
1: ADD 15
2: OUT
3: HLT
14: 28
15: 14
```

```asm
; Modern style: labels, ORG, DB, EQU (same machine, same bytes)
        .profile ben-eater-sap1
top:    LDA  x
        SUB  one
        JC   continue
        ...
```

## Features

| Area      | What you get                                                                                                                                                                                                                                                                                                      |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editor    | Syntax highlighting, live error checking with "did you mean" hints, autocomplete, hover docs showing each instruction's microcode, breakpoints in the gutter                                                                                                                                                      |
| Assembler | Ben-style and modern syntax, labels, `ORG`, `DB`, `DS`, `EQU`, expressions, `.include`, `.profile`, listing files, source maps, disassembler                                                                                                                                                                      |
| Simulator | Clock-cycle accurate, driven by the same microcode that goes into the EEPROMs. Breadboard view with bus, registers, ALU, flags, control-word LEDs and a 7-segment output. Step a clock cycle or an instruction, run at 1 Hz to full speed, step back, breakpoints                                                 |
| Microcode | Edit the control-word table by clicking cells, add instructions, see timing diagrams and compare machines; changes run live and save as your own profile. Linter for bus contention and timing problems, EEPROM images matching Ben's wiring, output-display EEPROM (decimal or hex), Arduino programmer sketches |
| Exports   | Binary listing, DIP-switch sheet, raw `.bin`, Intel HEX, Logisim `v2.0 raw`, C/Arduino array, Xilinx `.coe`, Verilog `.mem`, Intel `.mif`, CSV                                                                                                                                                                    |
| Variants  | Every machine is described by a JSON **profile**. A modified build (more RAM, new instructions, different wiring) is a new profile file, often a few lines that `extends` Ben's. No code changes needed                                                                                                           |
| CLI       | `sapasm` assembles, runs, disassembles and builds EEPROM images from the terminal or CI                                                                                                                                                                                                                           |

## Quick start

Requirements: [Node.js 22+](https://nodejs.org) and [pnpm 10](https://pnpm.io) (`npm install -g pnpm`).

```bash
pnpm install          # once
pnpm dev              # IDE in the browser at http://localhost:5173
pnpm test             # 80+ unit and golden tests
pnpm sapasm run examples/multiply.asm
```

For the **desktop app** you also need Rust and the Tauri prerequisites (on Windows: Microsoft C++ Build Tools and
WebView2, which Windows 10/11 already have). See [docs/desktop-and-web.md](docs/desktop-and-web.md).

```bash
pnpm desktop:dev      # desktop app with hot reload
pnpm desktop:build    # installers in apps/desktop/src-tauri/target/release/bundle
```

## Command line

```bash
pnpm sapasm build examples/multiply.asm -f listing        # listing to the terminal
pnpm sapasm build examples/multiply.asm -o multiply.hex   # format from the extension
pnpm sapasm run examples/count-up-down.asm --max-cycles 200 --trace
pnpm sapasm microcode -f arduino -o microcode.ino         # burn the control EEPROMs
pnpm sapasm check-profile my-variant.json                 # validate your own machine
```

All commands: [docs/cli.md](docs/cli.md).

## Repository layout

```
packages/
  profiles/   machine profiles (JSON) + JSON Schema           <- add a variant here
  core/       profile loading, assembler, disassembler, listings (no platform code)
  microcode/  control-word tables, hardware lint, EEPROM images, Arduino sketches
  formats/    exporters (bin, Intel HEX, Logisim, COE, MEM, MIF, ...)
  sim/        clock-cycle simulator
  lang/       CodeMirror 6 language support
apps/
  studio/     the IDE user interface (React + Vite); used by desktop and web
  desktop/    Tauri 2 shell that packages studio as a native app
  cli/        sapasm
examples/     example programs + golden test files
docs/         architecture, language, profile format, ISA, decisions (ADRs)
```

Start with [docs/architecture.md](docs/architecture.md). AI coding agents: read [AGENTS.md](AGENTS.md) first.

## Documentation

- [Architecture](docs/architecture.md): how the pieces fit and the rules that keep them portable
- [Assembly language](docs/assembly-language.md): syntax, directives, expressions
- [Ben Eater SAP-1 instruction set](docs/isa/ben-eater-sap1.md): instructions, control signals, microcode, EEPROM layout
- [Microcode editor](docs/microcode-editor.md): change the microcode and save your own machine
- [Profile format](docs/profile-format.md): describe your own variant
- [Diagnostics](docs/errors.md): every error and warning code
- [Output formats](docs/output-formats.md)
- [Desktop and web builds](docs/desktop-and-web.md)
- [Roadmap and feature catalogue](docs/roadmap.md)
- [Decision records](docs/adr/)
- [Contributing](CONTRIBUTING.md)

## Status

The core engine, CLI, simulator, IDE and microcode editor are working and tested. See the
[roadmap](docs/roadmap.md) for what comes next (web PWA, larger-memory variants, hardware bridge).

## Credits and license

Inspired by and compatible with [Ben Eater's 8-bit computer](https://eater.net/8bit). SAPStudio is an independent
project and is not affiliated with Ben Eater. Released under the [MIT License](LICENSE).
