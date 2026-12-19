/**
 * The migration mechanism: migrations are numbered effects, applied in id
 * order, and each applied id is recorded in a control table
 * (`effect_sql_migrations`) so that a second run applies nothing.
 */
import { Effect } from "effect";
import { Migrator, SqlClient } from "effect/sql";

/**
 * The migrations of the API, keyed `<id>_<name>`.
 *
 * `1_visits` creates the table of the visit counter. It seeds no row: an empty
 * table is "no visit yet", and the first increment creates the single row
 * (`id = 1`) that holds the total.
 */
export const migrations: Record<string, Effect.Effect<void, unknown, SqlClient.SqlClient>> = {
  "1_visits": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`
      CREATE TABLE visits (
        id    integer PRIMARY KEY CHECK (id = 1),
        total bigint  NOT NULL DEFAULT 0 CHECK (total >= 0)
      )
    `;
  }),
};

/** Applies the pending migrations in id order, in one transaction; applied ids are skipped. */
export const migrate = Migrator.make({})({ loader: Migrator.fromRecord(migrations) });
