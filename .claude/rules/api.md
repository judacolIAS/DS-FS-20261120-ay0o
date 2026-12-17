---
paths:
  - 'apps/api/**'
---

# API rules

- Feature modules under `src/<feature>`; thin controllers, DTOs with whitelist validation, business rules in services, TypeORM repositories. Errors follow the existing RFC 9457 mapper; never leak internals.
- Schema changes only through migrations in `src/database/migrations`; `synchronize`, `dropSchema` and `migrationsRun` stay off.
- Parameterize SQL, allowlist sort fields, bound page size, order deterministically; no unbounded `find()`.
- Tests: Jest unit beside code; integration in `test/integration` using `test/support/database.ts` (guards refuse any database not ending in `_test`). Do not loosen those guards.
