import { configOf } from "@bluechip/domain/policies/Policy"
import { Venue, venues } from "@bluechip/domain/policies/Venues"
import { CheckListField } from "@bluechip/ui/components/fields/check-list-field"
import { VENUE_WORDS } from "../../../../../lib/venueWords.ts"
import { isLastVenue, pickVenue, venueNote } from "../../../model/venueRules.ts"
import type { EditorProps } from "./editorProps.ts"

/**
 * Where it may trade: the exchange's pool and paths, and the aggregators, each said with what it is. Picking an
 * aggregator adds the rules that bound its routes; the last venue can't be dropped.
 */
export function VenuesEditor({ context, problemOf, onSpecChange }: EditorProps) {
  const picked = configOf(context.spec.policies, venues)?.venues ?? []

  return (
    <CheckListField
      label={venues.fields.venues.label}
      labelHidden
      value={picked}
      options={Venue.literals.map((venue) => {
        const note = venueNote(context.spec, venue)
        return {
          value: venue,
          label: VENUE_WORDS[venue].name,
          description: VENUE_WORDS[venue].line,
          note,
          disabled: isLastVenue(context.spec, venue)
        }
      })}
      problem={problemOf("venues")}
      onChange={(venue, checked) => onSpecChange(pickVenue(context.spec, venue, checked))}
    />
  )
}
