// Where an agent may trade, in people's words: each venue's short name (a route's breakdown, a list of an agent's
// venues) and a line on what it is, for the editor and the agent's page.
import type { Venue } from "@bluechip/domain/policies/Venues"

interface VenueWords {
  /** Short, for a route's venues and lists: "Aerodrome pool". */
  readonly name: string
  /** What it is, for a choice: "Straight from cash to the stock, in the exchange's own pool." */
  readonly line: string
  /** Whether it needs the rules that bound what a route can lose (a fair price, weekly slippage, a trade size). */
  readonly needsRules: boolean
}

export const VENUE_WORDS: Readonly<Record<Venue, VenueWords>> = {
  single: {
    name: "Aerodrome pool",
    line: "Straight from cash to the stock, in the exchange's own pool.",
    needsRules: false
  },
  paths: {
    name: "Aerodrome path",
    line: "Through another token on the same exchange, such as WETH, when that brings more.",
    needsRules: false
  },
  kyber: {
    name: "KyberSwap",
    line: "An aggregator that looks across exchanges for the best price.",
    needsRules: true
  },
  zeroEx: {
    name: "0x",
    line: "An aggregator that looks across exchanges for the best price.",
    needsRules: true
  }
}

const nameList = new Intl.ListFormat("en-GB", { type: "conjunction" })

/** An agent's venues as a list, every one named: "Aerodrome pool, Aerodrome path and KyberSwap", or "Nowhere". */
export const venueList = (venues: ReadonlyArray<Venue>): string =>
  venues.length === 0 ? "Nowhere" : nameList.format(venues.map((venue) => VENUE_WORDS[venue].name))
