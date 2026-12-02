# 0008. Edited machines are saved as `extends` documents

Status: Accepted (2026-12-02)

## Context

The microcode editor (v0.4) lets users change instructions and microcode and save the result as their own machine.
The saved file could be a complete copy of the edited profile, or only the changes relative to the profile it came
from.

## Decision

Save only the changes, as a profile with `"extends"`. `createVariantDocument` (core/profile/variant.ts) produces the
smallest document that, merged onto the base with the existing `extends` rules, gives back the edited machine:
changed or new instructions and signals are written in full, removed ones as `{ "remove": true }`, other objects key
by key, and a field set to `null` deletes an inherited value. A round-trip test guarantees the result resolves to the
edited machine.

While editing, changes live in a draft that the whole IDE runs immediately; nothing is written to a saved profile
until the user saves.

## Consequences

- A variant of Ben's build is a short file that is easy to read, review in a pull request and share.
- Fixes to the base profile flow into variants automatically.
- A variant depends on its base: sharing it means sharing the base too (built-in bases are always available).
- `null` inside signal and instruction entries now means "delete this inherited field"; the schema allows it.
