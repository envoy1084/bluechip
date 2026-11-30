// Your plan and what you've used of it: the plan card, then each limit it counts.
import { PlanCard } from "@bluechip/ui/bluechip/plan-card"
import { type UsageItem, UsageList } from "@bluechip/ui/bluechip/usage-list"
import { useState } from "react"

export type PlanState = "ready" | "raised" | "loading" | "error"

const USAGE: ReadonlyArray<UsageItem> = [
  { id: "runs", label: "Automation runs", used: 12, limit: 50, period: "day", resetsAt: "01:00" },
  { id: "trades", label: "Agent trades", used: 18, limit: 20, period: "day", resetsAt: "01:00" },
  { id: "exports", label: "Exports", used: 1, limit: 5, period: "month", resetsAt: "1 December" },
  { id: "chats", label: "Assistant messages", used: 140, limit: null, period: "month", resetsAt: "1 December" }
]

/** The plan card and its usage, each in a state; a failed read tries again. */
export function PlanAndUsage({ state }: { readonly state: PlanState }) {
  const [retried, setRetried] = useState(false)
  const shown = state === "error" && retried ? "ready" : state
  const card = shown === "raised" ? "ready" : shown

  return (
    <div className="grid gap-[18px]">
      <PlanCard
        state={card}
        name="Free"
        summary="Everything you need to try agents with real limits."
        includes={["3 agents", "50 automation runs a day", "20 agent trades a day", "Telegram"]}
        {...(shown === "raised" ? { note: "Support raised your automation runs to 200 a day until 31 Dec." } : {})}
        onRetry={() => setRetried(true)}
      />
      <UsageList
        state={card}
        items={shown === "raised" ? USAGE.map((item) => item.id === "runs" ? { ...item, limit: 200 } : item) : USAGE}
        onRetry={() => setRetried(true)}
      />
    </div>
  )
}
