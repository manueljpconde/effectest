Build the packages/api skeleton exactly as the owner listed it: an Effect 4 HTTP server with one Postgres-backed health endpoint, a migration runner mechanism, a no-op reset, connection settings only from the four environment variables, direct .ts execution on Node 22, and no changes outside the package.

Decomposition. The request says the analysis of this skeleton already exists at docs/discovery/api-skeleton.md on main, so discovery is delivered there and no discovery item is opened. The request asks for no design artifact and the numbered points already fix the package, so no design item is opened. The package has no business functionality and nothing to wire, so no integration item is opened. This single build item carries every requirement of the request.

Left out as context, with the reason. The statement that the analysis already sits in docs/discovery/api-skeleton.md is context for a skipped phase; its substance is kept as a consistency criterion so the writer and assessors read it. The remark that the skeleton lets later requests have an app that starts on main is motivation, delivered by the main.ts criterion. The opening sentence that there is no business functionality is kept as a criterion.

```yaml crm-plan
phase: build
writer: builder
assessors: [business, qa, code_review, effect_review]
budget_usd: 10
pool: preparation
route_overrides: {}
config_version: 17
scope:
  - packages/api/**
criteria:
  - "packages/api is created as the skeleton of the API package, with no business functionality."
  - "The skeleton is consistent with the analysis already recorded in docs/discovery/api-skeleton.md on main."
  - "packages/api/src/main.ts runs an HTTP server in Effect 4 with @effect/platform-node on port PORT (8080); it has a single endpoint, GET /health, which responds 200 when a SELECT 1 through @effect/sql-pg works and 503 when it does not."
  - "packages/api/src/migrate.ts applies the migrations in order and is idempotent; this phase has no tables, so it leaves only the mechanism, for example a control table of migrations."
  - "packages/api/src/reset.ts deletes the data of the application tables and keeps the schema; for now it does nothing but ends successfully."
  - "The Postgres connection uses only the environment variables PGHOST, PGUSER, PGPASSWORD and PGDATABASE."
  - "Node 22 runs the .ts files directly with no build step, and the package's package.json declares effect, @effect/platform-node and @effect/sql-pg at version 4.1.7, which the environment already provides."
  - "packages/domain is not touched."
proof:
  - /opt/crm/effect-proof/prove
target_branch: main
```
