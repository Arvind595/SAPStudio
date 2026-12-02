import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// One build serves both targets:
//  - the Tauri desktop shell loads dist/ from disk
//  - GitHub Pages serves dist/ under /SAPStudio/
// A relative base ("./") makes both work without configuration.
export default defineConfig({
  base: "./",
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
    // Allow importing the repo's examples/ folder.
    fs: { allow: ["../.."] },
  },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  build: {
    target: "es2022",
    outDir: "dist",
    sourcemap: true,
    chunkSizeWarningLimit: 1500,
  },
});
