/**
 * Hardware sanity checks on a profile's microcode.
 *
 * Validation (in @sapstudio/core) makes sure a profile can be encoded at all;
 * this linter finds microcode that encodes fine but would misbehave on a real
 * breadboard: two outputs fighting over the bus, registers latching a floating
 * bus, instructions the step counter cuts short.
 */
import { BUS_INPUT_ROLES, BUS_OUTPUT_ROLES, type Diagnostic, diag, type MachineProfile } from "@sapstudio/core";
import { flagValues, stepsFor } from "./table.js";

function flagLabel(profile: MachineProfile, flagsIndex: number): string {
  if (profile.flags.length === 0) return "";
  const values = flagValues(profile, flagsIndex);
  return ` with ${profile.flags.map((f) => `${f}=${values[f]}`).join(" ")}`;
}

export function lintMicrocode(profile: MachineProfile): Diagnostic[] {
  const out: Diagnostic[] = [];
  const roleOf = new Map(profile.signals.map((s) => [s.name, s.role]));
  const { maxSteps } = profile.microcode;
  const seen = new Set<string>();
  const push = (d: Diagnostic) => {
    const key = `${d.code}|${d.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(d);
    }
  };

  // Fetch must load the instruction register.
  const fetchRoles = profile.microcode.fetch.flat().map((n) => roleOf.get(n));
  if (!fetchRoles.includes("ir-in")) {
    push(diag("M505", "fetch steps never assert an ir-in signal, so instructions are never loaded", { severity: "warning" }));
  }

  const flagCombos = 2 ** profile.flags.length;
  const opcodeCount = 2 ** profile.encoding.opcodeBits;
  const byOpcode = new Map(profile.instructions.map((i) => [i.opcode, i]));

  for (let op = 0; op < opcodeCount; op++) {
    const def = byOpcode.get(op);
    if (!def) {
      push(diag("M503", `opcode ${op} has no instruction and runs as NOP`, { severity: "info" }));
      continue;
    }
    for (let f = 0; f < flagCombos; f++) {
      const steps = stepsFor(profile, def, f);
      const label = `${def.mnemonic}${flagLabel(profile, f)}`;
      if (steps.length > maxSteps) {
        push(
          diag("M502", `${def.mnemonic} uses ${steps.length} steps but the step counter resets after ${maxSteps}`, {
            severity: "error",
            microcode: { opcode: op, flagsIndex: f, step: maxSteps },
            hint: "shorten the instruction or raise microcode.maxSteps (needs a hardware change)",
          }),
        );
      }
      steps.forEach((step, s) => {
        const roles = step.map((n) => roleOf.get(n));
        const drivers = step.filter((n) => BUS_OUTPUT_ROLES.has(roleOf.get(n) as never));
        const latches = step.filter((n) => BUS_INPUT_ROLES.has(roleOf.get(n) as never));
        if (drivers.length > 1) {
          push(
            diag("M500", `${label}, step ${s}: ${drivers.join(" and ")} both drive the bus`, {
              severity: "error",
              microcode: { opcode: op, flagsIndex: f, step: s },
              hint: "only one *O (out) signal may be active per step",
            }),
          );
        }
        if (drivers.length === 0 && latches.length > 0) {
          push(
            diag("M501", `${label}, step ${s}: ${latches.join(", ")} latch the bus but nothing drives it`, {
              severity: "warning",
              microcode: { opcode: op, flagsIndex: f, step: s },
            }),
          );
        }
        if (roles.includes("pc-in") && roles.includes("pc-enable")) {
          push(
            diag("M504", `${label}, step ${s}: jump and count-up in the same step`, {
              severity: "warning",
              microcode: { opcode: op, flagsIndex: f, step: s },
            }),
          );
        }
      });
    }
  }
  return out;
}
