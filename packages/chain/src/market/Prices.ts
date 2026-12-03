/**
 * Reference prices: each stock's from its Chainlink feed or its price source, scaled to the app's USD × 1e8 per
 * share-token; ETH's from WETH's feed; and the call that posts a price source's report.
 *
 * @since 0.0.0
 */
import * as Effect from "effect/Effect"
import * as Schedule from "effect/Schedule"
import { type Address, encodeFunctionData, type Hex } from "viem"
import { aggregatorAbi, priceSourceAbi } from "../Abis.ts"
import type { ChainClient } from "../ChainClient.ts"
import type { Deployment, Stock } from "../Deployment.ts"
import { APP_DECIMALS, scale, SOURCE_DECIMALS } from "../Units.ts"
import type { Call } from "./Calls.ts"

/**
 * A stock's latest price: USD × 1e8 per share-token, already adjusted for the token's multiplier, rounded down from
 * the feed's or the source's decimals. `marketOpen` is what a price source says of its market; `null` for a Chainlink
 * feed, whose market follows the calendar.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface FeedPrice {
  readonly stock: Stock
  readonly price: bigint
  readonly updatedAt: Date
  readonly marketOpen: boolean | null
}

/**
 * `stock`'s price from what its feed (`latestRoundData`) or its source (`price(token)`) answered, `undefined` when
 * it answered no positive price.
 *
 * **Example** (A source's price, USD × 1e18, in the app's USD × 1e8)
 *
 * ```ts import.meta.vitest
 * import { deploymentOf } from "@bluechip/chain/ChainDeployment"
 * import { feedPriceOf } from "@bluechip/chain/market/Prices"
 *
 * const stock = { ...deploymentOf("base").stocks[0]!, price: { source: "0x0000000000000000000000000000000000000001" } } as const
 * feedPriceOf(stock, [152_040_000_000_000_000_000n, 1_700_000_000n, true])?.price // => 15_204_000_000n
 * ```
 *
 * @stability unstable
 * @category conversions
 * @since 0.0.0
 */
export const feedPriceOf = (
  stock: Stock,
  answer:
    | readonly [roundId: bigint, answer: bigint, startedAt: bigint, updatedAt: bigint, answeredInRound: bigint]
    | readonly [usd: bigint, updatedAt: bigint, marketOpen: boolean]
): FeedPrice | undefined => {
  if ("chainlink" in stock.price) {
    const [, price, , updatedAt] = answer as readonly [bigint, bigint, bigint, bigint, bigint]
    if (price <= BigInt(0)) return undefined
    return {
      stock,
      price: scale(price, stock.price.decimals, APP_DECIMALS.price, "down"),
      updatedAt: new Date(Number(updatedAt) * 1000),
      marketOpen: null
    }
  }

  const [usd, updatedAt, marketOpen] = answer as readonly [bigint, bigint, boolean]
  if (usd <= BigInt(0)) return undefined
  return {
    stock,
    price: scale(usd, SOURCE_DECIMALS, APP_DECIMALS.price, "down"),
    updatedAt: new Date(Number(updatedAt) * 1000),
    marketOpen
  }
}

/**
 * Every stock's latest price in one multicall, from its feed or its source, with the block's timestamp: the chain's
 * own "now", which keeps a fork consistent with the prices it has. A price that can't be read is left out.
 *
 * @stability unstable
 * @category reads
 * @since 0.0.0
 */
export const readPrices = (chain: ChainClient["Service"]) =>
  chain.use("read prices", async (client) => {
    const { stocks } = chain.deployment
    const [block, results] = await Promise.all([
      client.getBlock({ blockTag: "latest" }),
      client.multicall({
        contracts: stocks.map((stock) =>
          "chainlink" in stock.price
            ? { address: stock.price.chainlink, abi: aggregatorAbi, functionName: "latestRoundData" as const }
            : {
              address: stock.price.source,
              abi: priceSourceAbi,
              functionName: "price" as const,
              args: [stock.token] as const
            }
        ),
        allowFailure: true
      })
    ])
    const prices = results.flatMap((result, index): Array<FeedPrice> => {
      if (result.status !== "success") return []
      const price = feedPriceOf(stocks[index]!, result.result as Parameters<typeof feedPriceOf>[1])
      return price === undefined ? [] : [price]
    })
    return { asOf: new Date(Number(block.timestamp) * 1000), prices }
  })

/**
 * ETH's price in dollars (8 decimals) from WETH's Chainlink feed, scaled from the feed's decimals, which the route
 * planner and gas costs price gas with; 0 when the feed answers nothing usable.
 *
 * @stability unstable
 * @category reads
 * @since 0.0.0
 */
export const readEthPrice = (chain: ChainClient["Service"]) =>
  chain.use("read ETH's price", async (client) => {
    const { weth } = chain.deployment.hopTokens
    const [, answer] = await client.readContract({
      address: weth.feed,
      abi: aggregatorAbi,
      functionName: "latestRoundData"
    })
    return answer > BigInt(0) ? scale(answer, weth.feedDecimals, APP_DECIMALS.price, "down") : BigInt(0)
  })

/**
 * ETH's price for what gas cost: read a few times over a second or so, `null` when it still can't be (or the feed
 * answers nothing usable), so a cost is left unknown rather than recorded as free.
 *
 * @stability unstable
 * @category reads
 * @since 0.0.0
 */
export const ethPriceOrNull = (chain: ChainClient["Service"]) =>
  readEthPrice(chain).pipe(
    Effect.retry({ schedule: Schedule.exponential("200 millis"), times: 3 }),
    Effect.map((price) => price > BigInt(0) ? price : null),
    Effect.orElseSucceed(() => null)
  )

/**
 * The stocks of `symbols` that a price source prices on `deployment`, each with its source, in the deployment's
 * order: the prices an agent's operation may post a report for before it trades.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const sourcedStocks = (
  deployment: Deployment,
  symbols: ReadonlyArray<string>
): ReadonlyArray<{ readonly symbol: string; readonly token: Address; readonly source: Address }> =>
  deployment.stocks.flatMap((stock) =>
    symbols.includes(stock.symbol) && "source" in stock.price
      ? [{ symbol: stock.symbol, token: stock.token, source: stock.price.source }]
      : []
  )

/**
 * The calls that post `reports` (by symbol) to their stocks' sources (`IPriceSource.update`, with no value), in the
 * deployment's order: what `TradeGuard` lets an agent's operation start with, so it is judged at the prices the
 * reports set. A report for a stock no source prices is left out.
 *
 * @stability unstable
 * @category calls
 * @since 0.0.0
 */
export const priceUpdateCalls = (deployment: Deployment, reports: ReadonlyMap<string, Hex>): ReadonlyArray<Call> =>
  sourcedStocks(deployment, [...reports.keys()]).map((stock) => ({
    to: stock.source,
    data: encodeFunctionData({ abi: priceSourceAbi, functionName: "update", args: [reports.get(stock.symbol)!] })
  }))
