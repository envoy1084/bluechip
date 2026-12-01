/**
 * The `unitLimits` policy: the most shares of each stock an agent may move, either way, in one operation and in one UTC
 * day. It needs no price, so it is the rule that bounds what an agent does with a stock that has none: `TradeGuard`
 * refuses an agent that sells such a stock without it. Enforced by `StandardRules`' unit limits, whose ledger is kept
 * per stock, so a change of the agent's stocks keeps what it moved today.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { isPriced, StockSymbol } from "../market/Market.ts"
import { Shares } from "../market/Units.ts"
import { formatShareCount } from "./Format.ts"
import * as Policy from "./Policy.ts"
import { trade } from "./Trade.ts"

/**
 * One stock's limits, in share-token units (1 share = 100 000 000): the most per operation and per UTC day.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const ShareLimit = Schema.Struct({ symbol: StockSymbol, perOperation: Shares, perDay: Shares })

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type ShareLimit = typeof ShareLimit.Type

/**
 * The limits of the stocks it limits; a stock it trades without one moves as the other rules allow.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const UnitLimitsConfig = Schema.Struct({ limits: Schema.Array(ShareLimit) })

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type UnitLimitsConfig = typeof UnitLimitsConfig.Type

const shares = (amount: bigint): string => formatShareCount(Number(amount) / 1e8)

const limitProblems = (config: UnitLimitsConfig, policies: Policy.Entries): ReadonlyArray<string> => {
  const stocks = Policy.configOf(policies, trade)?.stocks ?? []
  const symbols = config.limits.map((limit) => limit.symbol)
  if (new Set(symbols).size !== symbols.length) return ["Each stock can have one limit."]
  if (symbols.some((symbol) => !stocks.includes(symbol))) return ["Limits can only be set for the stocks it trades."]
  if (config.limits.some((limit) => limit.perOperation === BigInt(0))) return ["A limit has to be more than 0 shares."]
  if (config.limits.some((limit) => limit.perOperation > limit.perDay)) {
    return ["The most at once can't be more than the most a day."]
  }
  return stocks.some((symbol) => !isPriced(symbol) && !symbols.includes(symbol))
    ? ["Give every stock without a price a share limit."]
    : []
}

/**
 * @stability unstable
 * @category policies
 * @since 0.0.0
 */
export const unitLimits = Policy.make({
  id: "unitLimits",
  kind: "rule",
  title: "Share limits",
  summary: "The most shares of a stock it may move at once and in a day, whatever the price.",
  aliases: ["unit limits", "share limits", "shares a day", "quantity limit"],
  examples: ["Never sell more than 10 shares of Tesla a day"],
  config: UnitLimitsConfig,
  fields: { limits: new Policy.Field({ label: "Share limits", unit: "shareLimits" }) },
  required: false,
  hidden: false,
  defaults: { limits: [] },
  validate: (config, policies) => limitProblems(config, policies).map((message) => ({ field: "limits", message })),
  describe: (config, context) => ({
    can: [],
    never: config.limits.map((limit) =>
      `Move more than ${shares(limit.perOperation)} of ${context.name(limit.symbol)} at once, or ${
        shares(limit.perDay)
      } a day`
    )
  }),
  compare: (before, after) =>
    Policy.combine([
      // A stock that loses its limit may move as much as the other rules allow.
      before.limits.some((limit) => !after.limits.some((other) => other.symbol === limit.symbol)) ? "looser" : "same",
      ...after.limits.map((limit) => {
        const old = before.limits.find((other) => other.symbol === limit.symbol)
        return old === undefined ?
          "tighter" :
          Policy.combine([
            Policy.compareNumbers(old.perOperation, limit.perOperation, "lower"),
            Policy.compareNumbers(old.perDay, limit.perDay, "lower")
          ])
      })
    ])
})
