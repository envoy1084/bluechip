// No name under bchip.eth yet: a suggestion to claim one, until you do or dismiss it.
import type { Need, NeedsFacts } from "./need.ts"

/** No name yet (once it's known): claim one in Settings. */
export const claimNameNeed = (facts: NeedsFacts): ReadonlyArray<Need> =>
  facts.hasName !== false ? [] : [{
    key: "claimName",
    tone: "info",
    title: "Claim your name",
    detail: "A name like alice.bchip.eth points to your account, so people can send to it instead of an address.",
    action: { _tag: "name" },
    actionLabel: "Pick a name"
  }]
