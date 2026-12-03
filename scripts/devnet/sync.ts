// `pnpm dev` on the devnet: the server's market prices (from Alpaca) copied into the devnet's Chainlink feeds and
// pools, so quotes, the fair-price check and the reference line behave as they would on Base, with no RPC.
import { feedOf } from "@bluechip/chain/Deployment"
import { localDeployment } from "@bluechip/chain/deployments/Base"
import type { Anvil } from "@bluechip/devnet/Anvil"
import type { DevnetError } from "@bluechip/devnet/DevnetError"
import { setFeed } from "@bluechip/devnet/Feeds"
import { movePool, poolsOf, sqrtPriceAt } from "@bluechip/devnet/Pools"
import type { RouteToken } from "@bluechip/domain/trading/Route"
import { Effect, Schema } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import type * as HttpClientError from "effect/http/HttpClientError"

/** A stock as `GET /api/market/stocks` answers it: its symbol and the market's token price, if there is one. */
const ListedStock = Schema.Struct({
  symbol: Schema.String,
  price: Schema.NullOr(Schema.Struct({ price: Schema.String }))
})

/** What one feed should read: its stock, the price (USD per token, 8 decimals) and when it updated (Unix seconds). */
interface FeedUpdate {
  readonly symbol: string
  readonly price: bigint
  readonly updatedAt: number
}

/** The feeds' new answers: every stock the market prices, updated now, or 30 hours ago while prices are paused. */
export const feedUpdates = (
  listed: ReadonlyArray<typeof ListedStock.Type>,
  session: string,
  now: number
): ReadonlyArray<FeedUpdate> =>
  listed.flatMap((stock) =>
    stock.price === null ? [] : [{
      symbol: stock.symbol,
      price: BigInt(stock.price.price),
      // While prices are paused (weekends, holidays) Chainlink's feeds hold their last price: report it as 30 hours
      // old, which the server reads as paused, not stale.
      updatedAt: session === "paused" ? now - 30 * 60 * 60 : now
    }]
  )

/**
 * Copies the server at `apiUrl`'s market prices into the devnet behind `anvil`: each stock's feed, then every pool
 * with a stock in it, to its tokens' feeds.
 */
export const syncPrices: (
  apiUrl: string,
  anvil: Anvil["Service"]
) => Effect.Effect<
  void,
  DevnetError | HttpClientError.HttpClientError | Schema.SchemaError,
  HttpClient.HttpClient
> = Effect.fnUntraced(function*(apiUrl: string, anvil: Anvil["Service"]) {
  const client = yield* HttpClient.HttpClient
  const status = yield* client.get(`${apiUrl}/api/market/status`).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(Schema.Struct({ session: Schema.String })))
  )
  const listed = yield* client.get(`${apiUrl}/api/market/stocks`).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(Schema.Array(ListedStock)))
  )

  const updated = new Set<string>()
  for (const update of feedUpdates(listed, status.session, Math.floor(Date.now() / 1000))) {
    const stock = localDeployment.stocks.find((candidate) => candidate.symbol === update.symbol)
    if (stock === undefined) continue
    const feed = feedOf(stock)
    if (feed === null) continue
    yield* setFeed(anvil, feed, update.price, update.updatedAt)
    updated.add(update.symbol)
  }
  for (const pool of poolsOf(localDeployment)) {
    if (!pool.tokens.some((token: RouteToken) => updated.has(token))) continue
    yield* movePool(anvil, localDeployment, pool, yield* sqrtPriceAt(anvil, localDeployment, pool))
  }
})
