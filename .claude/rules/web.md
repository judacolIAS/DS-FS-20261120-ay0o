---
paths:
  - 'apps/web/**'
---

# Web rules

- Feature folders in `src/features/<name>`; server state with TanStack Query (stable key factories, explicit invalidation), local state for UI only. API calls go through `shared/api` with Zod schemas.
- Handle loading, empty, error and success (`QueryState`). Semantic HTML, labelled inputs, accessible error text, visible focus, keyboard operation; status never by colour alone.
- Do not hand-edit `src/components/ui` (generated shadcn) or `index.css` tokens. Keep strict CSP compatibility (no `eval`, no inline scripts; Zod JIT stays disabled in `shared/zod-setup.ts`).
- Tests: Vitest + Testing Library + MSW (unmocked requests fail the test). Test visible behaviour, not implementation.
