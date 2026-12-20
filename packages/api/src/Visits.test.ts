import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { migrate } from "./Migrations.ts";
import { resetData } from "./ResetData.ts";
import { visitsOnOwnDatabase } from "./TestDatabase.ts";
import { Visits } from "./Visits.ts";

// Every test runs on a database created for it alone (see `TestDatabase.ts`),
// so each one starts from an empty database and runs the project's migration.

describe("Visits.increment on a real Postgres", () => {
  it.effect("creates the table, increments twice and the total is 2", () =>
    Effect.gen(function* () {
      // The database holds no `visits` table yet: the project's migration creates it.
      yield* migrate;
      const visits = yield* Visits;

      const first = yield* visits.increment;
      assert.strictEqual(first, 1);

      const second = yield* visits.increment;
      assert.strictEqual(second, 2);
    }).pipe(Effect.provide(visitsOnOwnDatabase())),
  );

  it.effect("reset deletes the visits data, keeps the table and the next increment is 1", () =>
    Effect.gen(function* () {
      yield* migrate;
      const sql = yield* SqlClient.SqlClient;
      const visits = yield* Visits;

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
    }).pipe(Effect.provide(visitsOnOwnDatabase())),
  );

  it.effect("10 parallel increments are all counted: the stored total is 10", () =>
    Effect.gen(function* () {
      yield* migrate;
      const visits = yield* Visits;
      const sql = yield* SqlClient.SqlClient;

      const totals = yield* Effect.all(
        Array.from({ length: 10 }, () => visits.increment),
        { concurrency: "unbounded" },
      );
      // Each increment answers the total it stored: 1 to 10, each exactly once.
      assert.deepStrictEqual(
        [...totals].sort((a, b) => a - b),
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      );

      const stored = yield* sql<{ readonly total: string | number }>`
        SELECT total FROM visits WHERE id = 1
      `;
      assert.strictEqual(Number(stored[0]?.total), 10);
      assert.strictEqual(yield* visits.total, 10);
    }).pipe(Effect.provide(visitsOnOwnDatabase())),
  );
});

describe("Visits.total on a real Postgres", () => {
  it.effect("is 0 before the first visit, then 1 and 2 after one and two increments", () =>
    Effect.gen(function* () {
      yield* migrate;
      const visits = yield* Visits;

      assert.strictEqual(yield* visits.total, 0);
      assert.strictEqual(yield* visits.increment, 1);
      assert.strictEqual(yield* visits.total, 1);
      assert.strictEqual(yield* visits.increment, 2);
      assert.strictEqual(yield* visits.total, 2);
    }).pipe(Effect.provide(visitsOnOwnDatabase())),
  );

  it.effect("counts nothing: two reads agree and the next increment is that total plus one", () =>
    Effect.gen(function* () {
      yield* migrate;
      const visits = yield* Visits;
      const sql = yield* SqlClient.SqlClient;

      yield* visits.increment;
      yield* visits.increment;

      const first = yield* visits.total;
      const second = yield* visits.total;
      assert.strictEqual(first, 2);
      assert.strictEqual(second, 2);
      assert.strictEqual(yield* visits.increment, 3);

      // Reading an empty counter does not create the row either.
      yield* resetData;
      assert.strictEqual(yield* visits.total, 0);
      const rows = yield* sql<{ readonly n: string | number }>`SELECT count(*) AS n FROM visits`;
      assert.strictEqual(Number(rows[0]?.n), 0);
    }).pipe(Effect.provide(visitsOnOwnDatabase())),
  );
});
