/**
 * The app's units and the chain's. bluechip counts USDC in 6 decimals, shares in 8 and prices in USD × 1e8 per share,
 * whatever a network's tokens and feeds use: each {@link Deployment} declares its decimals, and everything that reads or
 * writes the chain scales between the two here. A hop token (WETH, cbBTC) has no unit of the app's: its amounts stay
 * the chain's. Rounding takes the safe side, which the caller names: an amount the account sends rounds down, a
 * minimum out rounds up, a balance or a fill read rounds down, what counts against a limit rounds up.
 *
 * @since 0.0.0
 */
import type { RouteToken } from "@bluechip/domain/trading/Route"
import type { Deployment } from "./Deployment.ts"

/**
 * Which way a scaled amount rounds when it loses precision.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Rounding = "down" | "up"

/**
 * The app's own decimals: USDC's 6, shares' 8, and prices' 8 (USD × 1e8, as Chainlink's stock feeds answer).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const APP_DECIMALS = { usdc: 6, shares: 8, price: 8 } as const

/**
 * An `IPriceSource`'s decimals: USD × 1e18 per whole token.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const SOURCE_DECIMALS = 18

const TEN = BigInt(10)

/**
 * `amount` with `from` decimals as an amount with `to` decimals, rounded as `rounding` says when it loses precision.
 *
 * **Example** (Scaling between decimals)
 *
 * ```ts import.meta.vitest
 * import { scale } from "@bluechip/chain/Units"
 *
 * scale(1_500_000n, 6, 18, "down") // => 1_500_000_000_000_000_000n
 * scale(1_000_000_000_000_000_001n, 18, 6, "down") // => 1_000_000n
 * scale(1_000_000_000_000_000_001n, 18, 6, "up") // => 1_000_001n
 * ```
 *
 * @stability unstable
 * @category conversions
 * @since 0.0.0
 */
export const scale = (amount: bigint, from: number, to: number, rounding: Rounding): bigint => {
  if (from === to) return amount
  if (to > from) return amount * TEN ** BigInt(to - from)

  const divisor = TEN ** BigInt(from - to)
  const down = amount / divisor
  return rounding === "up" && down * divisor !== amount ? down + BigInt(1) : down
}

/**
 * The decimals of `token` on `deployment`'s chain.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const decimalsOf = (deployment: Deployment, token: RouteToken): number => {
  if (token === "USDC") return deployment.usdcDecimals
  if (token === "WETH") return deployment.hopTokens.weth.decimals
  if (token === "cbBTC") return deployment.hopTokens.cbBtc.decimals
  const stock = deployment.stocks.find((candidate) => candidate.symbol === token)
  if (stock === undefined) throw new Error(`no stock ${token} on ${deployment.network}`)
  return stock.decimals
}

const appDecimalsOf = (deployment: Deployment, token: RouteToken): number =>
  token === "USDC"
    ? APP_DECIMALS.usdc
    : token === "WETH" || token === "cbBTC"
    ? decimalsOf(deployment, token)
    : APP_DECIMALS.shares

/**
 * The chain's amount of `token` for the app's `amount`: what a call sends or asks.
 *
 * @stability unstable
 * @category conversions
 * @since 0.0.0
 */
export const toRaw = (deployment: Deployment, token: RouteToken, amount: bigint, rounding: Rounding): bigint =>
  scale(amount, appDecimalsOf(deployment, token), decimalsOf(deployment, token), rounding)

/**
 * The app's amount of `token` for the chain's `raw`: a balance, a quote, a fill.
 *
 * @stability unstable
 * @category conversions
 * @since 0.0.0
 */
export const fromRaw = (deployment: Deployment, token: RouteToken, raw: bigint, rounding: Rounding): bigint =>
  scale(raw, decimalsOf(deployment, token), appDecimalsOf(deployment, token), rounding)
