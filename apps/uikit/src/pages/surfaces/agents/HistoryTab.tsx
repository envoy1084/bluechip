// An agent's History tab (`AgentHistoryScreen`): its trades (`features/intents/components/agent/AgentActivity.tsx`,
// `ActivityRow.tsx`), then each time its rules were locked (`features/agents/components/detail/SessionHistory.tsx`).
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { TradeFill } from "@bluechip/ui/bluechip/trade-receipt"
import { Button } from "@bluechip/ui/components/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@bluechip/ui/components/collapsible"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { ChangeRows } from "./ChangeRows.tsx"
import { type ExampleAgent, SESSIONS } from "./examples.ts"
import { IllustratedEmpty, LoadProblem, PageSection } from "./frame.tsx"
import { DayHeading, Decided, TradeRow, WhoChip } from "./parts.tsx"

/** The agent's trades by day: each with who asked and why, what its policies decided, and how it ended. */
export function AgentTrades({ agent, state = "loaded" }: {
  readonly agent: ExampleAgent
  readonly state?: "loaded" | "loading" | "empty" | "error"
}) {
  return (
    <PageSection
      title="Trades"
      description="Every trade it was asked for, what its policies decided, and how it ended."
    >
      <div className="overflow-hidden rounded-lg bg-white shadow-e2">
        {state === "loading" ?
          (
            <div aria-busy className="grid gap-3 p-[18px]">
              <SkeletonBlock className="h-12 w-full" />
              <SkeletonBlock className="h-12 w-full" />
            </div>
          ) :
          state === "error" ?
          <LoadProblem what="its trades" size="sm" /> :
          state === "empty" ?
          (
            <IllustratedEmpty illustration="certificate" variant="plain" title="No trades yet">
              What {agent.name} is asked to do, and what its policies decide, shows up here.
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
                    <span className="mt-1">
                      <Button size="sm">
                        <Icon name="face-id" size={14} />Review and approve
                      </Button>
                    </span>
                  </TradeRow>
                  <TradeRow
                    lead={<TickerChip symbol="MSFT" size="md" className="mt-0.5 self-start" />}
                    title="Buy $50 of Microsoft"
                    status={{ label: "Waiting", tone: "attention" }}
                    time="13:58"
                  >
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
                      <WhoChip source="automation">Monday buy</WhoChip>
                    </span>
                    <Decided icon="clock" tone="warn">
                      Waiting: prices are paused and this agent doesn't trade on them. It tries again at 14:30.
                    </Decided>
                    <span className="mt-1">
                      <Button variant="secondary" size="sm">Cancel</Button>
                    </span>
                  </TradeRow>
                  <TradeRow
                    lead={<TickerChip symbol="AMD" size="md" className="mt-0.5 self-start" />}
                    title="Sell $80 of AMD"
                    status={{ label: "Blocked", tone: "negative" }}
                    time="09:41"
                    tone="failed"
                  >
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
                      <WhoChip source="owner" />
                    </span>
                    <Decided icon="stop-sign" tone="loss">Fair price: the pool is 1.4% from Chainlink's price.</Decided>
                    <span className="text-label-sm text-g-600">Nothing was sold. Your stocks are where they were.</span>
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
                      <span className="min-w-0">Apple was under its target after Tuesday's sale.</span>
                    </span>
                    <Decided icon="check-circle" tone="gain">Within its policies, so it sends it itself.</Decided>
                    <TradeFill side="buy" total={60} shares={0.3147} price={190.62} className="mt-1" />
                    <span className="flex flex-wrap items-center gap-1.5 text-label-sm text-g-500">
                      <Icon name="layers" size={13} className="text-g-400" />
                      Planned with sell $58 of Nvidia
                    </span>
                  </TradeRow>
                </ul>
              </section>
              <div className="grid border-t border-g-100 p-2.5">
                <Button variant="ghost" size="sm">Show older trades</Button>
              </div>
            </>
          )}
      </div>
    </PageSection>
  )
}

/** Every set of rules locked for the agent, newest first: when and by whom, whether it's in force, what changed. */
export function SessionHistory() {
  return (
    <PageSection title="Its rules over time" description="Each time its rules were locked with Face ID, newest first.">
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
                <Collapsible>
                  <CollapsibleTrigger className="group/chg inline-flex cursor-pointer items-center gap-1 text-label-sm font-semibold text-blue">
                    What changed
                    <Icon
                      name="chevron-down"
                      size={14}
                      className="transition-transform group-data-panel-open/chg:rotate-180"
                    />
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="mt-2 overflow-hidden rounded-md shadow-[inset_0_0_0_1px_var(--color-g-100)]">
                      <ChangeRows changes={session.changed} />
                    </div>
                  </CollapsibleContent>
                </Collapsible>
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
