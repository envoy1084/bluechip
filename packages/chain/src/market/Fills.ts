/**
 * What an operation moved for the account, read back from its receipt's `Transfer` logs: what left it of the token it
 * paid with and what reached it of the token it bought, whatever route and venues it took (a path's middle tokens move
 * between pools, never through the account).
 *
 * @since 0.0.0
 */
import { type Address, decodeEventLog, erc20Abi, isAddressEqual, type Log } from "viem"

/**
 * The amounts of `tokenIn` that left `account` and of `tokenOut` that reached it in `logs`, in the chain's units
 * (`fromRaw` gives the app's); `undefined` when either is none (the trade didn't happen).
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
    const transfer = transferOf(log)
    if (transfer === undefined) continue
    const { from, to, value } = transfer
    if (isAddressEqual(log.address, trade.tokenIn) && isAddressEqual(from, account)) amountIn += value
    if (isAddressEqual(log.address, trade.tokenOut) && isAddressEqual(to, account)) amountOut += value
  }

  return amountIn > BigInt(0) && amountOut > BigInt(0) ? { amountIn, amountOut } : undefined
}

const transferOf = (log: Log) => {
  try {
    const event = decodeEventLog({ abi: erc20Abi, data: log.data, topics: log.topics })
    return event.eventName === "Transfer" ? event.args : undefined
  } catch {
    return undefined
  }
}

/**
 * The `Transfer` logs of one operation that moved the account's tokens, split between the trades it made in turn
 * (one per stock), so each trade's {@link fillOf} reads only what it moved. A token only one trade uses is that
 * trade's. A token several share (USDC, in a plan of buys) belongs to one of the trades whose own transfers are
 * either side of it, and it must be the token that trade pays with (leaving) or is paid in (arriving): first the one
 * whose neighbouring transfer has the same counterparty (a pool pays out, then takes its payment), else the next when
 * leaving (paid ahead, as a path's first pool or an aggregator is) and the last when arriving (a path's last pool pays
 * after). Anything else (a paymaster's charge after the last buy) belongs to no trade.
 *
 * @stability unstable
 * @category fills
 * @since 0.0.0
 */
export const fillLogsOf = (
  logs: ReadonlyArray<Log>,
  trades: ReadonlyArray<{ readonly tokenIn: Address; readonly tokenOut: Address }>,
  account: Address
): ReadonlyArray<ReadonlyArray<Log>> => {
  const usersOf = (token: Address) =>
    trades.flatMap((trade, index) =>
      isAddressEqual(trade.tokenIn, token) || isAddressEqual(trade.tokenOut, token) ? [index] : []
    )
  const moves = logs.flatMap((log) => {
    const transfer = transferOf(log)
    if (transfer === undefined) return []
    const leaves = isAddressEqual(transfer.from, account)
    if (!leaves && !isAddressEqual(transfer.to, account)) return []
    return [{ log, leaves, counterparty: leaves ? transfer.to : transfer.from, users: usersOf(log.address) }]
  })

  const split = trades.map((): Array<Log> => [])
  for (const [at, move] of moves.entries()) {
    if (move.users.length === 1) {
      split[move.users[0]!]!.push(move.log)
      continue
    }
    if (move.users.length === 0) continue

    const fits = (own: (typeof moves)[number] | undefined) => {
      if (own === undefined) return false
      const trade = trades[own.users[0]!]!
      return isAddressEqual(move.leaves ? trade.tokenIn : trade.tokenOut, move.log.address)
    }
    const before = moves.slice(0, at).findLast((other) => other.users.length === 1)
    const after = moves.slice(at + 1).find((other) => other.users.length === 1)
    const neighbours = [before, after].filter(fits)
    const owner = neighbours.find((own) => isAddressEqual(own!.counterparty, move.counterparty)) ??
      (move.leaves ? (fits(after) ? after : undefined) : (fits(before) ? before : undefined))
    if (owner !== undefined) split[owner.users[0]!]!.push(move.log)
  }
  return split
}
