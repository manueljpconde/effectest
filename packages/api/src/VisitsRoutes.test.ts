import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import { assert, describe, it } from "@effect/vitest";
import { Context, Effect, Layer, Ref } from "effect";
import { HttpClient, HttpRouter } from "effect/http";
import { migrate } from "./Migrations.ts";
import { createDatabase, pgAt, unreachableUrl } from "./TestDatabase.ts";
import { Visits, VisitsIncrementError, VisitsTotalError, type VisitsService } from "./Visits.ts";
import { VisitsRoutes } from "./VisitsRoutes.ts";

/** The real routes on a test server, over the given `Visits` implementation. */
const serverOver = (visits: Layer.Layer<Visits>) =>
  HttpRouter.serve(VisitsRoutes).pipe(
    Layer.provide(visits),
    Layer.provideMerge(NodeHttpServer.layerTest),
  );

/** The real `Visits` SQL statements over a real `PgClient` connected to `url`. */
const serverOnDatabase = (url: string) => serverOver(Visits.layer.pipe(Layer.provide(pgAt(url))));

/** A request must be answered within this time: an unreachable Postgres never hangs it open-endedly. */
const ANSWER_BOUND = "3 seconds";

describe("the visit routes over a stubbed Visits", () => {
  it.effect("POST /visits answers 200 with the total increment stored", () =>
    Effect.gen(function* () {
      const calls = yield* Ref.make(0);
      const visits = Visits.of({
        increment: Ref.update(calls, (n) => n + 1).pipe(Effect.as(1)),
        total: Effect.succeed(99),
      });
      yield* Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        const response = yield* client.post("/visits");
        assert.strictEqual(response.status, 200);
        assert.deepStrictEqual(yield* response.json, { total: 1 });
      }).pipe(Effect.provide(serverOver(Layer.succeed(Visits)(visits))));
      assert.strictEqual(yield* Ref.get(calls), 1);
    }),
  );

  it.effect("GET /visits answers 200 with the total read and counts nothing", () =>
    Effect.gen(function* () {
      const calls = yield* Ref.make(0);
      const visits = Visits.of({
        increment: Ref.update(calls, (n) => n + 1).pipe(Effect.as(99)),
        total: Effect.succeed(1),
      });
      yield* Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        const response = yield* client.get("/visits");
        assert.strictEqual(response.status, 200);
        assert.deepStrictEqual(yield* response.json, { total: 1 });
      }).pipe(Effect.provide(serverOver(Layer.succeed(Visits)(visits))));
      assert.strictEqual(yield* Ref.get(calls), 0);
    }),
  );

  it.effect("GET /visits on the empty counter answers 200 with a total of 0", () =>
    Effect.gen(function* () {
      const visits = Visits.of({ increment: Effect.succeed(1), total: Effect.succeed(0) });
      yield* Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        const response = yield* client.get("/visits");
        assert.strictEqual(response.status, 200);
        assert.deepStrictEqual(yield* response.json, { total: 0 });
      }).pipe(Effect.provide(serverOver(Layer.succeed(Visits)(visits))));
    }),
  );

  it.effect("both routes answer 503 with no total when Visits fails", () =>
    Effect.gen(function* () {
      const visits = Visits.of({
        increment: Effect.fail(new VisitsIncrementError({ message: "connection refused" })),
        total: Effect.fail(new VisitsTotalError({ message: "connection refused" })),
      });
      yield* Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        const posted = yield* client.post("/visits");
        assert.strictEqual(posted.status, 503);
        assert.strictEqual(yield* posted.text, "unavailable");
        const read = yield* client.get("/visits");
        assert.strictEqual(read.status, 503);
        assert.strictEqual(yield* read.text, "unavailable");
      }).pipe(Effect.provide(serverOver(Layer.succeed(Visits)(visits))));
    }),
  );

  it.effect("only POST and GET are served on /visits", () =>
    Effect.gen(function* () {
      const visits = Visits.of({ increment: Effect.succeed(1), total: Effect.succeed(0) });
      yield* Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        const deleted = yield* client.del("/visits");
        assert.strictEqual(deleted.status, 404);
      }).pipe(Effect.provide(serverOver(Layer.succeed(Visits)(visits))));
    }),
  );
});

describe("the visit routes on a real Postgres", () => {
  it.effect("the total survives a restart of the API: a new server reads what the first stored", () =>
    Effect.gen(function* () {
      const url = yield* createDatabase;
      yield* migrate.pipe(Effect.provide(pgAt(url)));

      // First instance of the API: counts three visits, then stops with its connections.
      yield* Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        for (const expected of [1, 2, 3]) {
          const response = yield* client.post("/visits");
          assert.strictEqual(response.status, 200);
          assert.deepStrictEqual(yield* response.json, { total: expected });
        }
      }).pipe(Effect.provide(serverOnDatabase(url)));

      // Second instance, a fresh `Visits` layer and a fresh server on the same database.
      yield* Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        const read = yield* client.get("/visits");
        assert.strictEqual(read.status, 200);
        assert.deepStrictEqual(yield* read.json, { total: 3 });
        const next = yield* client.post("/visits");
        assert.strictEqual(next.status, 200);
        assert.deepStrictEqual(yield* next.json, { total: 4 });
      }).pipe(Effect.provide(serverOnDatabase(url)));
    }),
  );

  it.effect("10 parallel POST /visits are all counted: GET /visits then answers 10", () =>
    Effect.gen(function* () {
      const url = yield* createDatabase;
      yield* migrate.pipe(Effect.provide(pgAt(url)));

      yield* Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        const responses = yield* Effect.all(
          Array.from({ length: 10 }, () => client.post("/visits")),
          { concurrency: "unbounded" },
        );
        assert.isTrue(responses.every((response) => response.status === 200));
        const read = yield* client.get("/visits");
        assert.strictEqual(read.status, 200);
        assert.deepStrictEqual(yield* read.json, { total: 10 });
      }).pipe(Effect.provide(serverOnDatabase(url)));
    }),
  );
});

describe("the visit routes when Postgres does not answer", () => {
  it.effect("both routes answer 503 within the bound and the server keeps answering", () =>
    Effect.gen(function* () {
      const url = yield* unreachableUrl;
      yield* Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        const posted = yield* client.post("/visits").pipe(Effect.timeout(ANSWER_BOUND));
        assert.strictEqual(posted.status, 503);
        const read = yield* client.get("/visits").pipe(Effect.timeout(ANSWER_BOUND));
        assert.strictEqual(read.status, 503);
        // The process stayed up: a later request is still answered.
        const again = yield* client.post("/visits").pipe(Effect.timeout(ANSWER_BOUND));
        assert.strictEqual(again.status, 503);
      }).pipe(Effect.provide(serverOnDatabase(url)));
    }),
  );

  it.effect("a 503 counts nothing and both routes recover without a restart", () =>
    Effect.gen(function* () {
      const url = yield* createDatabase;
      yield* migrate.pipe(Effect.provide(pgAt(url)));
      const down = yield* unreachableUrl;
      // One running server whose Postgres the test moves between the test's
      // own database and an address where nothing listens.
      const reachable = yield* Ref.make(true);
      const switched = Layer.effect(
        Visits,
        Effect.gen(function* () {
          const onDatabase = Context.get(
            yield* Layer.build(Visits.layer.pipe(Layer.provide(pgAt(url)))),
            Visits,
          );
          const onNothing = Context.get(
            yield* Layer.build(Visits.layer.pipe(Layer.provide(pgAt(down)))),
            Visits,
          );
          const target = Effect.map(Ref.get(reachable), (up) => (up ? onDatabase : onNothing));
          return Visits.of({
            increment: Effect.flatMap(target, (visits) => visits.increment),
            total: Effect.flatMap(target, (visits) => visits.total),
          } satisfies VisitsService);
        }),
      );

      yield* Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        const post = client.post("/visits").pipe(Effect.timeout(ANSWER_BOUND));
        const get = client.get("/visits").pipe(Effect.timeout(ANSWER_BOUND));

        // Reachable: seed a known total of 2.
        const first = yield* post;
        assert.deepStrictEqual(yield* first.json, { total: 1 });
        const second = yield* post;
        assert.deepStrictEqual(yield* second.json, { total: 2 });

        // Down: both routes answer 503.
        yield* Ref.set(reachable, false);
        assert.strictEqual((yield* post).status, 503);
        assert.strictEqual((yield* get).status, 503);

        // Back: the total is still 2, so the 503 POST counted nothing, and
        // the same server counts the next visit as 3.
        yield* Ref.set(reachable, true);
        const read = yield* get;
        assert.strictEqual(read.status, 200);
        assert.deepStrictEqual(yield* read.json, { total: 2 });
        const third = yield* post;
        assert.strictEqual(third.status, 200);
        assert.deepStrictEqual(yield* third.json, { total: 3 });
      }).pipe(Effect.provide(serverOver(switched)));
    }),
  );
});
