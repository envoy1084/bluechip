// The server in a test: every route the web app calls, served in memory (`NodeHttpServer.layerTest`), on the app's
// services wired as in production, over the test stores, this worker's devnet and a runner of the engine of the
// server's own. Market data is `TestAlpaca`'s, embeddings are the test embedder's, analytics go nowhere, and the
// assistant has no model (trading tests never ask it). Schedules and watchers are off (`SCHEDULES_ENABLED`), so tests
// run each sweep for their own user.
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as Chat from "effect/chat/Chat"
import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpRouter from "effect/http/HttpRouter"
import * as Layer from "effect/Layer"
import { ApiRoutes } from "../../src/Api.ts"
import { AppConfig } from "../../src/config/AppConfig.ts"
import { Analytics } from "../../src/modules/analytics/Analytics.ts"
import { AssistantModels } from "../../src/modules/assistant/AssistantModels.ts"
import { AuditLog } from "../../src/modules/audit/AuditLog.ts"
import { StreamSlots } from "../../src/modules/events/StreamSlots.ts"
import { MarketPrices } from "../../src/modules/market/MarketPrices.ts"
import { ReferencePrices } from "../../src/modules/market/ReferencePrices.ts"
import { Embeddings } from "../../src/platform/embeddings/Embeddings.ts"
import { EventConsumers } from "../../src/platform/eventlog/EventConsumers.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { EventPartitions } from "../../src/platform/eventlog/Partitions.ts"
import { OriginCheckMiddleware } from "../../src/platform/http/OriginCheck.ts"
import { RequestIdMiddleware } from "../../src/platform/http/RequestId.ts"
import { Keys } from "../../src/platform/keys/Keys.ts"
import { LiveEvents } from "../../src/platform/live/LiveEvents.ts"
import { RateLimiterLive, RateLimitMiddleware } from "../../src/platform/ratelimit/RateLimits.ts"
import { Switches } from "../../src/platform/switches/Switches.ts"
import { ServicesLive } from "../../src/Services.ts"
import { TestAlpaca } from "./TestAlpaca.ts"
import { TestConfig } from "./TestConfig.ts"
import { dropEngineTables, testRunner } from "./TestEngine.ts"
import { TestDatabase, TestObjectStorage, TestValkey } from "./TestStores.ts"

// The assistant isn't asked in these tests: a model call is a defect that names itself.
const NoModels = Layer.succeed(
  AssistantModels,
  AssistantModels.of({
    converse: () => Effect.die(new Error("TestServer: the assistant has no model")),
    small: () => Effect.die(new Error("TestServer: the assistant has no model"))
  } as never)
)

const engine = (prefix: string) => Layer.merge(testRunner("all", prefix), dropEngineTables(prefix))

/** The server, its services and the devnet, for a test file: `prefix` names its engine's tables. */
export const TestServer = (prefix: string) => {
  const server = HttpRouter.serve(
    Layer.mergeAll(ApiRoutes, RequestIdMiddleware, OriginCheckMiddleware, RateLimitMiddleware),
    {
      disableLogger: true,
      disableListenLog: true
    }
  ).pipe(
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provideMerge(ServicesLive),
    Layer.provide(ReferencePrices.layerUncached),
    Layer.provideMerge(Layer.mergeAll(NoModels, Embeddings.layerTest, Analytics.layerNoop)),
    Layer.provide(Layer.merge(Chat.layer, FetchHttpClient.layer)),
    Layer.provideMerge(Layer.mergeAll(AuditLog.layer, EventPartitions.layer, Keys.layer, StreamSlots.layer)),
    Layer.provideMerge(Layer.mergeAll(
      LiveEvents.layer,
      Switches.layer,
      RateLimiterLive,
      MarketPrices.layer,
      EventLog.layer,
      EventConsumers.layer
    )),
    Layer.provideMerge(Layer.mergeAll(TestDatabase, TestValkey(), engine(prefix), TestAlpaca, TestObjectStorage)),
    Layer.provideMerge(AppConfig.layer),
    Layer.provide(TestConfig),
    Layer.provideMerge(DevnetTest.layer)
  )
  // The pre-v1 services' graph doesn't type-check fully yet, so its requirements read as `any`; it builds at runtime
  // (the e2e tests prove it). Rebuilding each feature on the v1 roles makes this cast go.
  return server as unknown as Layer.Layer<Layer.Success<typeof server>, Layer.Error<typeof server>>
}
