Build of the visit counter over HTTP. The builder implements the approved design (docs/design/visit-counter-http.md, merged in PR #13) on the existing Postgres counter, with tests for every requirement. In the criteria, n stands for the integer total (the request writes it as n in angle brackets). The runtime checks run over HTTP against the running product on an empty database, which the contract's reset provides.

```yaml crm-plan
phase: build
writer: builder
assessors: [business, qa, code_review, effect_review]
budget_usd: 20
route_overrides: {}
config_version: 23
scope:
  - "**"
criteria:
  - "POST /visits counts one visit and answers 200 with JSON {\"total\": n}, the total stored after it."
  - "GET /visits answers 200 with JSON {\"total\": n}, the current total, and counts nothing."
  - "Before the first visit, GET /visits answers {\"total\": 0}."
  - "Concurrent POSTs are all counted: 10 parallel POSTs on an empty database leave GET /visits at {\"total\": 10}."
  - "The total survives a restart of the API: after a restart, GET /visits returns the total from before it."
  - "If Postgres is unreachable, both POST /visits and GET /visits answer 503 and count nothing."
  - "The proof includes a runtime check against the running product over HTTP: on an empty database, two POST /visits answer {\"total\": 1} and {\"total\": 2}, and GET /visits then answers {\"total\": 2}."
  - "The API serves the visit counter that is already persisted in Postgres; no second store of the total (table, file, cache or in-memory copy) is introduced."
  - "The implementation follows the approved design docs/design/visit-counter-http.md, within the team's package boundaries and banned-package rules."
  - "Tests prove each requirement, including the concurrency, restart and unreachable-Postgres cases; each test creates its own database through inject(\"databaseUrl\"), and no database URL is written into the repository."
  - "GET /health keeps answering as before, served on the same port as the new routes."
proof:
  - /opt/crm/effect-proof/prove
target_branch: main
runtime:
  contract: api-postgres
  checks:
    - id: visits-http
      criteria: [1, 2, 3, 7]
      intent: "On an empty database GET /visits answers 200 {\"total\": 0}, two POST /visits answer 200 {\"total\": 1} and {\"total\": 2}, and GET /visits then answers 200 {\"total\": 2} twice, counting nothing."
      new: true
      matrix: [{engine: http}]
    - id: visits-concurrent
      criteria: [4]
      intent: "On an empty database 10 parallel POST /visits all answer 200, and GET /visits then answers {\"total\": 10}."
      new: true
      matrix: [{engine: http}]
    - id: health-unchanged
      criteria: [11]
      intent: "GET /health answers 200 on the same port as the visit routes."
      new: false
      existing: "GET /health already answers at the base; the runtime contract uses it as the app's readiness probe."
      matrix: [{engine: http}]
  exempt:
    - criterion: 5
      reason: "A check cannot restart the API process within one run; the restart is proven by the build's tests in the proof."
    - criterion: 6
      reason: "A check cannot take Postgres down under the running app; the unreachable case is proven by the build's tests in the proof."
    - criterion: 8
      reason: "Absence of a second store is a property of the code, judged in review of the diff."
    - criterion: 9
      reason: "Conformance to the design and package rules is judged in review of the diff and by the typecheck."
    - criterion: 10
      reason: "Concerns the test suite, which the proof runs; nothing in the running product shows it."
```
