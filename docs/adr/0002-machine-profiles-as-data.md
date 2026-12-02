# 0002. Machine profiles as data

Status: Accepted (2026-12-02)

## Context

Many builders modify Ben Eater's computer: more RAM, extra instructions, different control lines or EEPROM wiring. A
tool that hard-codes the stock machine is useless to them, and forking the assembler per variant does not scale.

## Decision

Describe each machine in a JSON profile: memory, encoding, instructions, control signals with roles, microcode and
EEPROM wiring. Profiles can `extend` other profiles. All tools read the profile; none hard-code machine details. The
simulator executes control words from the microcode table and implements signal roles, not names.

## Consequences

- A new variant is usually a short JSON file, validated by `sapasm check-profile`.
- Microcode bugs behave the same in the simulator as on hardware.
- Genuinely new hardware (a stack pointer) still needs a new role implemented in the simulator.
- The profile format is a public contract: changes must stay backward compatible or bump the format.
