/**
 * The reset of the application data: it deletes the rows of the application
 * tables and keeps the schema. The only application table is `visits`: after
 * a reset it is empty, so the next visit counts as the first one. `reset.ts`
 * runs exactly this effect, and the tests run it on their own database.
 */
import { Effect } from "effect";
import { SqlClient } from "effect/sql";

export const resetData = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`DELETE FROM visits`;
});
