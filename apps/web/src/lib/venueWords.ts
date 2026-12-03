// Where an agent trades, in people's words: the two choices its editor offers, its venues in a list, and each venue a
// route went through (the planner picks one pool or a path through Aerodrome; aggregators are named).
import type { Venue } from "@bluechip/domain/policies/Venues"
import { AGGREGATORS, OFFERED_AGGREGATORS, VENUE_NAMES } from "@bluechip/domain/policies/Venues"
import type { RouteVenue } from "@bluechip/domain/trading/Route"

/** The editor's two choices: the best price across exchanges, or Aerodrome alone. */
export type VenueChoice = "bestPrice" | "aerodrome"

export const VENUE_CHOICES: Readonly<
  Record<VenueChoice, { readonly label: string; readonly venues: ReadonlyArray<Venue> }>
> = {
  bestPrice: { label: "Best price", venues: ["pools", ...OFFERED_AGGREGATORS] },
  aerodrome: { label: "Aerodrome only", venues: ["pools"] }
}

/** The choice an agent's venues are: any aggregator is the best price. */
export const venueChoiceOf = (venues: ReadonlyArray<Venue>): VenueChoice =>
  venues.some((venue) => AGGREGATORS.includes(venue)) ? "bestPrice" : "aerodrome"

/** Each venue of a route, short: "Aerodrome pool", "Aerodrome path", "KyberSwap", "0x". */
export const ROUTE_VENUE_NAMES: Readonly<Record<RouteVenue, string>> = {
  single: "Aerodrome pool",
  paths: "Aerodrome path",
  kyber: VENUE_NAMES.kyber,
  zeroEx: VENUE_NAMES.zeroEx
}

const nameList = new Intl.ListFormat("en-GB", { type: "conjunction" })

/** An agent's venues as a list, every one named: "Aerodrome, KyberSwap and 0x", or "Nowhere". */
export const venueList = (venues: ReadonlyArray<Venue>): string =>
  venues.length === 0 ? "Nowhere" : nameList.format(venues.map((venue) => VENUE_NAMES[venue]))
