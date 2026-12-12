/**
 * Entry point of the API server: `node src/main.ts`.
 */
import { NodeRuntime } from "@effect/platform-node";
import { Layer } from "effect";
import { ServerLive } from "./Server.ts";

NodeRuntime.runMain(Layer.launch(ServerLive));
