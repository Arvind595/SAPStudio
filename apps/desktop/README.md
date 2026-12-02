# @sapstudio/desktop

Tauri 2 shell that packages `apps/studio` as a native app. See [docs/desktop-and-web.md](../../docs/desktop-and-web.md).

- `pnpm desktop:dev` / `pnpm desktop:build` from the repo root
- `src-tauri/src/lib.rs`: file commands used by `apps/studio/src/platform/tauri.ts`
- `src-tauri/tauri.conf.json`: window, bundle, CSP
- `app-icon.svg` -> `app-icon.png` -> `pnpm --filter @sapstudio/desktop icons` regenerates `src-tauri/icons/`
