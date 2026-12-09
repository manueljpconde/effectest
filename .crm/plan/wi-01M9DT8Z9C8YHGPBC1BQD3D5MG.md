Add percentage discount support to the Money domain module in effectest, with rate validation and tests, as the
owner requested.

```yaml crm-plan
phase: build
writer: builder
assessors: [business, qa, code_review, effect_review]
budget_usd: 25
route_overrides: {}
config_version: 12
scope:
  - packages/domain/src/Money.ts
  - packages/domain/**/Money.test.ts
criteria:
  - "Add applyDiscount(amount: Money, discountPercent: number) to packages/domain/src/Money.ts."
  - "The discount is amount * discountPercent / 100, rounded half-up to the nearest cent, and the result is the amount minus that discount."
  - "discountPercent is a percentage from 0 to 100 inclusive with at most two decimals, for example 10, 12.5 or 33.33; any other value fails with a tagged error InvalidDiscountRate that carries the input and a message."
  - "The computation is done on integers, as addVat does, so ties round exactly."
  - "A 0% discount returns the amount unchanged, and a 100% discount returns 0."
  - "The function is an Effect, following the existing functions; nothing is Promise-based."
  - "Money.test.ts has a test for a 0% and a 100% discount."
  - "Money.test.ts has a test for a tie that rounds up."
  - "Money.test.ts has a test for a rate with two decimals."
  - "Money.test.ts has a test for a rate with three decimals, which is refused."
  - "Money.test.ts has a test for a negative rate, which is refused."
  - "Money.test.ts has a test for a rate above 100, which is refused."
proof:
  - /opt/crm/effect-proof/prove
target_branch: main
```
