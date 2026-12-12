/**
 * The migration mechanism: migrations are numbered effects, applied in id
 * order, and each applied id is recorded in a control table
 * (`effect_sql_migrations`) so that a second run applies nothing.
 */
import type { Effect } from "effect";
import { Migrator, type SqlClient } from "effect/sql";

/**
 * The migrations of the API, keyed `<id>_<name>`. There are no tables yet, so
 * the record is empty: running the migrator only creates the control table.
 */
export const migrations: Record<string, Effect.Effect<void, unknown, SqlClient.SqlClient>> = {};

/** Applies the pending migrations in id order, in one transaction; applied ids are skipped. */
export const migrate = Migrator.make({})({ loader: Migrator.fromRecord(migrations) });
