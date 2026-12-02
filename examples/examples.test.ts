/**
 * Golden tests: every example program is assembled and run, and the result is
 * compared with examples/expected/<name>.golden.json.
 *
 * After an intentional change (new example, assembler change), refresh the
 * golden files with `pnpm test:update-golden` and review the diff before committing.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assemble, createBuiltinRegistry, DEFAULT_PROFILE_ID, findProfileDirective, toHex } from "@sapstudio/core";
import { Machine } from "@sapstudio/sim";
import { describe, expect, it } from "vitest";

const dir = dirname(fileURLToPath(import.meta.url));
const registry = createBuiltinRegistry();
const examples = readdirSync(dir).filter((f) => f.endsWith(".asm"));

function runExample(name: string, maxCycles = 4000) {
  const source = readFileSync(join(dir, name), "utf8");
  const profile = registry.get(findProfileDirective(source) ?? DEFAULT_PROFILE_ID);
  const result = assemble(source, profile, { file: name, knownProfile: (id) => registry.has(id) });
  const machine = new Machine(profile);
  machine.load(result.image);
  const run = machine.run({ maxCycles });
  return { profile, result, run };
}

describe("examples match their golden files", () => {
  for (const name of examples) {
    it(name, async () => {
      const { profile, result, run } = runExample(name);
      expect(result.diagnostics.filter((d) => d.severity !== "info")).toEqual([]);
      const golden = {
        profile: profile.id,
        image: result.image.map((w) => toHex(w, 2)).join(" "),
        wordsUsed: result.wordsUsed,
        stop: run.reason,
        cycles: run.cycles,
        firstOutputs: run.outputs.slice(0, 32),
      };
      await expect(`${JSON.stringify(golden, null, 2)}\n`).toMatchFileSnapshot(
        join(dir, "expected", name.replace(/\.asm$/, ".golden.json")),
      );
    });
  }
});

describe("examples compute the right answers", () => {
  it("add.asm shows 42 and halts", () => {
    const { run } = runExample("add.asm");
    expect(run.outputs).toEqual([42]);
    expect(run.reason).toBe("halted");
  });
  it("multiply.asm shows 3 * 29 = 87 and halts", () => {
    const { run } = runExample("multiply.asm");
    expect(run.outputs).toEqual([87]);
    expect(run.reason).toBe("halted");
  });
  it("fibonacci.asm shows the sequence up to 144, then restarts", () => {
    const { run } = runExample("fibonacci.asm");
    const fib = [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144];
    expect(run.outputs.slice(0, 26)).toEqual([...fib, ...fib]);
  });
  it("count-up-down.asm counts 0..255 then 255..0", () => {
    const { run } = runExample("count-up-down.asm", 40000);
    const up = Array.from({ length: 256 }, (_, i) => i);
    expect(run.outputs.slice(0, 512)).toEqual([...up, ...[...up].reverse()]);
  });
  it("count-by-three.asm counts in threes", () => {
    const { run } = runExample("count-by-three.asm");
    expect(run.outputs.slice(0, 5)).toEqual([3, 6, 9, 12, 15]);
  });
  it("count-noflags.asm runs on the no-flags profile", () => {
    const { profile, run } = runExample("count-noflags.asm");
    expect(profile.id).toBe("ben-eater-sap1-noflags");
    expect(run.outputs.slice(0, 4)).toEqual([0, 1, 2, 3]);
  });
});
