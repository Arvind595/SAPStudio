# Examples

| File                 | What it shows                                                 |
| -------------------- | ------------------------------------------------------------- |
| `add.asm`            | Ben's first program in address-prefixed style: 28 + 14 = 42   |
| `count-by-three.asm` | labels, `ORG`, `DB`, an endless loop                          |
| `count-up-down.asm`  | carry and zero flags with `JC` / `JZ`                         |
| `multiply.asm`       | repeated addition, halts with the product                     |
| `fibonacci.asm`      | uses all 16 bytes of RAM                                      |
| `count-noflags.asm`  | a program for the pre-flags profile, selected with `.profile` |

Every `.asm` here is assembled and run by `examples.test.ts` and compared with `expected/<name>.golden.json`.
After changing an example or the assembler, run `pnpm test:update-golden` and review the diff.
The IDE's Examples menu loads these same files.
