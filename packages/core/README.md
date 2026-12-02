# @sapstudio/core

The engine's foundation. No platform dependencies.

| Module                              | Contents                                                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `src/profile/`                      | `MachineProfile` types, `extends` merging (`resolve.ts`), validation (`validate.ts`), `ProfileRegistry`, encode/decode helpers |
| `src/asm/`                          | lexer, expression parser, line parser, two-pass assembler, disassembler, listing formatter                                     |
| `src/profile/edit.ts`, `variant.ts` | pure editing operations for the microcode editor; smallest `extends` document for an edited profile                            |
| `src/diagnostics.ts`                | `Diagnostic` type and the catalogue of codes (keep in step with docs/errors.md)                                                |
| `src/util/text.ts`                  | binary/hex formatting, edit distance for hints                                                                                 |

```ts
import { assemble, createBuiltinRegistry } from "@sapstudio/core";
const profile = createBuiltinRegistry().get("ben-eater-sap1");
const result = assemble("LDA 14\nOUT\nHLT\n14: 42", profile);
result.ok;
result.image;
result.diagnostics;
result.listing;
result.sourceMap;
```
