/**
 * The `venues` policy: where an agent may trade. Aerodrome's MetaDEX in one pool or along a path of up to three pools
 * (`TradePolicy` reads every hop), and the aggregators KyberSwap and 0x, whose routes `TradePolicy` reads only at
 * their outer layer: who is paid, the tokens, the amount and the minimum out. `TradeGuard` then judges what arrived,
 * which is why an aggregator needs the rules that bound a route validation can't read.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { listNames } from "./Format.ts"
import * as Policy from "./Policy.ts"

/**
 * A venue: MetaDEX in one pool (`single`), MetaDEX along a path (`paths`), KyberSwap (`kyber`) or 0x (`zeroEx`).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Venue = Schema.Literals(["single", "paths", "kyber", "zeroEx"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Venue = typeof Venue.Type

/**
 * The venues whose routes validation can't read inside.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const AGGREGATORS: ReadonlyArray<Venue> = ["kyber", "zeroEx"]

/**
 * The rules an aggregator's route needs, as `TradeGuard` refuses to configure without them: the price it fills at,
 * what it may lose in a week, and the size of each trade.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const AGGREGATOR_RULES = ["fairPrice", "slippageBudget", "tradeSize"] as const

/**
 * Each venue's name in sentences.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const VENUE_NAMES: Readonly<Record<Venue, string>> = {
  single: "Aerodrome",
  paths: "Aerodrome through other pools",
  kyber: "KyberSwap",
  zeroEx: "0x"
}

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const VenuesConfig = Schema.Struct({ venues: Schema.Array(Venue) })

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type VenuesConfig = typeof VenuesConfig.Type

/**
 * Whether `config` lets the agent trade through an aggregator.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const usesAggregator = (config: VenuesConfig): boolean =>
  config.venues.some((venue) => AGGREGATORS.includes(venue))

/**
 * @stability unstable
 * @category policies
 * @since 0.0.0
 */
export const venues = Policy.make({
  id: "venues",
  kind: "trade",
  title: "Where it trades",
  summary: "The exchanges and aggregators it may trade through.",
  aliases: ["venues", "exchanges", "aggregators", "routes", "Kyber", "0x", "Aerodrome"],
  examples: ["Let it use KyberSwap for big trades", "Only trade on Aerodrome"],
  config: VenuesConfig,
  fields: { venues: new Policy.Field({ label: "Venues", unit: "venues" }) },
  required: true,
  hidden: false,
  defaults: { venues: ["single", "paths"] },
  validate: (config, policies) => {
    const problems: Array<Policy.FieldProblem> = []
    if (config.venues.length === 0) problems.push({ field: "venues", message: "Pick at least one venue." })
    if (new Set(config.venues).size !== config.venues.length) {
      problems.push({ field: "venues", message: "Each venue can be picked once." })
    }
    const missing = AGGREGATOR_RULES.filter((id) => !policies.some((entry) => entry.id === id))
    if (usesAggregator(config) && missing.length > 0) {
      problems.push({
        field: "venues",
        message: "An aggregator needs a fair price, a weekly slippage budget and a trade size."
      })
    }
    return problems
  },
  describe: (config) => ({
    can: [`Trade through ${listNames(config.venues.map((venue) => VENUE_NAMES[venue]))}`],
    never: ["Trade anywhere else"]
  }),
  compare: (before, after) =>
    after.venues.some((venue) => !before.venues.includes(venue)) ?
      "looser" :
      before.venues.some((venue) => !after.venues.includes(venue)) ?
      "tighter" :
      "same"
})
