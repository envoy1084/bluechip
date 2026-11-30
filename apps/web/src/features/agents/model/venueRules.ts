// Where an agent may trade, as the editor sets it: the exchange's pool and paths need nothing more, an aggregator
// needs the rules that bound a route validation can't read (a fair price, weekly slippage, a trade size), so picking
// one adds them and they stay while it's picked.
import type { AgentSpec, PolicyId } from "@bluechip/domain/policies/AgentSpec"
import { policyOf } from "@bluechip/domain/policies/Catalog"
import { configOf } from "@bluechip/domain/policies/Policy"
import { addPolicy, hasPolicy, withConfig } from "@bluechip/domain/policies/SpecEdits"
import { AGGREGATOR_RULES, AGGREGATORS, Venue, venues } from "@bluechip/domain/policies/Venues"
import { venueList } from "../../../lib/venueWords.ts"

const list = new Intl.ListFormat("en-GB", { type: "conjunction" })

const pickedOf = (spec: AgentSpec): ReadonlyArray<Venue> => configOf(spec.policies, venues)?.venues ?? []

const isAggregator = (venue: Venue) => AGGREGATORS.includes(venue)

/** `spec` with `venue` picked or not, in the catalog's order; picking an aggregator adds the rules it needs. */
export const pickVenue = (spec: AgentSpec, venue: Venue, picked: boolean): AgentSpec => {
  const current = pickedOf(spec)
  const next = Venue.literals.filter((candidate) => candidate === venue ? picked : current.includes(candidate))
  const withVenues = withConfig(spec, "venues", { venues: next })
  if (!picked || !isAggregator(venue)) return withVenues

  return AGGREGATOR_RULES.reduce(
    (draft, id) => hasPolicy(draft, id) ? draft : addPolicy(draft, id),
    withVenues
  )
}

/** Whether `venue` is the only one picked: every agent trades somewhere, so it stays. */
export const isLastVenue = (spec: AgentSpec, venue: Venue): boolean => {
  const current = pickedOf(spec)
  return current.length === 1 && current[0] === venue
}

/** What picking `venue` also does, or why it can't be dropped; `undefined` when it does nothing else. */
export const venueNote = (spec: AgentSpec, venue: Venue): string | undefined => {
  const current = pickedOf(spec)
  if (isLastVenue(spec, venue)) return "It needs somewhere to trade."
  if (current.includes(venue)) return undefined
  if (!isAggregator(venue)) return undefined

  const missing = AGGREGATOR_RULES.filter((id) => !hasPolicy(spec, id))
  return missing.length === 0 ?
    undefined :
    `Adds ${list.format(missing.map((id) => policyOf(id).title.toLowerCase()))} too.`
}

/** Why rule `id` can't be switched off: an aggregator the agent trades through needs it. */
export const heldByVenues = (spec: AgentSpec, id: PolicyId): string | undefined => {
  if (!(AGGREGATOR_RULES as ReadonlyArray<PolicyId>).includes(id)) return undefined

  const aggregators = pickedOf(spec).filter(isAggregator)
  if (aggregators.length === 0) return undefined
  return `${venueList(aggregators)} ${aggregators.length === 1 ? "needs" : "need"} it.`
}
