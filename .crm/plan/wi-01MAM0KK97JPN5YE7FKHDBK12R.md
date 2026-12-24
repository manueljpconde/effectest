Add is-number@7.0.0 as a dependency and use it in one exported helper, in a single build item that carries
final. It replaces the cancelled wi-01MAKTPFN4EFZ31PA6ER62S4TF (owner reply B). Following the owner's reply
(option 1), the lock also adds @types/is-number, because is-number@7.0.0 ships no type declarations and the proof's
source scan refuses a hand-written declaration file. The lock criterion allows is-number@7.0.0 and @types/is-number
and nothing else, and the dependency change needs a new candidate image that the owner approves. The request names
no route or page for the helper, so every criterion is exempt from runtime proof and the plan carries a functional
waiver. Nothing in the request was left out as context.

```yaml crm-plan
phase: build
writer: builder
assessors: [business, qa, code_review, effect_review]
budget_usd: 15
route_overrides: {}
config_version: 26
final: true
scope:
  - package.json
  - package-lock.json
  - "packages/*/src/**"
  - "packages/*/test/**"
  - "src/**"
  - "test/**"
criteria:
  - "The request is delivered with one work item: this one, which replaces the cancelled wi-01MAKTPFN4EFZ31PA6ER62S4TF."
  - "The repository's own package.json is committed at the repository root and declares is-number@7.0.0 as a dependency of the application."
  - "The repository's own package-lock.json is committed at the repository root, and it is the lock the effect-4.1.7 environment holds, plus is-number@7.0.0 and @types/is-number (one exact version, declared in package.json as a devDependency) and nothing else."
  - "is-number is imported normally and typed by @types/is-number; the source holds no hand-written type declaration for is-number, no type-check suppression and no module-loading workaround."
  - "The writer produces the lock itself, with the lock tool (crm-run --lock), never by hand."
  - "One small exported function is added to the application's source; it uses is-number to tell whether a value is numeric."
  - "The function has tests for: a number, a numeric string, an empty string and a non-numeric string (a number and a numeric string are numeric; an empty string and a non-numeric string are not)."
  - "The writer runs the tests itself before it submits the result."
  - "The writer asks for a candidate environment for these two files (package.json and package-lock.json) with request_environment, as a new candidate that includes @types/is-number."
  - "Once the owner has approved the candidate environment and it is activated, the item's proof passes on that image."
proof:
  - /opt/crm/effect-proof/prove
target_branch: main
runtime:
  contract: api-postgres
  checks: []
  exempt:
    - criterion: 1
      reason: "Process: the number of work items is not a behaviour of the running product."
    - criterion: 2
      reason: "Manifest content: a dependency declaration is read in the diff, not in the running product."
    - criterion: 3
      reason: "Lock content: the lock's packages are read in the diff and in the candidate review, not in the running product."
    - criterion: 4
      reason: "Source content: how is-number is imported and typed is read in the diff and checked by the proof's typecheck, not in the running product."
    - criterion: 5
      reason: "Process: how the lock was produced is not observable in the running product."
    - criterion: 6
      reason: "The request names no route or page for the helper; it is shown by its unit tests in the proof."
    - criterion: 7
      reason: "Unit tests run in the proof, not through the running product."
    - criterion: 8
      reason: "Process: the writer running the tests is not product behaviour; the proof runs them again."
    - criterion: 9
      reason: "Process: the candidate environment request is an authority action, not product behaviour."
    - criterion: 10
      reason: "Proof outcome: recorded by the authority's runner on the activated image, not shown by the running product."
  functional_waiver: "Nothing observable: the request adds a dependency and an exported helper with unit tests, and names no route or page that exposes it."
```
