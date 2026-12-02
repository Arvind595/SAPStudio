## What and why

<!-- One or two sentences. Link the issue if there is one: Closes #123 -->

## Checklist

- [ ] PR title follows Conventional Commits (`feat: ...`, `fix: ...`, `docs: ...`)
- [ ] `pnpm check` passes (lint, typecheck, tests)
- [ ] New behaviour has tests; golden files updated with `pnpm test:update-golden` and the diff reviewed
- [ ] Docs updated (README, docs/, error codes in docs/errors.md) where behaviour changed
- [ ] Core packages still have no DOM / Node / Tauri imports
