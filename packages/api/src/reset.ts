/**
 * Deletes the data of the application tables and keeps the schema:
 * `node src/reset.ts`. The only application table is `visits`: after a reset
 * it is empty, so the next visit counts as the first one.
 */
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { PgLive } from "./Database.ts";

const program = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`DELETE FROM visits`;
}).pipe(Effect.provide(PgLive));

NodeRuntime.runMain(program);
