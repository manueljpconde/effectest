/**
 * Deletes the data of the application tables and keeps the schema:
 * `node src/reset.ts`. There are no application tables yet, so it does nothing
 * and ends successfully.
 */
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import { Effect } from "effect";

NodeRuntime.runMain(Effect.void);
