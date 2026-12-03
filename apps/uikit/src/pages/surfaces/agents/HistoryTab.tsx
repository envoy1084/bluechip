// An agent's trades as its History tab draws each one: the activity page's rows (`features/activity/components/
// IntentEntry.tsx`), a sent trade opening its details, one not sent yet with why and what you can do about it.
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { WaitingNote } from "@bluechip/ui/bluechip/waiting-note"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { toast } from "@bluechip/ui/components/toast"
import { Icon } from "@bluechip/ui/icons/icon"
import { PageSection } from "@bluechip/ui/layout/page-section"
import { useState } from "react"
import { ActivityEntry } from "../activity/ActivityEntry.tsx"
import { ACTIVITY } from "../activity/examples.ts"
import type { ExampleAgent } from "./examples.ts"
import { DayHeading, TradeRow, WhoChip } from "./parts.tsx"
import { useRetry } from "./useRetry.ts"

/** A trade waiting on its turn: Cancel takes it out of line. */
function WaitingTrade() {
  const [cancelled, setCancelled] = useState(false)

  return (
    <TradeRow
      lead={<TickerChip symbol="MSFT" size="md" className="mt-0.5 self-start" />}
      title="Buy $50 of Microsoft"
      status={cancelled ? { label: "Cancelled", tone: "neutral" } : { label: "Waiting", tone: "attention" }}
      time="13:58"
    >
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
        <WhoChip source="automation">Monday buy</WhoChip>
      </span>
      {cancelled ?
        null :
        (
          <WaitingNote
            reason="prices"
            retryAt="14:30"
            action={<Button variant="secondary" size="xs" onClick={() => setCancelled(true)}>Cancel</Button>}
          />
        )}
    </TradeRow>
  )
}

/** The agent's trades by day: who asked and why, what its rules decided, and how it ended. */
export function AgentTrades({ agent, state: initial = "loaded" }: {
  readonly agent: ExampleAgent
  readonly state?: "loaded" | "loading" | "empty" | "error"
}) {
  const [state, retry] = useRetry(initial, "loading", "loaded")

  return (
    <PageSection title="Trades" description="Every trade it was asked for." level="h3">
      <div className="overflow-hidden rounded-lg bg-white shadow-e2">
        {state === "loading" ?
          (
            <div aria-busy className="grid gap-3 p-[18px]">
              <SkeletonBlock className="h-12 w-full" />
              <SkeletonBlock className="h-12 w-full" />
            </div>
          ) :
          state === "error" ?
          <LoadProblem what="its trades" size="sm" onRetry={retry} /> :
          state === "empty" ?
          (
            <IllustratedEmpty illustration="certificate" variant="plain" title="No trades yet">
              What {agent.name} is asked to do shows up here.
            </IllustratedEmpty>
          ) :
          (
            <>
              <section aria-label="Today">
                <DayHeading>Today</DayHeading>
                <ul>
                  <TradeRow
                    lead={<TickerChip symbol="NVDA" size="md" className="mt-0.5 self-start" />}
                    title="Buy $150 of Nvidia"
                    time="14:32"
                    tone="attention"
                  >
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
                      <WhoChip source="assistant" />
                      <span className="min-w-0">Nvidia is under its target in your mix.</span>
                    </span>
                    <WaitingNote
                      reason="approval"
                      action={
                        <Button size="xs">
                          <Icon name="face-id" size={13} />Review
                        </Button>
                      }
                    />
                  </TradeRow>
                  <WaitingTrade />
                  <TradeRow
                    lead={<TickerChip symbol="AAPL" size="md" className="mt-0.5 self-start" />}
                    title="Buy $40 of Apple"
                    status={{ label: "Blocked", tone: "negative" }}
                    time="11:20"
                    tone="failed"
                  >
                    <LimitNotice
                      title="No more agent trades today"
                      resetsAt="01:00"
                      lift="Plus allows 200 agent trades a day."
                      action={<Button variant="secondary" size="xs">See plans</Button>}
                    >
                      You've used your plan's 20 agent trades today.
                    </LimitNotice>
                  </TradeRow>
                  <TradeRow
                    lead={<TickerChip symbol="AMD" size="md" className="mt-0.5 self-start" />}
                    title="Sell $80 of AMD"
                    status={{ label: "Blocked", tone: "negative" }}
                    time="09:41"
                    tone="failed"
                  >
                    <span className="flex items-start gap-1.5 text-label-sm font-[550] text-loss">
                      <Icon name="error" size={14} className="mt-px shrink-0" />
                      Fair price: the pool is 1.4% from Chainlink's price.
                    </span>
                  </TradeRow>
                </ul>
              </section>
              <section aria-label="Yesterday">
                <DayHeading>Yesterday</DayHeading>
                <ul>
                  <ActivityEntry item={ACTIVITY[0]!} onOpen={() => toast("Opens its details, as on Activity")} />
                </ul>
              </section>
            </>
          )}
      </div>
    </PageSection>
  )
}
