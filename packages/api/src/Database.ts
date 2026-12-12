/**
 * The Postgres connection of the API: one `PgClient` configured from the four
 * `PG*` variables and nothing else, and a small service the endpoints use to
 * ask whether the database answers.
 */
import { PgClient } from "@effect/sql-pg";
import { Config, Context, Effect, Layer, Schema } from "effect";
import { SqlClient } from "effect/sql";

/** How long a connection attempt may take before the database counts as unreachable. */
const CONNECT_TIMEOUT = "2 seconds";

/**
 * The `SqlClient` (and `PgClient`) backed by Postgres. The host, user, password
 * and database come from `PGHOST`, `PGUSER`, `PGPASSWORD` and `PGDATABASE`; no
 * other variable, URL or file is read.
 */
export const PgLive = Layer.unwrap(
  Effect.gen(function* () {
    const host = yield* Config.String("PGHOST");
    const username = yield* Config.String("PGUSER");
    const password = yield* Config.Redacted("PGPASSWORD");
    const database = yield* Config.String("PGDATABASE");
    return PgClient.layer({ host, username, password, database, connectTimeout: CONNECT_TIMEOUT });
  }),
);

/** `SELECT 1` did not succeed: the database is unreachable or refused the query. */
export class DatabaseDown extends Schema.TaggedError<DatabaseDown>()("DatabaseDown", {
  message: Schema.String,
}) {}

/** What the endpoints may ask of the database. */
export interface DatabaseService {
  /** Succeeds when `SELECT 1` works through the SQL client. */
  readonly ping: Effect.Effect<void, DatabaseDown>;
}

export class Database extends Context.Service<Database, DatabaseService>()(
  "effectest/api/Database",
) {
  static readonly layer = Layer.effect(
    Database,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const ping = sql`SELECT 1`.pipe(
        Effect.asVoid,
        Effect.mapError(() => new DatabaseDown({ message: "SELECT 1 failed" })),
      );
      return Database.of({ ping });
    }),
  );
}
