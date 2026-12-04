// What copying a public agent changed, in words, as the copy's review lists it.
import type { CopyChange } from "@bluechip/domain/policies/Copy"
import type { Venue } from "@bluechip/domain/policies/Venues"
import { venueList } from "../../../lib/venueWords.ts"

/**
 * A change in a sentence: a venue this network doesn't offer (`notOffered`), so the copy trades only where it may
 * (`kept`); or the same rules on the latest rules engine.
 */
export const copyChangeText = (
  change: Pick<CopyChange, "why">,
  venues: { readonly kept: ReadonlyArray<Venue>; readonly notOffered: ReadonlyArray<Venue> }
): string => {
  if (change.why === "newerRulesEngine") return "Same rules, on the latest rules engine"
  const verb = venues.notOffered.length === 1 ? "isn't" : "aren't"
  return `${venueList(venues.notOffered)} ${verb} offered here, so it trades on ${venueList(venues.kept)} only`
}

/**
 * A copy's name, from the original's label (`big-tech`): its words with the first capitalised, then "(copy)", cut to
 * fit `max` characters ("Big tech (copy)").
 */
export const copyName = (agentName: string, max: number): string => {
  const suffix = " (copy)"
  const words = agentName.replace(/-/g, " ")
  const title = words.charAt(0).toUpperCase() + words.slice(1)
  return `${title.slice(0, Math.max(0, max - suffix.length)).trimEnd()}${suffix}`
}
