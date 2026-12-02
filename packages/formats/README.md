# @sapstudio/formats

Exporters that turn a memory image into files: binary listing, hex, raw binary, Intel HEX, Logisim, C array,
Xilinx COE, Verilog/VHDL MEM, Intel MIF, CSV, plus the DIP-switch programming sheet. Each exporter returns a string or
bytes; saving is the caller's job.

Add a format: write an `Exporter` in `src/exporters.ts` and list it in `src/registry.ts`. See
[docs/output-formats.md](../../docs/output-formats.md).
