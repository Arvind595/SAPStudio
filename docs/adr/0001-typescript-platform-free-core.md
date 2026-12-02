# 0001. Platform-free TypeScript core

Status: Accepted (2026-12-02)

## Context

SAPStudio must run as a native desktop app now, as a website on GitHub Pages later, and as a CLI for scripts and CI.
Contributors and coding agents should be able to work on the assembler without knowing the UI or desktop tooling.

## Decision

Write everything in TypeScript. The engine packages (`profiles`, `core`, `microcode`, `formats`, `sim`) contain no
DOM, Node, Tauri or React code; their tsconfig has `"types": []` and no DOM library so violations fail type-checking.
Platform access lives only in `apps/studio/src/platform` and `apps/cli`.

## Consequences

- One engine serves the desktop app, the web app and the CLI; the web version is a build target, not a port.
- The engine is trivially testable in Node.
- File access, serial ports and similar must always be added behind an interface with one implementation per platform.
