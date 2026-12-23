// One agent in the agents list (`features/agents/components/list/AgentListCard.tsx`): its name and state, how it
// trades, and today's budget or its state's line.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { AGENT_STATES, AgentStatus } from "@bluechip/ui/bluechip/agent-status"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { UsageMeter } from "@bluechip/ui/bluechip/usage-meter"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { cn } from "@bluechip/ui/lib/cn"
import type { ExampleAgent } from "./examples.ts"
import { RenewButton } from "./Header.tsx"

const SHOWN_STOCKS = 3

/**
 * One agent in the list: its name and state (a placeholder until its usage is read, `settled`), how it trades and which
 * stocks, and today's budget or its state's line.
 */
export function AgentListCard({ agent, settled = true }: { readonly agent: ExampleAgent; readonly settled?: boolean }) {
  const hidden = agent.stocks.length - SHOWN_STOCKS

  return (
    <div className="grid content-start rounded-lg bg-white shadow-e2 transition-shadow duration-fast ease-brand has-[a:hover]:shadow-e3">
      <a
        href="#agent-card"
        className="grid gap-3 rounded-lg p-4 focus-visible:shadow-[0_0_0_2px_var(--color-blue)] focus-visible:outline-none"
      >
        <span className="flex items-center gap-3">
          <AgentAvatar seed={agent.id} size="md" {...(settled ? { status: AGENT_STATES[agent.state].dot } : {})} />
          <span className="grid min-w-0 flex-1 gap-1">
            <span className="flex items-center justify-between gap-2">
              <b className="truncate text-[15px] font-semibold tracking-[-0.01em]">{agent.name}</b>
              {settled ?
                <AgentStatus state={agent.state} /> :
                <SkeletonBlock aria-hidden className="h-[18px] w-[64px] shrink-0 rounded-full" />}
            </span>
            <span className="flex min-w-0 items-center gap-1 text-label-sm text-g-500">
              {agent.stocks.length === 0 ?
                "Trades nothing yet" :
                <span className="mr-0.5 shrink-0">{agent.trades}</span>}
              {agent.stocks.slice(0, SHOWN_STOCKS).map((symbol) => (
                <TickerChip
                  key={symbol}
                  symbol={symbol}
                  size="sm"
                />
              ))}
              {hidden > 0 ? <span className="shrink-0 tabular-nums">+{hidden}</span> : null}
            </span>
          </span>
        </span>
        {agent.budget === undefined ?
          (
            <span
              className={cn(
                "truncate text-label-sm",
                agent.glanceTone === "attention" ? "font-[550] text-blue" : "text-g-500"
              )}
            >
              {agent.glance}
            </span>
          ) :
          (
            <span className="flex items-center gap-2.5">
              <UsageMeter
                compact
                used={agent.budget.used}
                limit={agent.budget.limit}
                label="Spent today"
                valueText={agent.glance}
                dayGone={0.58}
                className="h-1.5 flex-1"
              />
              <span className="shrink-0 text-label-sm text-g-500 tabular-nums">{agent.glance}</span>
            </span>
          )}
      </a>
      {agent.state === "expired" ?
        (
          <div className="-mt-1 px-4 pb-4">
            <RenewButton />
          </div>
        ) :
        null}
    </div>
  )
}
