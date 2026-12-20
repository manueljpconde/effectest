/**
 * The visit counter, persisted in Postgres: one row of the `visits` table
 * holds the running total, `increment` is the only way the API changes it and
 * `total` only reads it.
 */
import { Context, Effect, Layer, Schema } from "effect";
import { SqlClient } from "effect/sql";

/** The statement that persists a visit failed: the database is unreachable or refused it. */
export class VisitsIncrementError extends Schema.TaggedError<VisitsIncrementError>()(
  "VisitsIncrementError",
  { message: Schema.String },
) {}

/** The statement that reads the total failed: the database is unreachable or refused it. */
export class VisitsTotalError extends Schema.TaggedError<VisitsTotalError>()("VisitsTotalError", {
  message: Schema.String,
}) {}

/** What the API may ask of the visit counter. */
export interface VisitsService {
  /** Counts one visit and succeeds with the total stored in Postgres after it. */
  readonly increment: Effect.Effect<number, VisitsIncrementError>;
  /** Succeeds with the total stored in Postgres, `0` before the first visit. Counts nothing. */
  readonly total: Effect.Effect<number, VisitsTotalError>;
}

/**
 * Postgres sends `bigint` as a string; the value is the stored total. A value
 * that is not a safe integer breaks the table's contract and is a defect,
 * never a made-up total.
 */
const decodeTotal = (value: string | number): Effect.Effect<number> => {
  const total = Number(value);
  return Number.isSafeInteger(total)
    ? Effect.succeed(total)
    : Effect.die(new Error("the stored visit total is not a safe integer"));
};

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
        Effect.mapError((error) => new VisitsIncrementError({ message: error.message })),
        Effect.flatMap((rows) => {
          // The upsert returns the row on every success; anything else breaks
          // the statement's contract and is a defect, never a made-up total.
          const row = rows[0];
          if (row === undefined) {
            return Effect.die(new Error("the visits upsert returned no row"));
          }
          return decodeTotal(row.total);
        }),
        Effect.withSpan("Visits.increment"),
      );

      // One read, no write: an empty table is the counter before the first
      // visit, whose total is 0.
      const total = sql<{ readonly total: string | number }>`
        SELECT total FROM visits WHERE id = 1
      `.pipe(
        Effect.mapError((error) => new VisitsTotalError({ message: error.message })),
        Effect.flatMap((rows) => {
          const row = rows[0];
          return row === undefined ? Effect.succeed(0) : decodeTotal(row.total);
        }),
        Effect.withSpan("Visits.total"),
      );

      return Visits.of({ increment, total });
    }),
  );
}
