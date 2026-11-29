// A process of a role: the platform, what the role hosts, and HTTP on `PORT` (the API for `api`, health alone for the
// others, which Swarm and the load balancer check). `all` is every role in one process.
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as Config from "effect/Config"
import * as HttpRouter from "effect/http/HttpRouter"
import * as Layer from "effect/Layer"
import { createServer } from "node:http"
import type { Role } from "../config/Role.ts"
import { PlatformLive } from "../Platform.ts"
import { HealthRoutes } from "../platform/http/Health.ts"
import { Keys } from "../platform/keys/Keys.ts"
import { ObjectStorage } from "../platform/storage/ObjectStorage.ts"
import { ApiRoutes } from "./Api.ts"
import { ControlLive } from "./Control.ts"
import { AssistantLive, AutomationsLive, NotifyLive, TradingLive } from "./Workers.ts"

// What a role hosts beyond the platform.
const hosted = (role: Role) => {
  switch (role) {
    case "all":
      return Layer.mergeAll(TradingLive, AutomationsLive, AssistantLive, NotifyLive, ControlLive)
    case "api":
      return Layer.empty
    case "trading":
      return TradingLive
    case "automations":
      return AutomationsLive
    case "assistant":
      return AssistantLive
    case "notify":
      return NotifyLive
    case "control":
      return ControlLive
  }
}

const http = <E, R>(routes: Layer.Layer<never, E, R>) =>
  // No log line per request: failed requests are logged by `RequestTelemetryMiddleware`, the rest are in the traces.
  HttpRouter.serve(routes, { disableLogger: true }).pipe(
    Layer.provide(NodeHttpServer.layerConfig(createServer, {
      port: Config.Port("PORT").pipe(Config.withDefault(8080)),
      // Live streams never finish on their own; cut them quickly on shutdown so clients reconnect to the next process.
      gracefulShutdownTimeout: Config.succeed("2 seconds")
    }))
  )

/** The process for `role`. */
export const roleLayer = (role: Role) => {
  const serves = role === "api" || role === "all"
  const signs = role === "trading" || role === "control" || role === "all"
  return Layer.mergeAll(serves ? http(ApiRoutes) : http(HealthRoutes), hosted(role)).pipe(
    // Object storage where exports are served, keys where operations are signed: each role holds only its own.
    Layer.provide(serves ? ObjectStorage.layerS3 : Layer.empty),
    Layer.provide(signs ? Keys.layer : Layer.empty),
    Layer.provide(PlatformLive)
  )
}
