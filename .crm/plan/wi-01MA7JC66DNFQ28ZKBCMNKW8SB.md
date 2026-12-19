Discovery for the Postgres-persisted visit counter. The business writer documents the requirements in docs/; the design, build and integration items follow as separate plans.

```yaml crm-plan
phase: discovery
writer: business
assessors: [qa, architect, effect_review]
budget_usd: 8
pool: preparation
route_overrides: {}
config_version: 22
scope:
  - "docs/**"
criteria:
  - "A requirements document under docs/ describes the visit counter feature: a visit counter persisted in Postgres."
  - "The document requires a Postgres table named visits that persists the counter."
  - "The document requires a function that increments the visit counter and returns the total."
  - "The document requires that the proof include an integration test that creates the visits table, calls the function twice and confirms that the total is 2."
  - "The document states acceptance criteria for each requirement above that the design, build and integration items can be judged against."
  - "The document names open questions instead of inventing requirements the request does not state (for example whether the function is exposed over HTTP)."
  - "Only files under docs/ change; no product code, test or configuration file changes."
proof:
  - /opt/crm/effect-proof/prove
target_branch: main
runtime:
  contract: api-postgres
  checks: []
  exempt:
    - criterion: 1
      reason: "Docs-only: requirements document content"
    - criterion: 2
      reason: "Docs-only: requirements document content"
    - criterion: 3
      reason: "Docs-only: requirements document content"
    - criterion: 4
      reason: "Docs-only: requirements document content"
    - criterion: 5
      reason: "Docs-only: requirements document content"
    - criterion: 6
      reason: "Docs-only: requirements document content"
    - criterion: 7
      reason: "Docs-only: limit on which files change"
```
