# Changelog

All notable changes to SAPStudio are documented here. From the next release on, this file is maintained by
[release-please](https://github.com/googleapis/release-please) from Conventional Commit messages.

## [0.2.0](https://github.com/Arvind595/SAPStudio/compare/v0.1.0...v0.2.0) (2026-12-02)


### Features

* launch SAPStudio IDE and toolchain ([ab42628](https://github.com/Arvind595/SAPStudio/commit/ab42628f115ac832d347dd22ed9795dfb5ea9990))

## 0.1.0 (2026-12-02)

First version.

### Features

- **profiles**: machine profile format with JSON Schema and `extends`; built-in profiles for Ben Eater's final build
  (`ben-eater-sap1`) and the build before the flags register (`ben-eater-sap1-noflags`).
- **core**: two-pass assembler with Ben-style address prefixes and modern syntax (labels, `ORG`, `DB`, `DS`, `EQU`,
  expressions, `$`, `.include`, `.profile`), coded diagnostics with hints, listings, source maps, disassembler with
  round-trip guarantee.
- **microcode**: control-word tables per flag state, hardware linter (bus contention, floating bus, step overrun),
  EEPROM images matching Ben's wiring, output-display EEPROM, Arduino programmer sketch generator.
- **formats**: binary listing, hex dump, raw binary, Intel HEX, Logisim v2.0 raw, C/Arduino array, Xilinx COE,
  Verilog/VHDL MEM, Intel MIF, CSV, DIP-switch programming sheet.
- **sim**: clock-cycle accurate simulator driven by profile microcode, with breakpoints, snapshots and bus
  contention detection.
- **lang**: CodeMirror 6 support: highlighting, completion, hover docs with microcode, diagnostics, breakpoints.
- **studio**: IDE with editor, breadboard-style simulator, memory DIP switches, listing, microcode table,
  problems panel, exports, examples, light/dark themes.
- **desktop**: Tauri 2 shell with native open/save dialogs.
- **cli**: `sapasm` with build, run, disasm, microcode, display, check-profile, profiles and formats commands.
