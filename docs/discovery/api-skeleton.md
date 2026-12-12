# Discovery: API skeleton with Postgres

Work item: wi-01M9MRAC4QM7QPMM2S1DYRZGJB (discovery phase).

This document records what the request "API skeleton with Postgres" asks of the new package `packages/api`, and the
repository context the design, build and integration phases depend on. It is written before any code. It adds no
requirement of its own: every statement in section 2 comes from the request. Anything the request or the repository
does not settle is listed in section 4 as an assumption or an open question, never decided here.

Each point is marked as one of:

- **Request**: stated by the request.
- **Verified**: observed in the repository at the base commit of this item.
- **Assumption**: a reading adopted so the work can proceed; the owner can overturn it.
- **Open question**: not settled by the request or the repository.

## 1. Purpose and scope (request opening, plan criterion 1)

- **Request**: this request creates the skeleton of the new package `packages/api`.
- **Request**: the skeleton exists so that the following requests have an application that starts through `main.ts`
  (`packages/api/src/main.ts`).
- **Request**: the skeleton adds no business functionality. It has one endpoint (`GET /health`), a migration
  mechanism with no tables, and a reset script that does nothing yet.

## 2. What the request asks of `packages/api`

### 2.1 `packages/api/src/main.ts` and `GET /health` (request item 1, plan criteria 2 and 3)

- **Request**: `packages/api/src/main.ts` is an HTTP server written in Effect 4, using `@effect/platform-node`.
- **Request**: the server listens on the `PORT` environment variable. The request gives the value 8080; this document
  reads it as the default used when `PORT` is not set (see assumption A1).
- **Request**: the server exposes a single endpoint, `GET /health`.
- **Request**: `GET /health` responds `200` when a `SELECT 1` executed through `@effect/sql-pg` succeeds.
- **Request**: `GET /health` responds `503` when that `SELECT 1` does not succeed.

### 2.2 `packages/api/src/migrate.ts` (request item 2, plan criterion 4)

- **Request**: `packages/api/src/migrate.ts` applies the migrations in order.
- **Request**: it is idempotent: running it again applies nothing that was already applied.
- **Request**: at this phase there are no tables, so it provides only the mechanism, for example a migrations control
  table. The control table is the request's example, not a fixed requirement (see question Q7).

### 2.3 `packages/api/src/reset.ts` (request item 3, plan criterion 5)

- **Request**: `packages/api/src/reset.ts` deletes the data of the application tables while keeping the schema.
- **Request**: at this phase it does nothing, because there are no application tables.
- **Request**: it terminates successfully.

### 2.4 Postgres connection (request item 4, plan criterion 6)

- **Request**: the connection to Postgres is configured only by the environment variables `PGHOST`, `PGUSER`,
  `PGPASSWORD` and `PGDATABASE`.
- **Request**: no other source of connection settings is named (no URL variable, no configuration file); see
  question Q4 for the variables the request does not list.

### 2.5 Execution and dependencies (request item 5, plan criterion 7)

- **Request**: Node 22 runs the `.ts` files directly, with no build step.
- **Request**: the `package.json` of `packages/api` declares the dependencies `effect`, `@effect/platform-node` and
  `@effect/sql-pg` at version 4.1.7.
- **Request**: the environment already provides those dependencies at 4.1.7. This document did not install or
  inspect them (see question Q10).

### 2.6 Exclusion (request item 6, plan criterion 8)

- **Request**: `packages/domain` is outside the scope of this request and must not be modified. This holds for every
  phase of the request, including build and integration.

## 3. Repository context (plan criterion 9)

Observed at base commit `3cb24fe` of the target branch `main`. All items are **Verified** unless marked otherwise.

### 3.1 Layout and location of the new package

- The repository tracked files are exactly: `README.md`, `package.json`, `packages/domain/src/Money.ts` and
  `packages/domain/src/Money.test.ts`. There is no `docs/` directory before this item, no `packages/api`, no
  lockfile, no `tsconfig.json`, no `.gitignore`, no CI configuration, and no `.github` directory.
- Packages live under `packages/<name>/`. The only existing package is `packages/domain`, whose sources are under
  `packages/domain/src/`.
- `packages/api` will therefore live at `packages/api/` at the repository root, next to `packages/domain`, with its
  sources under `packages/api/src/`. The three files the request names are `packages/api/src/main.ts`,
  `packages/api/src/migrate.ts` and `packages/api/src/reset.ts`, and the package needs its own
  `packages/api/package.json` (request item 5).
- The root `package.json` contains only `"name": "effectest"`, `"private": true` and `"type": "module"`. It declares
  no workspaces, no scripts and no dependencies. The `"type": "module"` setting means `.ts` files under the root are
  treated as ES modules unless a nearer `package.json` says otherwise.
- `packages/domain` has no `package.json` of its own. Its code imports `effect`, and its test imports `effect` and
  `@effect/vitest`, which are therefore resolved from the environment, not from any declaration in the repository.
  `packages/api` is the first package that will declare dependencies.
- `README.md` is a two-line description of the repository and holds no contributor guidance.

### 3.2 Contributor rules

- The repository contains no contributor rules: no `CONTRIBUTING`, no agent or editor instruction file, no linting or
  formatting configuration. One commit message of the history refers to "the project formatter", but no formatter
  configuration is tracked.
- Conventions that do apply come from the team's process, not from the repository: English only, Conventional
  Commits with a subject of at most 72 characters, and a body that explains why.
- Observed in the history: commit subjects use a scope naming the package (`feat(domain): ...`,
  `fix(domain): ...`, `test(domain): ...`), and work reaches `main` through merged pull requests.

### 3.3 Code conventions visible in `packages/domain`

- Relative imports carry the `.ts` extension (`import ... from "./Money.ts"`). This is compatible with Node running
  `.ts` files directly and is the form the new package would need (explicit extensions are required when Node runs
  TypeScript sources without a build step).
- Effect is used throughout; failures are tagged errors and operations return `Effect` values, with no
  Promise-based code. The skeleton is expected to follow the same style (see assumption A8).
- `packages/domain` carries its tests next to the sources (`Money.test.ts`) and uses `@effect/vitest`. No test
  runner, script or configuration is declared anywhere in the repository.

### 3.4 Business context

- The skeleton carries no business rule: no money, VAT or commission logic is involved in this request. No
  business acceptance criterion beyond the points of section 2 exists for it.

## 4. Assumptions and open questions

Open questions are for the owner or, where the point is technical, for the design phase to answer and record. None of
them blocks writing the skeleton as the request states it.

### Assumptions

- **A1**: The "(8080)" after `PORT` in the request means the default port when `PORT` is unset. Basis: the request's
  own wording gives one number and no other way to set the port.
- **A2**: `GET /health` runs its `SELECT 1` on each request, not once at startup, so the answer follows the current
  state of the database. Basis: the request says the endpoint answers 200 when the `SELECT 1` works and 503 when it
  does not.
- **A3**: The server starts and serves `GET /health` even when Postgres is unreachable, so that the endpoint can
  answer 503. Basis: a 503 can only be returned by a running server.
- **A4**: "Version 4.1.7" in `package.json` is an exact pin (`4.1.7`), not a range. Basis: the request names a single
  version that the environment provides.
- **A5**: The migrations control table, whatever its name, is bookkeeping of the migration mechanism and is not an
  "application table", so `reset.ts` never deletes its rows. Basis: deleting them would make the next `migrate.ts`
  run re-apply migrations to a schema that already exists.
- **A6**: The three entry points are separate programs, each run by Node directly: `main.ts` serves, `migrate.ts`
  and `reset.ts` run to completion and exit. The request does not say that `main.ts` applies migrations at startup,
  so it does not.
- **A7**: With no migrations present, `migrate.ts` has nothing to apply. Run twice in a row against the same
  database, it ends successfully both times and the second run changes nothing.
- **A8**: The new package follows the Effect style of `packages/domain` (Effect values, tagged errors, no
  Promise-based code), although the request does not say so.

### Open questions

- **Q1 (response contract)**: The request fixes only the status codes of `GET /health`. The response body and content
  type for 200 and for 503 are not stated, nor the behaviour for other paths and other methods (the request says the
  server has a single endpoint, which suggests the framework's default not-found answer). Whether a body must avoid
  revealing database error details is not stated either.
- **Q2 (what counts as "does not work")**: Beyond a rejected `SELECT 1`, the request does not say whether a
  connection that hangs counts as a failure after a timeout, nor what the timeout is.
- **Q3 (`PORT` and the bind address)**: The handling of an invalid `PORT` value (not a number, out of range) and the
  network interface the server binds to are not stated.
- **Q4 (connection variables)**: The request says the connection is configured "only" by `PGHOST`, `PGUSER`,
  `PGPASSWORD` and `PGDATABASE`. It does not say what the port is (Postgres's usual default, 5432, is not stated),
  whether other standard Postgres variables such as `PGPORT` or `PGSSLMODE` may influence the connection, or what
  happens when one of the four variables is missing or `PGPASSWORD` is empty. Some Postgres client libraries read
  the standard `PG*` variables themselves; whether the design must prevent that, to honour "only", is for the design
  phase to decide and record.
- **Q5 (migration source)**: Where migration files live, their naming and ordering rule, their format (SQL files or
  TypeScript modules), and what a migration failure does (stop at the first failure, whether each migration runs in
  a transaction) are not stated. With no tables yet, it is also not stated whether the mechanism needs a placeholder
  migration to be demonstrable.
- **Q6 (concurrent migration)**: The request does not say what happens when two `migrate.ts` runs start at once
  against the same database.
- **Q7 (control table)**: The request offers a migrations control table only "for example". Whether that is the
  mechanism, its name, and whether `@effect/sql-pg` at 4.1.7 or a companion package already offers a migrator the
  design should use, were not verified in this item.
- **Q8 (reset behaviour now)**: "Does nothing but terminates successfully" does not say whether `reset.ts` still
  opens a connection to Postgres at this phase, and so whether it must succeed when the database is unreachable. It
  also does not say how "application tables" are identified once tables exist, nor whether a safeguard against
  running it on a database that should not be wiped is wanted. (A5 covers only the control table.)
- **Q9 (how the programs are run)**: The request does not name the commands or `package.json` scripts that start
  `main.ts`, `migrate.ts` and `reset.ts`, nor the package name in `packages/api/package.json`. The repository has no
  workspaces declaration and no root scripts to extend.
- **Q10 (Node and dependency verification)**: The request says Node 22 runs `.ts` files directly. Node 22 can strip
  types natively, but that behaviour is enabled by default only from a later minor release of Node 22, and it
  supports only syntax that can be erased (for example, no enums). The exact Node 22 version the environment runs,
  and the existence of `effect`, `@effect/platform-node` and `@effect/sql-pg` at 4.1.7 there, are taken from the
  request and were not verified here. The design phase should confirm both before the build starts.
- **Q11 (evidence for criteria that need a database)**: Showing the 200 and 503 behaviour of `GET /health`, the
  idempotence of `migrate.ts` and the success of `reset.ts` requires a running Postgres. The request and the
  repository do not say how a Postgres instance is provided for the build proof, or which values the four variables
  take there.
- **Q12 (tests and type checking)**: The request lists three dependencies and no test or type-checking tooling.
  Whether the build item must add tests for the new package, and with which runner (the existing domain test uses
  `@effect/vitest`), whether a `tsconfig.json` is wanted, and whether those would need dependencies beyond the three
  named, are not stated.
- **Q13 (operational behaviour)**: Logging, graceful shutdown on termination signals and the exit code of `main.ts`
  when it cannot bind its port are not stated. They are treated as not asked until the owner says otherwise.

## 5. Traceability

| Request item | Section of this document | Plan criterion |
|---|---|---|
| Title and opening | 1 | 1 |
| 1. `main.ts`, `PORT`, `GET /health` | 2.1 | 2, 3 |
| 2. `migrate.ts` | 2.2 | 4 |
| 3. `reset.ts` | 2.3 | 5 |
| 4. Postgres variables | 2.4 | 6 |
| 5. Node 22 and dependencies at 4.1.7 | 2.5 | 7 |
| 6. `packages/domain` out of scope | 2.6 | 8 |
| Repository context, assumptions, open questions | 3 and 4 | 9 |
