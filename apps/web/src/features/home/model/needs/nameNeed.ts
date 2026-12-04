// No name under bchip.eth yet: a suggestion to claim one, until you do or dismiss it.
import type { Need, NeedsFacts } from "./need.ts"

/** No name yet (once it's known): claim one in Settings. */
export const claimNameNeed = (facts: NeedsFacts): ReadonlyArray<Need> =>
  facts.hasName !== false ? [] : [{
    key: "claimName",
    tone: "info",
    title: "Claim your name",
    detail: "People can send to your name instead of your address.",
    action: { _tag: "name" },
    actionLabel: "Pick a name"
  }]
