// The `control` role: the `singletons` shard group, one of each held by one runner and taken over by another when it
// stops. Alpaca's market data, and paper money's feeds where the deployment has paper money (with its operator).
// The event log's months, the audit chains' daily check, and the event log's consumers that keep the activity
// projection and live fanout (any number of `control` copies share them). The chain watch (`ChainWatch`), one
// connection for every account. Crons and gauges join here in their phases.
import { ChainClient } from "@bluechip/chain/ChainClient"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { ActivityProjection } from "../modules/activity/ActivityProjection.ts"
import { AuditVerifier } from "../modules/audit/AuditVerifier.ts"
import { ChainFacts } from "../modules/chainwatch/ChainFacts.ts"
import { ChainWatchLive } from "../modules/chainwatch/ChainWatch.ts"
import { LiveFanoutLive } from "../modules/events/LiveFanout.ts"
import { MarketFeedLive } from "../modules/market/MarketFeed.ts"
import { Operator } from "../modules/paper/Operator.ts"
import { PaperFeeds } from "../modules/paper/PaperFeeds.ts"
import { EventPartitions } from "../platform/eventlog/Partitions.ts"

/** The singletons. */
export const ControlLive = Layer.mergeAll(
  MarketFeedLive,
  EventPartitions.cron,
  AuditVerifier.cron.pipe(Layer.provide(AuditVerifier.layer)),
  ActivityProjection.consume,
  LiveFanoutLive,
  ChainWatchLive.pipe(Layer.provide(ChainFacts.layer)),
  Layer.unwrap(Effect.gen(function*() {
    const chain = yield* ChainClient
    return chain.deployment.paper === null ? Layer.empty : PaperFeeds.pipe(Layer.provide(Operator.layer))
  }))
)
