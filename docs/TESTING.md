# Testing guide

Infrastructure only: no business tests exist yet. Commands are PowerShell/Bash compatible (run from the repo root).

## One-time setup

```powershell
pnpm install
pnpm e2e:install        # downloads Playwright Chromium + Firefox (Chrome and Edge channels use the installed browsers)
pnpm db:up:test         # disposable PostgreSQL on :5433 (tmpfs). Required for test:integration and test:e2e
```

## Categories

| Command | What it runs | Needs |
| --- | --- | --- |
| `pnpm test` | API Jest unit tests + web Vitest (jsdom, Testing Library, user-event, MSW, axe-core) | nothing |
| `pnpm test:web:coverage` | Vitest with V8 coverage (`apps/web/coverage`) — no threshold enforced | nothing |
| `pnpm test:integration` | API Supertest against the real app and the isolated `assessment_test` database, serial (`maxWorkers: 1`) | `db:up:test` |
| `pnpm test:e2e:smoke` | Build, then `@smoke` tests on bundled Chromium (about 25 s) | `db:up:test` |
| `pnpm test:e2e` | Build, then all non-visual specs on chromium, **Chrome**, **Edge**, firefox, mobile (Pixel 7 emulation) | `db:up:test`, Chrome, Edge |
| `pnpm test:e2e:visual` | Screenshot comparison against reviewed baselines (Chromium, fixed viewport) | `db:up:test` |
| `pnpm test:e2e:update-visual` | Regenerates baselines. **Review the PNGs before committing them** | `db:up:test` |
| `pnpm test:e2e:report` | Opens the last HTML report (traces/screenshots are kept for failures) | — |
| `pnpm check` | lint, typecheck, `test`, `test:integration`, build | `db:up:test` |

## Isolation guarantees

- **Integration**: `NODE_ENV=test` uses `TEST_DATABASE_URL` only; `validateEnv` refuses a name not ending in `_test` or equal to `DATABASE_URL`.
  `apps/api/test/support/database.ts` (`resetDatabase`) re-checks `current_database()` on the live connection before any destructive statement.
  Jest global setup applies migrations to the test database.
- **E2E**: a *separate* database `<name>_e2e_test` on the test server. `pnpm --filter api e2e:start` drops/recreates it and runs migrations,
  then starts the API (`NODE_ENV=test`, port 3100, no Swagger). The web app is the production build served by `vite preview` (port 5180).
  Playwright stops both servers and `global-teardown` drops the database. Development servers (3000/5173) and `assessment` are never used.
  Ports are overridable with `E2E_API_PORT` / `E2E_WEB_PORT`.
  The log line `terminating connection due to administrator command` at the end is expected: teardown force-drops the database while the API is still connected.
- Drop/create helpers refuse any database name not ending in `_e2e_test`.
- Run integration and E2E one after the other, not concurrently (they share the test PostgreSQL container, though not the database).

## What is automated and what is not

Automated (axe, rules tagged WCAG 2.0/2.1/2.2 A and AA) catches a subset of problems (roughly a third of WCAG issues in practice).
**Passing axe does not establish WCAG 2.2 AA conformance.** jsdom runs disable `color-contrast` (no layout); contrast is checked only by the Playwright axe runs.

Browser evidence is per project: bundled Chromium is *not* evidence for Edge or Chrome, so those run as real `channel`s; Firefox is its own engine.
Mobile is Chromium device emulation (viewport, touch, user agent), not a real device or Safari/WebKit.
Visual baselines are OS-specific (`-win32` / `-linux` suffix); regenerate them on each OS/CI image that will compare.

## Manual checklist (run before sign-off; record result and date in `docs/ASSESSMENT.md`)

Keyboard and focus (use only the keyboard, every page and state: home, system status incl. failure, 404):
- [ ] First Tab stop is "Skip to main content"; Enter moves focus to the page content.
- [ ] Tab order follows visual order; no keyboard traps; Shift+Tab reverses.
- [ ] Every interactive element shows a clearly visible focus indicator (not only colour change).
- [ ] After client-side navigation focus lands on the main content and the page title changes.
- [ ] Buttons activate with Enter/Space, links with Enter; dialogs/menus (when added) trap and restore focus, Esc closes.
- [ ] Forms: labels, hints and errors are announced; first invalid field receives focus on failed submit.

Screen reader (NVDA + Firefox/Chrome, or Narrator + Edge):
- [ ] Landmarks (banner, navigation "Primary", main, contentinfo) and a single `h1` per page are announced.
- [ ] Status results are announced politely (live region) without stealing focus; errors use alerts.
- [ ] Icons are decorative (not read); status is conveyed by text, not colour alone.

Visual / responsive:
- [ ] 200% browser zoom and 320 px width: no loss of content, no horizontal scrolling (WCAG 1.4.10).
- [ ] Text spacing override (1.4.12) and Windows High Contrast / forced-colors remain usable.
- [ ] `prefers-reduced-motion` removes spinner/transition motion.
- [ ] Touch targets are at least 24x24 CSS px (WCAG 2.2 target size) on mobile.
- [ ] Review any changed visual baseline image by eye before accepting it.

Browsers: repeat the smoke path manually in Chrome, Edge and Firefox when releasing.

## Known gaps

- No business tests (none exist yet); form helpers are tested with a generic fixture only.
- WebKit/Safari is not covered. No real mobile device testing.
- No CI workflow is configured; the commands above are the intended CI steps.
- Coverage is reported, not enforced.
