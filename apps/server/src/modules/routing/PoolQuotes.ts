// Quotes from the exchange's pools for many paths at once: each hop of every path in one `multicall`, so a plan of a
// dozen candidates and splits costs three calls at most. Each pool's answer is cached for its block in Valkey, so
// trades of the same size in the same block (an automation's run, a retry) ask the chain once; without Valkey,
// nothing is cached.
import { ChainClient } from "@bluechip/chain/ChainClient"
import type { ChainError } from "@bluechip/chain/ChainError"
import { poolBetween, tokenOf } from "@bluechip/chain/market/Calls"
import { quoteMany } from "@bluechip/chain/market/Quotes"
import { fromRaw, toRaw } from "@bluechip/chain/Units"
import type { RouteToken } from "@bluechip/domain/trading/Route"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import type { Address } from "viem"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"

// A block's quotes outlive it a little: the next block's plan reads its own.
const CACHE_SECONDS = 30

/** A path to quote and what goes in. */
export interface PathQuote {
  readonly path: ReadonlyArray<RouteToken>
  readonly amountIn: bigint
}

/** The exchange's pools, quoted. */
export class PoolQuotes extends Context.Service<PoolQuotes, {
  /**
   * What each path returns for its input at the latest block, in the same order: `null` where a pool along it can't
   * fill it (no liquidity, or a pool the deployment doesn't list).
   */
  readonly quote: (paths: ReadonlyArray<PathQuote>) => Effect.Effect<
    { readonly blockNumber: bigint; readonly amountsOut: ReadonlyArray<bigint | null> },
    ChainError
  >
}>()("@bluechip/server/PoolQuotes") {
  static readonly layer = Layer.effect(
    PoolQuotes,
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const redis = yield* Redis.Redis
      const { deployment } = chain

      const cached = (key: string, fields: ReadonlyArray<string>) =>
        redis.send<Array<string | null>>("HMGET", key, ...fields).pipe(
          Effect.orElseSucceed(() => fields.map(() => null))
        )
      const store = (key: string, entries: ReadonlyArray<readonly [string, string]>) =>
        entries.length === 0 ? Effect.void : redis.send("HSET", key, ...entries.flat()).pipe(
          Effect.andThen(redis.send("EXPIRE", key, String(CACHE_SECONDS))),
          Effect.ignore
        )

      const quote = Effect.fn("PoolQuotes.quote")(function*(paths: ReadonlyArray<PathQuote>) {
        const blockNumber = yield* chain.use("read the head", (client) => client.getBlockNumber({ cacheTime: 1_000 }))
        const key = `${VALKEY_PREFIX}quotes:${blockNumber}`
        // The pools quote the chain's units: each path's input scaled down to them, its output back to the app's below.
        const amounts: Array<bigint | null> = paths.map((path) =>
          toRaw(deployment, path.path[0]!, path.amountIn, "down")
        )

        // Hop by hop: every path's next pool at once, each fed what the last one returned.
        const longest = Math.max(0, ...paths.map((path) => path.path.length - 1))
        for (let hop = 0; hop < longest; hop++) {
          const asks = paths.flatMap((path, index) => {
            const amount = amounts[index]
            if (hop >= path.path.length - 1 || amount === null || amount === undefined) return []
            const [from, to] = [path.path[hop]!, path.path[hop + 1]!]
            const pool = poolBetween(deployment, from, to)
            if (pool === null || amount === BigInt(0)) {
              amounts[index] = null
              return []
            }
            const tokenIn = tokenOf(deployment, from)
            return [{
              index,
              pool: pool.address as Address,
              tokenIn,
              amountIn: amount,
              field: `${pool.address}:${tokenIn}:${amount}`
            }]
          })
          if (asks.length === 0) continue

          const hits = yield* cached(key, asks.map((ask) => ask.field))
          const misses = asks.filter((_, position) => hits[position] === null)
          const answers = misses.length === 0 ? [] : yield* quoteMany(chain, misses)
          yield* store(key, misses.map((ask, position) => [ask.field, String(answers[position] ?? "none")] as const))

          const fresh = new Map(misses.map((ask, position) => [ask.field, answers[position] ?? null]))
          for (const [position, ask] of asks.entries()) {
            const hit = hits[position]
            const out = hit === null || hit === undefined
              ? fresh.get(ask.field) ?? null
              : hit === "none"
              ? null
              : BigInt(hit)
            amounts[ask.index] = out === null || out === BigInt(0) ? null : out
          }
        }
        return {
          blockNumber,
          amountsOut: amounts.map((amount, index) =>
            amount === null ? null : fromRaw(deployment, paths[index]!.path.at(-1)!, amount, "down")
          )
        }
      })

      return PoolQuotes.of({ quote })
    })
  )
}
