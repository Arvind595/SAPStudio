# Architecture

SAPStudio is a TypeScript monorepo. A platform-free engine (assembler, microcode compiler, simulator, exporters) is
shared by three front ends: the IDE in the browser, the same IDE packaged as a desktop app, and a command-line tool.

```
                    ┌──────────────────────────── packages (platform-free) ───────────────────────────┐
                    │                                                                                  │
   profile JSON ──► │  profiles ──► core ──────────────► microcode ──────► sim                         │
                    │   (data)      (types, registry,      (control-word     (clock-cycle             │
                    │               assembler, disasm)     tables, lint,     simulator)               │
                    │                  │                   EEPROM images)                              │
                    │                  ├──► formats (exporters)                                        │
                    │                  └──► lang (CodeMirror support, browser only)                    │
                    └──────────────────────────────────────────────────────────────────────────────────┘
                                 ▲                         ▲                          ▲
                    apps/cli (Node: files, args)   apps/studio (React UI)    apps/desktop (Tauri shell
                                                    + platform/web.ts         around studio's build)
                                                    + platform/tauri.ts ◄────────────┘
```

## The two ideas everything rests on

### 1. Machines are data

A **machine profile** (`packages/profiles/profiles/*.json`) describes one SAP-style computer completely:

- memory size and address width, word width
- instruction encoding (opcode/operand bits), instructions and their operand kinds
- control signals: name, control-word bit, and **role** (what the hardware does with it)
- microcode: shared fetch steps, steps per instruction, per-flag alternatives, step counter limit
- EEPROM wiring: which address line carries step, opcode, flags and chip select; which control bit each data pin drives

Every tool reads the profile instead of hard-coding the machine. A builder with a modified computer writes a profile
(usually a few lines that `extends` Ben's) and the assembler, simulator, microcode linter and EEPROM generator all
follow. See [profile-format.md](profile-format.md).

### 2. The simulator runs the microcode

`@sapstudio/microcode` turns a profile into a table: control word for every (flags, opcode, step). The EEPROM images
are written from that table, and the simulator executes the same table one clock cycle at a time. Nothing in the
simulator knows what `LDA` means. Consequence: a microcode mistake (two outputs on the bus, a missing step) behaves in
the simulator exactly as it would on the breadboard, and fixing it in the profile fixes both.

The simulator implements **signal roles** (`ram-out`, `a-in`, `pc-enable`, ...), not signal names, so profiles may
rename signals freely. New hardware (a stack pointer, a second output) means adding a role in
`core/src/profile/types.ts`, the schema enum, and its behaviour in `sim/src/machine.ts`.

## Packages

| Package                | Responsibility                                                                                                                                                                                                     | May depend on                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| `@sapstudio/profiles`  | Built-in profile JSON files and the JSON Schema. Data only.                                                                                                                                                        | nothing                       |
| `@sapstudio/core`      | Profile types, `extends` merging, validation, `ProfileRegistry`, editing operations (`edit.ts`), variant documents (`variant.ts`); lexer, parser, two-pass assembler, disassembler, listing; diagnostics catalogue | profiles                      |
| `@sapstudio/microcode` | Control-word tables, hardware lint with table-cell locations, EEPROM image builder, display EEPROM, Arduino sketch generator, profile comparison                                                                   | core                          |
| `@sapstudio/formats`   | Exporters (`Exporter` interface + registry), DIP-switch sheet                                                                                                                                                      | core                          |
| `@sapstudio/sim`       | `Machine`: clock-cycle simulator, run loop, breakpoints, snapshots                                                                                                                                                 | core, microcode               |
| `@sapstudio/lang`      | CodeMirror 6 language, completion, hover, diagnostics bridge, breakpoint gutter                                                                                                                                    | core (+ CodeMirror)           |
| `apps/studio`          | React UI. All OS access through `src/platform`                                                                                                                                                                     | all packages                  |
| `apps/desktop`         | Tauri 2 shell: window, native dialogs, three file commands                                                                                                                                                         | builds `apps/studio`          |
| `apps/cli`             | `sapasm` command line (Node)                                                                                                                                                                                       | core, microcode, formats, sim |

### The portability rule

`profiles`, `core`, `microcode`, `formats` and `sim` contain no DOM, Node, Tauri or React code. Their tsconfig uses
`"types": []` and no DOM library, so an accidental `window`, `document`, `process` or `fs` fails type-checking. This is
what lets one engine power the desktop app, the GitHub Pages site and the CLI, and what makes it easy to test.

Platform differences live in exactly two places:

- `apps/studio/src/platform/`: `Platform` interface with `web.ts` (File System Access API / downloads) and
  `tauri.ts` (native dialogs + Rust commands).
- `apps/cli/src/main.ts`: Node file system and arguments.

## Data flow in the IDE

```
editor text ──► assemble(source, profile) ──► AssemblyResult
                                                 ├─ diagnostics ──► editor squiggles, Problems panel
                                                 ├─ listing, symbols ──► Listing tab
                                                 ├─ sourceMap ──► breakpoints (line -> address), execution line
                                                 └─ image ──► Machine.load() ──► Simulator & Memory tabs
profile ──► buildMicrocodeTable ──► Machine, Microcode tab, EEPROM exports
```

Microcode edits (Microcode tab) go into a draft profile (`apps/studio/src/lib/useDraftProfile.ts`). While the draft
is valid it replaces the selected profile in the flow above, so the assembler, simulator and exports use it at once.
Saving writes the draft as a small `extends` document (ADR 0008).

Assembly runs on every keystroke (a SAP program assembles in well under a millisecond). The simulator keeps running
the last program that assembled without errors, so a half-typed line does not reset it.

## Assembler pipeline

1. **Lex** each line (`asm/lexer.ts`): numbers in all bases, strings, identifiers, directives, operators, comments.
2. **Parse** each line (`asm/parser.ts`) into an optional address prefix, label and statement. `.include` files are
   expanded here.
3. **Pass 1** (`asm/assembler.ts`): assign addresses, define labels and constants (constants are evaluated lazily, so
   forward references work), size every statement.
4. **Pass 2**: evaluate operands, range-check against the profile, encode, place words; detect overlaps and overflow.
5. Build the listing, symbol table and source map.

Errors never stop assembly: everything becomes a `Diagnostic` with a stable code (see [errors.md](errors.md)).

## Simulator timing model

Each `tick()` is one clock cycle:

1. Look up the control word for (flags register, opcode in IR, step counter).
2. Every module with an active _out_ role drives the bus (two at once is reported as contention).
3. If `halt` is active, the clock stops before the edge: nothing latches.
4. On the rising edge, every _in_ role latches the bus; `pc-enable` counts; `flags-in` stores the ALU's carry/zero.
5. The step counter advances and wraps after `microcode.maxSteps`.

`peek()` returns what the LEDs show between edges; the breadboard view uses it.

## Testing

- Unit tests per package in `packages/*/test/`.
- Golden tests in `examples/examples.test.ts`: every example program is assembled and run, and the result is compared
  with `examples/expected/*.golden.json`. Refresh with `pnpm test:update-golden` and review the diff.
- The microcode tests check EEPROM bytes against the exact layout of Ben Eater's programmer sketch.
- CI also builds the web app, smoke-tests the CLI and compile-checks the Tauri shell.

## Decisions

Why TypeScript, Tauri, CodeMirror, pnpm, Biome and the profile-as-data design: see [docs/adr/](adr/).
