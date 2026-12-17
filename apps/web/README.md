# Web (React + Vite) — frontend foundation

Domain-independent only: no business entities, authentication or global client state beyond TanStack Query.

## Commands (PowerShell, repo root)

```powershell
pnpm db:up && pnpm db:migrate   # database + schema (first time)
pnpm dev            # API (http://localhost:3000) and web (http://localhost:5173) in parallel; /api is proxied to the API
pnpm dev:web        # web only
pnpm lint; pnpm typecheck; pnpm build   # run for api and web
```

The Vite proxy target and ports come from the root `.env` (`API_PORT`, `WEB_PORT`), the same file the API reads.
Only `VITE_*` variables reach browser code. `VITE_API_URL` defaults to the relative `/api`.

## Layout

```
src/
  main.tsx, index.css     entry, design tokens (unchanged shadcn tokens)
  app/                    providers, router, root layout, error boundaries, query client
  components/ui/          generated shadcn/Radix primitives (do not hand-edit)
  shared/api/             typed fetch client, ApiError, read-retry policy
  shared/components/      PageHeader, LoadingState, EmptyState, ErrorState, QueryState
  shared/forms/           useZodForm, TextField, applyApiErrors
  features/<name>/        one folder per feature (home, not-found, system-status)
```

## Conventions

- **API access**: `apiGet(path, zodSchema, { signal })` / `apiRequest(method, path, …)`. Relative `/api`, 10 s timeout,
  response validated by Zod, 204 → `undefined`, every failure is an `ApiError` (`kind`, `status`, `requestId`, field `issues`).
  Caller cancellation rethrows the original `AbortError` (TanStack Query passes its `signal`).
- **Retries**: queries retry at most twice, only for network/timeout/408/429/502/503/504, with 1 s → 4 s backoff.
  Mutations never retry (`retry: false`). Health probes opt out of retries so a 503 is shown as-is.
- **Query keys**: per-feature factory (`systemStatusKeys`). Mutations must invalidate affected keys explicitly in `onSuccess`/`onSettled`.
- **States**: use `QueryState` (loading → error → empty → success) for query-backed views.
- **Forms**: Zod schema → `useZodForm` → `<FormProvider>` + `<form noValidate>` + `TextField`; map backend 400 with `applyApiErrors`.
- **Accessibility**: skip link, landmarks, one `<h1>` per page, focus moves to `<main>` and `document.title` updates on navigation,
  status conveyed by text + icon (not colour alone), `role="status"` live region on the status page.

## Verification and limitations

Tests: Vitest + Testing Library + MSW + axe-core (`pnpm test:web`), Playwright end-to-end, accessibility and visual
specs from the repo root; see `docs/TESTING.md`. WCAG 2.2 AA is a target, not a claim: automated axe checks and a
manual keyboard checklist exist, but no screen-reader review has been done.
The production bundle is a single ~745 kB chunk (no route-level code splitting yet).
