# ADR 0001: Feature-based modular monolith

Status: accepted (foundation). Date: 2026-12-17.

**Context.** Time-boxed assessment, one database, small team; rubric rewards explicit boundaries, DI, thin controllers and avoiding unjustified abstractions.

**Decision.** One NestJS application organised by feature modules (`src/<feature>`), shared cross-cutting code in `common/`, one React SPA organised by feature folders. Shared bootstrap (`configureApp`) is reused by production and tests.

**Alternatives.** Microservices (operational cost with no benefit here); layered-by-type folders (controllers/, services/) which spreads one feature over many folders; hexagonal ports for everything (speculative abstraction).

**Consequences.** Simple deployment and transactions across features; boundaries are enforced by convention and review, not by the network, so cross-feature imports must be watched. Extraction into a service later is possible along module lines but is not planned.
