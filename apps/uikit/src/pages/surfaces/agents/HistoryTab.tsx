// An agent's History tab (`AgentHistoryScreen`): its trades (`features/intents/components/agent/AgentActivity.tsx`,
// `ActivityRow.tsx`), then each time its rules were locked (`features/agents/components/detail/SessionHistory.tsx`).
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { RouteBreakdown } from "@bluechip/ui/bluechip/route-breakdown"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { TradeFill } from "@bluechip/ui/bluechip/trade-receipt"
import { WaitingNote } from "@bluechip/ui/bluechip/waiting-note"
import { Button } from "@bluechip/ui/components/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@bluechip/ui/components/collapsible"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { PageSection } from "@bluechip/ui/layout/page-section"
import { cn } from "@bluechip/ui/lib/cn"
import { type ReactNode, useState } from "react"
import { ChangeRows } from "./ChangeRows.tsx"
import { type ExampleAgent, SESSIONS } from "./examples.ts"
import { DayHeading, Decided, TradeRow, WhoChip } from "./parts.tsx"
import { useRetry } from "./useRetry.ts"

/** A blue link that opens what it names under it. */
function Disclosure({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <Collapsible>
      <CollapsibleTrigger className="group/more inline-flex cursor-pointer items-center gap-1 text-label-sm font-semibold text-blue">
        {label}
        <Icon name="chevron-down" size={14} className="transition-transform group-data-panel-open/more:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="mt-2">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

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
        <span className="text-label-sm text-g-600">Nothing was bought.</span> :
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
                      action={<Button variant="secondary" size="xs">See your plan</Button>}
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
                    <Decided icon="stop-sign" tone="loss">Fair price: the pool is 1.4% from Chainlink's price.</Decided>
                    <span className="text-label-sm text-g-600">Nothing was sold.</span>
                  </TradeRow>
                </ul>
              </section>
              <section aria-label="Yesterday">
                <DayHeading>Yesterday</DayHeading>
                <ul>
                  <TradeRow
                    lead={<TickerChip symbol="AAPL" size="md" className="mt-0.5 self-start" />}
                    title="Buy $60 of Apple"
                    status={{ label: "Filled", tone: "positive" }}
                    time="15:20"
                  >
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
                      <WhoChip source="automation">Rebalance check</WhoChip>
                    </span>
                    <TradeFill side="buy" total={60} shares={0.3147} price={190.62} className="mt-1" />
                    <Disclosure label="How it was routed">
                      <RouteBreakdown
                        venues={[{ name: "Aerodrome pool", share: 70 }, {
                          name: "Kyber",
                          share: 30,
                          path: ["USDC", "WETH", "AAPL"]
                        }]}
                        arrived="0.3147 AAPL"
                        minimum="0.3131 AAPL"
                        gas="$0.02"
                        gasPaidBy="sponsored"
                        reason="It brought the most after gas."
                      />
                    </Disclosure>
                  </TradeRow>
                </ul>
              </section>
            </>
          )}
      </div>
    </PageSection>
  )
}

/** Every set of rules locked for the agent, newest first: when and by whom, whether it's in force, what changed. */
export function SessionHistory() {
  return (
    <PageSection title="Its rules over time" description="Each lock, newest first." level="h3">
      <ol className="grid">
        {SESSIONS.map((session) => (
          <li
            key={session.when}
            className="group/session relative grid grid-cols-[20px_minmax(0,1fr)] gap-3 pb-5 last:pb-0"
          >
            <span aria-hidden className="absolute top-5 bottom-0 left-[9px] w-px bg-g-200 group-last/session:hidden" />
            <span aria-hidden className={cn("relative mt-[7px] ml-[5px] size-2.5 rounded-full", session.dot)} />
            <div className="grid gap-2.5 rounded-lg bg-white p-4 shadow-e2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="grid gap-0.5">
                  <span className="text-[14px] font-semibold tracking-[-0.01em]">{session.when}</span>
                  <p className="text-label-sm text-g-500">{session.change}</p>
                </div>
                <StatusPill tone={session.status.tone}>{session.status.label}</StatusPill>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {session.stocks.map((symbol) => <TickerChip key={symbol} symbol={symbol} size="sm" />)}
                <span className="ml-1 text-label-sm text-g-600">{session.limits}</span>
              </div>
              {session.changed.length === 0 ? null : (
                <Disclosure label="What changed">
                  <div className="overflow-hidden rounded-md shadow-[inset_0_0_0_1px_var(--color-g-100)]">
                    <ChangeRows changes={session.changed} />
                  </div>
                </Disclosure>
              )}
            </div>
          </li>
        ))}
      </ol>
    </PageSection>
  )
}

/** The tab: its trades, then its rules over time. */
export function HistoryTab({ agent }: { readonly agent: ExampleAgent }) {
  return (
    <div className="grid gap-4">
      <AgentTrades agent={agent} />
      <SessionHistory />
    </div>
  )
}
