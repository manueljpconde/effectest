/**
 * The visit counter, persisted in Postgres: one row of the `visits` table
 * holds the running total, and `increment` is the only way the API changes it.
 */
import { Context, Effect, Layer, Schema } from "effect";
import { SqlClient } from "effect/sql";

/** The statement that persists a visit did not succeed: the database is unreachable or refused the write. */
export class VisitsIncrementError extends Schema.TaggedError<VisitsIncrementError>()(
  "VisitsIncrementError",
  { message: Schema.String },
) {}

/** What the API may ask of the visit counter. */
export interface VisitsService {
  /** Counts one visit and succeeds with the total stored in Postgres after it. */
  readonly increment: Effect.Effect<number, VisitsIncrementError>;
}

export class Visits extends Context.Service<Visits, VisitsService>()("effectest/api/Visits") {
  static readonly layer = Layer.effect(
    Visits,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      // One atomic statement: it creates the singleton row on the first visit
      // and increments it afterwards, and returns the total it stored. There is
      // no separate read, so concurrent calls are all counted.
      const increment = sql<{ readonly total: string | number }>`
        INSERT INTO visits (id, total) VALUES (1, 1)
        ON CONFLICT (id) DO UPDATE SET total = visits.total + 1
        RETURNING total
      `.pipe(
        Effect.mapError(() => new VisitsIncrementError({ message: "the visit could not be persisted" })),
        Effect.flatMap((rows) => {
          // The upsert returns the row on every success; anything else breaks
          // the statement's contract and is a defect, never a made-up total.
          const row = rows[0];
          if (row === undefined) {
            return Effect.die(new Error("the visits upsert returned no row"));
          }
          // Postgres sends `bigint` as a string; the value is the stored total.
          const total = Number(row.total);
          return Number.isSafeInteger(total)
            ? Effect.succeed(total)
            : Effect.die(new Error("the stored visit total is not a safe integer"));
        }),
        Effect.withSpan("Visits.increment"),
      );

      return Visits.of({ increment });
    }),
  );
}
