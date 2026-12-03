/**
 * The devnet's Slipstream pools: every pool a deployment lists (each stock against USDC, WETH or cbBTC, and the hop
 * tokens against USDC), moved to a price by trading against it, and made deeper or shallower through the seeder that
 * holds their liquidity (`contracts/src/PoolSeeder.sol`).
 *
 * @since 0.0.0
 */
import { type Deployment, feedOf } from "@bluechip/chain/Deployment"
import { poolBetween, tokenOf } from "@bluechip/chain/market/Calls"
import { decimalsOf } from "@bluechip/chain/Units"
import type { RouteToken } from "@bluechip/domain/trading/Route"
import * as Effect from "effect/Effect"
import { type Address, decodeFunctionResult, encodeFunctionData, hexToBigInt, maxUint256, parseAbi } from "viem"
import { ADMIN } from "./Accounts.ts"
import type { Anvil } from "./Anvil.ts"
import { readFeed } from "./Feeds.ts"
import { liquidityFor, rangeAround, type Side, sqrtPriceX96Of, tickOf, unitsWorth } from "./PoolMath.ts"
import { balanceOf, fund } from "./Tokens.ts"

/**
 * Where the devnet keeps the contract that seeds its pools and holds their liquidity.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const POOL_SEEDER: Address = "0x00000000000000000000000000000000005eed00"

/**
 * How much each pool holds when captured: about $50,000 of token0 from its price up, and as much of token1 below.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const POOL_DEPTH_USDC = BigInt(50_000) * BigInt(1_000_000)

/**
 * How far either side of its price a pool's liquidity spreads: 4,000 ticks, about 49%.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const POOL_WIDTH_TICKS = 4000

/**
 * A pool on the devnet: its address, tick spacing, and its tokens in the pool's order (token0 has the lower address).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface DevnetPool {
  readonly address: Address
  readonly tickSpacing: number
  readonly tokens: readonly [RouteToken, RouteToken]
}

/**
 * Slipstream's calls the devnet makes on pools, the router and the seeder.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const poolsAbi = parseAbi([
  "function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16, uint16, uint16, bool)",
  "function liquidity() view returns (uint128)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function exactInputSingle((address tokenIn, address tokenOut, int24 tickSpacing, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params) returns (uint256)",
  "function seed(address pool, int24 tickLower, int24 tickUpper, uint128 liquidity)",
  "function reseed(address pool, int24 tickLower, int24 tickUpper, uint128 liquidity)"
])

/**
 * The pool of `a` and `b` that `deployment` lists, with its tokens in the pool's order.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const poolOf = (deployment: Deployment, a: RouteToken, b: RouteToken): DevnetPool => {
  const pool = poolBetween(deployment, a, b)
  if (pool === null) throw new Error(`devnet: no pool of ${a} and ${b}`)
  const tokens = hexToBigInt(tokenOf(deployment, a)) < hexToBigInt(tokenOf(deployment, b))
    ? [a, b] as const
    : [b, a] as const
  return { address: pool.address, tickSpacing: pool.tickSpacing, tokens }
}

/**
 * Every pool `deployment` lists: each stock's USDC pool, the hop tokens' USDC pools, then each stock's hop pools.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const poolsOf = (deployment: Deployment): ReadonlyArray<DevnetPool> => [
  ...deployment.stocks.flatMap((stock) =>
    stock.pool === null ? [] : [poolOf(deployment, "USDC", stock.symbol as RouteToken)]
  ),
  poolOf(deployment, "USDC", "WETH"),
  poolOf(deployment, "USDC", "cbBTC"),
  ...deployment.stocks.flatMap((stock) => [
    ...(stock.hops.weth === null ? [] : [poolOf(deployment, stock.symbol as RouteToken, "WETH")]),
    ...(stock.hops.cbBtc === null ? [] : [poolOf(deployment, stock.symbol as RouteToken, "cbBTC")])
  ])
]

/**
 * A token's dollar price (8 decimals) on the devnet: USDC's $1, any other token's feed.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const priceOf = (anvil: Anvil["Service"], deployment: Deployment, token: RouteToken) => {
  if (token === "USDC") return Effect.succeed(BigInt(100_000_000))
  const stock = deployment.stocks.find((candidate) => candidate.symbol === token)
  const feed = token === "WETH"
    ? deployment.hopTokens.weth.feed
    : token === "cbBTC"
    ? deployment.hopTokens.cbBtc.feed
    : stock === undefined
    ? null
    : feedOf(stock)
  if (feed === null) return Effect.die(new Error(`devnet: no feed for ${token}`))
  return readFeed(anvil, feed)
}

/**
 * The pool's `sqrtPriceX96` at its tokens' prices (`prices`, by token, or else their feeds').
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const sqrtPriceAt = Effect.fnUntraced(function*(
  anvil: Anvil["Service"],
  deployment: Deployment,
  pool: DevnetPool,
  prices: Partial<Record<RouteToken, bigint>> = {}
) {
  const side = (token: RouteToken) =>
    Effect.map(
      prices[token] === undefined ? priceOf(anvil, deployment, token) : Effect.succeed(prices[token]),
      (price): Side => ({ price, decimals: decimalsOf(deployment, token) })
    )
  return sqrtPriceX96Of(yield* side(pool.tokens[0]), yield* side(pool.tokens[1]))
})

/**
 * The pool's `sqrtPriceX96` now.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const sqrtPriceOf = (anvil: Anvil["Service"], pool: DevnetPool) =>
  anvil.call({ to: pool.address, data: encodeFunctionData({ abi: poolsAbi, functionName: "slot0" }) }).pipe(
    Effect.map((data) => decodeFunctionResult({ abi: poolsAbi, functionName: "slot0", data })[0])
  )

// What the admin and the seeder keep on hand: a billion whole tokens, far more than any pool holds.
const floatOf = (deployment: Deployment, token: RouteToken) => BigInt(10) ** BigInt(decimalsOf(deployment, token) + 9)

const topUp = Effect.fnUntraced(
  function*(anvil: Anvil["Service"], deployment: Deployment, account: Address, token: RouteToken) {
    const held = yield* balanceOf(anvil, deployment, account, token)
    const float = floatOf(deployment, token)
    if (held < float) yield* fund(anvil, deployment, account, token, float)
  }
)

/**
 * Trades against `pool` until its `sqrtPriceX96` is `target`: selling token0 lowers it, selling token1 raises it. The
 * admin trades from a float it tops up first.
 *
 * @stability unstable
 * @category controls
 * @since 0.0.0
 */
export const movePool = Effect.fnUntraced(
  function*(anvil: Anvil["Service"], deployment: Deployment, pool: DevnetPool, target: bigint) {
    const current = yield* sqrtPriceOf(anvil, pool)
    if (target === current) return

    const [tokenIn, tokenOut] = target < current ? pool.tokens : [pool.tokens[1], pool.tokens[0]]
    const router = deployment.exchange.router
    yield* topUp(anvil, deployment, ADMIN, tokenIn)
    yield* anvil.send(`approving the router for ${tokenIn}`, {
      to: tokenOf(deployment, tokenIn),
      data: encodeFunctionData({ abi: poolsAbi, functionName: "approve", args: [router, maxUint256] })
    })
    // Paying more than the pool can take, with the target as the price limit: the swap stops at the target and the
    // router takes only what was used.
    yield* anvil.send(`moving the ${pool.tokens.join("/")} pool`, {
      to: router,
      data: encodeFunctionData({
        abi: poolsAbi,
        functionName: "exactInputSingle",
        args: [{
          tokenIn: tokenOf(deployment, tokenIn),
          tokenOut: tokenOf(deployment, tokenOut),
          tickSpacing: pool.tickSpacing,
          recipient: ADMIN,
          deadline: BigInt(2) ** BigInt(40),
          amountIn: floatOf(deployment, tokenIn),
          amountOutMinimum: BigInt(0),
          sqrtPriceLimitX96: target
        }]
      })
    })
  }
)

/**
 * The seeder's position in `pool`, replaced by one holding about `usdc` (USDC units) of token0 around the pool's
 * price now, and as much of token1 below it; 0 empties the pool.
 *
 * @stability unstable
 * @category controls
 * @since 0.0.0
 */
export const setPoolDepth = Effect.fnUntraced(
  function*(anvil: Anvil["Service"], deployment: Deployment, pool: DevnetPool, usdc: bigint) {
    const sqrtPrice = yield* sqrtPriceOf(anvil, pool)
    const range = rangeAround(tickOf(sqrtPrice), POOL_WIDTH_TICKS, pool.tickSpacing)
    const token0 = {
      price: yield* priceOf(anvil, deployment, pool.tokens[0]),
      decimals: decimalsOf(deployment, pool.tokens[0])
    }
    const liquidity = liquidityFor(unitsWorth(usdc, token0), sqrtPrice, range.upper)

    for (const token of pool.tokens) yield* topUp(anvil, deployment, POOL_SEEDER, token)
    yield* anvil.send(`reseeding the ${pool.tokens.join("/")} pool`, {
      to: POOL_SEEDER,
      data: encodeFunctionData({
        abi: poolsAbi,
        functionName: "reseed",
        args: [pool.address, range.lower, range.upper, liquidity]
      })
    })
  }
)

/**
 * The liquidity active in `pool` at its price now.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const liquidityOf = (anvil: Anvil["Service"], pool: DevnetPool) =>
  anvil.call({ to: pool.address, data: encodeFunctionData({ abi: poolsAbi, functionName: "liquidity" }) }).pipe(
    Effect.map((data) => decodeFunctionResult({ abi: poolsAbi, functionName: "liquidity", data }))
  )
