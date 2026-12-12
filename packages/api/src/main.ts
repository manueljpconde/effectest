/**
 * Entry point of the API server: `node src/main.ts`.
 */
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import { Layer } from "effect";
import { ServerLive } from "./Server.ts";

NodeRuntime.runMain(Layer.launch(ServerLive));
