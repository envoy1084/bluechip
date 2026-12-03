/**
 * The devnet's Chainlink feeds: every feed bluechip reads (each stock's, ETH / USD and cbBTC / USD) is the devnet's
 * `MockFeed`, whose answer (8 decimals) is in slot 0 and its update time in slot 1, so a test sets both.
 *
 * @since 0.0.0
 */
import { type Deployment, feedOf } from "@bluechip/chain/Deployment"
import * as Effect from "effect/Effect"
import { type Address, decodeFunctionResult, encodeFunctionData, pad, parseAbi } from "viem"
import type { Anvil } from "./Anvil.ts"

const ANSWER_SLOT = pad("0x00")
const UPDATED_AT_SLOT = pad("0x01")

const feedAbi = parseAbi(["function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)"])

/**
 * Every feed `deployment` lists: its stocks' and its hop tokens'.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const feedsOf = (deployment: Deployment): ReadonlyArray<Address> => [
  ...deployment.stocks.flatMap((stock) => feedOf(stock) ?? []),
  deployment.hopTokens.weth.feed,
  deployment.hopTokens.cbBtc.feed
]

/**
 * Sets `feed`'s answer (USD, 8 decimals) and when it was updated (Unix seconds).
 *
 * @stability unstable
 * @category controls
 * @since 0.0.0
 */
export const setFeed = Effect.fnUntraced(function*(anvil: Anvil["Service"], feed: Address, price: bigint, at: number) {
  yield* anvil.setStorage(feed, ANSWER_SLOT, price)
  yield* anvil.setStorage(feed, UPDATED_AT_SLOT, BigInt(at))
})

/**
 * Marks `feed`'s answer as updated at `at` (Unix seconds), keeping the answer.
 *
 * @stability unstable
 * @category controls
 * @since 0.0.0
 */
export const touchFeed = (anvil: Anvil["Service"], feed: Address, at: number) =>
  anvil.setStorage(feed, UPDATED_AT_SLOT, BigInt(at))

/**
 * `feed`'s answer (USD, 8 decimals).
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const readFeed = (anvil: Anvil["Service"], feed: Address) =>
  anvil.call({ to: feed, data: encodeFunctionData({ abi: feedAbi, functionName: "latestRoundData" }) }).pipe(
    Effect.map((data) => decodeFunctionResult({ abi: feedAbi, functionName: "latestRoundData", data })[1])
  )
