Discovery for the visit counter over HTTP. The business writer records the owner's requirements as testable acceptance criteria in a document under docs/, with every value, route and JSON body copied unchanged from the request. No product code changes in this item. In the criteria, n stands for the integer total (the request writes it as n in angle brackets).

```yaml crm-plan
phase: discovery
writer: business
assessors: [qa, architect, effect_review]
budget_usd: 5
pool: preparation
route_overrides: {}
config_version: 23
scope:
  - "docs/**"
criteria:
  - "A discovery document under docs/ lists every requirement below as a testable acceptance criterion, with routes, status codes and JSON bodies copied unchanged from the request."
  - "The document specifies: POST /visits counts one visit and answers 200 with JSON {\"total\": n}, the total stored after it."
  - "The document specifies: GET /visits answers 200 with JSON {\"total\": n}, the current total, and counts nothing."
  - "The document specifies: before the first visit, GET /visits answers {\"total\": 0}."
  - "The document specifies: concurrent POSTs are all counted; 10 parallel POSTs on an empty database leave GET /visits at {\"total\": 10}."
  - "The document specifies: the total survives a restart of the API; after a restart, GET /visits returns the total from before it."
  - "The document specifies: if Postgres is unreachable, both POST /visits and GET /visits answer 503 and count nothing."
  - "The document specifies the runtime check over HTTP against the running product: on an empty database, two POST /visits answer {\"total\": 1} and {\"total\": 2}, and GET /visits then answers {\"total\": 2}."
  - "The document states that the counter is the one already persisted in Postgres; no second store of the total is introduced."
  - "Only files under docs/ change; no product code, test or configuration changes in this item."
proof:
  - /opt/crm/effect-proof/prove
target_branch: main
runtime:
  contract: api-postgres
  checks: []
  exempt:
    - criterion: 1
      reason: "Docs-only: discovery document, nothing runs in the product"
    - criterion: 2
      reason: "Docs-only: discovery document; the behaviour is checked in the build item"
    - criterion: 3
      reason: "Docs-only: discovery document; the behaviour is checked in the build item"
    - criterion: 4
      reason: "Docs-only: discovery document; the behaviour is checked in the build item"
    - criterion: 5
      reason: "Docs-only: discovery document; the behaviour is checked in the build item"
    - criterion: 6
      reason: "Docs-only: discovery document; the behaviour is checked in the build item"
    - criterion: 7
      reason: "Docs-only: discovery document; the behaviour is checked in the build item"
    - criterion: 8
      reason: "Docs-only: discovery document; the runtime check is written in the build item"
    - criterion: 9
      reason: "Docs-only: discovery document wording"
    - criterion: 10
      reason: "Docs-only: a limit on which files change, read from the diff"
```
