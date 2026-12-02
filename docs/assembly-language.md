# SAP assembly language

SAPStudio accepts two styles that can be mixed freely in one file. Both produce the same bytes.

## Ben style

Exactly how programs are written in Ben Eater's videos: each line starts with the RAM address, then an instruction
or a data value.

```asm
0: LDA 14       ; A = RAM[14]
1: ADD 15
2: OUT
3: HLT
14: 28          ; data
15: 14
```

The address prefix is a number followed by `:` (any base: `0x0E:` works).

## Modern style

```asm
        .profile ben-eater-sap1
ONE     EQU  1

top:    LDA  x
        SUB  one
        JC   continue
        HLT
continue:
        STA  x
        JMP  top

        ORG  14
one:    DB   ONE
x:      DB   3
```

## Line structure

```
[address:] [label:] [statement] [; comment]
```

- **Comments** start with `;` or `//` and run to the end of the line.
- **Labels** are a name followed by `:`. Names start with a letter or `_`, then letters, digits, `_`. Labels are
  case-sensitive. A mnemonic or directive cannot be a label.
- **Mnemonics and directives** are case-insensitive. Directives may be written with or without a leading dot
  (`ORG` or `.org`).

## Numbers and values

| Form             | Example           | Value                     |
| ---------------- | ----------------- | ------------------------- |
| Decimal          | `14`              | 14                        |
| Hex              | `0x0E`, `$0E`     | 14                        |
| Binary           | `0b1110`, `%1110` | 14                        |
| Digit separators | `0b0001_1110`     | 30                        |
| Character        | `'A'`             | 65                        |
| Current address  | `$`               | address of this statement |

## Expressions

Operands, data and directive arguments accept expressions:

| Precedence (low to high) | Operators                         |
| ------------------------ | --------------------------------- |
| 1                        | `\|`                              |
| 2                        | `^`                               |
| 3                        | `&`                               |
| 4                        | `<<` `>>`                         |
| 5                        | `+` `-`                           |
| 6                        | `*` `/` (integer, truncating) `%` |
| 7 (unary)                | `-` `~` `+`                       |

Parentheses group. Example: `LDA table + 2`, `DB (1 << 4) | 3`. `%` directly before `0`/`1` where a value is
expected is a binary number; after a value it is the modulo operator.

## Directives

| Directive                                                         | Meaning                                                                                                                                           |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ORG addr`                                                        | Continue placing code and data at `addr`. Must use only symbols defined above it.                                                                 |
| `DB v[, v...]` (also `BYTE`, `DATA`)                              | Place data words. Values may be numbers, expressions, `'c'` or `"text"` (one word per character). Negative values are stored as two's complement. |
| `DS count[, fill]` (also `SPACE`, `RES`)                          | Reserve `count` words, filled with `fill` (default 0).                                                                                            |
| `name EQU value` (also `name = value`, `.equ name, value`, `SET`) | Define a constant. Forward references are allowed.                                                                                                |
| `.profile id`                                                     | Name the machine profile the program targets. The IDE and CLI switch to it automatically.                                                         |
| `.include "file"`                                                 | Insert another source file (CLI: relative to the including file).                                                                                 |

A bare value on a line (`28`, or `14: 28`) is data, the same as `DB 28`.

## Instructions

Instructions come from the active profile. For Ben's computer see [isa/ben-eater-sap1.md](isa/ben-eater-sap1.md).
An instruction with an operand needs one (`LDA 14`, `LDA x`); one without must not have one (`OUT`).

Range checks use the profile: on Ben's build operands are 4 bits (0 to 15) and addresses must be inside the 16-byte
memory. `LDI` loads only 4 bits, so negative or large immediates are rejected with a hint to store the value in memory
instead.

## Checks the assembler performs

- unknown mnemonics and directives, with "did you mean" suggestions
- undefined, duplicate and circular symbols
- operand and data ranges
- program running past the end of memory, and two statements placing something at the same address
- `.profile` naming a different or unknown profile
- unused labels (information only)

Every message has a code; see [errors.md](errors.md).
