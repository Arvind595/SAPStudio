# sapasm command line

From the repository: `pnpm sapasm <command> ...` (runs from source). After `pnpm build`, a single-file bundle is at
`apps/cli/dist/sapasm.mjs` (`node apps/cli/dist/sapasm.mjs ...`).

## Commands

| Command                        | What it does                                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| `build <file.asm>`             | Assemble. Prints diagnostics; writes the chosen format (default: binary listing)               |
| `run <file.asm\|file.bin>`     | Assemble (if needed) and simulate; prints each `OUT` value                                     |
| `disasm <file.bin>`            | Disassemble raw bytes (`--style ben` or `--style modern`)                                      |
| `microcode`                    | Build the control EEPROM image(s); `--lint` only checks the microcode                          |
| `display`                      | Build the output-display EEPROM image (`--hex` for two hex digits, `--common-anode` to invert) |
| `check-profile <profile.json>` | Validate and lint a profile file                                                               |
| `diff-profiles <a> <b>`        | Compare two profiles (ids or `.json` files): instructions, signals, microcode steps            |
| `profiles`                     | List built-in profiles                                                                         |
| `formats`                      | List output formats                                                                            |

## Options

| Option                          | Meaning                                                                                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-p, --profile <id\|file.json>` | Machine profile. Default: the source's `.profile` line, else `ben-eater-sap1`                                                                         |
| `-f, --format <id>`             | Output format (see [output-formats.md](output-formats.md))                                                                                            |
| `-o, --output <file>`           | Write to a file. Without `-f`, the extension picks the format (`.hex` Intel HEX, `.lst` listing, `.ino` Arduino, `.coe`, `.mem`, `.mif`, `.bin`, ...) |
| `--max-cycles N`                | `run`: stop after N clock cycles (default 10000)                                                                                                      |
| `--trace`                       | `run`: print every clock cycle (step, PC, bus, active signals)                                                                                        |
| `-q, --quiet`                   | Only print errors                                                                                                                                     |

Exit codes: 0 success, 1 assembly or lint errors, 2 usage error.

## Examples

```bash
pnpm sapasm build examples/multiply.asm -f listing
pnpm sapasm build examples/multiply.asm -o multiply.coe          # Xilinx COE
pnpm sapasm build examples/multiply.asm -f sheet -o multiply.md  # DIP-switch sheet
pnpm sapasm run examples/add.asm --trace
pnpm sapasm microcode -f arduino -o microcode.ino
pnpm sapasm microcode -p my-variant.json --lint
pnpm sapasm display -f bin -o display.bin
pnpm sapasm display --hex -f bin -o display-hex.bin
pnpm sapasm diff-profiles ben-eater-sap1 my-variant.json
```
