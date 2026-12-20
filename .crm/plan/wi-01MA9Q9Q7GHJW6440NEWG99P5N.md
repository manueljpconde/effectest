Design for the visit counter over HTTP. The architect writes a design document under docs/ that the build item implements, based on the approved discovery specification (docs/discovery/visit-counter-http.md, merged to main in PR #12). Every requirement of the request has a design decision; routes, status codes and JSON bodies are copied unchanged. No product code changes in this item. In the criteria, n stands for the integer total (the request writes it as n in angle brackets).

```yaml crm-plan
phase: design
writer: architect
assessors: [business, code_review, effect_review]
budget_usd: 5
pool: preparation
route_overrides: {}
config_version: 23
scope:
  - "docs/**"
criteria:
  - "A design document under docs/ says how each requirement below is implemented, naming the package and module of each change within the package boundaries (domain, api, server, client-core, web), with routes, status codes and JSON bodies copied unchanged from the request."
  - "The design implements: POST /visits counts one visit and answers 200 with JSON {\"total\": n}, the total stored after it."
  - "The design implements: GET /visits answers 200 with JSON {\"total\": n}, the current total, and counts nothing."
  - "The design implements: before the first visit, GET /visits answers {\"total\": 0}."
  - "The design implements: concurrent POSTs are all counted; 10 parallel POSTs on an empty database leave GET /visits at {\"total\": 10}."
  - "The design implements: the total survives a restart of the API; after a restart, GET /visits returns the total from before it."
  - "The design implements: if Postgres is unreachable, both POST /visits and GET /visits answer 503 and count nothing."
  - "The design names the route the build's runtime check exercises over HTTP against the running product: on an empty database, two POST /visits answer {\"total\": 1} and {\"total\": 2}, and GET /visits then answers {\"total\": 2}."
  - "The design uses the visit counter already persisted in Postgres; no second store of the total is introduced."
  - "The design says how the build item proves each requirement in tests (including the concurrency, restart and unreachable-Postgres cases), with each test creating its own database as the team's database practice requires."
  - "Only files under docs/ change; no product code, test or configuration changes in this item."
proof:
  - /opt/crm/effect-proof/prove
target_branch: main
runtime:
  contract: api-postgres
  checks: []
  exempt:
    - criterion: 1
      reason: "Docs-only: design document, nothing runs in the product"
    - criterion: 2
      reason: "Docs-only: design document; the behaviour is checked in the build item"
    - criterion: 3
      reason: "Docs-only: design document; the behaviour is checked in the build item"
    - criterion: 4
      reason: "Docs-only: design document; the behaviour is checked in the build item"
    - criterion: 5
      reason: "Docs-only: design document; the behaviour is checked in the build item"
    - criterion: 6
      reason: "Docs-only: design document; the behaviour is checked in the build item"
    - criterion: 7
      reason: "Docs-only: design document; the behaviour is checked in the build item"
    - criterion: 8
      reason: "Docs-only: design document; the runtime check is written in the build item"
    - criterion: 9
      reason: "Docs-only: design document wording"
    - criterion: 10
      reason: "Docs-only: design document wording on the test strategy"
    - criterion: 11
      reason: "Docs-only: a limit on which files change, read from the diff"
```
