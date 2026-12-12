# @effectest/api

Skeleton of the API: an Effect 4 HTTP server with one Postgres-backed endpoint, a migration runner and a
reset script. It has no business functionality yet.

Node 22 runs the `.ts` files directly; there is no build step.

| Command | File | What it does |
|---|---|---|
| `node src/main.ts` | `src/main.ts` | Serves `GET /health` on `PORT` (default 8080): 200 when `SELECT 1` works, 503 when it does not |
| `node src/migrate.ts` | `src/migrate.ts` | Applies the pending migrations in id order; applied ids are recorded in `effect_sql_migrations`, so a second run applies nothing |
| `node src/reset.ts` | `src/reset.ts` | Deletes the data of the application tables and keeps the schema; there are none yet, so it only ends successfully |

The Postgres connection is read only from `PGHOST`, `PGUSER`, `PGPASSWORD` and `PGDATABASE`.

Migrations are added to the record in `src/Migrations.ts`, keyed `<id>_<name>`.
