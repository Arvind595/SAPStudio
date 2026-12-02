# @sapstudio/studio

The SAPStudio IDE (React + Vite). The same build runs in the browser and inside the Tauri desktop shell.

```
src/
  App.tsx            window layout, state, file actions, shortcuts
  components/        Editor, SimulatorPanel, MemoryPanel, ListingPanel, MicrocodePanel, ProblemsPanel, Menu, HelpDialog, Leds
  sim/useSimulator   React wrapper around @sapstudio/sim (run loop, history)
  platform/          the only place that touches files: web.ts (browser) and tauri.ts (desktop)
  lib/               profile registry, examples (bundled from ../../examples), local storage
```

`pnpm dev` (from the repo root) starts it at http://localhost:5173.
