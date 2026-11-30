// The server as the browser suite (`apps/e2e`) runs it: every role in one process (`ROLE=all`, as `src/main.ts`), on
// market data at the devnet's prices (`AlpacaFromChain`), the assistant's recorded models (`RecordedModel`), the
// deterministic embedder and no analytics, with routes of its own for what a browser can't arrange:
//
// - `POST /e2e/replies` records the model's replies a test is about to ask for (a JSON array of `Reply`).
// - `POST /e2e/expire` runs the agents' expiry cron for one user (`{ userId, at }`) as if the server's clock read `at`
//   (ISO 8601), the way `AgentExpiry.test.ts` does.
// - `POST /e2e/admins` adds an admin (`{ name, role }`) and answers its id, a one-time enrollment code and a session's
//   token (the `bluechip_admin` cookie), as `src/bin/admin.ts add`, `invite` and `session` do from the server's host.
//
// With `BLUECHIP_E2E_LIVE=1` the assistant runs on Anthropic's models instead (`ANTHROPIC_API_KEY`), for the suite's
// opt-in live smoke test, and replies can't be recorded. Configured by the environment like `src/main.ts`.
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import type { UserId } from "@bluechip/domain/Ids"
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import * as Chat from "effect/chat/Chat"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as TestClock from "effect/testing/TestClock"
import { createServer } from "node:http"
import { AppConfig } from "../../src/config/AppConfig.ts"
import { LoggingLive } from "../../src/config/Logging.ts"
import { AdminAuth } from "../../src/modules/admin/AdminAuth.ts"
import { Agents } from "../../src/modules/agents/Agents.ts"
import { Analytics } from "../../src/modules/analytics/Analytics.ts"
import { AssistantModels } from "../../src/modules/assistant/AssistantModels.ts"
import { AuditLog } from "../../src/modules/audit/AuditLog.ts"
import { StreamSlots } from "../../src/modules/events/StreamSlots.ts"
import { MarketPrices } from "../../src/modules/market/MarketPrices.ts"
import { ReferencePrices } from "../../src/modules/market/ReferencePrices.ts"
import { Database } from "../../src/platform/db/Database.ts"
import { Embeddings } from "../../src/platform/embeddings/Embeddings.ts"
import { EngineLive } from "../../src/platform/engine/Engine.ts"
import { EventConsumers } from "../../src/platform/eventlog/EventConsumers.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { EventPartitions } from "../../src/platform/eventlog/Partitions.ts"
import { Keys } from "../../src/platform/keys/Keys.ts"
import { LiveEvents } from "../../src/platform/live/LiveEvents.ts"
import { RateLimiterLive } from "../../src/platform/ratelimit/RateLimits.ts"
import { Slots } from "../../src/platform/slots/Slots.ts"
import { ObjectStorage } from "../../src/platform/storage/ObjectStorage.ts"
import { Switches } from "../../src/platform/switches/Switches.ts"
import { TelemetryConfig } from "../../src/platform/telemetry/TelemetryConfig.ts"
import { ValkeyLive } from "../../src/platform/valkey/Valkey.ts"
import { ApiRoutes } from "../../src/roles/Api.ts"
import { FeaturesLive } from "../../src/roles/Features.ts"
import { hosted } from "../../src/roles/Roles.ts"
import { RecordedModel, type Reply } from "../utils/RecordedModel.ts"
import { AlpacaFromChain } from "./AlpacaFromChain.ts"

const live = process.env["BLUECHIP_E2E_LIVE"] === "1"

const RepliesRoute = Layer.unwrap(Effect.gen(function*() {
  const recorded = yield* RecordedModel
  return HttpRouter.add("POST", "/e2e/replies", (request) =>
    Effect.gen(function*() {
      const replies = (yield* Effect.orDie(request.json)) as unknown as ReadonlyArray<Reply>
      yield* recorded.record(...replies)
      return HttpServerResponse.empty({ status: 204 })
    }))
}))

const ExpireRoute = Layer.unwrap(Effect.gen(function*() {
  const agents = yield* Agents
  return HttpRouter.add("POST", "/e2e/expire", (request) =>
    Effect.gen(function*() {
      const { at, userId } = (yield* Effect.orDie(request.json)) as unknown as {
        readonly userId: UserId
        readonly at: string
      }
      yield* Effect.gen(function*() {
        yield* TestClock.setTime(new Date(at).getTime())
        yield* agents.expire({ userId })
      }).pipe(Effect.provide(TestClock.layer()))
      return HttpServerResponse.empty({ status: 204 })
    }))
}))

const AdminsRoute = Layer.unwrap(Effect.gen(function*() {
  const auth = yield* AdminAuth
  return HttpRouter.add("POST", "/e2e/admins", (request) =>
    Effect.gen(function*() {
      const { name, role } = (yield* Effect.orDie(request.json)) as unknown as {
        readonly name: string
        readonly role: "admin" | "support"
      }
      const id = yield* auth.add(name, role)
      const { code } = yield* Effect.orDie(auth.invite(id))
      const { token } = yield* auth.open(id)
      return yield* HttpServerResponse.json({ id, code, token })
    }))
}))

const Routes = Layer.mergeAll(ApiRoutes, RepliesRoute, ExpireRoute, AdminsRoute)

// `Platform.ts`'s platform, with Alpaca answering from the chain.
const Platform = Layer.mergeAll(AuditLog.layer, EventPartitions.layer).pipe(
  Layer.provideMerge(Layer.mergeAll(
    LiveEvents.layer,
    Switches.layer,
    RateLimiterLive,
    Slots.layer,
    MarketPrices.layer,
    EventLog.layer,
    EventConsumers.layer
  )),
  Layer.provideMerge(Layer.mergeAll(Database.layer, ValkeyLive, EngineLive, AlpacaFromChain, FetchHttpClient.layer)),
  Layer.provideMerge(Layer.mergeAll(ChainClient.layer, ChainDeployment.layer, AppConfig.layer, TelemetryConfig.layer)),
  Layer.provide(LoggingLive)
)

// `Roles.ts`'s adapters, with the recorded models (or Anthropic's), the test embedder and no analytics.
const Adapters = Layer.mergeAll(
  ReferencePrices.layer,
  RecordedModel.layer,
  // Later layers win: live, the assistant's models are Anthropic's, and recorded replies go unread.
  live ? AssistantModels.layer : Layer.empty,
  Embeddings.layerTest,
  Analytics.layerNoop,
  Chat.layer,
  StreamSlots.layer,
  Keys.layer,
  ObjectStorage.layerS3
)

const server = Layer.mergeAll(
  HttpRouter.serve(Routes, { disableLogger: true }).pipe(
    Layer.provide(NodeHttpServer.layerConfig(createServer, {
      port: Config.Port("PORT").pipe(Config.withDefault(8080)),
      gracefulShutdownTimeout: Config.succeed("2 seconds")
    }))
  ),
  hosted("all")
).pipe(
  Layer.provide(FeaturesLive),
  Layer.provideMerge(Adapters),
  Layer.provide(Platform)
)

NodeRuntime.runMain(Layer.launch(server))
