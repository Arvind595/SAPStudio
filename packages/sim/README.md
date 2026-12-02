# @sapstudio/sim

Clock-cycle simulator. `new Machine(profile)`, `load(image)`, then `tick()`, `stepInstruction()` or
`run({ maxCycles, breakpoints })`. `peek()` shows the machine between clock edges (what the LEDs show);
`snapshot()`/`restore()` support stepping back.

The simulator executes control words from `@sapstudio/microcode` and implements signal roles. To support new hardware,
add a role in `core/src/profile/types.ts` and handle it in `tick()`.
