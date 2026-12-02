# Desktop and web builds

The IDE (`apps/studio`) is one Vite + React app. It runs:

- **in the browser**: `pnpm dev` for development, GitHub Pages for the hosted version;
- **as a desktop app**: `apps/desktop` is a Tauri 2 shell that loads the same build in a native window.

The only difference between the two is `apps/studio/src/platform/` (how files are opened and saved).

## Desktop app (Tauri 2)

### One-time setup on Windows

1. Install [Rust](https://rustup.rs) (the default MSVC toolchain).
2. Install **Microsoft C++ Build Tools** (Visual Studio Installer > "Desktop development with C++").
3. WebView2 is already part of Windows 10 and 11.

macOS needs Xcode Command Line Tools; Linux needs `libwebkit2gtk-4.1-dev` and friends. Full list:
<https://v2.tauri.app/start/prerequisites/>.

### Run and build

```bash
pnpm install
pnpm desktop:dev      # starts Vite, then opens the app with hot reload
pnpm desktop:build    # release installers (.msi / .exe on Windows) in
                      # apps/desktop/src-tauri/target/release/bundle/
```

The first Rust build downloads and compiles dependencies and takes a few minutes; later builds are fast.

### How it is wired

- `apps/desktop/src-tauri/tauri.conf.json`: window, app id, icons, CSP, and the commands that start/build the web UI.
- `apps/desktop/src-tauri/src/lib.rs`: three commands (`read_text_file`, `write_text_file`, `write_binary_file`) plus
  the dialog plugin. Paths only ever come from a native dialog the user answered, so no broad filesystem permission
  is granted (`capabilities/default.json`).
- Icons: edit `apps/desktop/app-icon.svg`, export it to `app-icon.png` (1024 x 1024), then run
  `pnpm --filter @sapstudio/desktop icons`.
- The app version comes from `apps/desktop/package.json`, which release-please keeps in step. The Rust crate's own
  version in `Cargo.toml` stays at 0.0.0 on purpose, so releases never leave `Cargo.lock` out of date.

### Installers from CI

When a release is created (see `.github/workflows/release.yml`), GitHub Actions builds Windows, macOS (universal) and
Linux installers and attaches them to the GitHub Release. Code signing is not configured yet; Windows SmartScreen will
warn on first run until it is.

## Web version (GitHub Pages)

`.github/workflows/pages.yml` tests, builds and publishes `apps/studio/dist` on every push to `main`.

One-time setup: GitHub repository > **Settings > Pages > Build and deployment > Source: GitHub Actions**. The site
appears at `https://arvind595.github.io/SAPStudio/`.

The build uses a relative base path, so the same `dist/` works under `/SAPStudio/`, at a domain root, and inside the
desktop app.

### Differences in the browser

|                                | Desktop             | Chrome / Edge                | Firefox / Safari          |
| ------------------------------ | ------------------- | ---------------------------- | ------------------------- |
| Open files                     | native dialog       | file picker                  | file picker               |
| Save in place                  | yes                 | yes (File System Access API) | no: Save downloads a copy |
| Exports                        | native save dialog  | save dialog                  | download                  |
| Work persists between sessions | yes (local storage) | yes                          | yes                       |

## Local preview of the production web build

```bash
pnpm build:web
pnpm preview          # http://localhost:4173
```
