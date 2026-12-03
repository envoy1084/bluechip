/**
 * The `venues` policy: where an agent may trade. Aerodrome's pools (one pool, or a path of up to three, every hop read
 * by the Slipstream venue adapter), and the aggregators KyberSwap and 0x, whose routes their adapters read only at the
 * outer layer: who is paid, the tokens, the amount and the minimum out. `TradeGuard` then judges what arrived, which is
 * why an aggregator needs a weekly loss limit, and never trades a stock without a price.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { isPriced } from "../market/Market.ts"
import { listNames } from "./Format.ts"
import * as Policy from "./Policy.ts"
import { trade } from "./Trade.ts"

/**
 * A venue: Aerodrome's pools (`pools`), KyberSwap (`kyber`) or 0x (`zeroEx`).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Venue = Schema.Literals(["pools", "kyber", "zeroEx"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Venue = typeof Venue.Type

/**
 * The venues whose routes the guard can't read inside: an agent using one needs a weekly loss limit.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const AGGREGATORS: ReadonlyArray<Venue> = ["kyber", "zeroEx"]

/**
 * The aggregators the best price uses today: KyberSwap. 0x stays listed in Base's catalog, so turning it on needs no new
 * catalog, but isn't offered until bluechip asks it for quotes (`ZEROEX_API_KEY`).
 *
 * **Example** (The best price's aggregators)
 *
 * ```ts import.meta.vitest
 * import { OFFERED_AGGREGATORS } from "@bluechip/domain/policies/Venues"
 *
 * OFFERED_AGGREGATORS // => ["kyber"]
 * ```
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const OFFERED_AGGREGATORS: ReadonlyArray<Venue> = ["kyber"]

/**
 * Each venue's name in sentences.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const VENUE_NAMES: Readonly<Record<Venue, string>> = {
  pools: "Aerodrome",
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
 * @category predicates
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
  summary: "Aerodrome only, or the best price across Aerodrome and KyberSwap.",
  aliases: ["venues", "exchanges", "aggregators", "routes", "best price", "Kyber", "0x", "Aerodrome"],
  examples: ["Let it find the best price across exchanges", "Only trade on Aerodrome"],
  config: VenuesConfig,
  fields: { venues: new Policy.Field({ label: "Where it trades", unit: "venues" }) },
  required: true,
  hidden: false,
  // Aerodrome alone to start, as every template does: the best price across exchanges is a choice.
  defaults: { venues: ["pools"] },
  validate: (config, policies) => {
    const problems: Array<Policy.FieldProblem> = []
    if (config.venues.length === 0) problems.push({ field: "venues", message: "Pick at least one venue." })
    if (new Set(config.venues).size !== config.venues.length) {
      problems.push({ field: "venues", message: "Each venue can be picked once." })
    }
    if (!usesAggregator(config)) return problems

    if (!policies.some((entry) => entry.id === "slippageBudget")) {
      problems.push({ field: "venues", message: "The best price across exchanges needs a weekly loss limit." })
    }
    if ((Policy.configOf(policies, trade)?.stocks ?? []).some((symbol) => !isPriced(symbol))) {
      problems.push({ field: "venues", message: "A stock without a price trades only on Aerodrome." })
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
