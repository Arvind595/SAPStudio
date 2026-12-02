# Output formats

Exporters live in `packages/formats`. In the IDE they are in the **Export** menu (program) and the **Microcode** tab
(EEPROM images). On the command line use `-f <id>` or let `-o file.ext` pick the format from the extension.

| Id                   | Format                                                                              | Typical use                                                             |
| -------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `binary`             | One line per address in binary (`0000 : 0001 1110`)                                 | Entering a program on the DIP switches                                  |
| `sheet`              | Markdown table with switch positions (■/□) and the source line (build only)         | Print and keep next to the breadboard                                   |
| `listing`            | Assembly listing with addresses, binary, hex and symbols (build only)               | Reviewing what the assembler produced                                   |
| `hex`                | Hex dump                                                                            | Quick inspection                                                        |
| `bin`                | Raw bytes (2 bytes big-endian for words wider than 8 bits)                          | TL866/T48 and other EEPROM programmers                                  |
| `ihex`               | Intel HEX                                                                           | Most programmers and tools                                              |
| `logisim`            | Logisim `v2.0 raw` with run-length compression                                      | Logisim 2.7.x / Evolution and Digital RAM/ROM: right-click > Load Image |
| `c-array`            | C header with a `PROGMEM` array                                                     | Arduino RAM loaders and programmers                                     |
| `coe-bin`, `coe-hex` | Xilinx COE                                                                          | Vivado Block Memory Generator / Distributed Memory                      |
| `mem-bin`, `mem-hex` | One word per line                                                                   | Verilog `$readmemb` / `$readmemh`, VHDL textio loaders                  |
| `mif`                | Intel/Altera MIF                                                                    | Quartus memory initialisation                                           |
| `csv`                | address, decimal, hex, binary                                                       | Spreadsheets                                                            |
| `arduino`            | Complete Arduino sketch that writes and verifies an EEPROM (microcode/display only) | Burning the control or display EEPROMs                                  |

## Adding a format

1. Write an `Exporter` (id, label, extension, `binary`, `supports(image)`, `export(image, options)`) in
   `packages/formats/src/exporters.ts`.
2. Add it to `EXPORTERS` in `packages/formats/src/registry.ts`.
3. It appears in the IDE and `sapasm formats` automatically; add a test in `packages/formats/test/formats.test.ts`.
