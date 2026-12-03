// How a trade went to market, in words: why another route wasn't considered, and each venue's share for
// `RouteBreakdown`.
import type { Rejection, Route, RouteVenue as Venue } from "@bluechip/domain/trading/Route"
import type { RouteVenue } from "@bluechip/ui/bluechip/route-breakdown"
import { ROUTE_VENUE_NAMES } from "./venueWords.ts"

/** Why a route wasn't considered, as a sentence. */
export const REJECTION_WORDS: Readonly<Record<Rejection, string>> = {
  noSlippageTerms: "0x didn't say the least it would deliver, so its route couldn't be checked.",
  otherSettler: "0x routed through a contract this agent doesn't list.",
  quoteFailed: "It didn't give a price.",
  timedOut: "It took too long to give a price.",
  notAllowed: "This agent doesn't trade there."
}

const MARKS: Readonly<Record<Venue, RouteVenue["mark"]>> = {
  single: "aerodrome",
  paths: "aerodrome",
  kyber: "kyberSwap",
  zeroEx: "zeroEx"
}

/**
 * Each venue of `route` with its mark and share of what went in, for `RouteBreakdown`: legs through the same venue add up, and
 * a venue's path shows when it's its only leg.
 */
export const routeVenues = (route: Pick<Route, "legs" | "amountIn">): ReadonlyArray<RouteVenue> => {
  const byName = new Map<string, { mark: RouteVenue["mark"]; amountIn: bigint; paths: Array<ReadonlyArray<string>> }>()
  for (const leg of route.legs) {
    const name = ROUTE_VENUE_NAMES[leg.venue]
    const venue = byName.get(name) ?? { mark: MARKS[leg.venue], amountIn: BigInt(0), paths: [] }
    byName.set(name, { ...venue, amountIn: venue.amountIn + leg.amountIn, paths: [...venue.paths, leg.path] })
  }

  return [...byName].map(([name, { amountIn, mark, paths }]) => {
    const share = route.amountIn === BigInt(0) ? 0 : Number(amountIn * BigInt(10_000) / route.amountIn) / 100
    return paths.length === 1 ? { name, mark, share, path: paths[0]! } : { name, mark, share }
  })
}
