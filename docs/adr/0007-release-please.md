# 0007. Conventional Commits and release-please

Status: Accepted (2026-12-02)

## Context

Versions, changelog and installers should be produced consistently without manual steps.

## Decision

Use Conventional Commits and release-please. Merging the release PR tags the version, updates CHANGELOG.md and all
version fields, and triggers installer builds with tauri-action.

## Consequences

- Commit messages and PR titles must follow the convention.
- Version numbers in package.json files, Cargo.toml and `SAPSTUDIO_VERSION` are maintained by the tool.
