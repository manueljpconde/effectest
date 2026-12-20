/**
 * Helpers of the tests that run on a real Postgres. Every test creates its own
 * database through the connection URL that `inject("databaseUrl")` provides,
 * so no test depends on another test's data and no URL is written into the
 * repository.
 */
import { PgClient } from "@effect/sql-pg";
import { Effect, Layer, Redacted } from "effect";
import { SqlClient } from "effect/sql";
import { randomUUID } from "node:crypto";
import { inject } from "vitest";
import { Visits } from "./Visits.ts";

declare module "vitest" {
  interface ProvidedContext {
    databaseUrl: string;
  }
}

/** The `SqlClient` (and `PgClient`) of the database at `url`. */
export const pgAt = (url: string) => PgClient.layer({ url: Redacted.make(url) });

/**
 * Creates an empty database with a name of its own and succeeds with its URL.
 * The database holds no table: the test runs the project's migration.
 */
export const createDatabase = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const name = `visits_${randomUUID().replaceAll("-", "")}`;
  yield* sql.unsafe(`CREATE DATABASE ${name}`);
  const url = new URL(inject("databaseUrl"));
  url.pathname = `/${name}`;
  return url.toString();
}).pipe(Effect.provide(pgAt(inject("databaseUrl"))));

/**
 * The `Visits` service (and the `SqlClient` under it) on a database created
 * for one test. Each call builds a new layer, so no two tests share it.
 */
export const visitsOnOwnDatabase = () =>
  Layer.unwrap(
    Effect.map(createDatabase, (url) => Visits.layer.pipe(Layer.provideMerge(pgAt(url)))),
  );
