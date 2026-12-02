# Instructions for AI coding agents

This file is for Claude Code, Codex, Copilot agents and any other automated contributor. Humans: see CONTRIBUTING.md.

## Orientation (read in this order)

1. `docs/architecture.md`: layers, data flow, the rules below in more detail
2. `packages/core/src/index.ts`: the public API surface of the engine
3. `packages/profiles/profiles/ben-eater-sap1.json`: what a machine description looks like
4. The test file next to whatever you are changing (`packages/*/test/*.test.ts`)

## Commands

| Task                    | Command                                                                 |
| ----------------------- | ----------------------------------------------------------------------- |
| Install                 | `pnpm install`                                                          |
| Everything CI runs      | `pnpm check` (lint + typecheck + tests)                                 |
| Tests only              | `pnpm test`                                                             |
| Refresh golden files    | `pnpm test:update-golden`, then review the diff in `examples/expected/` |
| Run the IDE             | `pnpm dev` (browser) or `pnpm desktop:dev` (needs Rust)                 |
| Run the CLI from source | `pnpm sapasm <command> ...`                                             |
| Auto-fix lint/format    | `pnpm lint:fix`                                                         |

Always run `pnpm check` before you finish. Do not leave failing tests, type errors or lint errors.

## Hard rules

1. **Platform-free core.** `packages/core`, `microcode`, `formats`, `sim` and `profiles` must not import DOM, Node
   (`node:*`), Tauri or React APIs. Their tsconfig has `"types": []` and no DOM lib to enforce this. File and OS
   access belong in `apps/cli` (Node) or `apps/studio/src/platform` (web/Tauri).
2. **Machines are data.** Never hard-code an opcode, mnemonic, signal name or memory size in tool code. Read it from
   the `MachineProfile`. The simulator implements signal _roles_ (`SignalRole`), not names.
3. **Diagnostics, not exceptions.** The assembler and validators report problems as `Diagnostic` objects with a
   stable code. Add any new code to `DIAGNOSTIC_CODES` in `packages/core/src/diagnostics.ts` **and** to
   `docs/errors.md` in the same change.
4. **One direction of dependencies:** `profiles <- core <- microcode <- sim`; `core <- formats`; `core <- lang`;
   apps depend on packages, never the reverse. No package imports an app.
5. **Tests with behaviour.** New assembler syntax, directive, exporter, profile field or simulator role needs a test.
   Example programs in `examples/` are golden-tested automatically.
6. **Keep docs in step.** Syntax changes -> `docs/assembly-language.md`; profile fields -> `docs/profile-format.md`
   and the JSON Schema; architectural decisions -> a new ADR in `docs/adr/`.
7. **Conventional Commits** for commit messages and PR titles (`feat(core): ...`, `fix(sim): ...`, `docs: ...`).
   release-please builds the changelog and version from them.

## Common tasks: where to change what

| Task                                         | Files                                                                                                                                                                                          |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New machine variant                          | `packages/profiles/profiles/<id>.json`, register in `packages/profiles/src/index.ts`, add an example `.asm`                                                                                    |
| New directive                                | `DIRECTIVES` + `parseDirective` in `core/src/asm/parser.ts`, pass 1/2 handling in `core/src/asm/assembler.ts`, `lang/src/language.ts` docs, tests                                              |
| New export format                            | an `Exporter` in `formats/src/exporters.ts`, add to `EXPORTERS` in `formats/src/registry.ts`                                                                                                   |
| New hardware feature (stack, extra register) | add a `SignalRole` in `core/src/profile/types.ts` + schema enum, implement it in `sim/src/machine.ts` `tick()`, lint rules in `microcode/src/lint.ts`                                          |
| New UI panel                                 | `apps/studio/src/components/`, wire it in `App.tsx` `TABS`                                                                                                                                     |
| Microcode editor behaviour                   | edit operations in `core/src/profile/edit.ts`, saving in `core/src/profile/variant.ts`, UI in `apps/studio/src/components/microcode/`, draft state in `apps/studio/src/lib/useDraftProfile.ts` |
| Desktop-only capability                      | Rust command in `apps/desktop/src-tauri/src/lib.rs`, method on `Platform` in `apps/studio/src/platform/types.ts`, implement for web and tauri                                                  |

## Style

- TypeScript strict, ES modules, `.js` extensions in relative imports inside packages.
- Biome formats (2 spaces, double quotes, 130 columns). Run `pnpm lint:fix`.
- Every source file starts with a short comment explaining what it is for and how it fits.
- Prefer small pure functions; keep React components free of engine logic.
