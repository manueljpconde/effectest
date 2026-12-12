/**
 * Applies the pending migrations: `node src/migrate.ts`. It is safe to run
 * again: migrations already recorded in the control table are not re-applied.
 */
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import { Effect } from "effect";
import { PgLive } from "./Database.ts";
import { migrate } from "./Migrations.ts";

const program = migrate.pipe(
  Effect.tap((applied) => Effect.logInfo(`migrations applied: ${applied.length}`)),
  Effect.provide(PgLive),
);

NodeRuntime.runMain(program);
