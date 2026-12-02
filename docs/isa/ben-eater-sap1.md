# Ben Eater SAP-1: instruction set and microcode

Profile id: `ben-eater-sap1` (file: `packages/profiles/profiles/ben-eater-sap1.json`).

The machine as finished in Ben Eater's 8-bit computer series: 16 bytes of RAM, an 8-bit word, a 4-bit opcode and a
4-bit operand packed into one byte, carry and zero flags, and microcode in two 28C16 EEPROMs.

## Instructions

| Mnemonic | Opcode | Operand           | Effect                | Flags                |
| -------- | ------ | ----------------- | --------------------- | -------------------- |
| `NOP`    | 0000   |                   | nothing               |                      |
| `LDA a`  | 0001   | address           | A = RAM[a]            |                      |
| `ADD a`  | 0010   | address           | B = RAM[a]; A = A + B | C, Z                 |
| `SUB a`  | 0011   | address           | B = RAM[a]; A = A - B | C (1 = no borrow), Z |
| `STA a`  | 0100   | address           | RAM[a] = A            |                      |
| `LDI n`  | 0101   | immediate (0..15) | A = n                 |                      |
| `JMP a`  | 0110   | address           | PC = a                |                      |
| `JC a`   | 0111   | address           | if C: PC = a          |                      |
| `JZ a`   | 1000   | address           | if Z: PC = a          |                      |
| `OUT`    | 1110   |                   | display A             |                      |
| `HLT`    | 1111   |                   | stop the clock        |                      |

Opcodes 1001 to 1101 are unused and run as `NOP`.

Encoding: `byte = opcode << 4 | operand`. `LDA 14` = `0001 1110` = `0x1E`.

## Control signals

| Bit | Signal | Role         | Meaning                               |
| --- | ------ | ------------ | ------------------------------------- |
| 15  | HLT    | halt         | Halt the clock                        |
| 14  | MI     | mar-in       | Memory address register in            |
| 13  | RI     | ram-in       | RAM data in                           |
| 12  | RO     | ram-out      | RAM data out                          |
| 11  | IO     | ir-out       | Instruction register out (low 4 bits) |
| 10  | II     | ir-in        | Instruction register in               |
| 9   | AI     | a-in         | A register in                         |
| 8   | AO     | a-out        | A register out                        |
| 7   | EO     | alu-out      | ALU (sum) out                         |
| 6   | SU     | alu-subtract | ALU subtract                          |
| 5   | BI     | b-in         | B register in                         |
| 4   | OI     | out-in       | Output register in                    |
| 3   | CE     | pc-enable    | Program counter count up              |
| 2   | CO     | pc-out       | Program counter out                   |
| 1   | J      | pc-in        | Jump (program counter in)             |
| 0   | FI     | flags-in     | Flags register in                     |

## Microcode

Every instruction starts with the same two fetch steps:

| Step | Signals  |
| ---- | -------- |
| T0   | CO MI    |
| T1   | RO II CE |

| Instruction | T2                       | T3    | T4          |
| ----------- | ------------------------ | ----- | ----------- |
| NOP         |                          |       |             |
| LDA         | IO MI                    | RO AI |             |
| ADD         | IO MI                    | RO BI | EO AI FI    |
| SUB         | IO MI                    | RO BI | EO AI SU FI |
| STA         | IO MI                    | AO RI |             |
| LDI         | IO AI                    |       |             |
| JMP         | IO J                     |       |             |
| JC          | IO J _(only when C = 1)_ |       |             |
| JZ          | IO J _(only when Z = 1)_ |       |             |
| OUT         | AO OI                    |       |             |
| HLT         | HLT                      |       |             |

The step counter counts T0 to T4 and resets (`maxSteps` = 5); the EEPROM reserves 8 step slots.

## EEPROM layout

Both control EEPROMs receive the **same** 2 KB image. Address line A7 is tied low on the left chip and high on the
right chip, so each chip outputs its half of the 16-bit control word:

| Address lines | Carries                                                             |
| ------------- | ------------------------------------------------------------------- |
| A0 to A2      | step counter                                                        |
| A3 to A6      | opcode                                                              |
| A7            | chip select: 0 = left chip (bits 15..8), 1 = right chip (bits 7..0) |
| A8            | carry flag                                                          |
| A9            | zero flag                                                           |
| A10           | unused (tied low); the upper 1 KB of the image is empty             |

Generate it in the IDE (Microcode tab) or with `sapasm microcode -f bin -o microcode.bin`. The Arduino sketch from
`sapasm microcode -f arduino` programs and verifies it using the usual Nano programmer wiring (D2 to D4 shift
registers, D5 to D12 data, D13 write enable).

## Output display EEPROM

A separate 28C16 drives the 4-digit 7-segment output. Layout: A0 to A7 value, A8 and A9 digit (ones, tens, hundreds,
sign), A10 mode (0 = unsigned, 1 = two's complement). Segment byte bits 6..0 = segments a..g. Generate with
`sapasm display -f bin -o display.bin`.

## The earlier build

`ben-eater-sap1-noflags` is the same machine before the flags register video: no FI line, no flags, no JC/JZ. Its
profile is a short `extends` of this one and is a good template for your own variants.
