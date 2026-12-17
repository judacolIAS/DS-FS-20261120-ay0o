---
paths:
  - 'tests/**'
  - 'playwright.config.ts'
  - '.github/**'
  - 'package.json'
---

# E2E, CI and scripts rules

- Playwright runs against a dedicated environment (API :3100 `NODE_ENV=test`, DB `assessment_e2e_test`, preview :5180). Never point it at the development database.
- Visual baselines are reviewed `-win32` files. Never regenerate, delete or auto-update them to make a run pass; `test:visual:update` is a deliberate, reviewed action.
- Workflows: `contents: read`, no secrets/deploy/publish, actions pinned to commit SHAs, `pnpm install --frozen-lockfile`. Validate with actionlint after edits. Do not touch `allowBuilds` in `pnpm-workspace.yaml` or add audit bypasses.
- Root scripts, `README.md`, `docs/TESTING.md` and `docs/CI.md` must stay in sync when a script changes.
