// The `control` role: the `singletons` shard group, one of each held by one runner and taken over by another when it
// stops. Alpaca's market data, and paper money's feeds where the deployment has paper money (with its operator).
// The chain indexer, crons and gauges join here in their phases.
import { ChainClient } from "@bluechip/chain/ChainClient"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { MarketFeedLive } from "../modules/market/MarketFeed.ts"
import { Operator } from "../modules/paper/Operator.ts"
import { PaperFeeds } from "../modules/paper/PaperFeeds.ts"

/** The singletons. */
export const ControlLive = Layer.merge(
  MarketFeedLive,
  Layer.unwrap(Effect.gen(function*() {
    const chain = yield* ChainClient
    return chain.deployment.paper === null ? Layer.empty : PaperFeeds.pipe(Layer.provide(Operator.layer))
  }))
)
