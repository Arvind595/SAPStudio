# Diagnostics reference

Every message SAPStudio reports has a stable code. The catalogue in code is `DIAGNOSTIC_CODES` in
`packages/core/src/diagnostics.ts`; keep this page in step with it.

## Assembler errors (E1xx)

| Code | Meaning                                                                       | Typical fix                                                                  |
| ---- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| E100 | Unexpected character                                                          | Remove the character; comments start with `;`                                |
| E101 | Unexpected token after a complete statement                                   | Remove the extra text or add a comma between values                          |
| E102 | Unterminated string, or a character literal that is not exactly one character | Close the quote                                                              |
| E103 | Invalid number (`12abc`, `0b102`)                                             | Check the base prefix and digits                                             |
| E104 | Invalid expression (missing value or `)`)                                     | Complete the expression                                                      |
| E110 | Unknown mnemonic or directive                                                 | Check spelling (the hint suggests the closest match) or the selected profile |
| E111 | Instruction is missing its operand                                            | `LDA` needs an address                                                       |
| E112 | Instruction takes no operand                                                  | `OUT 3` -> `OUT`                                                             |
| E113 | Wrong arguments for a directive                                               | See [assembly-language.md](assembly-language.md)                             |
| E120 | Undefined symbol                                                              | Define the label or constant, or fix the spelling                            |
| E121 | Duplicate symbol                                                              | Rename one of them                                                           |
| E122 | Constant defined in terms of itself                                           | Break the cycle                                                              |
| E123 | `ORG`, `DS` or an address prefix uses a symbol defined later                  | Use a number or a symbol defined above                                       |
| E124 | Mnemonic or directive used as a label                                         | Choose another name                                                          |
| E130 | Operand out of range (e.g. above 15 on Ben's build, or negative)              | Use a smaller value; for `LDI`, store large values in memory and use `LDA`   |
| E131 | Data value does not fit in a word                                             | Use -128..255 for 8-bit words                                                |
| E132 | Address outside memory, or program runs past the end                          | Shorten the program or pick a larger-memory profile                          |
| E133 | Two statements place something at the same address                            | Move one with `ORG` or a different address prefix                            |
| E134 | Division by zero in an expression                                             | Fix the expression                                                           |
| E140 | `.include` file not found or not available                                    | Check the path; includes need a file system (CLI, desktop)                   |
| E141 | Includes nested too deeply (more than 8)                                      | Check for include loops                                                      |

## Assembler warnings and information (W2xx, I3xx)

| Code | Meaning                                                |
| ---- | ------------------------------------------------------ |
| W200 | `.profile` names a profile other than the selected one |
| W201 | `.profile` names a profile SAPStudio does not know     |
| I300 | A label is never used                                  |

## Profile validation (P4xx)

| Code | Meaning                                                                        |
| ---- | ------------------------------------------------------------------------------ |
| P400 | Profile structure is invalid (missing or wrong-typed field)                    |
| P401 | `extends` names an unknown profile                                             |
| P402 | Profiles extend each other in a loop                                           |
| P403 | Duplicate signal name, signal bit, mnemonic, opcode or EEPROM address line     |
| P404 | Microcode step uses a signal that is not defined                               |
| P405 | Value out of range (opcode, bit, memory size, address line)                    |
| P406 | Unknown flag in a conditional or EEPROM map, or a flag without an address line |
| P407 | Fetch plus instruction steps exceed `stepSlots`                                |

## Microcode lint (M5xx)

| Code | Severity | Meaning                                                                                 |
| ---- | -------- | --------------------------------------------------------------------------------------- |
| M500 | error    | Two modules drive the bus in the same step (bus contention)                             |
| M501 | warning  | A register latches the bus while nothing drives it                                      |
| M502 | error    | An instruction needs more steps than `maxSteps`; the hardware resets before it finishes |
| M503 | info     | An opcode has no instruction and runs as NOP                                            |
| M504 | warning  | Jump and count-up in the same step                                                      |
| M505 | warning  | The fetch steps never load the instruction register                                     |
