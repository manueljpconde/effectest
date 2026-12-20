/**
 * The HTTP server of the API: the routes served by Node on `PORT`.
 */
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import { Config, Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";
import { createServer } from "node:http";
import { Database, PgLive } from "./Database.ts";
import { HealthRoutes } from "./Health.ts";
import { Visits } from "./Visits.ts";
import { VisitsRoutes } from "./VisitsRoutes.ts";

/** The port used when `PORT` is not set. */
const DEFAULT_PORT = 8080;

const NodeServerLive = Layer.unwrap(
  Effect.gen(function* () {
    const port = yield* Config.Port("PORT").pipe(Config.withDefault(DEFAULT_PORT));
    return NodeHttpServer.layer(createServer, { port });
  }),
);

/**
 * The running server. It starts even when Postgres is down, so that
 * `GET /health`, `POST /visits` and `GET /visits` can answer 503: the
 * connection is only used per request.
 */
export const ServerLive = HttpRouter.serve(Layer.mergeAll(HealthRoutes, VisitsRoutes)).pipe(
  Layer.provide(NodeServerLive),
  Layer.provide(Layer.mergeAll(Database.layer, Visits.layer)),
  Layer.provide(PgLive),
);
