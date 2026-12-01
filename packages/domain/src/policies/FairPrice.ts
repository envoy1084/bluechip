/**
 * The `fairPrice` policy: how far a fill may be from Chainlink's price, with half the collar while prices are paused
 * (weekends and holidays, when the agent trades then: `trade`'s `tradeWhilePaused`). Judges each operation on its own,
 * so it bounds no loss across trades: the weekly loss limit does. Enforced by `StandardRules`' fair price.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { formatPercent } from "./Format.ts"
import * as Policy from "./Policy.ts"

/**
 * The collar in basis points.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const FairPriceConfig = Schema.Struct({ collarBps: Schema.Int })

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type FairPriceConfig = typeof FairPriceConfig.Type

/**
 * Prices up to this old are live: Chainlink's stock feeds update on a 0.5% move or every 24 hours, plus slack.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const LIVE_PRICE_SECONDS = 26 * 60 * 60

/**
 * Prices up to this old are paused rather than broken: the longest weekend with a holiday, plus slack. Older prices
 * are stale and nothing trades on them.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const PAUSED_PRICE_SECONDS = 80 * 60 * 60

/**
 * The collar while prices are paused: half the live one.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const pausedCollar = (config: FairPriceConfig): number => Math.floor(config.collarBps / 2)

/**
 * @stability unstable
 * @category policies
 * @since 0.0.0
 */
export const fairPrice = Policy.make({
  id: "fairPrice",
  kind: "rule",
  title: "Fair price",
  summary: "How far from Chainlink's price a trade may fill.",
  aliases: ["price protection", "price check", "collar", "market price"],
  examples: ["Never pay more than 0.5% over the market price"],
  config: FairPriceConfig,
  fields: {
    collarBps: new Policy.Field({
      label: "Furthest from Chainlink's price",
      unit: "bps",
      min: 10,
      max: 500,
      choices: [50, 100, 200]
    })
  },
  required: false,
  hidden: false,
  defaults: { collarBps: 100 },
  describe: (config) => ({
    can: [],
    never: [`Trade more than ${formatPercent(config.collarBps)} away from Chainlink's price`]
  }),
  compare: (before, after) => Policy.compareNumbers(before.collarBps, after.collarBps, "lower")
})
