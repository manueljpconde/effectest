Discovery for invoice VAT calculation: a requirements document under docs/ that states the inputs, outputs, money and rounding rules, and the acceptance example from the owner's request.

```yaml crm-plan
phase: discovery
writer: business
assessors: [qa, architect, effect_review]
budget_usd: 5
pool: preparation
route_overrides: {}
config_version: 20
scope:
  - "docs/**"
criteria:
  - "A requirements document under docs/ describes invoice VAT calculation, with the inputs of each invoice line (quantity, unit price, VAT rate) and the outputs (each line's VAT and the invoice's VAT total)."
  - "The document states that money amounts are integer cents in the domain, never floating point."
  - "The document states the rounding rule of the project wiki: VAT is computed per invoice line on integer cents and rounded half-up to a whole cent, and the invoice VAT is the sum of the line VATs, never the VAT of the invoice total."
  - "The document states that the VAT is computed in the domain by a domain function that returns the VAT amount, and is exposed through the existing API, which never computes it as total minus net."
  - "The document includes the acceptance example where rounding each line and rounding the total give different results: three lines of quantity 1 at 0.10 with 23% VAT."
  - "Only files under docs/ change."
proof:
  - "/opt/crm/effect-proof/prove"
target_branch: main
runtime:
  contract: api-postgres
  checks: []
  exempt:
    - criterion: 1
      reason: "Docs-only: requirements document"
    - criterion: 2
      reason: "Docs-only: requirements document"
    - criterion: 3
      reason: "Docs-only: requirements document"
    - criterion: 4
      reason: "Docs-only: requirements document"
    - criterion: 5
      reason: "Docs-only: requirements document"
    - criterion: 6
      reason: "Docs-only: a limit on changed files, shown by the diff"
```
