# API skeleton with Postgres, discovery item

This is the discovery work item of the four the team's process defines for this request (discovery, design, build,
integration). The discovery phase team writes and assesses it. The request is a technical specification, so this item
produces the document that states what the request asks of `packages/api`; the code itself belongs to the build item.

The request, section by section, and the criterion that carries it:

- The title and opening paragraph: a new `packages/api` skeleton, an application that starts through `main.ts`, no
  business functionality (criterion 1).
- Item 1: `main.ts`, Effect 4 with `@effect/platform-node`, port `PORT` (8080), the single endpoint `GET /health`
  (criterion 2), 200 on a working `SELECT 1` through `@effect/sql-pg` and 503 otherwise (criterion 3).
- Item 2: `migrate.ts` applies migrations in order, is idempotent, and holds only the mechanism with no tables yet
  (criterion 4).
- Item 3: `reset.ts` deletes application table data, keeps the schema, does nothing now, ends successfully
  (criterion 5).
- Item 4: Postgres only through `PGHOST`, `PGUSER`, `PGPASSWORD` and `PGDATABASE` (criterion 6).
- Item 5: Node 22 runs `.ts` directly with no build step, and `package.json` declares `effect`,
  `@effect/platform-node` and `@effect/sql-pg` at 4.1.7, provided by the environment (criterion 7).
- Item 6: `packages/domain` is out of scope (criterion 8).

Left out as context: the sentence about the following requests only states why the skeleton exists; its one testable
claim, that the application starts through `main.ts`, is carried by criterion 1. The request's title names the item.
No requirement of the request was dropped.

The scope is `docs/` only, as the phase defines: the request's code is not this item's deliverable, and no file outside
the documentation may change. The budget is drawn from the preparation pool.

```yaml crm-plan
phase: discovery
writer: business
assessors: [qa, architect, effect_review]
budget_usd: 1.5
pool: preparation
route_overrides: {}
config_version: 16
scope:
  - "docs/**"
criteria:
  - "The discovery document states that this request creates the skeleton of the new package packages/api, that the package serves the following requests with an application that starts through main.ts, and that it adds no business functionality."
  - "The discovery document states that packages/api/src/main.ts is an HTTP server in Effect 4 using @effect/platform-node that listens on the PORT environment variable with default 8080 and exposes the single endpoint GET /health."
  - "The discovery document states that GET /health responds 200 when a SELECT 1 executed through @effect/sql-pg succeeds and 503 when it does not."
  - "The discovery document states that packages/api/src/migrate.ts applies the migrations in order and is idempotent, and that at this phase it only provides the mechanism, for example a migrations control table, because there are no tables yet."
  - "The discovery document states that packages/api/src/reset.ts deletes the data of the application tables while keeping the schema, does nothing at this phase, and terminates successfully."
  - "The discovery document states that the connection to Postgres is configured only by the PGHOST, PGUSER, PGPASSWORD and PGDATABASE environment variables."
  - "The discovery document states that Node 22 runs the .ts files directly with no build step, and that the package.json of packages/api declares the dependencies effect, @effect/platform-node and @effect/sql-pg at version 4.1.7, which the environment already provides."
  - "The discovery document records that packages/domain is outside the scope of this request and must not be modified."
  - "The discovery document records the repository context the later phases depend on, including the packages layout it found and the location where packages/api will live, and records each assumption or open question that the request and the repository do not settle."
proof:
  - "/opt/crm/effect-proof/prove"
target_branch: main
```
