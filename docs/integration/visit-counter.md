# Integration: visit counter persisted in Postgres

Work item: wi-01MA7QPHFC06FT3DFQGK0967CN (integration phase).

This document records the outcome of integrating the three merged parts of the visit counter on `main`: the discovery
(`docs/discovery/visit-counter.md`), the design (`docs/design/visit-counter.md`) and the build
(`packages/api/src`: migration `1_visits`, `Visits.increment`, `reset.ts`, `Visits.test.ts`). It changes no product
code, because the integration revealed nothing to fix.

## How the parts fit

- `packages/api/src/Migrations.ts` holds the migration `1_visits`, which creates the `visits` table with the singleton
  row key `id` and the non-negative `total`. `packages/api/src/migrate.ts` runs it through `Migrator`, which records
  each applied id in `effect_sql_migrations`, so a second run applies nothing.
- `packages/api/src/Visits.ts` exposes `Visits.increment`: one upsert statement that creates the row on the first visit,
  increments it afterwards and returns the stored total.
- `packages/api/src/reset.ts` runs `DELETE FROM visits`: it deletes the data and keeps the table, so the next increment
  counts as the first visit.
- `packages/api/src/main.ts` starts the server on a database that already holds `visits`. The counter adds no HTTP
  route, client or screen; `GET /health` is still the only route.
- `packages/domain` is unchanged.

## What the integration showed

| Check | Outcome |
|---|---|
| The proof entrypoint (typecheck, lint, format, tests) on the merged head | Passed: 3 test files, 91 tests, none failing |
| `Visits.test.ts`: creates the table through `migrate`, calls `increment` twice, total 1 then 2 | Passed inside that proof run |
| Product stack: postgres starts, `migrate.ts` applies `1_visits`, `main.ts` starts, `GET /health` answers 200 | Passed in the runtime check `stack-starts` at the plan base, which is the merged head |
| Fixes needed | None |

## Not exercised separately

`reset.ts` is not covered by a test or a runtime check. It is a single `DELETE FROM visits` statement on the table that
`1_visits` creates, so it keeps the schema by construction; the runtime harness runs it between checks.
