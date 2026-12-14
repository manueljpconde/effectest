Design for invoice VAT calculation: a design document under docs/ for the domain functions, the API exposure and the test.

```yaml crm-plan
phase: design
writer: architect
assessors: [business, code_review, effect_review]
budget_usd: 5
pool: preparation
route_overrides: {}
config_version: 20
scope:
  - "docs/**"
criteria:
  - "A design document under docs/ specifies a domain function that, given invoice lines (quantity, unit price, VAT rate), returns each line's VAT amount in integer cents."
  - "The design specifies a domain function that returns the invoice's VAT total as the sum of the line VATs, never the VAT of the invoice total."
  - "The design specifies that line VAT is computed on integer cents and rounded half-up to a whole cent, and how the VAT rate is represented so that no money amount is ever floating point."
  - "The design specifies how the existing API exposes each line's VAT and the invoice's VAT total, taking them from the domain function; the API never computes VAT as total minus net."
  - "The design places all money arithmetic and rounding in the domain package, and respects the package boundaries (domain, api, server, client-core, web)."
  - "The design specifies a test where rounding each line and rounding the total give different results: three lines of quantity 1 at 0.10 with 23% VAT."
  - "Only files under docs/ change."
proof:
  - "/opt/crm/effect-proof/prove"
target_branch: main
runtime:
  contract: api-postgres
  checks: []
  exempt:
    - criterion: 1
      reason: "Docs-only: design document"
    - criterion: 2
      reason: "Docs-only: design document"
    - criterion: 3
      reason: "Docs-only: design document"
    - criterion: 4
      reason: "Docs-only: design document"
    - criterion: 5
      reason: "Docs-only: design document"
    - criterion: 6
      reason: "Docs-only: design document"
    - criterion: 7
      reason: "Docs-only: a limit on changed files, shown by the diff"
```
