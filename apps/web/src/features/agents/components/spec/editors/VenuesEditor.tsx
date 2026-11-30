import { configOf } from "@bluechip/domain/policies/Policy"
import { Venue, venues } from "@bluechip/domain/policies/Venues"
import { CheckListField } from "@bluechip/ui/components/fields/check-list-field"
import { AerodromeLogo, KyberSwapLogo, ZeroExLogo } from "@bluechip/ui/logos/venues"
import type { ReactNode } from "react"
import { VENUE_WORDS } from "../../../../../lib/venueWords.ts"
import { isLastVenue, pickVenue, venueNote } from "../../../model/venueRules.ts"
import type { EditorProps } from "./editorProps.ts"

// Each venue's own mark: the exchange's pool and its paths are both Aerodrome's.
const VENUE_LOGOS: Readonly<Record<Venue, ReactNode>> = {
  single: <AerodromeLogo />,
  paths: <AerodromeLogo />,
  kyber: <KyberSwapLogo />,
  zeroEx: <ZeroExLogo />
}

/**
 * Where it may trade: the exchange's pool and paths, and the aggregators, each with its mark. Picking an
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
          // Its path is the one with hops to say: through other tokens before the stock.
          label: venue === "paths" ? `${VENUE_WORDS[venue].name} (multi-hop)` : VENUE_WORDS[venue].name,
          icon: VENUE_LOGOS[venue],
          note,
          disabled: isLastVenue(context.spec, venue)
        }
      })}
      problem={problemOf("venues")}
      onChange={(venue, checked) => onSpecChange(pickVenue(context.spec, venue, checked))}
    />
  )
}
