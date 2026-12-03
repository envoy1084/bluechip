/**
 * How a trade goes to market: the route the planner chose (its legs, each a venue and a path of up to three pools, the
 * input each takes and what it quoted), the minimum out and deadline it's sent with, and every candidate it compared,
 * so the activity page, the assistant and the audit trail can say why.
 *
 * Choosing is pure: what arrives after gas (`net = quoted out − gas cost`, both in the output token) decides, and the
 * single pool is kept when another route beats it by less than one basis point (it's the cheapest to send and the
 * simplest to explain).
 *
 * @since 0.0.0
 */
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { Payer } from "../gas/Gas.ts"
import { Usdc } from "../market/Units.ts"
import { Asset } from "../policies/Rebalance.ts"
import type { Venue } from "../policies/Venues.ts"

/**
 * A token a route moves through: USDC, a stock, or a hop of a path (WETH, cbBTC).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const RouteToken = Schema.Union([Asset, Schema.Literals(["WETH", "cbBTC"])])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type RouteToken = typeof RouteToken.Type

/**
 * The venue a leg went through: one of Aerodrome's pools (`single`), a path of up to three of them (`paths`),
 * KyberSwap or 0x. An agent's `venues` rule allows Aerodrome as a whole (`pools`); how a route uses it is the
 * planner's choice.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const RouteVenue = Schema.Literals(["single", "paths", "kyber", "zeroEx"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type RouteVenue = typeof RouteVenue.Type

/**
 * The `venues` rule's venue a route's venue belongs to.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const venueOfRoute = (venue: RouteVenue): Venue => venue === "single" || venue === "paths" ? "pools" : venue

/**
 * One leg of a route: a venue, the tokens along its path (two for one pool, up to four for three hops), the input it
 * takes and what its quote said it returns.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class RouteLeg extends Schema.Class<RouteLeg>("@bluechip/domain/trading/Route/RouteLeg")({
  venue: RouteVenue,
  path: Schema.Array(RouteToken).check(Schema.isMinLength(2), Schema.isMaxLength(4)),
  amountIn: Schema.BigInt,
  quotedOut: Schema.BigInt
}) {}

/**
 * The route a trade is sent with.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Route extends Schema.Class<Route>("@bluechip/domain/trading/Route/Route")({
  tokenIn: Asset,
  tokenOut: Asset,
  amountIn: Schema.BigInt,
  legs: Schema.Array(RouteLeg),
  quotedOut: Schema.BigInt,
  /** The least it accepts: the quote less the tolerance, never looser than the agent's fair-price collar. */
  minOut: Schema.BigInt,
  deadline: Schema.DateTimeUtc
}) {}

/**
 * Why a candidate wasn't considered: 0x settled without its slippage terms (its actions pay the taker directly, so
 * validation can't read who gets the output), 0x routed through a Settler other than the one the agent lists, the
 * quote failed or timed out, or the agent may not trade through that venue.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Rejection = Schema.Literals(["noSlippageTerms", "otherSettler", "quoteFailed", "timedOut", "notAllowed"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Rejection = typeof Rejection.Type

/**
 * A route the planner compared: its legs, what it quoted, what sending it costs in gas (in the output token), and what
 * arrives after gas; or why it wasn't considered.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Candidate extends Schema.Class<Candidate>("@bluechip/domain/trading/Route/Candidate")({
  legs: Schema.Array(RouteLeg),
  quotedOut: Schema.BigInt,
  gasCost: Schema.BigInt,
  rejected: Schema.NullOr(Rejection)
}) {}

/**
 * Why the chosen route won: it brings the most after gas, it's the single pool and nothing beats it by a basis point,
 * or it was the only one quoted.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Choice = Schema.Literals(["mostAfterGas", "singlePoolWithinBp", "onlyCandidate"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Choice = typeof Choice.Type

/**
 * The route sent, every candidate (`chosen` is the winner's position) and why it won.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class RoutePlan extends Schema.Class<RoutePlan>("@bluechip/domain/trading/Route/RoutePlan")({
  route: Route,
  candidates: Schema.Array(Candidate),
  chosen: Schema.Int,
  choice: Choice,
  /** bluechip's fee on the trade at its rate (`null` for a plan of a route alone, before its operation is built). */
  fee: Schema.NullOr(Schema.Struct({ bps: Schema.Int, usdc: Usdc }))
}) {}

/**
 * A sent trade's route plan, with what its gas cost in dollars and who paid it (bluechip's sponsored gas, or your
 * cash) once its operation is in a block; `null` until then.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class SentRoute extends Schema.Class<SentRoute>("@bluechip/domain/trading/Route/SentRoute")({
  plan: RoutePlan,
  gas: Schema.NullOr(Schema.Struct({ usd: Schema.Number, payer: Payer }))
}) {}

/**
 * What a candidate brings after gas.
 *
 * @stability unstable
 * @category scoring
 * @since 0.0.0
 */
export const netOf = (candidate: Pick<Candidate, "quotedOut" | "gasCost">): bigint =>
  candidate.quotedOut - candidate.gasCost

/**
 * Whether a candidate is MetaDEX's single pool.
 *
 * @stability unstable
 * @category scoring
 * @since 0.0.0
 */
export const isSinglePool = (candidate: Pick<Candidate, "legs">): boolean =>
  candidate.legs.length === 1 && candidate.legs[0]!.venue === "single" && candidate.legs[0]!.path.length === 2

/**
 * The candidate to send, by position, and why; fails when none was quoted.
 *
 * **Example** (The single pool, within a basis point of the best)
 *
 * ```ts import.meta.vitest
 * import { choose } from "@bluechip/domain/trading/Route"
 * import * as Result from "effect/Result"
 *
 * const single = { legs: [{ venue: "single", path: ["USDC", "NVDA"] }], quotedOut: 1_000_000n, gasCost: 0n, rejected: null }
 * const kyber = { legs: [{ venue: "kyber", path: ["USDC", "NVDA"] }], quotedOut: 1_000_050n, gasCost: 0n, rejected: null }
 * Result.getOrThrow(choose([single, kyber] as never)) // => { index: 0, choice: "singlePoolWithinBp" }
 * ```
 *
 * @stability unstable
 * @category scoring
 * @since 0.0.0
 */
export const choose = (
  candidates: ReadonlyArray<Pick<Candidate, "legs" | "quotedOut" | "gasCost" | "rejected">>
): Result.Result<{ readonly index: number; readonly choice: Choice }, string> => {
  const quoted = candidates.flatMap((candidate, index) => candidate.rejected === null ? [{ candidate, index }] : [])
  if (quoted.length === 0) return Result.fail("No venue quoted this trade.")
  if (quoted.length === 1) return Result.succeed({ index: quoted[0]!.index, choice: "onlyCandidate" })

  const best = quoted.reduce((most, entry) => netOf(entry.candidate) > netOf(most.candidate) ? entry : most)
  const single = quoted.find((entry) => isSinglePool(entry.candidate))
  if (single !== undefined && single.index !== best.index) {
    const margin = netOf(best.candidate) - netOf(single.candidate)
    if (margin * BigInt(10_000) < netOf(best.candidate)) {
      return Result.succeed({ index: single.index, choice: "singlePoolWithinBp" })
    }
  }
  return Result.succeed({ index: best.index, choice: "mostAfterGas" })
}

/**
 * Which of an operation's routes to plan again without a split, by position, so its venue calls fit in `maxLegs`:
 * each split route takes one call more than a single one, so as many as the calls over, those whose split gains least
 * over their best one-call candidate first (in basis points, since each route's output is in its own token). A split
 * with no one-call candidate quoted is kept; when too few can be dropped, every one that can is.
 *
 * **Example** (Nine calls, eight allowed: the split that gains least goes)
 *
 * ```ts import.meta.vitest
 * import { unsplitFor } from "@bluechip/domain/trading/Route"
 *
 * const leg = { venue: "single", path: ["USDC", "NVDA"] }
 * const plan = (split: bigint, single: bigint) => ({
 *   route: { legs: [leg, leg] },
 *   chosen: 0,
 *   candidates: [
 *     { legs: [leg, leg], quotedOut: split, gasCost: 0n, rejected: null },
 *     { legs: [leg], quotedOut: single, gasCost: 0n, rejected: null }
 *   ]
 * })
 * const one = { route: { legs: [leg] }, chosen: 0, candidates: [] }
 * unsplitFor([plan(1_010n, 1_000n), plan(1_001n, 1_000n), one, one, one, one, one] as never, 8) // => [1]
 * ```
 *
 * @stability unstable
 * @category scoring
 * @since 0.0.0
 */
export const unsplitFor = (
  plans: ReadonlyArray<Pick<RoutePlan, "route" | "candidates" | "chosen">>,
  maxLegs: number
): ReadonlyArray<number> => {
  const over = plans.reduce((calls, plan) => calls + plan.route.legs.length, 0) - maxLegs
  if (over <= 0) return []

  const gains = plans.flatMap((plan, index) => {
    if (plan.route.legs.length < 2) return []
    const single = plan.candidates
      .filter((candidate) => candidate.rejected === null && candidate.legs.length === 1)
      .reduce<bigint | null>(
        (most, candidate) => most === null || netOf(candidate) > most ? netOf(candidate) : most,
        null
      )
    if (single === null || single <= BigInt(0)) return []
    const chosen = plan.candidates[plan.chosen]
    const gain = chosen === undefined ? BigInt(0) : (netOf(chosen) - single) * BigInt(10_000) / single
    return [{ index, gain, saves: plan.route.legs.length - 1 }]
  })

  const dropped: Array<number> = []
  let saved = 0
  for (const split of [...gains].sort((a, b) => (a.gain < b.gain ? -1 : a.gain > b.gain ? 1 : a.index - b.index))) {
    if (saved >= over) break
    dropped.push(split.index)
    saved += split.saves
  }
  return dropped.sort((a, b) => a - b)
}

/**
 * The route's tolerance by default: 0.5% under its quote.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const DEFAULT_TOLERANCE_BPS = 50

/**
 * The least a route accepts: `quoted × (1 − tolerance)`, the tolerance never wider than the agent's fair-price collar
 * (a route the guard would refuse isn't sent), rounded up.
 *
 * **Example** (A 1% collar, the default tolerance)
 *
 * ```ts import.meta.vitest
 * import { minOutOf } from "@bluechip/domain/trading/Route"
 *
 * minOutOf(1_000_000n, { collarBps: 100 }) // => 995000n
 * ```
 *
 * @stability unstable
 * @category scoring
 * @since 0.0.0
 */
export const minOutOf = (
  quotedOut: bigint,
  options: { readonly collarBps: number; readonly toleranceBps?: number }
): bigint => {
  const tolerance = BigInt(Math.min(options.toleranceBps ?? DEFAULT_TOLERANCE_BPS, options.collarBps))
  const bps = BigInt(10_000)
  return (quotedOut * (bps - tolerance) + bps - BigInt(1)) / bps
}
