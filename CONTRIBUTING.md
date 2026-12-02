# Contributing to SAPStudio

Thanks for helping. This guide covers setup, the workflow, and how to make the most common kinds of change.

## Setup

1. Install [Node.js 22+](https://nodejs.org) and pnpm 10 (`npm install -g pnpm` or `corepack enable`).
2. `pnpm install`
3. `pnpm dev` opens the IDE at http://localhost:5173. `pnpm check` runs everything CI runs.
4. Optional, for the desktop app: install [Rust](https://rustup.rs) and the
   [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/), then `pnpm desktop:dev`.

Recommended editor: VS Code with the extensions suggested in `.vscode/extensions.json` (Biome formats on save).

## Workflow

- Branch from `main`: `feat/microcode-editor`, `fix/listing-columns`, `docs/profile-guide`.
- Commit messages and PR titles follow [Conventional Commits](https://www.conventionalcommits.org):
  `feat(sim): add stack pointer role`, `fix(core): report E133 for overlapping DS`, `docs: explain chip select`.
  Scopes are package or app names: `core`, `microcode`, `formats`, `sim`, `lang`, `profiles`, `studio`, `desktop`, `cli`.
- Open a PR. CI must pass (lint, typecheck, tests, web build, desktop compile check).
- Releases are automatic: release-please collects merged commits into a release PR; merging it tags a version and
  builds installers.

Using GitHub Desktop: write the commit summary in the Conventional Commits form, e.g. `feat(core): add DS directive`.

## Making changes

### Add a machine variant (most common)

1. Copy `packages/profiles/profiles/ben-eater-sap1-noflags.json` (a small `extends` example) to `packages/profiles/profiles/<your-id>.json`.
2. Describe only what differs from Ben's build. See [docs/profile-format.md](docs/profile-format.md).
3. Check it: `pnpm sapasm check-profile packages/profiles/profiles/<your-id>.json`.
4. Register it in `packages/profiles/src/index.ts` so it ships with the app.
5. Add an example program `examples/<something>.asm` starting with `.profile <your-id>`, run `pnpm test:update-golden`, review the new golden file.

Users can also load a profile JSON at runtime (Machine menu > Load profile file) without rebuilding.

### Add an export format

Write an `Exporter` in `packages/formats/src/exporters.ts` and add it to `EXPORTERS` in `registry.ts`. It appears in
the IDE's Export menu and in `sapasm formats` automatically. Add a focused test in `packages/formats/test/`.

### Change the assembler

Parser: `packages/core/src/asm/parser.ts`. Passes: `assembler.ts`. Update `docs/assembly-language.md`, the syntax
highlighter in `packages/lang/src/language.ts`, and add tests in `packages/core/test/assembler.test.ts`.
New diagnostics need a code in `packages/core/src/diagnostics.ts` and a row in `docs/errors.md`.

### Change the simulator

`packages/sim/src/machine.ts`. The simulator executes control words from the microcode table; it implements signal
roles. Add tests in `packages/sim/test/machine.test.ts`.

## Code rules (short version)

- Core packages stay free of DOM/Node/Tauri imports.
- Never hard-code machine details in tools; read them from the profile.
- Every file starts with a comment saying what it does.
- Record significant decisions as an ADR in `docs/adr/` (copy `docs/adr/0000-template.md`).

Full detail: [AGENTS.md](AGENTS.md) and [docs/architecture.md](docs/architecture.md).
