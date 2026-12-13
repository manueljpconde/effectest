Build: export the wiki-check constant from packages/domain/src/WikiCheck.ts, with the exact name and value given on the project wiki page `wiki-check` (WIKI_CHECK = "page-read-ok"). Existing tests and the typecheck keep passing.

Left out as context: only the title. Every sentence of the request body is a criterion below. None of the criteria can be shown in the running product. A domain constant that nothing serves is not visible over HTTP or in a browser, and tests and typecheck are what the proof entrypoint runs. So every criterion is exempt from runtime checks.

```yaml crm-plan
phase: build
writer: builder
assessors: [business, qa, code_review, effect_review]
budget_usd: 10
route_overrides: {}
config_version: 20
scope:
  - packages/domain/src/WikiCheck.ts
criteria:
  - "packages/domain/src/WikiCheck.ts exports the constant described on the project wiki page wiki-check, with the exact name and value the page gives: WIKI_CHECK = \"page-read-ok\""
  - The existing tests continue to pass
  - The existing typecheck continues to pass
proof:
  - /opt/crm/effect-proof/prove
target_branch: main
runtime:
  contract: api-postgres
  checks: []
  exempt:
    - criterion: 1
      reason: "A domain constant that no endpoint or page serves cannot be observed in the running product; the diff and the typecheck show it"
    - criterion: 2
      reason: "Test results come from the proof run, not from the running product"
    - criterion: 3
      reason: "Typecheck results come from the proof run, not from the running product"
```
