# Design: visit counter persisted in Postgres

Work item: wi-01MA7MB8Z83H9KF9PFQPS4QCJS (design phase).

This document specifies how the request "visit counter persisted in Postgres" is built: the `visits` table, the
function that increments the counter and returns the total, where each part lives in the team's package order, and the
integration test the proof runs. It is the design the build phase implements. It changes no product code; this document
is the only change, under `docs/`.

It adds no requirement of its own: the requirements are the three the request states (a `visits` table, an increment
function, an integration test), and the acceptance criteria AC1.1 to AC4.3 of `docs/discovery/visit-counter.md` restate
them. The design adopts the discovery's assumptions A1 to A5 and answers each open question Q1 to Q10 in section 6,
each as a **Decision** or a confirmation that no requirement is invented.

Each statement is marked as one of:

- **Decision**: a technical choice this design makes, within the freedom the discovery phase left open.
- **Request**: stated by the request.
- **Verified**: observed in the repository at the base commit of this item.
- **Assumption**: a reading adopted so the work can proceed; the owner can overturn it.

## 1. Purpose

The product keeps a visit counter that is persisted in Postgres, so the count survives a restart of the application.
Three parts make it up:

- **Request**: a Postgres table named `visits` that persists the counter (R1, AC1.1 to AC1.4).
- **Request**: a function that increments the counter by one and returns the total after the increment (R2, AC2.1 to
  AC2.6).
- **Request**: an integration test that creates the table, calls the function twice and confirms the total is 2
  (R3, AC3.1 to AC3.6).

The counter carries no money, VAT, commission or reserve logic, so no business rule of the real estate domain applies
to it and no figure in this feature is a money amount.

## 2. The `visits` table

- **Verified**: `packages/api` has a migration mechanism in `packages/api/src/Migrations.ts`: migrations are effects
  keyed `<id>_<name>`, applied in id order, and each applied id is recorded in a control table so a second run applies
  nothing (AC1.4). The record is currently empty; `packages/api/src/migrate.ts` runs it against `PgLive`.

- **Decision** (answers discovery Q4): the table holds one row with the running total, not one row per visit. The
  request says the table "persists the counter", and nothing asks for per-row data (time, page, visitor); a single
  counter row is the shape that makes the total recoverable from the table alone (AC1.2) and makes the increment one
  atomic statement (AC2.6). One row per visit is rejected because it would store per-visit data the request does not
  ask for and would turn "the total" into a `COUNT(*)` rather than a persisted counter value.

- **Decision**: the migration `1_visits` in `packages/api/src/Migrations.ts` creates the table and seeds no row. The
  counter's "no visits yet" state (0) is an empty table (no row); the singleton row is created by the first increment
  (section 3), not by the migration (assumption A1, AC2.2):

  ```sql
  CREATE TABLE visits (
    id    integer PRIMARY KEY CHECK (id = 1),
    total bigint  NOT NULL DEFAULT 0 CHECK (total >= 0)
  );
  ```

  - `id` is the fixed key of the singleton row: the `PRIMARY KEY` and the `CHECK (id = 1)` together admit exactly one
    row, the row the counter lives in. The row does not exist until the first increment creates it.
  - `total` is the persisted counter, a non-negative `bigint` (the request sets no upper limit; see Q8). The empty
    table (no row) is the "no visits yet" state, total 0, recoverable from the table alone (AC1.2, A1); the first
    increment creates the row with total 1 (section 3).
  - The migration runs through the existing migration mechanism, so it is created once and running `migrate.ts` twice
    in a row fails neither time (AC1.4). There is no seed, so a reset can never leave a stale row behind.

- **Verified**: `packages/api/src/reset.ts` is a skeleton whose documented contract is "deletes the data of the
  application tables and keeps the schema"; it currently does nothing (`Effect.void`) because there are no application
  tables yet.

- **Decision** (answers discovery Q7, adopts assumption A5): `visits` is an application table, so `reset.ts` deletes
  its data (the singleton row) and keeps the table. The build item completes `reset.ts` to delete the `visits` row —
  the first application table — so its documented contract holds. After a reset the table is empty again (no row), and
  the next increment recreates the singleton row at 1 (section 3), so the counter returns to 0 and does not survive a
  reset. The build item implements this in `packages/api/src/reset.ts` (delete the `visits` data) together with the
  upsert increment in `packages/api/src/Visits.ts`; no reset-specific state is kept anywhere else.

## 3. The increment function

- **Verified**: `packages/api/src/Database.ts` already owns the Postgres connection: `PgLive` builds the `SqlClient`
  (from `@effect/sql-pg`) and the `Database` service shows the package's pattern for SQL-backed behaviour — a
  `Context.Service` whose `Layer.effect` yields `SqlClient.SqlClient` and returns the service. The function below
  follows that pattern and lives beside it.

- **Decision** (answers discovery Q2): the function is the `increment` method of a new service `Visits`, added in a new
  module `packages/api/src/Visits.ts`. It lives in `packages/api` because it needs the `SqlClient` that already lives
  there (`PgLive`), and no other package provides one. `packages/domain` is not touched (Q9, AC4.2).

- **Decision**: the signature, written in the package's existing style (an `Effect`, failures as tagged errors, no
  Promise or `async`):

  ```ts
  export class VisitsIncrementError extends Schema.TaggedError<VisitsIncrementError>()(
    "VisitsIncrementError",
    { message: Schema.String },
  ) {}

  export class Visits extends Context.Service<Visits, VisitsService>()("effectest/api/Visits") {
    static readonly layer = Layer.effect(
      Visits,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient;
        const increment = /* Effect.Effect<number, VisitsIncrementError> */ /* ... */;
        return Visits.of({ increment });
      }),
    );
  }
  ```

  with the service interface

  ```ts
  export interface VisitsService {
    readonly increment: Effect.Effect<number, VisitsIncrementError>;
  }
  ```

- **Decision**: the increment is one atomic SQL statement — create the singleton row on first use, or increment it, and
  return the new total:

  ```sql
  INSERT INTO visits (id, total) VALUES (1, 1)
  ON CONFLICT (id) DO UPDATE SET total = visits.total + 1
  RETURNING total
  ```

  - Atomicity: the single `INSERT ... ON CONFLICT ... RETURNING` is one statement, so two concurrent calls serialize on
    the singleton row and both are counted; on an empty table the two returned totals are 1 and 2 in some order
    (assumption A2, AC2.6). There is no separate read-after-write step whose gap a concurrent call could slip into.
  - Return value: the statement always returns the singleton row, so the function returns its `total` as a plain
    non-negative whole number (`number`), exactly the persisted total after the increment (AC2.1, AC2.4). On an empty
    table (no row) the first call returns 1 and the second returns 2 (AC2.2, AC2.3).
  - Error channel: the statement either returns the persisted row or fails. When it fails (the database is unreachable
    or refuses the write) the function fails with `VisitsIncrementError`, never a total that was not stored (assumption
    A3, AC2.5). Because the upsert returns a row on every success, there is no "succeeds but returns no row" case, so no
    path yields a total the statement did not return. The SQL failure's message is carried in the tagged error,
    mirroring `DatabaseDown` in `Database.ts`.

- **Decision** (answers discovery Q3): the returned total is a plain integer, not a money type and not bounded by any
  business limit; it is a count. The `bigint` column is Postgres's natural range, and the function decodes the returned
  value to a JavaScript `number`. No upper limit is imposed here because the request sets none (Q8).

- **Decision**: the function obtains its Postgres connection by yielding `SqlClient.SqlClient` from its environment. It
  opens no connection and reads no connection variable itself. In the running product `PgLive` provides the `SqlClient`;
  in the proof's integration test the test provides its own, built from its own database's URL (section 5). This is how
  one function serves both, without a connection setting written into the repository.

## 4. Package placement

- **Decision** (answers discovery Q9, against the team's boundaries `domain`, `api`, `server`, `client-core`, `web`):

  - `domain` (`packages/domain`, verified, exists): unchanged. The counter is a technical counter with no business rule
    — no money, VAT, commission or reserve logic — so nothing belongs in `packages/domain` (AC4.2). The build item
    changes no file there.
  - `api`/`server` (`packages/api`, verified, exists): this repository realises both the API contract and the server
    layer inside `packages/api` (the skeleton request put the server there; `Server.ts` and `main.ts` use
    `@effect/platform-node`, and `Database.ts` uses `@effect/sql-pg`). The `visits` migration (`1_visits`), the `Visits`
    service and its `increment` function, and the integration test all live here, next to the `SqlClient` they depend
    on. `Visits` uses only `effect` and `effect/sql` (`SqlClient`); the `@effect/sql-pg` connection stays in
    `Database.ts`'s `PgLive`. The `reset.ts` change (delete the `visits` data, section 2) also lives here, beside the
    other application tables' reset steps.
  - `client-core` and `web` (not present in the repository): unchanged. The counter is a function only, with no HTTP
    endpoint, client or screen (Q1), so neither package is involved.

- **Decision**: no part uses a banned package (`@effect/platform`, `@effect/rpc`, or an Effect 3 package folded into
  `effect`), and no Promise or `async` appears in `domain`, `api`/`server` or the test. `Visits.increment` is an
  `Effect`; the test is an `Effect` run by `@effect/vitest`.

## 5. The integration test

- **Decision**: the integration test is added to `packages/api/src/Visits.test.ts`, next to the code it tests and in
  the same style as the existing `packages/api/src/Health.test.ts` (an `@effect/vitest` test, `it.effect` blocks, real
  Postgres). It is a `*.test.ts` file, so the proof's test runner collects and runs it alongside the existing tests;
  the proof the plan names therefore fails when the counter is wrong (AC3.5).

- **Decision** (answers discovery Q6): each test run gets its own database. The test reads its own database's
  connection URL with `inject("databaseUrl")` — never a URL written into the repository — and builds its own
  `PgClient`/`SqlClient` layer configured with that URL. It provides that layer to the migration and to the increment
  function, instead of `PgLive` (which reads the four `PG*` variables). The function itself does not change: it still
  only requires `SqlClient` from its context, so the same code runs against the product's `PgLive` and against the
  test's own layer.

- **Decision** (answers discovery Q5): the test creates the `visits` table itself by running the project's migration —
  the `migrate` effect of `packages/api/src/Migrations.ts` — against its own empty database. This satisfies the
  request's wording ("the test creates the table") and also proves the migration (AC1.4), which a `CREATE TABLE` of the
  test's own would not. The database the test receives holds no `visits` table before the test runs (AC3.2, AC3.4).

- **Decision**: the test then calls the increment function twice and asserts, with `@effect/vitest`'s `assert`, that
  the second call returns exactly the integer literal `2` (AC3.3, AC3.6) — never a floating-point or derived figure.
  Because it starts from a fresh empty database (no `visits` row; the first call creates the singleton row at 1) and
  runs against a real Postgres (not a mock or an in-memory stand-in, AC3.1), it passes on its own and again on a fresh
  database, with no dependence on data another test or run left behind (AC3.4).

## 6. Decisions that close discovery questions

- **Q1 (exposure)** — resolved in section 4: the function is only a function other code calls. The build item adds no
  HTTP endpoint, no client and no screen (AC4.3). If exposure is later wanted, it is a separate request.
- **Q2 (location and name)** — resolved in section 3: the function is `Visits.increment`, the `increment` method of the
  `Visits` service in `packages/api/src/Visits.ts`.
- **Q3 (return and error types)** — resolved in section 3: a plain non-negative whole number on success, the tagged
  `VisitsIncrementError` on a failed persist.
- **Q4 (table shape)** — resolved in section 2: one row holding the running total, not one row per visit.
- **Q5 (who creates the table in the test)** — resolved in section 5: the test creates it by running the project's
  migration on its own database, which also proves the migration.
- **Q6 (connection in the test)** — resolved in section 5: the test reads its database URL with `inject("databaseUrl")`
  and builds its own `PgClient`/`SqlClient` layer; the function only requires `SqlClient` from its context.
- **Q7 (reset)** — resolved in section 2: `visits` is an application table; a reset deletes the singleton row and the
  next increment recreates it at 1, so the counter returns to 0 and does not survive (assumption A5). The owner can
  overturn this.
- **Q8 (size and overflow)** — no upper limit is specified and none is invented: the column is `bigint` and the
  function returns a JavaScript `number`. The request's silence is kept, not filled.
- **Q9 (scope of `packages/domain`)** — confirmed in section 4: the counter has no business rule, so the build item
  changes nothing in `packages/domain` (AC4.2).
- **Q10 (visit definition)** — confirmed: the function counts one visit per call. What event is a "visit" is the
  caller's concern and is not decided here; the request names the counter and the function, not the event.

## 7. Acceptance criteria the build item is judged against

The build item is judged against the discovery's acceptance criteria for the three requirements, restated here so the
build phase and its reviewers have one agreed list. The design item's own criterion AC4.1 (that the design records the
locations and answers the questions) is met by sections 2, 3, 4, 5 and 6 of this document.

- **AC1.1**: a Postgres table named `visits` exists after the project's schema setup has run on an empty database.
- **AC1.2**: the table holds the visit counter, so the total is recoverable from the table alone.
- **AC1.3**: the total survives a restart of the application: a new process on the same database reads the total the
  previous process left.
- **AC1.4**: the table is created through the project's migration mechanism, so running the migrations twice creates it
  once and fails neither time.
- **AC2.1**: a function exists that increments the counter by exactly one and returns the total after the increment, as
  a whole number.
- **AC2.2**: on an empty `visits` table (no row yet, no visit yet) the first call returns 1.
- **AC2.3**: two successive calls return consecutive totals; the second is the first plus one.
- **AC2.4**: the returned total is the persisted total: reading the table after the call gives the same number.
- **AC2.5**: when the increment cannot be persisted, the function reports a failure; it does not return a total that was
  not stored.
- **AC2.6**: two concurrent calls are both counted: after two concurrent calls on an empty counter the stored total is 2
  and the two returned totals are 1 and 2 in some order.
- **AC3.1**: an integration test exists that runs against a real Postgres, not a mock or an in-memory stand-in.
- **AC3.2**: the test creates the `visits` table itself on a database that holds no `visits` table before the test.
- **AC3.3**: the test calls the increment function twice and asserts the total returned by the second call is exactly 2.
- **AC3.4**: the test does not depend on data left by another test or run: it starts from an empty counter and passes on
  its own, and again on a fresh database.
- **AC3.5**: the test is part of the proof the build item's plan names, so a failing counter fails the proof.
- **AC3.6**: the expected total is written as the integer literal `2`, never computed with floating point.
- **AC4.3**: nothing in the build item adds an HTTP endpoint, a client or a screen.

**How AC1.3, AC2.4, AC2.5 and AC2.6 are judged.** The request's only test requirement is R3, and its integration test
(AC3.1 to AC3.6) is the single executed test this design specifies. The four criteria below are judged by review of the
build implementation against this design, each against the named guarantee, not by a new test:

- **AC1.3 (survives a restart)**: by review. The total's only source is the `visits` row in Postgres; this design
  prescribes no process-memory, file or cache copy of the total, so a new process on the same database reads the same
  row. The build reviewer checks the implementation introduces no in-process source of the total.
- **AC2.4 (returned total is the persisted total)**: by review. The `RETURNING total` is the value the same atomic
  statement persisted, and the function returns that value unchanged. The build reviewer checks the function returns
  the `RETURNING` value and computes no other number. (The integration test's assertion that the second call returns 2
  is consistent evidence, but the criterion's guarantee is the SQL itself.)
- **AC2.5 (failure reported, no non-stored total)**: by review. A statement that fails is mapped to
  `VisitsIncrementError`; the upsert returns a row on every success, so there is no "succeeds but returns no row" case,
  and no code path fabricates a total the statement did not return. The build reviewer checks the error channel.
- **AC2.6 (concurrent calls both counted)**: by review. The increment is one atomic `INSERT ... ON CONFLICT ...`
  statement on the singleton row, so concurrent calls serialize on the row and both are counted. The build reviewer
  checks the increment stays a single statement (no separate read-then-write). The R3 test is sequential and is not
  required to exercise concurrency.

**AC4.2 is a scope guard, not a behaviour criterion.** AC4.2 states that the build item changes no part of
`packages/domain` unless this design and the owner explicitly say so. This design says so: the counter has no domain
rule, so the build item must change nothing in `packages/domain`, and AC4.2 is met by the build item not touching that
package — it is a limit on which files the build item may change, not a feature to implement or a criterion about the
discovery item's own change set.

## 8. Traceability

| Plan criterion | Section |
|---|---|
| A design under `docs/` consistent with `docs/discovery/visit-counter.md` | 1, 7 (restates the request and the ACs) |
| The `visits` table: columns, types, keys, how it is created | 2 |
| The increment function: package, name, Effect signature, error channel, how it obtains its connection | 3 |
| Every part in the package order, no banned package, no Promise/`async` in `domain`/`server`/`client-core` | 4 |
| The integration test: creates the table, calls twice, total is 2, own database via `inject("databaseUrl")`, runs in the proof | 5 |
| Answers Q1 to Q10 without inventing requirements | 6 |
| Which ACs the build item is judged against; AC4.2 as a scope guard on the build item | 7 |
| Only files under `docs/` change | this document is the only change |
