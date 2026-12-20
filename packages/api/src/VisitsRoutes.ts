/**
 * The visit counter over HTTP: `POST /visits` counts one visit and
 * `GET /visits` reads the total. Both answer 200 with `{"total": n}`, the total
 * stored in Postgres, and 503 when Postgres does not answer.
 */
import { Effect } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";
import { Visits, type VisitsIncrementError, type VisitsTotalError } from "./Visits.ts";

/** How long the database may take before the route answers 503. */
const VISITS_TIMEOUT = "5 seconds";

/**
 * A handler reports exactly the total `Visits` returned. When Postgres fails
 * or is too slow the answer is 503 with the same plain-text body as
 * `GET /health`, never a made-up total, and nothing was counted because the
 * statement did not complete.
 */
const answer = (stored: Effect.Effect<number, VisitsIncrementError | VisitsTotalError>) =>
  stored.pipe(
    Effect.timeout(VISITS_TIMEOUT),
    Effect.map((total) => HttpServerResponse.jsonUnsafe({ total })),
    Effect.orElseSucceed(() => HttpServerResponse.text("unavailable", { status: 503 })),
  );

/** Registers `POST /visits` and `GET /visits`. */
export const VisitsRoutes = HttpRouter.use(
  Effect.fn(function* (router) {
    const visits = yield* Visits;
    yield* router.add("POST", "/visits", answer(visits.increment));
    yield* router.add("GET", "/visits", answer(visits.total));
  }),
);
