import { PgClient } from "@effect/sql-pg";
import { assert, layer } from "@effect/vitest";
import { Effect, Layer, Redacted } from "effect";
import { SqlClient } from "effect/sql";
import { inject } from "vitest";
import { migrate } from "./Migrations.ts";
import { resetData } from "./ResetData.ts";
import { Visits } from "./Visits.ts";

declare module "vitest" {
  interface ProvidedContext {
    databaseUrl: string;
  }
}

/**
 * The test's own database: the URL comes from `inject("databaseUrl")`, never
 * from the repository, and the `Visits` service runs on a `SqlClient` built
 * from it instead of `PgLive`.
 */
const VisitsTest = Visits.layer.pipe(
  Layer.provideMerge(PgClient.layer({ url: Redacted.make(inject("databaseUrl")) })),
);

layer(VisitsTest)("Visits.increment on a real Postgres", (it) => {
  it.effect("creates the table, increments twice and the total is 2", () =>
    Effect.gen(function* () {
      // The database holds no `visits` table yet: the project's migration creates it.
      yield* migrate;
      const visits = yield* Visits;

      const first = yield* visits.increment;
      assert.strictEqual(first, 1);

      const second = yield* visits.increment;
      assert.strictEqual(second, 2);
    }),
  );

  it.effect("reset deletes the visits data, keeps the table and the next increment is 1", () =>
    Effect.gen(function* () {
      yield* migrate;
      const sql = yield* SqlClient.SqlClient;
      const visits = yield* Visits;

      // Start from an empty counter, whatever an earlier test left in the shared database.
      yield* resetData;
      const first = yield* visits.increment;
      assert.strictEqual(first, 1);

      // The same effect `reset.ts` runs, on the migrated database.
      yield* resetData;

      const tables = yield* sql<{ readonly n: string | number }>`
        SELECT count(*) AS n FROM information_schema.tables
        WHERE table_schema = current_schema() AND table_name = 'visits'
      `;
      assert.strictEqual(Number(tables[0]?.n), 1);

      const rows = yield* sql<{ readonly n: string | number }>`SELECT count(*) AS n FROM visits`;
      assert.strictEqual(Number(rows[0]?.n), 0);

      const afterReset = yield* visits.increment;
      assert.strictEqual(afterReset, 1);
    }),
  );
});
