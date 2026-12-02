# 0003. Tauri 2 for the desktop app

Status: Accepted (2026-12-02)

## Context

The desktop app should be a native, installable program that reuses the web UI. Options: Electron, Tauri, a PWA.

## Decision

Use Tauri 2. The shell (`apps/desktop`) loads the studio build in the system WebView and exposes three small file
commands plus native dialogs.

## Consequences

- Installers are small (a few MB) because the system WebView (WebView2 on Windows) is used.
- Building the desktop app needs Rust and platform prerequisites; working on the engine or UI does not.
- Browser APIs the WebView lacks (for example Web Serial in WebView2) must be provided by Rust plugins behind the
  `Platform` interface.
