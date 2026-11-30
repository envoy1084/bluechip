// What `TradeGuard` reads for an agent, in people's words: only the stocks it trades, or your whole portfolio when a
// rule is about the mix or the cash kept, which costs about twice the gas.
import type { GuardScope } from "@bluechip/domain/policies/Scope"

interface ScopeWords {
  /** "Checks only the stocks it trades". */
  readonly title: string
  /** Why, and what it costs. */
  readonly line: string
}

export const SCOPE_WORDS: Readonly<Record<GuardScope, ScopeWords>> = {
  traded: {
    title: "Checks only the stocks it trades",
    line: "Its rules judge each trade by what it moves, so its trades cost about half the gas."
  },
  portfolio: {
    title: "Checks your whole portfolio",
    line: "A rule about your mix or your cash values everything you hold on each trade, which costs more gas."
  }
}
