Design for the Postgres-persisted visit counter. The architect writes the design in docs/, based on the approved discovery document; build and integration follow as separate plans.

```yaml crm-plan
phase: design
writer: architect
assessors: [business, code_review, effect_review]
budget_usd: 10
route_overrides: {}
config_version: 22
scope:
  - "docs/**"
criteria:
  - "A design document under docs/ describes how the visit counter persisted in Postgres is built, and is consistent with the requirements and acceptance criteria in docs/discovery/visit-counter.md."
  - "The design specifies the Postgres table named visits that persists the counter: its columns, types and keys, and how the table is created."
  - "The design specifies the function that increments the visit counter and returns the total: the package it lives in, its name, its Effect signature, its error channel and how it obtains its Postgres connection."
  - "The design places every part in the team's package order (domain, api, server, client-core, web), uses no banned package (@effect/platform, @effect/rpc, Effect 3 packages folded into effect) and prescribes no Promise or async in domain, server or client-core."
  - "The design specifies the integration test that creates the visits table, calls the function twice and confirms that the total is 2: where it lives, how it gets its own database (inject(\"databaseUrl\") in the test, never a URL written into the repository), and that it runs as part of the proof."
  - "The design answers each open question Q1 to Q10 of the discovery document, or names it as a question for the owner, without inventing requirements the request does not state."
  - "The design states which acceptance criteria the build item is judged against, and treats AC4.2 as a scope guard on the build item rather than a criterion about the discovery item's own change set."
  - "Only files under docs/ change; no product code, test or configuration file changes."
proof:
  - /opt/crm/effect-proof/prove
target_branch: main
runtime:
  contract: api-postgres
  checks: []
  exempt:
    - criterion: 1
      reason: "Docs-only: design document content"
    - criterion: 2
      reason: "Docs-only: design document content"
    - criterion: 3
      reason: "Docs-only: design document content"
    - criterion: 4
      reason: "Docs-only: design document content"
    - criterion: 5
      reason: "Docs-only: design document content"
    - criterion: 6
      reason: "Docs-only: design document content"
    - criterion: 7
      reason: "Docs-only: design document content"
    - criterion: 8
      reason: "Docs-only: limit on which files change"
```
