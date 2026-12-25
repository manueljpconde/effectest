Build item: add camelcase@8.0.0 and a label-to-identifier function

One item, as the owner asked: the build phase delivers the dependency, the function, its tests and the candidate
environment. The function is a library function with no route or page, so the plan carries a functional waiver and
every criterion is exempt from runtime checks; the proof (typecheck and tests on the activated image) covers it.

```yaml crm-plan
phase: build
writer: builder
assessors: [business, qa, code_review, effect_review]
budget_usd: 30
route_overrides: {}
config_version: 26
final: true
scope:
  - package.json
  - package-lock.json
  - packages/**
criteria:
  - "The repository root package.json adds camelcase as a dependency at exact version 8.0.0, and the updated package.json is committed."
  - "The repository root package-lock.json is the current lock plus camelcase@8.0.0 and nothing else, it is committed, and the writer produced it (crm-run --lock), never by hand."
  - "One small exported function is added to the application's source that uses camelcase to turn a label into an identifier."
  - "The function has tests asserting that \"foo-bar\" gives \"fooBar\"."
  - "The function has tests asserting that \"Foo Bar\" gives \"fooBar\"."
  - "The function has tests asserting that an empty string gives \"\"."
  - "The writer runs the tests itself before submitting the result."
  - "The writer asks for a candidate environment for these two files (package.json and package-lock.json) with request_environment."
  - "Once the owner has approved the candidate environment and it is activated, the item's proof passes on that image."
proof:
  - /opt/crm/effect-proof/prove
target_branch: main
runtime:
  contract: api-postgres
  checks: []
  exempt:
    - criterion: 1
      reason: "Dependency manifest content; no running product shows it. Reviewed in the diff."
    - criterion: 2
      reason: "Lock file content; no running product shows it. Reviewed in the diff and by the candidate build."
    - criterion: 3
      reason: "Library function with no route or page; the request adds no endpoint. Shown by the tests in the proof."
    - criterion: 4
      reason: "Unit test case; shown by the proof's test run, not by a running product."
    - criterion: 5
      reason: "Unit test case; shown by the proof's test run, not by a running product."
    - criterion: 6
      reason: "Unit test case; shown by the proof's test run, not by a running product."
    - criterion: 7
      reason: "Process step of the writer; no running product shows it."
    - criterion: 8
      reason: "Process step (candidate environment request); shown in the authority record, not in a running product."
    - criterion: 9
      reason: "Shown by the proof result on the activated image, not by a running product."
  functional_waiver: "Nothing observable: the request adds a library function and a dependency, with no route or page; the proof's tests exercise it."
```
