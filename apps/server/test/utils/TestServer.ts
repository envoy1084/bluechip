// The server in a test: the `api` role's routes served in memory (`NodeHttpServer.layerTest`) and the workers'
// entities, workflows and consumers, on the features' services wired as in production, over the test stores, this
// worker's devnet and a runner of the engine of the server's own. Market data is `TestAlpaca`'s, embeddings are the
// test embedder's, analytics go nowhere, and the assistant has no model (trading tests never ask it) unless a file
// gives it one. `control`'s singletons are left out and schedules are off (`SCHEDULES_ENABLED`): they sweep everyone's
// rows, and tests run each sweep for their own user. Switches are bluechip's, shared by every server on the database,
// unless a file that turns them asks for its own (`ownSwitches`).
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as Chat from "effect/chat/Chat"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpRouter from "effect/http/HttpRouter"
import * as Layer from "effect/Layer"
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
import { Keys } from "../../src/platform/keys/Keys.ts"
import { LiveEvents } from "../../src/platform/live/LiveEvents.ts"
import { RateLimiterLive } from "../../src/platform/ratelimit/RateLimits.ts"
import { Slots } from "../../src/platform/slots/Slots.ts"
import { Switches } from "../../src/platform/switches/Switches.ts"
import { TelemetryConfig } from "../../src/platform/telemetry/TelemetryConfig.ts"
import { ApiRoutes } from "../../src/roles/Api.ts"
import { FeaturesLive } from "../../src/roles/Features.ts"
import { AssistantLive, AutomationsLive, NotifyLive, TradingLive } from "../../src/roles/Workers.ts"
import { TestAlpaca } from "./TestAlpaca.ts"
import { TestClocks } from "./TestClocks.ts"
import { TestConfig } from "./TestConfig.ts"
import { TestContracts } from "./TestContracts.ts"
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

/** What a file changes in its server: the assistant's models, and switches of its own, in memory. */
export interface TestServerOptions {
  /** The recorded models read their settings (`RecordedModel.layer`), so building them can fail. */
  readonly models?: Layer.Layer<AssistantModels, Config.ConfigError> | undefined
  readonly ownSwitches?: boolean | undefined
}

// The server and its services over the test stores, on whichever devnet is given.
const server = (prefix: string, options: TestServerOptions) =>
  Layer.mergeAll(
    HttpRouter.serve(ApiRoutes, { disableLogger: true, disableListenLog: true }).pipe(
      Layer.provideMerge(NodeHttpServer.layerTest)
    ),
    TradingLive,
    AutomationsLive,
    AssistantLive,
    NotifyLive
  ).pipe(
    Layer.provideMerge(FeaturesLive),
    Layer.provide(ReferencePrices.layerUncached),
    Layer.provideMerge(Layer.mergeAll(options.models ?? NoModels, Embeddings.layerTest, Analytics.layerNoop)),
    Layer.provide(Layer.merge(Chat.layer, FetchHttpClient.layer)),
    Layer.provideMerge(Layer.mergeAll(AuditLog.layer, EventPartitions.layer, Keys.layer, StreamSlots.layer)),
    Layer.provideMerge(Layer.mergeAll(
      LiveEvents.layer,
      options.ownSwitches === true ? Switches.layerTest : Switches.layer,
      RateLimiterLive,
      Slots.layer,
      MarketPrices.layer,
      EventLog.layer,
      EventConsumers.layer
    )),
    Layer.provideMerge(Layer.mergeAll(TestDatabase, TestValkey(), engine(prefix), TestAlpaca, TestObjectStorage)),
    Layer.provideMerge(Layer.merge(AppConfig.layer, TelemetryConfig.layer)),
    Layer.provide(TestConfig)
  )

/** The server, its services and this worker's devnet, for a test file: `prefix` names its engine's tables. */
export const TestServer = (prefix: string, options: TestServerOptions = {}) =>
  server(prefix, options).pipe(Layer.provideMerge(DevnetTest.layer))

/**
 * The server on this worker's devnet, on a deployment whose contracts the test releases (`TestContracts`), for moving
 * agents from one version to the next.
 */
export const TestServerReleasing = (prefix: string, options: TestServerOptions = {}) =>
  server(prefix, options).pipe(Layer.provideMerge(TestContracts.layer), Layer.provideMerge(DevnetTest.layer))

/**
 * The server on a devnet of the file's own, with `TestClocks` moving the chain, Alto and the server's clock ahead
 * together, for tests that wait on time.
 */
export const TestServerIsolated = (prefix: string, options: TestServerOptions = {}) =>
  server(prefix, options).pipe(Layer.provideMerge(TestClocks.layer.pipe(Layer.provideMerge(DevnetTest.layerIsolated))))
