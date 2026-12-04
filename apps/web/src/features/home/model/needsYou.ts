// What needs you now, one line each with its way to act, the most pressing first: a recovery under way, trades
// waiting for your approval, automations that need a look, agents that ran out or are about to, and, once you're
// settled in, a draft left unlocked, cash no agent can trade, or no recovery key; and no name yet. Each source is in
// `needs/`; a suggestion you dismissed (`DismissibleNeed`) stays gone.
import { agentsNeed } from "./needs/agentNeeds.ts"
import { approvalsNeed } from "./needs/approvalsNeed.ts"
import { automationsNeed } from "./needs/automationsNeed.ts"
import { idleCashNeed } from "./needs/cashNeed.ts"
import { claimNameNeed } from "./needs/nameNeed.ts"
import type { Need, NeedsFacts, Tone } from "./needs/need.ts"
import { recoveryKeyNeed, recoveryNeed } from "./needs/recoveryNeeds.ts"

const RANK: Readonly<Record<Tone, number>> = { urgent: 0, warn: 1, info: 2 }

/** Everything that needs you, the most pressing first, less what you dismissed; empty when nothing does. */
export const needsYou = (facts: NeedsFacts, now: Date, zone: string): ReadonlyArray<Need> =>
  [
    ...recoveryNeed(facts.recovery, now, zone),
    ...approvalsNeed(facts, now),
    ...automationsNeed(facts.automations),
    ...agentsNeed(facts, now),
    ...idleCashNeed(facts, now),
    ...recoveryKeyNeed(facts),
    ...claimNameNeed(facts)
  ].filter((need) => !(facts.dismissed as ReadonlyArray<string>).includes(need.key))
    .toSorted((a, b) => RANK[a.tone] - RANK[b.tone])
