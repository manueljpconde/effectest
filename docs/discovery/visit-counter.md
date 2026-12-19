# Discovery: visit counter persisted in Postgres

Work item: wi-01MA7JC66DNFQ28ZKBCMNKW8SB (discovery phase).

This document records what the request "visit counter persisted in Postgres" asks for. It is written before any code
and changes no product code. It adds no requirement of its own: section 2 restates the request, section 3 turns each
requirement into acceptance criteria that the design, build and integration items can be judged against, and anything
the request does not settle is listed in section 5 as an assumption or an open question, never decided here.

Each point is marked as one of:

- **Request**: stated by the request.
- **Verified**: observed in the repository at the base commit of this item.
- **Assumption**: a reading adopted so the work can proceed; the owner can overturn it.
- **Open question**: not settled by the request or the repository.

## 1. Purpose and scope

- **Request**: the product keeps a visit counter that is persisted in Postgres, so that the count survives a restart of
  the application.
- **Request**: the feature has three parts: a `visits` table, a function that increments the counter and returns the
  total, and an integration test.
- **Verified**: the request names no user, screen or business flow. The counter carries no money, VAT, commission or
  reserve logic, so no business rule of the real estate domain applies to it, and no figure in this feature is a
  money amount.
- Out of scope as the request is stated: exposing the function over HTTP, a client or web screen that shows the
  total, per-page or per-visitor counting, and any reporting on the visits. Whether any of these is wanted is
  question Q1.

## 2. What the request asks

### R1. A `visits` table (request, first requirement)

- **Request**: the counter is persisted in a Postgres table named `visits`.

### R2. A function that increments the counter and returns the total (request, second requirement)

- **Request**: there is a function that increments the visit counter and returns the total.
- **Request**: each call counts one visit. The request does not name the function, its package or its signature
  (questions Q2 and Q3).

### R3. An integration test (request, third requirement)

- **Request**: the proof includes an integration test.
- **Request**: the test creates the `visits` table, calls the function twice, and confirms that the total is 2.

## 3. Acceptance criteria

The criteria below are written so that each one can be answered yes or no from the pushed code and the recorded proof.
They carry the request's words and add no behaviour. Numbers are the references the later items cite.

### 3.1 For R1: the `visits` table

- **AC1.1**: a Postgres table named `visits` exists after the project's schema setup has run on an empty database.
- **AC1.2**: the table holds the visit counter, so that the total is recoverable from the table alone: nothing in
  process memory, a file or a cache is the source of the total.
- **AC1.3**: the total survives a restart of the application: a new process connected to the same database reads the
  total the previous process left. (The shape of the table is question Q4; this criterion holds for any shape.)
- **AC1.4**: the table is created through the project's migration mechanism, so that running the migrations twice in
  a row creates it once and fails neither time. (Assumption A4 gives the basis; question Q5 asks whether the
  integration test creates the table by the same route.)

### 3.2 For R2: the increment function

- **AC2.1**: a function exists that increments the visit counter by exactly one and returns the total after the
  increment, as a whole number.
- **AC2.2**: on an empty `visits` table (no visit yet) the first call returns 1 (assumption A1).
- **AC2.3**: two successive calls return consecutive totals; the second is the first plus one.
- **AC2.4**: the returned total is the persisted total: reading the table after the call gives the same number.
- **AC2.5**: when the increment cannot be persisted (for example, the database is unreachable), the function reports
  a failure to its caller. It does not return a total that was not stored (assumption A3). How the failure is typed
  is a design matter, not decided here.
- **AC2.6**: two calls made at the same time are both counted: after two concurrent calls on an empty counter the
  stored total is 2 and the two returned totals are 1 and 2 in some order (assumption A2).

### 3.3 For R3: the integration test

- **AC3.1**: an integration test exists that runs against a real Postgres, not a mock or an in-memory stand-in.
- **AC3.2**: the test creates the `visits` table itself (request wording) on a database that holds no `visits`
  table before the test.
- **AC3.3**: the test calls the increment function twice and asserts that the total returned by the second call is
  exactly 2.
- **AC3.4**: the test does not depend on data left by another test or another run: it starts from an empty counter
  and passes when it runs on its own, and when run again on a fresh database.
- **AC3.5**: the test is part of the proof the build item's plan names, so that a failing counter fails the proof.
- **AC3.6**: the expected total is written as the integer literal `2`, never computed with floating point.

### 3.4 Across the three items that follow

- **AC4.1**: the design item records where the table and the function live and answers the questions of section 5
  that it owns, or hands them back to the owner; it does not leave them silent.
- **AC4.2**: the build item changes no part of `packages/domain` unless the design item and the owner explicitly say
  so. (The earlier skeleton request put `packages/domain` out of scope; this request does not mention it. See Q9.)
- **AC4.3**: nothing in the build item adds an HTTP endpoint, a client or a screen unless Q1 was answered yes.

## 4. Repository context

Observed at base commit `133e261` of the target branch `main`. All items are **Verified**.

- `packages/api` is an Effect 4 skeleton (`@effectest/api`) with `main.ts` (a server with `GET /health`), `migrate.ts`
  (applies migrations in id order and records them in a control table), `reset.ts` (deletes the data of the
  application tables, keeps the schema; it does nothing yet) and a migrations record in `src/Migrations.ts`, keyed
  `<id>_<name>`. Its README says it has no business functionality yet.
- The Postgres connection of `packages/api` is read only from `PGHOST`, `PGUSER`, `PGPASSWORD` and `PGDATABASE`.
- `packages/api/src/Health.test.ts` is the only test of the package. `packages/domain` holds `Money` and its test and
  the invoice VAT work; none of it concerns visits.
- No `visits` table, no migration that creates it and no counter function exist in the repository.
- The team's package order is `domain`, `api` (the HttpApi contract), `server`, `client-core`, `web`. The skeleton in
  `packages/api` currently holds the server; where the counter belongs is question Q2.
- When a proof runs with Postgres, each proof gets its own empty database and its own non-superuser role, and the
  connection URL reaches a test as `inject("databaseUrl")` and the environment as `DATABASE_URL`. This is a rule of the
  team's process; question Q6 asks how it meets the skeleton's four `PG*` variables.

## 5. Assumptions and open questions

None of the open questions blocks the three requirements. Each is for the owner or, where it is technical, for the
design item to answer and record.

### Assumptions

- **A1**: The counter starts at 0, so the first recorded visit gives a total of 1. Basis: the integration test starts
  from a new table and expects 2 after two calls; any other starting value would not give 2.
- **A2**: Increment and read of the total are one atomic step, so concurrent calls neither lose a visit nor return the
  same total twice. Basis: the request says the function returns "the total" of a persisted counter; a lost update
  would make the persisted total wrong. The owner can relax this.
- **A3**: A failed write is a failure of the call, not a silent zero or a stale total. Basis: the counter's purpose is
  to be a persisted figure; a total that was not stored would be false.
- **A4**: The table is created by a migration of the existing migration mechanism, as every later table of the API
  would be. Basis: the skeleton was built to hold the migrations of the tables that follow. The request does not say
  so.
- **A5**: The `visits` table is an application table: `reset.ts` deletes its data and keeps the table, so a reset
  brings the counter back to 0. Basis: the skeleton's definition of `reset.ts`. The owner may want the counter to
  survive a reset (question Q7).

### Open questions

- **Q1 (exposure)**: Is the function exposed over HTTP, a client or a screen, or is it only a function other code
  calls? The request says a function and an integration test, and mentions no endpoint. This document treats it as a
  function only, and the build item adds no endpoint until the owner says otherwise.
- **Q2 (location and name)**: In which package does the function live, and what is it called? The request names
  neither. The package order of the team makes the choice a design decision.
- **Q3 (return and error types)**: Is the total a plain integer, or must it be bounded? What type does a failed
  increment have? The request says only "the total".
- **Q4 (table shape)**: One row holding a counter value, or one row per visit with a timestamp and a total taken by
  counting? The request says the table "persists the counter" and does not say what a row is. Per-row data (time,
  page, visitor) is not asked for.
- **Q5 (who creates the table in the test)**: The request says the test "creates the table". Does the test create it
  by running the project migrations, or by its own statement? The two give different evidence: the first also proves
  the migration, the second proves only the function against a table of the test's own making.
- **Q6 (connection in the test)**: The skeleton's connection uses only the four `PG*` variables, while the team's
  proof environment gives each test a connection URL. How the test and the function obtain a connection in the proof is
  not settled by the request or the repository.
- **Q7 (reset)**: Must the counter survive `reset.ts`, or does a reset set it back to 0 (assumption A5)? If it
  survives, `visits` is not an application table in the skeleton's sense.
- **Q8 (size and overflow)**: Is there an upper limit on the total, and what happens if it is reached? The request
  gives none and none is invented here.
- **Q9 (scope of `packages/domain`)**: Whether the counter has any rule that belongs in the domain is not stated. The
  request describes a technical counter, so this document assumes none; the design item confirms it.
- **Q10 (visit definition)**: What event is a "visit"? The request names the counter and the function, not the event
  that calls it. The function counts one per call and nothing else is decided.

## 6. Traceability

| Request item | Section of this document | Acceptance criteria | Plan criterion |
|---|---|---|---|
| Visit counter persisted in Postgres | 1 | AC1.2, AC1.3 | 1 |
| A `visits` table | 2 (R1), 3.1 | AC1.1 to AC1.4 | 2 |
| A function that increments and returns the total | 2 (R2), 3.2 | AC2.1 to AC2.6 | 3 |
| An integration test: create the table, call twice, total is 2 | 2 (R3), 3.3 | AC3.1 to AC3.6 | 4 |
| Acceptance criteria for each requirement | 3 | AC1 to AC4 | 5 |
| Open questions, nothing invented | 5 | A1 to A5, Q1 to Q10 | 6 |
| Only `docs/` changes | this file is the only change | AC4.2 | 7 |
