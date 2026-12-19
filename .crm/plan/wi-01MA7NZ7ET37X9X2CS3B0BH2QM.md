Build of the Postgres-persisted visit counter, implementing the approved design docs/design/visit-counter.md. The integration item follows as a separate plan.

```yaml crm-plan
phase: build
writer: builder
assessors: [business, qa, code_review, effect_review]
budget_usd: 20
route_overrides: {}
config_version: 22
scope:
  - "packages/api/src/**"
criteria:
  - "A Postgres table named visits persists the visit counter, with the columns, types and keys the approved design docs/design/visit-counter.md specifies (id integer PRIMARY KEY CHECK (id = 1), total bigint NOT NULL DEFAULT 0 CHECK (total >= 0)), created by the migration 1_visits in packages/api/src/Migrations.ts."
  - "A function increments the visit counter and returns the total: Visits.increment in packages/api/src/Visits.ts, an Effect whose success value is a number and whose error type is VisitsIncrementError, obtaining its connection by yielding SqlClient, and running the single atomic statement the design specifies (INSERT INTO visits (id, total) VALUES (1, 1) ON CONFLICT (id) DO UPDATE SET total = visits.total + 1 RETURNING total), so the total it returns is the value stored in Postgres."
  - "On an empty visits table (no row yet, no visit yet) the first call of the function returns 1, and each further call returns the previous total plus 1."
  - "VisitsIncrementError is returned in the Effect error channel only when the statement fails; no code path returns a total that the statement did not return, and no in-process value is a source of the total."
  - "packages/api/src/reset.ts deletes the data of the visits table and keeps the schema, so after a reset the next call of the function returns 1."
  - "The proof includes an integration test, packages/api/src/Visits.test.ts, that creates the visits table, calls the function twice and confirms that the total is 2, asserting the integer literal 2."
  - "The integration test gets its own database through inject(\"databaseUrl\"); no database URL is written into the repository, and the test depends on no other test's data, role or database."
  - "The build meets the acceptance criteria that section 7 of docs/design/visit-counter.md names for the build item, including AC4.2 as a limit on which files the build may change."
  - "The code follows the team's package order and Effect rules: nothing in packages/domain changes, no import from @effect/platform, @effect/rpc or an Effect 3 package folded into effect, no Promise or async function, and no runPromise or runSync outside the entry points."
  - "Only files under packages/api/src change."
proof:
  - /opt/crm/effect-proof/prove
target_branch: main
runtime:
  contract: api-postgres
  checks: []
  exempt:
    - criterion: 1
      reason: "The table is not exposed by any HTTP route or page; the request adds no endpoint. Shown by the integration test in the proof."
    - criterion: 2
      reason: "The function is not exposed by any HTTP route or page; the request adds no endpoint. Shown by the integration test in the proof and by review."
    - criterion: 3
      reason: "The function is not exposed by any HTTP route or page; the request adds no endpoint. Shown by the integration test in the proof."
    - criterion: 4
      reason: "Error-channel behaviour of an internal function with no HTTP route; judged by review."
    - criterion: 5
      reason: "The reset script and the counter have no HTTP route or page; judged by review and the proof."
    - criterion: 6
      reason: "Test content in the proof, not product behaviour in a running product."
    - criterion: 7
      reason: "Test setup in the proof, not product behaviour in a running product."
    - criterion: 8
      reason: "Design acceptance criteria for an internal function with no HTTP route; judged by the proof and review."
    - criterion: 9
      reason: "Code structure rule, judged by review and the typecheck."
    - criterion: 10
      reason: "Limit on which files change, checked on the diff."
```
