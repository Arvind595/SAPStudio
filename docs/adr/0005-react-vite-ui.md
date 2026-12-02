# 0005. React and Vite for the UI

Status: Accepted (2026-12-02)

## Context

The UI should be approachable for the largest number of contributors and coding agents, and build fast for both web
and desktop.

## Decision

React 19 with Vite. Plain CSS with CSS variables for theming; no UI component library.

## Consequences

- Widely known stack; easy to find help and contributors.
- Keep engine logic out of components: components render state from the packages.
