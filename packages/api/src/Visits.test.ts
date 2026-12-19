import { PgClient } from "@effect/sql-pg";
import { assert, layer } from "@effect/vitest";
import { Effect, Layer, Redacted } from "effect";
import { inject } from "vitest";
import { migrate } from "./Migrations.ts";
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
});
