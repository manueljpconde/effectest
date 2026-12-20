# @effectest/api

An Effect 4 HTTP server with a health endpoint and the visit counter, a migration runner and a reset script.

Node 22 runs the `.ts` files directly; there is no build step.

| Command | File | What it does |
|---|---|---|
| `node src/main.ts` | `src/main.ts` | Serves on `PORT` (default 8080): `GET /health` (200 when `SELECT 1` works, 503 when it does not), `POST /visits` (counts one visit, answers 200 `{"total": n}`) and `GET /visits` (answers 200 `{"total": n}`, counts nothing); the two `/visits` routes answer 503 when Postgres is unreachable |
| `node src/migrate.ts` | `src/migrate.ts` | Applies the pending migrations in id order; applied ids are recorded in `effect_sql_migrations`, so a second run applies nothing |
| `node src/reset.ts` | `src/reset.ts` | Deletes the data of the application tables and keeps the schema; the only one is `visits`, so it resets the counter to 0 |

The Postgres connection is read only from `PGHOST`, `PGUSER`, `PGPASSWORD` and `PGDATABASE`.

Migrations are added to the record in `src/Migrations.ts`, keyed `<id>_<name>`.
