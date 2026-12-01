import { configOf } from "@bluechip/domain/policies/Policy"
import { setVenues } from "@bluechip/domain/policies/SpecEdits"
import { venues } from "@bluechip/domain/policies/Venues"
import { ChoiceField } from "@bluechip/ui/components/fields/choice-field"
import { network } from "../../../../../lib/network.ts"
import { VENUE_CHOICES, type VenueChoice, venueChoiceOf } from "../../../../../lib/venueWords.ts"
import type { EditorProps } from "./editorProps.ts"

const HELP: Readonly<Record<VenueChoice, string>> = {
  bestPrice: "It trades wherever the price is best: Aerodrome, KyberSwap or 0x. It comes with a weekly loss limit.",
  aerodrome: "It trades only in Aerodrome's pools."
}

// Paper money has no aggregators: its agents trade on Aerodrome.
const CHOICES: ReadonlyArray<VenueChoice> = network === "sepolia" ? ["aerodrome"] : ["bestPrice", "aerodrome"]

/** Where it trades: the best price across exchanges, or Aerodrome only. The best price brings a weekly loss limit. */
export function VenuesEditor({ context, problemOf, onSpecChange }: EditorProps) {
  const choice = venueChoiceOf(configOf(context.spec.policies, venues)?.venues ?? venues.defaults.venues)

  return (
    <ChoiceField
      label={venues.fields.venues.label}
      labelHidden
      help={HELP[choice]}
      value={choice}
      options={CHOICES.map((value) => ({ value, label: VENUE_CHOICES[value].label }))}
      problem={problemOf("venues")}
      onChange={(value) => onSpecChange(setVenues(context.spec, VENUE_CHOICES[value].venues))}
    />
  )
}
