# 0006. pnpm monorepo, Biome and Vitest

Status: Accepted (2026-12-02)

## Context

Several packages and apps must be developed, tested and versioned together with clear boundaries.

## Decision

A pnpm workspace with packages consumed from source (`exports` point at `src/index.ts`), Biome for lint and format,
Vitest for tests including golden files for the examples, TypeScript project-wide type-checking.

## Consequences

- No build step between packages during development.
- One fast tool for lint and format; one test runner for everything.
- Golden files must be refreshed deliberately (`pnpm test:update-golden`) and reviewed.
