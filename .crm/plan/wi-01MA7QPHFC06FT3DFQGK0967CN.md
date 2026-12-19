Integration of the Postgres-persisted visit counter on main, after the merged discovery, design and build items. This is the request's last item.

```yaml crm-plan
phase: integration
writer: integrator
assessors: [business, qa, code_review, effect_review]
budget_usd: 15
route_overrides: {}
config_version: 22
final: true
scope:
  - "packages/api/src/**"
  - "docs/**"
criteria:
  - "On the integrated head, a Postgres table named visits persists the visit counter, created by the migration 1_visits when packages/api/src/migrate.ts runs against an empty database."
  - "On the integrated head, a function increments the visit counter and returns the total (Visits.increment in packages/api/src/Visits.ts), and the total it returns is the value stored in Postgres."
  - "The proof includes an integration test that creates the visits table, calls the function twice and confirms that the total is 2, and that test runs and passes in /opt/crm/effect-proof/prove on the integrated head."
  - "The running product stack starts with the visits migration applied: postgres starts, packages/api/src/migrate.ts succeeds, and packages/api/src/main.ts starts and answers GET /health with status 200."
  - "packages/api/src/reset.ts runs without error against the migrated database, deletes the visits data and keeps the schema."
  - "Existing behaviour is unchanged: every test that passed before keeps passing, no HTTP endpoint, client or screen is added for the counter, and nothing in packages/domain changes."
  - "The code follows the team's package order and Effect rules: no import from @effect/platform, @effect/rpc or an Effect 3 package folded into effect, no Promise or async function, and no runPromise or runSync outside the entry points."
  - "Only files under packages/api/src or docs change, and only to fix what integration reveals or to record the integration outcome."
proof:
  - /opt/crm/effect-proof/prove
target_branch: main
runtime:
  contract: api-postgres
  checks:
    - id: stack-starts
      criteria: [4]
      intent: "The product stack, migrated with 1_visits, starts and answers GET /health with 200."
      new: false
      existing: "The build merged to main already adds 1_visits to the migrations that migrate.ts runs before main.ts starts, and /health is the contract's readiness endpoint."
      matrix: [{engine: http}]
  exempt:
    - criterion: 1
      reason: "The table is not exposed by any HTTP route or page; shown by the integration test in the proof and by the stack check's migrate stage."
    - criterion: 2
      reason: "The function has no HTTP route or page (the request adds none); shown by the integration test in the proof."
    - criterion: 3
      reason: "Test content and execution in the proof, not behaviour of a running product."
    - criterion: 5
      reason: "reset.ts is run by the runtime harness between checks, not by a check, and its effect is not exposed over HTTP; judged by review."
    - criterion: 6
      reason: "Regression and file limits are shown by the proof's test run and the diff."
    - criterion: 7
      reason: "Code structure rule, judged by review and the typecheck."
    - criterion: 8
      reason: "Limit on which files change, checked on the diff."
```
