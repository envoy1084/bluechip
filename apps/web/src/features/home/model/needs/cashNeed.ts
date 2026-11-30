// Cash no agent can trade, once you're settled in.
import { formatMoney } from "@bluechip/ui/lib/format"
import { usdcDollars } from "../../../../lib/amounts.ts"
import { endsAt } from "./agentNeeds.ts"
import type { Need, NeedsFacts } from "./need.ts"

// Under $10 isn't worth a line.
const IDLE_CASH = BigInt(10_000_000)

/** $10 or more in cash and no agent that can trade it: start one, or resume one. */
export const idleCashNeed = (facts: NeedsFacts, now: Date): ReadonlyArray<Need> => {
  if (!facts.settled || facts.cash === null || facts.cash < IDLE_CASH) return []

  const kept = facts.agents.filter((agent) => agent.status !== "removed")
  const canTrade = kept.some((agent) =>
    (agent.status === "active" || agent.status === "updating") && !agent.paused &&
    (endsAt(agent) ?? Infinity) > now.getTime()
  )
  if (canTrade) return []

  return [{
    key: "idleCash",
    tone: "info",
    title: `${formatMoney(usdcDollars(facts.cash))} is sitting in cash`,
    detail: kept.length === 0 ?
      "No agent trades for you yet. Start one to put it to work inside limits you set." :
      "None of your agents can trade right now. Resume one, or start a new one.",
    action: kept.length === 0 ? { _tag: "newAgent" } : { _tag: "agents" },
    actionLabel: kept.length === 0 ? "New agent" : "Agents"
  }]
}
