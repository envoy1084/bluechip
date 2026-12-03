/**
 * What swaps would return right now, from MetaDEX's quoter (`quoteExactInputSingleV3`, run with `eth_call`): one pool
 * in the chain's units, a path hop by hop (each hop's input is the last one's output) in the app's, and many
 * independent quotes in one `multicall` in the chain's, as the route planner asks for a whole round of candidates at
 * once.
 *
 * @since 0.0.0
 */
import type { RouteToken } from "@bluechip/domain/trading/Route"
import * as Effect from "effect/Effect"
import type { Address } from "viem"
import type { ChainClient } from "../ChainClient.ts"
import { fromRaw, toRaw } from "../Units.ts"
import { metaquoterAbi } from "./Aerodrome.ts"
import { poolBetween, tokenOf } from "./Calls.ts"

/**
 * The amount out of swapping `amountIn` of `tokenIn` in `pool`, both in the chain's units. Fails with a `ChainError`
 * when the pool can't fill it.
 *
 * @stability unstable
 * @category quotes
 * @since 0.0.0
 */
export const quoteExactIn = (
  chain: ChainClient["Service"],
  input: { readonly pool: Address; readonly tokenIn: Address; readonly amountIn: bigint }
) =>
  chain.use("quote", async (client) => {
    const { result } = await client.simulateContract({
      address: chain.deployment.exchange.quoter,
      abi: metaquoterAbi,
      functionName: "quoteExactInputSingleV3",
      args: [input.pool, input.tokenIn, input.amountIn, BigInt(0)]
    })
    return result[0]
  })

/**
 * The amount out of `amountIn` along `path` (one to three hops: one is the exchange's single pool), quoted hop by
 * hop. Both amounts are the app's: the input scaled to the chain's units rounded down, the output back rounded down,
 * so a quote never promises more than the pools give. Fails with a `ChainError` when a pool can't fill it.
 *
 * @stability unstable
 * @category quotes
 * @since 0.0.0
 */
export const quotePath = Effect.fnUntraced(function*(
  chain: ChainClient["Service"],
  path: ReadonlyArray<RouteToken>,
  amountIn: bigint
) {
  const { deployment } = chain
  let amount = toRaw(deployment, path[0]!, amountIn, "down")
  for (let index = 1; index < path.length; index++) {
    const pool = poolBetween(deployment, path[index - 1]!, path[index]!)
    if (pool === null) return yield* Effect.die(new Error(`no pool of ${path[index - 1]} and ${path[index]}`))
    amount = yield* quoteExactIn(chain, {
      pool: pool.address,
      tokenIn: tokenOf(deployment, path[index - 1]!),
      amountIn: amount
    })
  }
  return fromRaw(deployment, path[path.length - 1]!, amount, "down")
})

/**
 * Many single-pool quotes in one `multicall`: each the amount out, or `null` when that pool couldn't fill it. Amounts
 * are the chain's: a path's hops pass them on as they are, and its ends scale them (`toRaw`, `fromRaw`).
 *
 * @stability unstable
 * @category quotes
 * @since 0.0.0
 */
export const quoteMany = (
  chain: ChainClient["Service"],
  inputs: ReadonlyArray<{ readonly pool: Address; readonly tokenIn: Address; readonly amountIn: bigint }>
) =>
  chain.use("quote many", async (client) => {
    const results = await client.multicall({
      allowFailure: true,
      contracts: inputs.map((input) => ({
        address: chain.deployment.exchange.quoter,
        abi: metaquoterAbi,
        functionName: "quoteExactInputSingleV3" as const,
        args: [input.pool, input.tokenIn, input.amountIn, BigInt(0)] as const
      }))
    })
    return results.map((result) => result.status === "success" ? result.result[0] : null)
  })
