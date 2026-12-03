// Why a trade was decided as it was, in three parts for its card: the rule that decided it, the limit it met, and
// what would have gone through instead.
import type { Decision } from "@bluechip/domain/intents/Intent"
import type { PolicyId } from "@bluechip/domain/policies/AgentSpec"
import { policyOf } from "@bluechip/domain/policies/Catalog"
import { formatMoney } from "@bluechip/ui/lib/format"
import { usdcDollars } from "../../../lib/amounts.ts"
import { limitedReason } from "../../../lib/limitWords.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { switchedReason } from "../../../lib/switchWords.ts"

export interface DecisionFacts {
  /** The rule that decided it; `null` when none did (it passed, waits, or a plan's limit or a switch stopped it). */
  readonly policy: string | null
  /** The limit it met, in its words. */
  readonly limit: string | null
  /** What would pass instead; `null` when nothing would change the answer. */
  readonly wouldPass: string | null
}

const WOULD_PASS: Readonly<Partial<Record<PolicyId, string>>> = {
  trade: "A trade in a stock it may trade, its way, within what it may spend at once and today.",
  tradeSize: "A trade between its smallest and its most at once.",
  fairPrice: "The same trade once the pool's price is back near Chainlink's.",
  stockCap: "A smaller buy, keeping the stock under its share of your money.",
  cashReserve: "A smaller buy, keeping your cash reserve.",
  rebalance: "A trade back toward its target mix.",
  stopLossFloor: "A sale at a price above its floor.",
  slippageBudget: "The same trade once the week's losses to prices age out.",
  unitLimits: "Fewer shares, within its share limits.",
  tradesPerDay: "The same trade tomorrow, once its count starts again at midnight UTC.",
  gasBudget: "The same trade once gas costs less."
}

const dollars = (units: bigint) => formatMoney(usdcDollars(units)).replace(/\.00$/u, "")

/** The facts of `decision`, its limit's reset in the viewer's time. */
export const decisionFacts = (decision: Decision, timeZone = localTimeZone()): DecisionFacts => {
  switch (decision._tag) {
    case "Passes":
      return { policy: null, limit: null, wouldPass: null }
    case "OverLargestTrade":
      return {
        policy: policyOf("tradeSize").title,
        limit: `It trades up to ${dollars(decision.maxPerTrade)} at once on its own.`,
        wouldPass: `A trade of ${dollars(decision.maxPerTrade)} or less goes without asking you.`
      }
    case "Ask":
      return {
        policy: null,
        limit: decision.because === "owner" ?
          "Your own trades always wait for your Face ID." :
          decision.because === "automation" ?
          "Its automation asks you before it trades." :
          "Held because this chat read text from outside bluechip, which could have asked for the trade.",
        wouldPass: decision.because === "outsideText" ? "Asked for in a new chat, it goes by the agent's rules." : null
      }
    case "Refused":
      return {
        policy: policyOf(decision.policy).title,
        limit: decision.message,
        wouldPass: WOULD_PASS[decision.policy] ?? null
      }
    case "Wait":
      return { policy: null, limit: null, wouldPass: "The same trade, once the wait is over. Nothing to do." }
    case "Limited":
      return {
        policy: null,
        limit: limitedReason(decision, timeZone),
        wouldPass: decision.resetsAt === null ?
          "The same trade, once your plan has room for it." :
          "The same trade, once the limit resets."
      }
    case "Switched":
      return {
        policy: null,
        limit: switchedReason(decision),
        wouldPass: "The same trade, once bluechip turns trading back on."
      }
  }
}
