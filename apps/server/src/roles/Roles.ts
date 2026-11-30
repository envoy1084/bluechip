// A process of a role: the platform, the features' services, what the role hosts, and HTTP on `PORT` (the API for
// `api`, health alone for the others, which Swarm and the load balancer check). `all` is every role in one process.
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as Chat from "effect/chat/Chat"
import * as Config from "effect/Config"
import * as HttpRouter from "effect/http/HttpRouter"
import * as Layer from "effect/Layer"
import { createServer } from "node:http"
import type { Role } from "../config/Role.ts"
import { Analytics } from "../modules/analytics/Analytics.ts"
import { AssistantModels } from "../modules/assistant/AssistantModels.ts"
import { StreamSlots } from "../modules/events/StreamSlots.ts"
import { ReferencePrices } from "../modules/market/ReferencePrices.ts"
import { PlatformLive } from "../Platform.ts"
import { Embeddings } from "../platform/embeddings/Embeddings.ts"
import { HealthRoutes } from "../platform/http/Health.ts"
import { Keys } from "../platform/keys/Keys.ts"
import { ObjectStorage } from "../platform/storage/ObjectStorage.ts"
import { ApiRoutes } from "./Api.ts"
import { ControlLive } from "./Control.ts"
import { FeaturesLive } from "./Features.ts"
import { AssistantLive, AutomationsLive, NotifyLive, TradingLive } from "./Workers.ts"

/** What a role hosts beyond the features' services. */
export const hosted = (role: Role) => {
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

/** The routes a role serves: the API for `api` (and `all`), health alone for the others. */
export const routesOf = (role: Role) => role === "api" || role === "all" ? ApiRoutes : HealthRoutes

/**
 * What the features' services need beyond the platform, in production: the chain's prices (cached 15 s), the
 * assistant's models and the embedder, product analytics, the chat router, live streams' slots, the keys agents' and
 * guards' keys are sealed with, and object storage for exports.
 */
const AdaptersLive = Layer.mergeAll(
  ReferencePrices.layer,
  AssistantModels.layer,
  Embeddings.layer,
  Analytics.layer,
  Chat.layer,
  StreamSlots.layer,
  Keys.layer,
  ObjectStorage.layerS3
)

/** The process for `role`. */
export const roleLayer = (role: Role) =>
  Layer.mergeAll(
    // No log line per request: failed requests are logged by `RequestTelemetryMiddleware`, the rest are in the traces.
    HttpRouter.serve(routesOf(role), { disableLogger: true }).pipe(
      Layer.provide(NodeHttpServer.layerConfig(createServer, {
        port: Config.Port("PORT").pipe(Config.withDefault(8080)),
        // Live streams never finish on their own; cut them quickly on shutdown so clients reconnect to the next process.
        gracefulShutdownTimeout: Config.succeed("2 seconds")
      }))
    ),
    hosted(role)
  ).pipe(
    Layer.provide(FeaturesLive),
    Layer.provide(AdaptersLive),
    Layer.provide(PlatformLive)
  )
