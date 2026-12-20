# Integration: visit counter over HTTP

Work item: wi-01MAACR1FQ130J1QBC6ACC2B6Z (integration phase).

This note records what was verified on the integrated `main` head `75cdf15d7121fd0ce6ceca2b780903d9b7534829`, which
holds the build merged in PR #14, against the requirements of the request and the approved design
`docs/design/visit-counter-http.md`. Integration found nothing broken, so this note is the only change: no product
code, test or runtime check is modified.

## What was run

| Check | Outcome |
|---|---|
| Proof entrypoint `/opt/crm/effect-proof/prove` on the integrated head, run as a diagnostic (`run-01MAAD0KB4PM16G0TBQ1TD4D39`) | Passed, exit code 0 |
| Reading `Visits.ts`, `VisitsRoutes.ts`, `Server.ts`, `Health.ts` and both test files against the plan and the design | Nothing broken found |

The runtime checks of the integration plan (`visits-http`, `visits-concurrent`, `health-unchanged`) are run by the
authority's runner on the pushed head. This note does not claim their outcome.

## How the requirements are covered

| Requirement | Where it is met | Where it is proven |
|---|---|---|
| `POST /visits` counts one visit and answers 200 `{"total": n}`, the stored total | `VisitsRoutes.ts` registers `POST /visits` on `Visits.increment`, the one atomic upsert; the handler returns the total it got | `VisitsRoutes.test.ts` (stubbed `Visits`, and the real Postgres tests); runtime check `visits-http` |
| `GET /visits` answers 200 `{"total": n}` and counts nothing | `VisitsRoutes.ts` registers `GET /visits` on `Visits.total`, a `SELECT` only | `VisitsRoutes.test.ts`; `Visits.test.ts` (two reads agree, the next increment is that total plus one); `visits-http` |
| Before the first visit `GET /visits` answers `{"total": 0}` | `Visits.total` returns 0 when the table holds no row | `VisitsRoutes.test.ts`; `Visits.test.ts` (0, then 1 and 2); `visits-http` |
| 10 parallel POSTs leave the total at 10 | The increment is one atomic `INSERT ... ON CONFLICT DO UPDATE` statement; the routes only call it | `Visits.test.ts` and `VisitsRoutes.test.ts` (10 parallel requests on a real Postgres, then 10); runtime check `visits-concurrent` |
| The total survives a restart | The only source of the total is the `visits` row; the routes hold no copy | `VisitsRoutes.test.ts`: a second server and `Visits` layer on the same database read the total of the first and count on from it |
| Postgres unreachable: both routes answer 503 and count nothing | Each handler bounds the call with a 5-second timeout and recovers any failure to a plain-text 503, never a total; `ServerLive` starts without a connection | `VisitsRoutes.test.ts`: both routes answer 503 on an address where nothing listens and keep answering; a running server moved to the unreachable address and back counts nothing while down and recovers without a restart |
| A runtime check over HTTP: two POSTs answer 1 and 2, then GET answers 2 | The same routes on the API port | Runtime check `visits-http`, re-run on the integrated head |
| No second store of the total | `VisitsRoutes.ts` reads and writes through `Visits` only; the one `visits` table from migration `1_visits` is the store; no table, file, cache or in-memory copy was added | Review of the integrated diff |
| Follows the design, the package boundaries and the banned-package rules | The `total` method lives in `Visits.ts`, the routes in `VisitsRoutes.ts`, the wiring in `Server.ts`; `packages/domain` is unchanged | The typecheck and lint of the proof; review |
| Each test creates its own database; no URL in the repository | The tests read `inject("databaseUrl")` and create their own databases | The proof run, which passed |
| `GET /health` keeps answering, on the same port | `Server.ts` serves `Layer.mergeAll(HealthRoutes, VisitsRoutes)` on one router and port | `Health.test.ts` in the proof; runtime check `health-unchanged` |

## Not verified separately

- The restart and unreachable-Postgres cases are proven by the tests in the proof run. They are not exercised against
  a running product, because a check cannot restart the API process or take Postgres down within one run.
- The outcome of the runtime checks on the head of this item is known only from the authority's receipt.
