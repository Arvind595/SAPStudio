# Machine profile format

A profile is a JSON file that describes one SAP-style computer. Every SAPStudio tool reads it: the assembler (memory,
encoding, instructions), the microcode compiler (signals, microcode, EEPROM wiring) and the simulator (the control
words those produce). The JSON Schema is `packages/profiles/schema/profile.schema.json`; add
`"$schema": "../schema/profile.schema.json"` (or the path from your file) for autocompletion in VS Code.

Validate any profile with:

```bash
pnpm sapasm check-profile my-variant.json
```

## Writing a variant with `extends`

Most variants change a few things about Ben's build. Write only the differences:

```json
{
  "id": "my-sap-with-ldb",
  "extends": "ben-eater-sap1",
  "name": "My SAP with an LDB instruction",
  "version": "1.0.0",
  "instructions": [
    {
      "mnemonic": "LDB",
      "opcode": 9,
      "operand": "address",
      "description": "Load the byte at address into B.",
      "steps": [["IO", "MI"], ["RO", "BI"]]
    }
  ]
}
```

Merge rules:

| Field                                                        | How the child combines with the parent                                                                                                        |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `signals`                                                    | merged by `name`: existing entries are updated field by field (a field set to `null` is deleted), new ones appended, `"remove": true` deletes |
| `instructions`                                               | merged by `mnemonic` (case-insensitive), same rules                                                                                           |
| other objects (`memory`, `microcode`, `eeprom.address`, ...) | merged key by key; a key set to `null` is deleted                                                                                             |
| arrays and plain values                                      | replaced                                                                                                                                      |

`ben-eater-sap1-noflags.json` is a complete small example: it removes the FI signal, JC and JZ, the flags, and the flag
address lines.

You rarely need to write these by hand: the [microcode editor](microcode-editor.md) saves your changes in exactly this
form. Compare two profiles with `sapasm diff-profiles <a> <b>`.

Load a profile in the IDE with **Machine > Load profile file…** (it is remembered), or pass it to the CLI with
`-p path/to/profile.json`. To ship it with SAPStudio, see CONTRIBUTING.md.

## Fields

### Identity

| Field                                 | Required | Description                                                     |
| ------------------------------------- | -------- | --------------------------------------------------------------- |
| `id`                                  | yes      | lowercase letters, digits, dashes. Used by `.profile` and `-p`. |
| `extends`                             | no       | id of the parent profile                                        |
| `name`, `version`                     | yes*     | shown in the UI                                                 |
| `description`, `author`, `references` | no       | documentation                                                   |

\* Required after inheritance is resolved; a child may inherit them.

### Memory and encoding

```json
"word": { "bits": 8 },
"memory": { "addressBits": 4, "size": 16 },
"encoding": { "kind": "packed", "opcodeBits": 4, "operandBits": 4 }
```

- `packed`: opcode and operand share one word, opcode in the high bits (Ben's build).
- `multi-byte`: `{ "kind": "multi-byte", "opcodeBits": 8, "operandBytes": 1, "endian": "big" }`: an opcode word followed
  by operand words. For larger-memory variants (256 bytes, 16-bit addressing). Instructions without operands are one word.

### Flags and bus

```json
"flags": ["C", "Z"],
"bus": { "floatingValue": 0 }
```

Flag names the simulator's ALU produces: `C` (carry out; for subtraction 1 means no borrow), `Z` (zero), `N` (top
bit set). Flag order matters only for the flags index used internally. `floatingValue` is what the simulator reads
when nothing drives the bus.

### Signals

```json
{ "name": "MI", "bit": 14, "role": "mar-in", "description": "Memory address register in", "activeLow": false }
```

- `bit`: position in the control word (0 = least significant).
- `role`: what the simulator does with the signal:

| Role                                                  | Effect on the clock edge                                              |
| ----------------------------------------------------- | --------------------------------------------------------------------- |
| `halt`                                                | stops the clock (nothing in that step latches)                        |
| `mar-in`, `ram-in`, `ir-in`, `a-in`, `b-in`, `out-in` | latch the bus into that register (RAM at the address in MAR)          |
| `pc-in`                                               | load the program counter from the bus (jump)                          |
| `ram-out`, `ir-out`, `a-out`, `alu-out`, `pc-out`     | drive the bus during the step (`ir-out` drives only the operand bits) |
| `alu-subtract`                                        | ALU computes A - B instead of A + B                                   |
| `pc-enable`                                           | program counter counts up (a jump in the same step wins)              |
| `flags-in`                                            | flags register stores the ALU's flags                                 |
| `custom`                                              | encoded into the EEPROM but ignored by the simulator                  |

- `activeLow`: store the bit inverted in the EEPROM image (for lines your hardware expects active-low).

### Microcode

```json
"microcode": {
  "controlWordBits": 16,
  "stepSlots": 8,
  "maxSteps": 5,
  "fetch": [["CO", "MI"], ["RO", "II", "CE"]],
  "eeprom": { ... }
}
```

- `stepSlots`: steps per instruction in the EEPROM (2 to the number of step address lines).
- `maxSteps`: steps the hardware runs before the step counter resets (Ben's: 5).
- `fetch`: steps shared by all instructions.

### Instructions

```json
{
  "mnemonic": "JC",
  "opcode": 7,
  "operand": "address",
  "description": "Jump if carry",
  "flagsAffected": [],
  "steps": [],
  "conditional": [{ "when": { "C": 1 }, "steps": [["IO", "J"]] }]
}
```

- `operand`: `none`, `address` (checked against memory size) or `immediate`.
- `steps`: steps after the fetch steps, each a list of signal names.
- `conditional`: alternative steps for flag states; the first matching entry wins, otherwise `steps` is used.

### EEPROM wiring

```json
"eeprom": {
  "part": "AT28C16 (2K x 8)",
  "sizeBytes": 2048,
  "chips": [
    { "name": "left",  "bits": [15, 14, 13, 12, 11, 10, 9, 8] },
    { "name": "right", "bits": [7, 6, 5, 4, 3, 2, 1, 0] }
  ],
  "address": { "step": [0, 1, 2], "opcode": [3, 4, 5, 6], "chipSelect": [7], "flags": { "C": 8, "Z": 9 } }
}
```

- `chips[].bits`: the control-word bit each data pin outputs, listed D7 first.
- `address.*`: the EEPROM address line carrying each bit, listed least significant first.
- With `chipSelect` lines, one image is produced and programmed into every chip (each chip's select pin is tied to
  its index). Without them, one image per chip is produced.

## What is checked

Validation (errors `P4xx`) rejects profiles that cannot be encoded: unknown signal names in steps, duplicate bits or
opcodes, opcodes that do not fit, conditionals on unknown flags, flags without an address line, instructions longer
than the step slots, address lines outside the chip.

The microcode linter (`M5xx`) then looks for hardware problems: two outputs on the bus in one step, registers
latching a floating bus, instructions longer than `maxSteps`, jump and count-up in one step, fetch that never loads IR.
