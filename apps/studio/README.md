# @sapstudio/studio

The SAPStudio IDE (React + Vite). The same build runs in the browser and inside the Tauri desktop shell.

```
src/
  App.tsx            window layout, state, file actions, shortcuts
  components/        Editor, SimulatorPanel, MemoryPanel, ListingPanel, ProblemsPanel, Menu, Dialog, HelpDialog, Leds
  components/microcode/  Microcode tab: table + editing, instruction and save dialogs, timing diagram, compare view
  sim/useSimulator   React wrapper around @sapstudio/sim (run loop, history)
  platform/          the only place that touches files: web.ts (browser) and tauri.ts (desktop)
  lib/               profile registry, draft profile for the microcode editor, profile documents, examples, local storage
```

`pnpm dev` (from the repo root) starts it at http://localhost:5173.
