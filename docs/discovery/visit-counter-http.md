# Discovery: visit counter over HTTP

Work item: wi-01MA9NC2YASSQ9WRAV5YC08ADT (discovery phase).

This document is the acceptance specification for the request "visit counter over HTTP". The API serves the visit
counter that is already persisted in Postgres (`docs/discovery/visit-counter.md`, `docs/design/visit-counter.md`,
`docs/integration/visit-counter.md`). It is written before any code and changes no product code. It adds no
requirement of its own: section 2 restates the request, section 3 turns each requirement into acceptance criteria that
the design, build and integration items can be judged against, and what the request does not settle is listed in
section 6 as an assumption or an open question, never decided here.

Each point is marked as one of:

- **Request**: stated by the request.
- **Verified**: observed in the repository at the base commit of this item.
- **Assumption**: a reading adopted so the work can proceed; the owner can overturn it.
- **Open question**: not settled by the request or the repository.

In the criteria, `n` stands for an integer total, the way the request writes it. Routes, status codes and JSON bodies
are copied unchanged from the request.

## 1. Purpose and scope

- **Request**: the API serves the visit counter that is already persisted in Postgres.
- **Request**: there are two routes: `POST /visits`, which counts one visit, and `GET /visits`, which reads the total.
- **Verified**: the previous request (`docs/discovery/visit-counter.md`, open question Q1) left the counter as a
  function with no HTTP route. This request is the owner's answer to that question: the counter is now exposed over
  HTTP. Nothing in this request reaches a client or a screen.
- **Verified**: the counter carries no money, VAT, commission or reserve logic. No business rule of the real estate
  domain applies to it, and no figure in it is a money amount.
- Out of scope as the request is stated: a client or web screen that shows the total, per-page or per-visitor
  counting, resetting the counter over HTTP, authentication, and any reporting on the visits. None of these is added.

## 2. What the request asks

- **R1**: `POST /visits` counts one visit and answers `200` with JSON `{"total": n}`, the total stored after it.
- **R2**: `GET /visits` answers `200` with JSON `{"total": n}`, the current total, and counts nothing.
- **R3**: before the first visit, `GET /visits` answers `{"total": 0}`.
- **R4**: concurrent POSTs are all counted. 10 parallel POSTs on an empty database leave `GET /visits` at
  `{"total": 10}`.
- **R5**: the total survives a restart of the API: after a restart, `GET /visits` returns the total from before it.
- **R6**: if Postgres is unreachable, both `POST /visits` and `GET /visits` answer `503` and count nothing.
- **R7**: the proof includes a runtime check over HTTP against the running product. On an empty database, two
  `POST /visits` answer `{"total": 1}` and `{"total": 2}`, and `GET /visits` then answers `{"total": 2}`.
- **R8**: the counter is the one already persisted in Postgres. No second store of the total is introduced.

## 3. Acceptance criteria

Each criterion can be answered yes or no from the running product and the recorded proof. Numbers are the references
the later items cite.

### 3.1 For R1: `POST /visits`

- **AC1.1**: `POST /visits` answers status `200`.
- **AC1.2**: the body of that answer is the JSON object `{"total": n}`, where `n` is an integer and the only member
  is `total`.
- **AC1.3**: `n` is the total stored after this visit was counted. Reading the total afterwards with `GET /visits`
  gives the same `n` when no other visit happened in between.
- **AC1.4**: one `POST /visits` counts exactly one visit: on a counter at `k`, the answer is `{"total": k + 1}` and
  the stored total becomes `k + 1`.
- **AC1.5**: a `POST /visits` that answers `200` has been stored. The total in the answer is never one that was not
  persisted (assumption A3 of the earlier discovery, `docs/discovery/visit-counter.md`).

### 3.2 For R2: `GET /visits`

- **AC2.1**: `GET /visits` answers status `200`.
- **AC2.2**: the body of that answer is the JSON object `{"total": n}`, where `n` is an integer and the only member
  is `total`, and `n` is the current stored total.
- **AC2.3**: `GET /visits` counts nothing: calling it any number of times in a row, with no `POST /visits` between,
  returns the same `{"total": n}` each time, and the stored total does not change.
- **AC2.4**: after `POST /visits` has answered `{"total": n}`, a `GET /visits` answers `{"total": n}` (the read sees
  the visit that was counted).

### 3.3 For R3: the empty counter

- **AC3.1**: on a database where no visit has been counted (the `visits` table exists and holds no data), `GET /visits`
  answers `200` with `{"total": 0}`.
- **AC3.2**: that `GET /visits` counts nothing: a second `GET /visits` still answers `{"total": 0}`, and the first
  `POST /visits` after them answers `{"total": 1}`.
- **AC3.3**: the answer `{"total": 0}` is given as a successful `200`, not as an error and not as an empty body.

### 3.4 For R4: concurrent visits

- **AC4.1**: on an empty database, 10 `POST /visits` sent at the same time all answer `200`.
- **AC4.2**: after those 10 requests have all answered, `GET /visits` answers `{"total": 10}`: no visit is lost.
- **AC4.3**: the proof sends the 10 requests in parallel (all started before the first answer is read), not one after
  the other, so that the concurrency is real.
- **AC4.4**: (assumption A6) the 10 answers carry 10 different totals, the integers 1 to 10 in some order. This
  follows from the atomic increment that `docs/discovery/visit-counter.md` assumes (A2) and that the existing
  `Visits.increment` implements; the request itself states only the final total in AC4.2.

### 3.5 For R5: restart of the API

- **AC5.1**: with a total of `n` counted, stopping the API process and starting a new one on the same database
  (`node packages/api/src/main.ts`) makes `GET /visits` answer `{"total": n}`.
- **AC5.2**: the restart does not reset or change the total: a `POST /visits` after the restart answers
  `{"total": n + 1}`.
- **AC5.3**: after the restart the total is the one from Postgres. Nothing in the process memory, a file or a cache is
  the source of the total (see R8, section 3.8).

### 3.6 For R6: Postgres unreachable

- **AC6.1**: while Postgres is unreachable, `POST /visits` answers status `503`.
- **AC6.2**: while Postgres is unreachable, `GET /visits` answers status `503`.
- **AC6.3**: the `POST /visits` that answers `503` counts nothing: after Postgres is reachable again, `GET /visits`
  answers the total it had before that request, and the next `POST /visits` answers that total plus one.
- **AC6.4**: neither route answers `200` with a made-up total (for example `0` or the last value seen) while Postgres
  is unreachable.
- **AC6.5**: the API process stays up while Postgres is unreachable and answers `503` on these two routes. It answers
  `200` again once Postgres is reachable, without a restart of the API. (Assumption A7: this is how `GET /health`
  already behaves in `packages/api/src/Server.ts`; the request asks for the `503` and not expressly for the recovery.)
- **AC6.6**: the answer `503` arrives within a bounded time, not after an open-ended wait (assumption A8; the
  existing `GET /health` answers `503` after at most 5 seconds).

### 3.7 For R7: the runtime check over HTTP

- **AC7.1**: a runtime check over HTTP exists: its engine is `http`, it needs no browser and no viewport, and it runs
  against the running product that the proof starts (`postgres`, then `node packages/api/src/migrate.ts`, then
  `node packages/api/src/main.ts` on `http://127.0.0.1:8080`).
- **AC7.2**: the check starts from an empty database, the state the harness gives it after the project's reset
  (`node packages/api/src/reset.ts`), and depends on no other check.
- **AC7.3**: the check sends `POST /visits` and the answer carries the JSON `{"total": 1}`.
- **AC7.4**: the check sends a second `POST /visits` and the answer carries the JSON `{"total": 2}`.
- **AC7.5**: the check then sends `GET /visits` and the answer carries the JSON `{"total": 2}`.
- **AC7.6**: the check asserts the status `200` of the three answers and the exact body of each, with the totals
  written as the integer literals 1, 2 and 2.
- **AC7.7**: the check fails on the base commit of the build item, where the two routes do not exist, and passes on
  the head of the build item. The integration item runs the same check again on the integrated head.
- **How a user observes it** (for the later plans): the behaviour is observable in the running product, over HTTP, at
  `POST /visits` and `GET /visits` on the API's port (8080 by default). There is no page and no screen.

### 3.8 For R8: one store, no second counter

- **AC8.1**: the total served by both routes is read from, and written to, the Postgres `visits` table that the
  migration `1_visits` creates and that `Visits.increment` writes.
- **AC8.2**: no second store of the total is introduced: no new table, no file, no cache and no in-memory counter
  that holds the total, not even as a fallback when Postgres is unreachable.
- **AC8.3**: `reset.ts` still deletes the data of the `visits` table and keeps the table: after a reset,
  `GET /visits` answers `{"total": 0}` (the integration of the earlier request, `docs/integration/visit-counter.md`).

### 3.9 Across the three items that follow

- **AC9.1**: the design item records where the two routes live in the team's package order and answers the questions
  of section 6 that it owns, or hands them back to the owner; it does not leave them silent.
- **AC9.2**: the build item's plan carries the runtime check of section 3.7 as a new check with engine `http`; the
  integration item's plan runs it again as an existing check.
- **AC9.3**: `GET /health` keeps answering as before (`200` when `SELECT 1` works, `503` when it does not).
- **AC9.4**: no money, VAT, commission or reserve logic is added anywhere by this request. If a total were ever a
  money amount, it would be integer cents; this counter is not one.

## 4. Repository context

Observed at base commit `9be9907` of the target branch `main`. All items are **Verified**.

- `packages/api` is the Effect 4 API. `Server.ts` serves the routes of `HealthRoutes` through `HttpRouter.serve` on
  `PORT` (default 8080) and starts even when Postgres is down; `GET /health` is its only route.
- `packages/api/src/Visits.ts` holds `Visits.increment`, one upsert statement
  (`INSERT ... ON CONFLICT ... DO UPDATE ... RETURNING total`). It succeeds with the stored total and fails with
  `VisitsIncrementError` when the statement fails. There is no function that only reads the total.
- The `visits` table (migration `1_visits`) has one singleton row, `id = 1`, and a `total` of type `bigint`. The empty
  counter is the empty table (no row). `packages/api/src/ResetData.ts` deletes the row, and `reset.ts` runs it.
- No route `POST /visits` or `GET /visits` exists yet.
- The proof runtime contract starts Postgres, applies `node packages/api/src/migrate.ts`, starts
  `node packages/api/src/main.ts` on `127.0.0.1:8080` and runs `node packages/api/src/reset.ts` between checks. The
  Postgres connection of the API is read from `PGHOST`, `PGUSER`, `PGPASSWORD` and `PGDATABASE`.

## 5. Traceability

| Request item | Acceptance criteria | Plan criterion |
|---|---|---|
| Every requirement as a testable criterion, values copied unchanged | sections 2 and 3 | 1 |
| `POST /visits` counts one visit, answers 200 with `{"total": n}` | AC1.1 to AC1.5 | 2 |
| `GET /visits` answers 200 with `{"total": n}`, counts nothing | AC2.1 to AC2.4 | 3 |
| Before the first visit, `GET /visits` answers `{"total": 0}` | AC3.1 to AC3.3 | 4 |
| 10 parallel POSTs on an empty database give `{"total": 10}` | AC4.1 to AC4.4 | 5 |
| The total survives a restart of the API | AC5.1 to AC5.3 | 6 |
| Postgres unreachable: both routes answer 503 and count nothing | AC6.1 to AC6.6 | 7 |
| Runtime check over HTTP: totals 1 and 2, then GET answers 2 | AC7.1 to AC7.7 | 8 |
| The counter is the one persisted in Postgres, no second store | AC8.1 to AC8.3 | 9 |
| Only `docs/` changes | this file is the only change | 10 |

## 6. Assumptions and open questions

None of the open questions blocks the requirements. Each is for the owner or, where it is technical, for the design
item to answer and record.

### Assumptions

- **A6**: the 10 parallel POSTs return the totals 1 to 10, each once (AC4.4). Basis: the increment is one atomic
  statement; the owner can relax this to "the final total is 10".
- **A7**: the API recovers by itself when Postgres comes back (AC6.5). Basis: the connection is used per request and
  `GET /health` already behaves so.
- **A8**: the `503` answers within a bounded time (AC6.6). Basis: the existing `GET /health` timeout of 5 seconds. The
  request gives no limit and none is invented here.
- **A9**: "Postgres is unreachable" means the connection is refused, drops or does not answer in time, so the
  statement cannot be run. The request does not define it further.
- **A10**: the response is JSON with `Content-Type: application/json` and exactly the member `total`. The request
  gives the body `{"total": n}`.

### Open questions

- **Q1 (503 body)**: what body does the `503` carry? The request gives the status only. This document requires the
  status and nothing about the body.
- **Q2 (other methods)**: what do other methods on `/visits` answer (for example `DELETE` or `PUT`)? The request says
  nothing; none is specified here.
- **Q3 (total bound)**: is there an upper limit on the total? The earlier discovery's Q8 is still open, and none is
  invented.
- **Q4 (reset over HTTP)**: is resetting the counter over HTTP wanted? This document treats it as out of scope.
- **Q5 (location)**: where do the routes live in the team's package order, and does the read of the total (there is
  no read function yet) belong to `Visits`? This is a design decision (AC9.1).
- **Q6 (restart while Postgres is down)**: is it required that the API starts and answers `503` when Postgres is down
  at start-up? `Server.ts` documents that it does; the request states the `503` only while running.
