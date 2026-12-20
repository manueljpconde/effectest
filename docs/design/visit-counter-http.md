# Design: visit counter over HTTP

Work item: wi-01MA9Q9Q7GHJW6440NEWG99P5N (design phase).

This document specifies how the request "visit counter over HTTP" is built: the HTTP contract of `POST /visits` and
`GET /visits`, the read of the total that does not exist yet, where every part lives in the team's package order, the
503 behaviour when Postgres is unreachable, the concurrency and restart guarantees on the existing Postgres store, and
the route the build item's runtime check exercises. It is the design the build phase implements. It changes no product
code; this document is the only change, under `docs/`.

It adds no requirement of its own: the requirements are the eight the request states (R1 to R8), and the acceptance
criteria AC1.1 to AC8.3 of `docs/discovery/visit-counter-http.md` restate them. Routes, status codes and JSON bodies are
copied unchanged from the request. The design adopts the discovery's assumptions A6 to A10 and answers each open
question Q1 to Q6 in section 10, each as a **Decision** or a confirmation that no requirement is invented.

Each statement is marked as one of:

- **Decision**: a technical choice this design makes, within the freedom the discovery phase left open.
- **Request**: stated by the request.
- **Verified**: observed in the repository at the base commit of this item.
- **Assumption**: a reading adopted so the work can proceed; the owner can overturn it.

## 1. Purpose

The API serves the visit counter that is already persisted in Postgres (`docs/discovery/visit-counter.md`,
`docs/design/visit-counter.md`, `docs/integration/visit-counter.md`). Two routes make it up:

- **Request**: `POST /visits` counts one visit and answers `200` with JSON `{"total": n}`, the total stored after it
  (R1, AC1.1 to AC1.5).
- **Request**: `GET /visits` answers `200` with JSON `{"total": n}`, the current total, and counts nothing (R2, AC2.1
  to AC2.4).

The counter carries no money, VAT, commission or reserve logic, so no business rule of the real estate domain applies
to it and no figure in this feature is a money amount (AC9.4). Nothing in this request reaches a client or a screen.

## 2. The HTTP contract

- **Decision** (answers discovery Q5): the two routes are `POST /visits` and `GET /visits`, added to the existing
  `effect/http` router of `packages/api`. Routes, methods, status codes and JSON bodies are copied unchanged from the
  request:

  ```
  POST /visits
    on success:   200 with JSON body {"total": n}   — n is the total stored after the visit was counted
    on Postgres down: 503, counts nothing
  GET /visits
    on success:   200 with JSON body {"total": n}   — n is the current stored total; counts nothing
    on Postgres down: 503, counts nothing
  ```

  `n` is an integer total, the only member of the JSON object (AC1.2, AC2.2, assumption A10). The success body is
  encoded as JSON with `Content-Type: application/json` and exactly the member `total`, using `effect/http`'s
  `HttpServerResponse` (the same module the existing `GET /health` already imports for its text response).

- **Verified**: the existing `packages/api/src/Server.ts` serves its routes with `HttpRouter.serve` from `effect/http`
  on `PORT` (default 8080), and `packages/api/src/Health.ts` shows the package's route pattern — a `HttpRouter.use`
  block that registers routes with `router.add(method, path, handler)` and builds a response with `HttpServerResponse`.
  The two `/visits` routes follow that same pattern.

## 3. The read of the total

- **Verified**: `packages/api/src/Visits.ts` holds `Visits.increment`, one atomic upsert that creates the singleton row
  on the first visit, increments it afterwards and returns the stored total, failing with `VisitsIncrementError` when
  the statement fails. There is no function that only reads the total (discovery Q5).

- **Decision** (answers discovery Q5): the read belongs to `Visits`, beside `increment`. The build item adds a `total`
  method to the `Visits` service in `packages/api/src/Visits.ts`:

  ```ts
  export class VisitsTotalError extends Schema.TaggedError<VisitsTotalError>()(
    "VisitsTotalError",
    { message: Schema.String },
  ) {}

  export interface VisitsService {
    readonly increment: Effect.Effect<number, VisitsIncrementError>;
    readonly total: Effect.Effect<number, VisitsTotalError>;
  }
  ```

- **Decision**: `total` runs one read statement, `SELECT total FROM visits WHERE id = 1`. On a row it returns that
  row's `total` (decoded from Postgres's `bigint` string to a JavaScript `number`, the same decode `increment` already
  performs). On no row — the empty counter, the "no visit yet" state that the migration `1_visits` leaves — it returns
  `0`, exactly the value R3 requires. On a statement failure it fails with `VisitsTotalError`, never a made-up total.
  The read is a `SELECT` only, so `GET /visits` counts nothing (R2, AC2.3).

## 4. The routes and handlers

- **Decision**: the build item adds a new module `packages/api/src/VisitsRoutes.ts` that registers the two routes with
  the same `HttpRouter.use` + `router.add` pattern `Health.ts` uses:

  ```
  POST /visits  ->  Visits.increment, answered as 200 {"total": n}; a failed increment answers 503
  GET  /visits  ->  Visits.total,    answered as 200 {"total": n}; a failed read answers 503
  ```

  Each handler yields the corresponding `Visits` method and turns its result into the JSON response. A handler performs
  no arithmetic: it reports exactly the total the `Visits` method returned, never a value it computed itself, and it
  never derives a total by subtracting or caching (R8, AC8.1, AC8.2).

- **Decision**: the 503 mapping mirrors the existing `GET /health` in `packages/api/src/Health.ts`. Each handler wraps
  the `Visits` call in `Effect.timeout` with the same 5-second bound `Health.ts` uses, maps the success to the `200`
  JSON body, and recovers any failure — the tagged error (`VisitsIncrementError` or `VisitsTotalError`) or the timeout —
  to a `503` response, so the answer arrives within a bounded time (AC6.6, assumptions A8 and A9). This is a catch-all
  that supplies the meaningful default `503`, the same recovery `Health.ts` already performs for `DatabaseDown`; it is
  not a swallowed error.

- **Decision**: `packages/api/src/Server.ts` serves the visits routes together with the health route, and provides the
  `Visits` layer that the handlers require. `ServerLive` today provides `Database.layer` and `PgLive` but not
  `Visits.layer`; the build item adds `Visits.layer` (which only requires `SqlClient` from its context, already
  provided by `PgLive`) and serves both route modules on one router by merging the two route layers,
  `HttpRouter.serve(Layer.mergeAll(HealthRoutes, VisitsRoutes))` — `Layer.mergeAll` is the `effect` primitive that
  combines two `HttpRouter.use` route layers into a single router, the pattern the `effect/http` server guide shows.
  So `GET /health`, `POST /visits` and `GET /visits` are all served on the same `PORT` (default 8080), and `GET /health`
  is unchanged (AC9.3). The server keeps starting even when Postgres is down, exactly as it does now, so the two
  routes can answer 503 (discovery Q6, AC6.5).

## 5. The 503 behaviour when Postgres is unreachable

- **Request**: if Postgres is unreachable, both `POST /visits` and `GET /visits` answer `503` and count nothing (R6,
  AC6.1 to AC6.6).

- **Decision**: "unreachable" is the discovery's A9 — the connection is refused, drops or does not answer in time, so
  the statement cannot be run. When that happens, `increment` and `total` fail with their tagged errors (never a
  fabricated total, AC6.4), and the handlers of section 4 map that failure to `503`.

- **Decision** (answers discovery Q1): the `503` body carries a plain-text `text/plain` body, not JSON and not a total
  — the same convention as the existing `GET /health` 503 (`HttpServerResponse.text("unavailable", { status: 503 })`).
  The request gives the status only, so no JSON body and no `{"total": ...}` is invented, and no made-up total can leak
  through the 503 (AC6.4). The API never answers `200` with a made-up total (such as `0` or the last value seen) while
  Postgres is unreachable.

- **Decision**: `POST /visits` counts nothing when it answers 503. The increment is one atomic statement (section 6);
  when the statement cannot be run there is no stored total, and `increment` fails rather than returning one, so nothing
  is counted (AC6.3). When Postgres becomes reachable again the next `POST` answers the stored total plus one, and both
  routes answer `200` again without a restart of the API (assumption A7, AC6.5) — the connection is used per request,
  as `Database.ts`'s `PgLive` and `GET /health` already behave.

- **Decision** (answers discovery Q6): the API starts and answers `503` on the two routes when Postgres is down at
  start-up. This needs no change beyond what `Server.ts` already documents and does: the server starts before any
  connection is used, and the connection is opened per request. The build item changes nothing in that behaviour.

## 6. Concurrency and restart durability

- **Verified**: the counter is the one persisted in Postgres — the `visits` table created by migration `1_visits` (one
  singleton row `id = 1`, a non-negative `bigint total`), and `Visits.increment` is its only writer. The empty counter
  is the empty table (no row). No second store of the total exists anywhere in the repository.

- **Decision** (concurrency, R4): `POST /visits` counts every concurrent visit because the increment stays the one
  atomic `INSERT ... ON CONFLICT (id) DO UPDATE SET total = visits.total + 1 RETURNING total` statement already in
  `Visits.increment`. Concurrent calls serialize on the singleton row, so 10 parallel POSTs on an empty database leave
  the stored total at 10 and return the totals 1 to 10, each once (assumption A6, AC4.1 to AC4.4). The build item
  changes nothing in the statement's atomicity; the route only calls `increment`.

- **Decision** (restart durability, R5): the total survives a restart of the API because the only source of the total
  is the `visits` row in Postgres. The routes read from and write to that row only, through `Visits`, and introduce no
  process-memory, file or cache copy of the total, not even as a fallback when Postgres is unreachable (R8, AC5.3,
  AC8.2). A new API process on the same database reads the same row, so `GET /visits` returns the total from before the
  restart (AC5.1, AC5.2). The build item must introduce no in-process source of the total; the reviewers check this.

- **Decision** (one store, R8): no second store of the total is introduced. No new table, no file, no cache and no
  in-memory counter holds the total. `reset.ts` still deletes the data of the `visits` table and keeps the table, so
  after a reset `GET /visits` answers `{"total": 0}` (AC8.3). The `GET /health` endpoint keeps answering as before
  (AC9.3).

## 7. Package placement

- **Decision** (against the team's boundaries, in dependency order `domain`, `api`, `server`, `client-core`, `web`):

  - `domain` (`packages/domain`, verified, exists): unchanged. The counter is a technical counter with no business
    rule, so nothing belongs in `packages/domain` (AC9.4). The build item changes no file there.
  - `api` and `server` (`packages/api`, verified, exists): this repository realises both the API contract and the
    server layer inside `packages/api` (the earlier design `docs/design/visit-counter.md` records this; `Server.ts` and
    `main.ts` use `@effect/platform-node`, and `Database.ts` uses `@effect/sql-pg`). The `total` method and its error
    live in `packages/api/src/Visits.ts`, the two routes and their 503 mapping in `packages/api/src/VisitsRoutes.ts`,
    and the wiring (providing `Visits.layer`, serving `VisitsRoutes`) in `packages/api/src/Server.ts`. `Visits` uses
    only `effect` and `effect/sql`; the `@effect/sql-pg` connection stays in `Database.ts`'s `PgLive`.
  - `client-core` and `web` (not present in the repository): unchanged. Nothing reaches a client or a screen, so
    neither package is involved.

- **Decision**: no part uses a banned package (`@effect/platform`, `@effect/rpc`, or an Effect 3 package folded into
  `effect`), and no Promise or `async` appears in `domain`, `api`/`server` or the tests. The handlers and the `total`
  method are `Effect` values written in the package's existing style (`Effect.gen` or `Effect.fn`, never a bare
  `Effect.gen` wrapper); the tests are `Effect` values run by `@effect/vitest`.

## 8. How the build item proves each requirement

- **Decision**: each proof test creates its own database, as the team's database practice requires. Every test that
  touches Postgres reads its own database's connection URL with `inject("databaseUrl")` — never a URL written into the
  repository — and builds its own `PgClient`/`SqlClient` layer from that URL, exactly as `Visits.test.ts` already does.
  No test depends on another test's or run's data: each starts from its own empty database, runs the project migration
  and `resetData`, and passes on its own and again on a fresh database.

- **Decision** (R1, R2, R3, R6 at the HTTP boundary): a new test file `packages/api/src/VisitsRoutes.test.ts` uses the
  in-memory HTTP technique of the existing `Health.test.ts` — `HttpRouter.serve(VisitsRoutes)` on `NodeHttpServer.layerTest`
  with the `Visits` service provided by a test layer, hit through an `HttpClient` — and asserts:

  1. `POST /visits` answers `200` with body `{"total": 1}` when the provided `increment` succeeds with 1.
  2. `GET /visits` answers `200` with body `{"total": 1}` when the provided `total` succeeds with 1, without calling
     `increment` (counts nothing).
  3. `GET /visits` on the empty counter answers `200` with body `{"total": 0}` when `total` succeeds with 0.
  4. Both routes answer `503` (and no `200` with a made-up total) when the provided `Visits` fails with its tagged
     error.

- **Decision** (R1, R2, R3, R4 against real Postgres): the existing `packages/api/src/Visits.test.ts` is extended, on
  the test's own database, to cover the new read and the concurrency:

  1. On an empty table, `total` returns `0`; after one `increment` it returns `1`; after a second `increment` it
     returns `2` (R3, AC3.1, AC3.2).
  2. Two successive `total` reads return the same value, and `increment` then returns that value plus one (R2 counts
     nothing, AC2.3, AC2.4).
  3. Concurrency: on an empty database, 10 `increment` calls run in parallel — `Effect.all([...], { concurrency:
     "unbounded" })`, all started before any answer is read — and the test asserts the stored total is exactly the
     integer literal `10`, and the 10 returned totals are the integers 1 to 10 each once (R4, AC4.1 to AC4.4). This
     runs on a real Postgres, not a mock, so the atomic statement's guarantee is what is exercised.

- **Decision** (R5 restart, AC5.1 to AC5.3): proven by a real test, not only by review. The test counts a known number
  of visits on the test's own database, starts a new `Visits` instance — a second `Visits.layer` build and a second
  route server over the same test database, standing in for the restarted API process — and reads the total back. In
  `VisitsRoutes.test.ts`, on its own database (`inject("databaseUrl")`, migrated with the project's `migrate`):

  1. the first instance counts `n` visits — for example three `POST /visits`, reading `{"total": 1}`, `{"total": 2}`,
     `{"total": 3}`;
  2. the test then starts the second instance — a fresh `Visits.layer` and a fresh `HttpRouter.serve` of the same
     routes, built from the same test database URL. `GET /visits` on it answers `{"total": 3}`, the total the first
     instance stored (AC5.1: a new process on the same database reads the total from before the restart);
  3. `POST /visits` on the second instance then answers `{"total": 4}` (AC5.2: the restart neither reset nor changed
     the total; the next visit is `n + 1`).

  Both instances run on the one test database, so the total the second reads is the `visits` row only — never process
  memory, a file or a cache — which is also what AC5.3 (R8) requires. The single-store design of section 6 still
  holds; this test exercises it with an executed test rather than leaving it to review.

- **Decision** (R6 against a Postgres that does not answer, AC6.1 to AC6.6): proven by two real tests that run the real
  `Visits` SQL statements and the real route handlers against a real `@effect/sql-pg` connection — never a test fake of
  `Visits`. The boundary test's item 4 above (the provided `Visits` failing) stays as the unit check of the handler's
  error mapping; these two tests exercise the real path.

  Test 1 (down: 503 within the bound, process stays up): the test builds the routes with the real `Visits.layer` over a
  real `PgClient` whose address is unreachable — a free local port the test reserves and then closes, so nothing
  listens and the connection is refused, a Postgres that does not answer (assumption A9). It asserts:

  - `POST /visits` answers `503` and `GET /visits` answers `503` (AC6.1, AC6.2), never a `200` with a made-up total
    (AC6.4);
  - each `503` arrives within the bounded time: the handler's 5-second `Effect.timeout` caps the wait, and the refused
    connection fails well inside the 2-second connect timeout of `PgLive`, so the answer never hangs open-endedly
    (AC6.6);
  - the server stays up: a second request still answers (the process did not exit) (AC6.5).

  Test 2 (counts nothing, recovers without a restart): the test drives one running route server through the outage and
  back on the test's own database. It provides the `SqlClient`/`PgClient` through a layer whose target it can move
  between the test's own database and the unreachable address between requests — the connection is opened per request,
  the behaviour the existing `GET /health` and `PgLive` already rely on (assumption A7) — so the single server sees
  "Postgres down" and then "Postgres back" with no restart. The test's sequence:

  1. reachable: on the test's own database, seed a known total `n` — two `POST /visits`, reading `{"total": 1}` then
     `{"total": 2}`;
  2. down: move the target to the unreachable address; `POST /visits` answers `503`, `GET /visits` answers `503`;
  3. back: move the target to the test's own database again. `GET /visits` answers `200` `{"total": 2}` — the total it
     had before the failed `POST`, so the `503` `POST` counted nothing (AC6.3); the next `POST /visits` answers
     `{"total": 3}` (AC6.3); and the same running server answered every request, so both routes recovered to `200`
     without a restart of the API (AC6.5).

  The switch is test-only wiring (for example an effect `Ref` holding the active target, read when a request opens its
  connection); the product's `Visits`, the routes and `Server.ts` are unchanged.

- **Decision** (R7, R8): R7 is proven by the build item's runtime check (section 9); R8 is proven by review (the routes
  write and read only the `visits` table through `Visits`, and no second store is introduced).

## 9. The route the build item's runtime check exercises

- **Decision** (R7, AC7.1 to AC7.7, plan criterion 8): the build item's runtime check is an `http`-engine check — no
  browser, no viewport — against the running product the proof starts (`postgres`, then `node packages/api/src/migrate.ts`,
  then `node packages/api/src/main.ts` on `http://127.0.0.1:8080`). It exercises the route **`POST /visits`** twice and
  then **`GET /visits`**, starting from the empty database the harness's reset (`node packages/api/src/reset.ts`)
  provides. On that empty database it asserts, with the totals written as the integer literals:

  1. `POST /visits` answers `200` with body `{"total": 1}`.
  2. a second `POST /visits` answers `200` with body `{"total": 2}`.
  3. `GET /visits` then answers `200` with body `{"total": 2}`.

  It fails on the base commit of the build item (where the routes do not exist) and passes on the build item's head; the
  integration item runs the same check again on the integrated head (AC7.7, AC9.2). The behaviour is observable over
  HTTP at these two routes on the API's port (8080 by default); there is no page and no screen.

## 10. Decisions that close discovery questions

- **Q1 (503 body)** — resolved in section 5: a plain-text `text/plain` body, mirroring `GET /health`'s 503; no JSON
  body and no total is invented.
- **Q2 (other methods)** — other methods on `/visits` (for example `DELETE` or `PUT`) are not specified by the request
  and are not added: `effect/http`'s router answers its default `404` for unregistered method-and-path combinations,
  the same behaviour the existing test asserts for `POST /health`.
- **Q3 (total bound)** — no upper limit is invented. The column stays `bigint` and the value is decoded to a JavaScript
  `number` exactly as `increment` does; the request's silence is kept, not filled.
- **Q4 (reset over HTTP)** — out of scope: no HTTP route resets the counter. `reset.ts` (the CLI entry point) still
  deletes the `visits` data and keeps the table, so a reset returns the counter to 0 (AC8.3).
- **Q5 (location and read)** — resolved in sections 2, 3 and 7: the routes live in `packages/api` (this repository's
  API contract and server layer), and the read of the total belongs to `Visits` as the new `total` method.
- **Q6 (restart while Postgres is down)** — resolved in section 5: yes, the API starts and answers `503` on the two
  routes when Postgres is down at start-up, with no change beyond the existing `Server.ts` behaviour.

## 11. Traceability

| Plan criterion | Section |
|---|---|
| 1. Design names the package and module of each change within the boundaries, routes/status/bodies copied unchanged | 2, 3, 4, 7 |
| 2. `POST /visits` counts one visit, answers 200 `{"total": n}`, the stored total | 2, 4, 6 |
| 3. `GET /visits` answers 200 `{"total": n}`, the current total, counts nothing | 2, 3, 4 |
| 4. Before the first visit, `GET /visits` answers `{"total": 0}` | 3, 8 |
| 5. Concurrent POSTs all counted; 10 parallel POSTs leave `{"total": 10}` | 6, 8 |
| 6. The total survives a restart of the API | 6, 8 |
| 7. Postgres unreachable: both routes answer 503 and count nothing | 5, 8 |
| 8. The route the build's runtime check exercises: POST 1, POST 2, GET 2 | 9 |
| 9. The counter is the one persisted in Postgres; no second store | 6, 7 |
| 10. How the build item proves each requirement, each test on its own database | 8 |
| 11. Only files under `docs/` change; no product code, test or configuration changes | this document is the only change |
