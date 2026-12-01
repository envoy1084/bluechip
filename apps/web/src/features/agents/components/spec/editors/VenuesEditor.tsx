import { configOf } from "@bluechip/domain/policies/Policy"
import { setVenues } from "@bluechip/domain/policies/SpecEdits"
import { venues } from "@bluechip/domain/policies/Venues"
import { ChoiceField } from "@bluechip/ui/components/fields/choice-field"
import { network } from "../../../../../lib/network.ts"
import { VENUE_CHOICES, type VenueChoice, venueChoiceOf } from "../../../../../lib/venueWords.ts"
import type { EditorProps } from "./editorProps.ts"

const CHOICES: ReadonlyArray<VenueChoice> = ["bestPrice", "aerodrome"]

/**
 * Where it trades: the best price across exchanges, or Aerodrome only; what each means is beside the rule's title.
 * Paper money has no aggregators, so its agents trade on Aerodrome whatever they're set to.
 */
export function VenuesEditor({ context, problemOf, onSpecChange }: EditorProps) {
  if (network === "sepolia") {
    return <p className="text-label-sm text-g-500">Paper money trades on Aerodrome.</p>
  }

  const choice = venueChoiceOf(configOf(context.spec.policies, venues)?.venues ?? venues.defaults.venues)

  return (
    <ChoiceField
      label={venues.fields.venues.label}
      labelHidden
      value={choice}
      options={CHOICES.map((value) => ({ value, label: VENUE_CHOICES[value].label }))}
      problem={problemOf("venues")}
      onChange={(value) => onSpecChange(setVenues(context.spec, VENUE_CHOICES[value].venues))}
    />
  )
}
