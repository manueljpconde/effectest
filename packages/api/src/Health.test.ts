import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import { assert, layer } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { HttpClient, HttpRouter } from "effect/http";
import { Database, DatabaseDown } from "./Database.ts";
import { HealthRoutes } from "./Health.ts";

/** The real routes on a test server, with `SELECT 1` replaced by `ping`. */
const serverWith = (ping: Effect.Effect<void, DatabaseDown>) =>
  HttpRouter.serve(HealthRoutes).pipe(
    Layer.provide(Layer.succeed(Database)(Database.of({ ping }))),
    Layer.provideMerge(NodeHttpServer.layerTest),
  );

layer(serverWith(Effect.void))("GET /health when SELECT 1 works", (it) => {
  it.effect("responds 200", () =>
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient;
      const response = yield* client.get("/health");
      assert.strictEqual(response.status, 200);
    }),
  );

  it.effect("has no other endpoint", () =>
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient;
      const other = yield* client.get("/");
      assert.strictEqual(other.status, 404);
      const wrongMethod = yield* client.post("/health");
      assert.strictEqual(wrongMethod.status, 404);
    }),
  );
});

const unavailable = Effect.fail(new DatabaseDown({ message: "connection refused" }));

layer(serverWith(unavailable))("GET /health when SELECT 1 fails", (it) => {
  it.effect("responds 503", () =>
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient;
      const response = yield* client.get("/health");
      assert.strictEqual(response.status, 503);
    }),
  );
});
