# @sapstudio/profiles

Built-in machine profiles and the profile JSON Schema. Data only; types, `extends` resolution and validation are in
`@sapstudio/core`.

| File                                   | Machine                                                    |
| -------------------------------------- | ---------------------------------------------------------- |
| `profiles/ben-eater-sap1.json`         | Ben Eater's final build (flags, JC/JZ)                     |
| `profiles/ben-eater-sap1-noflags.json` | The build before the flags register (an `extends` example) |
| `schema/profile.schema.json`           | JSON Schema (draft-07) for editors and tests               |

Add a profile: create the JSON, register it in `src/index.ts`, run `pnpm test`. Format: [docs/profile-format.md](../../docs/profile-format.md).
