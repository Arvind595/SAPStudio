import { defineConfig } from "vitest/config";

// One Vitest run covers every package. Each package keeps its tests in `test/`.
// Golden tests for the example programs live in `examples/examples.test.ts`.
export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts", "examples/**/*.test.ts"],
    environment: "node",
  },
});
