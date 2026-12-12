/**
 * The only route of the API: `GET /health`.
 */
import { Effect } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";
import { Database } from "./Database.ts";

/** How long `SELECT 1` may take before the endpoint answers 503. */
const PING_TIMEOUT = "5 seconds";

/**
 * Answers 200 when `SELECT 1` works through `@effect/sql-pg` and 503 when it
 * does not (the query fails, the connection is refused or it takes too long).
 * The query runs on every request, so the answer follows the database.
 */
export const HealthRoutes = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const database = yield* Database;
    const health = database.ping.pipe(
      Effect.timeout(PING_TIMEOUT),
      Effect.as(HttpServerResponse.text("ok")),
      Effect.catch(() => Effect.succeed(HttpServerResponse.text("unavailable", { status: 503 }))),
    );
    yield* router.add("GET", "/health", health);
  }),
);
