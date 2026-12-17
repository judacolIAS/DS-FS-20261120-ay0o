# ADR 0002: PostgreSQL, TypeORM repositories, migration-only schema

Status: accepted (foundation). Date: 2026-12-17.

**Context.** Persistence correctness (constraints, atomicity, concurrency) is a rubric item; tests must never touch development data.

**Decision.**

- PostgreSQL 17 via TypeORM 0.3 repositories. Schema changes only through migrations (`synchronize`, `dropSchema`, `migrationsRun` fixed off). In containers a one-shot `migrate` job runs before the API starts; the API never migrates itself.
- Normalised model with explicit foreign keys, unique and check constraints where an invariant exists. Concurrency protection is chosen per invariant (unique constraint, conditional update, row lock or version column) and proven with a race test on the real database.
- Isolation: tests use `TEST_DATABASE_URL` only (name must end in `_test`, validated at startup and again in test support); E2E uses its own `assessment_e2e_test` database; the dev and test databases are separate containers/ports (5432/5433).

**Alternatives.** `synchronize: true` (silent destructive drift); SQLite/in-memory for tests (does not exercise PostgreSQL constraints and locking); a shared dev/test database (data loss risk).

**Consequences.** Every schema change needs a reviewed migration and revert; integration tests are slower than mocks but exercise the real engine. TypeORM 0.3 is the `legacy` dist-tag; the move to 1.x is tracked in `docs/DEPENDENCY-AUDIT.md`.
