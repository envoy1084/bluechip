/**
 * What an operation moved for the account, read back from its receipt's `Transfer` logs: what left it of the token it
 * paid with and what reached it of the token it bought, whatever route and venues it took (a path's middle tokens move
 * between pools, never through the account).
 *
 * @since 0.0.0
 */
import { type Address, decodeEventLog, erc20Abi, isAddressEqual, type Log } from "viem"

/**
 * The amounts of `tokenIn` that left `account` and of `tokenOut` that reached it in `logs`; `undefined` when either is
 * none (the trade didn't happen).
 *
 * @stability unstable
 * @category fills
 * @since 0.0.0
 */
export const fillOf = (
  logs: ReadonlyArray<Log>,
  trade: { readonly tokenIn: Address; readonly tokenOut: Address },
  account: Address
): { readonly amountIn: bigint; readonly amountOut: bigint } | undefined => {
  let amountIn = BigInt(0)
  let amountOut = BigInt(0)

  for (const log of logs) {
    let event
    try {
      event = decodeEventLog({ abi: erc20Abi, data: log.data, topics: log.topics })
    } catch {
      continue
    }
    if (event.eventName !== "Transfer") continue
    const { from, to, value } = event.args
    if (isAddressEqual(log.address, trade.tokenIn) && isAddressEqual(from, account)) amountIn += value
    if (isAddressEqual(log.address, trade.tokenOut) && isAddressEqual(to, account)) amountOut += value
  }

  return amountIn > BigInt(0) && amountOut > BigInt(0) ? { amountIn, amountOut } : undefined
}
