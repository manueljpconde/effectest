Money module in the domain layer: integer-cent Money type validated with Effect Schema, half-up VAT
calculation, and an instalment split that sums exactly to the total, with typed errors and @effect/vitest
edge-case tests.

```yaml crm-plan
phase: build
writer: builder
assessors: [business, qa, code_review, effect_review]
budget_usd: 10
pool: preparation
route_overrides: {}
config_version: 11
scope:
  - "**"
criteria:
  - "A money module exists in the domain layer defining a Money type whose amount is held in integer cents."
  - "The Money type is validated with Effect Schema."
  - "The Money Schema rejects negative amounts."
  - "The Money Schema rejects non-integer amounts."
  - "addVat(amount, ratePercent) takes an amount and a percentage rate and returns the amount plus VAT, rounded half-up to the nearest cent."
  - "splitInstalments(amount, parts) splits the amount into the requested number of instalments whose values sum exactly to the total amount."
  - "When splitInstalments does not divide evenly, the whole remainder goes to the first instalment."
  - "Failures are reported as typed errors, and the module exposes no Promise-based API."
  - "Tests are written with @effect/vitest."
  - "Tests cover the edge case of a zero amount."
  - "Tests cover the edge case of an amount of one cent."
  - "Tests cover the edge case of more parts than the amount."
proof:
  - "/opt/crm/effect-proof/prove"
target_branch: main
```
