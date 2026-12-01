// How a trade went to market, in words: why the planner chose its route, why another route wasn't considered, and
// each venue's share for `RouteBreakdown`.
import type { Choice, Rejection, Route } from "@bluechip/domain/trading/Route"
import type { RouteVenue } from "@bluechip/ui/bluechip/route-breakdown"
import { ROUTE_VENUE_NAMES } from "./venueWords.ts"

/** Why the planner chose the route it sent, as a sentence. */
export const CHOICE_WORDS: Readonly<Record<Choice, string>> = {
  mostAfterGas: "It brought the most after gas.",
  singlePoolWithinBp: "The exchange's own pool was within 0.01% of the best, and it's the simplest to send.",
  onlyCandidate: "It was the only route with a price."
}

/** Why a route wasn't considered, as a sentence. */
export const REJECTION_WORDS: Readonly<Record<Rejection, string>> = {
  noSlippageTerms: "0x didn't say the least it would deliver, so its route couldn't be checked.",
  otherSettler: "0x routed through a contract this agent doesn't list.",
  quoteFailed: "It didn't give a price.",
  timedOut: "It took too long to give a price.",
  notAllowed: "This agent doesn't trade there."
}

/**
 * Each venue of `route` with its share of what went in, for `RouteBreakdown`: legs through the same venue add up, and
 * a venue's path shows when it's its only leg.
 */
export const routeVenues = (route: Pick<Route, "legs" | "amountIn">): ReadonlyArray<RouteVenue> => {
  const byName = new Map<string, { amountIn: bigint; paths: Array<ReadonlyArray<string>> }>()
  for (const leg of route.legs) {
    const name = ROUTE_VENUE_NAMES[leg.venue]
    const venue = byName.get(name) ?? { amountIn: BigInt(0), paths: [] }
    byName.set(name, { amountIn: venue.amountIn + leg.amountIn, paths: [...venue.paths, leg.path] })
  }

  return [...byName].map(([name, venue]) => {
    const share = route.amountIn === BigInt(0) ? 0 : Number(venue.amountIn * BigInt(10_000) / route.amountIn) / 100
    return venue.paths.length === 1 ? { name, share, path: venue.paths[0]! } : { name, share }
  })
}
