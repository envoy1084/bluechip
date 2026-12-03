/**
 * The calls of an agent's or your trade, in the shapes `TradeGuard`'s venue adapters read: each leg a pair, an approval
 * of exactly the input to the venue, then its swap (MetaDEX in one pool or along a path of up to three, Kyber's built
 * route, 0x's quote). A route of several legs is several pairs in one operation, which may end with bluechip's fee.
 *
 * @since 0.0.0
 */
import type { Route, RouteLeg, RouteToken } from "@bluechip/domain/trading/Route"
import { type Address, concat, encodeFunctionData, encodePacked, erc20Abi, type Hex } from "viem"
import type { Deployment, Pool } from "../Deployment.ts"
import { toRaw } from "../Units.ts"
import { swapRouterAbi } from "./Aerodrome.ts"

/**
 * One call of the account.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Call {
  readonly to: Address
  readonly data: Hex
}

/**
 * An approval and the swap it pays for.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Pair = readonly [Call, Call]

/**
 * The most hops a path may have.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const MAX_HOPS = 3

const approve = (token: Address, spender: Address, amount: bigint): Call => ({
  to: token,
  data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, amount] })
})

/**
 * The call that pays bluechip's fee of `amount` (USDC in the app's units, rounded down to the chain's): a transfer of
 * the deployment's cash to its fee recipient. `TradeGuard` takes it only as an agent's operation's last call, after its
 * legs, within the catalog's maximum.
 *
 * @stability unstable
 * @category calls
 * @since 0.0.0
 */
export const feeCall = (deployment: Deployment, amount: bigint): Call => ({
  to: deployment.usdc,
  data: encodeFunctionData({
    abi: erc20Abi,
    functionName: "transfer",
    args: [deployment.fee.recipient, toRaw(deployment, "USDC", amount, "down")]
  })
})

/**
 * The address of a route's token on `deployment`.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const tokenOf = (deployment: Deployment, token: RouteToken): Address => {
  if (token === "USDC") return deployment.usdc
  if (token === "WETH") return deployment.hopTokens.weth.token
  if (token === "cbBTC") return deployment.hopTokens.cbBtc.token
  const stock = deployment.stocks.find((candidate) => candidate.symbol === token)
  if (stock === undefined) throw new Error(`no stock ${token} on ${deployment.network}`)
  return stock.token
}

/**
 * The exchange's pool of two of a route's tokens, if `deployment` lists one: a stock's against USDC, WETH or cbBTC, or
 * a hop token's against USDC.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const poolBetween = (deployment: Deployment, a: RouteToken, b: RouteToken): Pool | null => {
  const hops = { WETH: deployment.hopTokens.weth, cbBTC: deployment.hopTokens.cbBtc } as const
  for (const [x, y] of [[a, b], [b, a]] as const) {
    if (x === "USDC" && (y === "WETH" || y === "cbBTC")) return hops[y].usdcPool
    const stock = deployment.stocks.find((candidate) => candidate.symbol === x)
    if (stock === undefined) continue
    if (y === "USDC") return stock.pool
    if (y === "WETH") return stock.hops.weth
    if (y === "cbBTC") return stock.hops.cbBtc
  }
  return null
}

/**
 * Slipstream's path encoding of `tokens`: `token ‖ int24 tickSpacing ‖ token …`, through the pools `deployment` lists,
 * one to three hops.
 *
 * **Example** (A buy of MSTR through cbBTC)
 *
 * ```ts import.meta.vitest
 * import { deploymentOf } from "@bluechip/chain/ChainDeployment"
 * import { encodePath } from "@bluechip/chain/market/Calls"
 *
 * encodePath(deploymentOf("base"), ["USDC", "cbBTC", "MSTR"]).length // => 2 + 2 * (20 + 3 + 20 + 3 + 20)
 * ```
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const encodePath = (deployment: Deployment, tokens: ReadonlyArray<RouteToken>): Hex => {
  if (tokens.length < 2 || tokens.length > MAX_HOPS + 1) throw new Error("a path has one to three hops")
  const parts: Array<Hex> = [tokenOf(deployment, tokens[0]!)]
  for (let index = 1; index < tokens.length; index++) {
    const pool = poolBetween(deployment, tokens[index - 1]!, tokens[index]!)
    if (pool === null) throw new Error(`no pool of ${tokens[index - 1]} and ${tokens[index]}`)
    parts.push(encodePacked(["int24", "address"], [pool.tickSpacing, tokenOf(deployment, tokens[index]!)]))
  }
  return concat(parts)
}

/**
 * MetaDEX in one pool: swap `amountIn` of `tokenIn` for at least `minOut` of `tokenOut`, paid to `recipient`, both in
 * the chain's units (as {@link pathCalls} and {@link aggregatorCalls} take theirs).
 *
 * @stability unstable
 * @category calls
 * @since 0.0.0
 */
export const singleCalls = (deployment: Deployment, swap: {
  readonly tokenIn: RouteToken
  readonly tokenOut: RouteToken
  readonly amountIn: bigint
  readonly minOut: bigint
  readonly recipient: Address
  readonly deadline: bigint
}): Pair => {
  const pool = poolBetween(deployment, swap.tokenIn, swap.tokenOut)
  if (pool === null) throw new Error(`no pool of ${swap.tokenIn} and ${swap.tokenOut}`)
  const tokenIn = tokenOf(deployment, swap.tokenIn)
  const router = deployment.exchange.router
  return [approve(tokenIn, router, swap.amountIn), {
    to: router,
    data: encodeFunctionData({
      abi: swapRouterAbi,
      functionName: "exactInputSingle",
      args: [{
        tokenIn,
        tokenOut: tokenOf(deployment, swap.tokenOut),
        tickSpacing: pool.tickSpacing,
        recipient: swap.recipient,
        deadline: swap.deadline,
        amountIn: swap.amountIn,
        amountOutMinimum: swap.minOut,
        sqrtPriceLimitX96: BigInt(0)
      }]
    })
  }]
}

/**
 * MetaDEX along a path of up to three pools.
 *
 * @stability unstable
 * @category calls
 * @since 0.0.0
 */
export const pathCalls = (deployment: Deployment, swap: {
  readonly path: ReadonlyArray<RouteToken>
  readonly amountIn: bigint
  readonly minOut: bigint
  readonly recipient: Address
  readonly deadline: bigint
}): Pair => {
  const router = deployment.exchange.router
  return [approve(tokenOf(deployment, swap.path[0]!), router, swap.amountIn), {
    to: router,
    data: encodeFunctionData({
      abi: swapRouterAbi,
      functionName: "exactInput",
      args: [{
        path: encodePath(deployment, swap.path),
        recipient: swap.recipient,
        deadline: swap.deadline,
        amountIn: swap.amountIn,
        amountOutMinimum: swap.minOut
      }]
    })
  }]
}

/**
 * An aggregator's swap: its API's calldata (`checkKyberRoute`, `checkZeroExQuote` first), after an approval of exactly
 * the input to its router (Kyber) or `AllowanceHolder` (0x).
 *
 * @stability unstable
 * @category calls
 * @since 0.0.0
 */
export const aggregatorCalls = (deployment: Deployment, swap: {
  readonly venue: "kyber" | "zeroEx"
  readonly tokenIn: RouteToken
  readonly amountIn: bigint
  readonly data: Hex
}): Pair => {
  const target = swap.venue === "kyber"
    ? deployment.aggregators.kyber?.router
    : deployment.aggregators.zeroEx?.allowanceHolder
  if (target === undefined) throw new Error(`no ${swap.venue} on ${deployment.network}`)
  return [approve(tokenOf(deployment, swap.tokenIn), target, swap.amountIn), { to: target, data: swap.data }]
}

/**
 * A route's calls: a pair per leg, each leg asking its share of the route's minimum out (`minOut × its quote / the
 * route's quote`, rounded up), aggregator legs with their API's calldata (`built`, by leg). The route is in the app's
 * units and the calls in the chain's: what a leg sends rounds down, the least it takes rounds up.
 *
 * With `revokeAllowances`, an aggregator leg's swap is followed by an approval of 0 to the same spender: a route that
 * takes less than it was allowed leaves nothing an opaque route could later spend. For the owner's operations only:
 * an agent's operation may not end with an approval, and `TradeGuard` already requires its allowances used up.
 *
 * @stability unstable
 * @category calls
 * @since 0.0.0
 */
export const routeCalls = (deployment: Deployment, route: Route, options: {
  readonly recipient: Address
  readonly built?: ReadonlyArray<Hex | null> | undefined
  readonly revokeAllowances?: boolean | undefined
}): ReadonlyArray<Call> => {
  const deadline = BigInt(Math.floor(route.deadline.epochMilliseconds / 1000))
  const share = (leg: RouteLeg) =>
    route.quotedOut === BigInt(0) ? BigInt(0) : (route.minOut * leg.quotedOut + route.quotedOut - BigInt(1)) /
      route.quotedOut
  const amountIn = (leg: RouteLeg) => toRaw(deployment, leg.path[0]!, leg.amountIn, "down")
  return route.legs.flatMap((leg, index): ReadonlyArray<Call> => {
    if (leg.venue === "kyber" || leg.venue === "zeroEx") {
      const data = options.built?.[index]
      if (data === undefined || data === null) throw new Error(`leg ${index} has no built ${leg.venue} route`)
      const pair = aggregatorCalls(deployment, {
        venue: leg.venue,
        tokenIn: leg.path[0]!,
        amountIn: amountIn(leg),
        data
      })
      if (options.revokeAllowances !== true) return pair
      return [...pair, approve(tokenOf(deployment, leg.path[0]!), pair[1].to, BigInt(0))]
    }
    const swap = {
      amountIn: amountIn(leg),
      minOut: toRaw(deployment, leg.path[leg.path.length - 1]!, share(leg), "up"),
      recipient: options.recipient,
      deadline
    }
    return leg.path.length === 2
      ? singleCalls(deployment, { ...swap, tokenIn: leg.path[0]!, tokenOut: leg.path[1]! })
      : pathCalls(deployment, { ...swap, path: leg.path })
  })
}
