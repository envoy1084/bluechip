// The devnet's prices for a run: each feed keeps the captured answer, marked as updated at the chain's time, and each
// pool sits at its tokens' feed prices. The pools' liquidity is seeded around the captured prices, so moving a pool
// far from them (to the market data's $100, say) leaves it without liquidity and every quote misses the fair price.
import { localDeployment } from "@bluechip/chain/deployments/Base"
import type { Anvil } from "@bluechip/devnet/Anvil"
import { feedsOf, touchFeed } from "@bluechip/devnet/Feeds"
import { movePool, poolsOf, sqrtPriceAt, sqrtPriceOf } from "@bluechip/devnet/Pools"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Schedule from "effect/Schedule"

// How far a pool's mid price may sit from its feeds after aligning: Aerodrome's ticks are a basis point apart, and a
// price is the square of `sqrtPriceX96`.
const MAX_GAP_BPS = BigInt(5)

// How far a pool may drift from its feeds during a run before it is moved back: trades push it, as on Base until an
// arbitrageur moves it back. A buy of a few hundred dollars moves a devnet pool by about 1%, past the fair-price check.
const DRIFT_BPS = BigInt(10)

// The gap between a pool's price and its feeds', in basis points of price (twice the gap in `sqrtPriceX96`).
const gapBps = (current: bigint, target: bigint) =>
  ((current > target ? current - target : target - current) * BigInt(20_000)) / target

/** Moves each pool whose price is more than `bps` away from its feeds back to them, and returns the gaps left. */
const realign = Effect.fnUntraced(function*(anvil: Anvil["Service"], bps: bigint) {
  const gaps: Array<string> = []
  for (const pool of poolsOf(localDeployment)) {
    const target = yield* sqrtPriceAt(anvil, localDeployment, pool)
    if (gapBps(yield* sqrtPriceOf(anvil, pool), target) <= bps) continue
    yield* movePool(anvil, localDeployment, pool, target)
    const gap = gapBps(yield* sqrtPriceOf(anvil, pool), target)
    if (gap > MAX_GAP_BPS) gaps.push(`${pool.tokens.join("/")}: ${gap} bps from its feeds`)
  }
  return gaps
})

/**
 * Keeps every pool near its feeds for the rest of the run, the way `pnpm dev` follows the market: specs share the
 * pools, and without it one spec's buys leave the next one's quotes past the fair-price check. Stops with `stop`.
 */
export const keepPricesAligned = (anvil: Anvil["Service"]): { readonly stop: () => void } => {
  // A pass that fails (the node busy or stopping) is made again on the next one.
  const fiber = Effect.runFork(
    realign(anvil, DRIFT_BPS).pipe(
      Effect.ignore,
      Effect.repeat(Schedule.spaced("5 seconds")),
      Effect.delay("5 seconds")
    )
  )
  return {
    stop: () => {
      Effect.runFork(Fiber.interrupt(fiber))
    }
  }
}

/** Marks every feed updated at `at` (Unix seconds) and moves every pool to its feeds; fails listing any gap left. */
export const alignPrices = (anvil: Anvil["Service"], at: number): Promise<void> =>
  Effect.runPromise(Effect.gen(function*() {
    for (const feed of feedsOf(localDeployment)) yield* touchFeed(anvil, feed, at)
    const gaps = yield* realign(anvil, BigInt(0))
    if (gaps.length > 0) {
      return yield* Effect.die(new Error(`e2e: pools away from their feeds after aligning:\n${gaps.join("\n")}`))
    }
  }))
