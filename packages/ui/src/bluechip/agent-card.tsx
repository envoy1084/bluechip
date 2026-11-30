import type { ComponentProps, ReactNode } from "react"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { type AgentLimits, formatDollars } from "../lib/agent-limits.ts"
import { cn } from "../lib/cn.ts"
import { AgentAvatar } from "./agent-avatar.tsx"
import { AGENT_STATES, type AgentState, AgentStatus } from "./agent-status.tsx"
import { ChatCard, ChatCardAnswer, ChatCardHeadline, ChatCardProblem, type ChatCardStatus } from "./chat-card.tsx"
import { Outcome } from "./outcome.tsx"
import { PermissionCard } from "./permission-card.tsx"
import { TickerChip } from "./ticker-chip.tsx"

/**
 * An agent as its card and row show it.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface Agent {
  /** Stable id: the same id always hatches the same butterfly. */
  readonly id: string
  readonly name: string
  /** One line on what it does: "Keeps your mix on target". */
  readonly description: string
  readonly state: AgentState
  readonly limits: AgentLimits
  /** Dollars spent today. */
  readonly spentToday: number
  /** The day its Face ID lock runs out: "21 Feb". */
  readonly lockedUntil: string
}

/**
 * The agent's full card for its page and lists: who it is, its status, its last action and its permission card.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface AgentCardListProps extends Omit<ComponentProps<"div">, "children"> {
  readonly layout?: "list"
  readonly state?: "ready"
  readonly agent: Agent
  /** The last thing it did, with when: "Sold $73.61 of Nvidia at 9:41". */
  readonly lastAction?: string
  readonly onEditLimits?: () => void
}

/**
 * An agent's limits at a glance, compact for a card in the conversation.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface AgentCardGlanceProps extends Omit<ComponentProps<"div">, "children"> {
  readonly layout: "glance"
  readonly state?: "ready"
  /** The stocks it may trade, by symbol. */
  readonly stocks: ReadonlyArray<string>
  /** Which way it trades: "Buys and sells". */
  readonly direction?: string
  /** Its numbers: "A day $250", "Per trade $100", "Trades a day 5". */
  readonly stats: ReadonlyArray<{ readonly label: string; readonly value: ReactNode }>
}

/**
 * What pausing or resuming does: pause one agent, resume one, or pause every agent.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type AgentControlAction = "pause" | "resume" | "pauseAll"

/**
 * Pausing or resuming an agent, asked in chat.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface AgentCardControlProps {
  readonly layout: "control"
  readonly state?: never
  readonly action: AgentControlAction
  /** The agent's name; `null` for every agent. */
  readonly agentName: string | null
  readonly status: ChatCardStatus
  readonly busy: "confirm" | "dismiss" | null
  /** Why confirming or dismissing didn't go. */
  readonly problem?: string | null
  readonly onConfirm: () => void
  readonly onDismiss: () => void
}

/**
 * A list or glance card while it loads, in its shape.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface AgentCardLoadingProps {
  readonly layout?: "list" | "glance"
  readonly state: "loading"
  readonly className?: string
}

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type AgentCardProps = AgentCardListProps | AgentCardGlanceProps | AgentCardControlProps | AgentCardLoadingProps

/**
 * One agent as a card, in the layout its place needs:
 *
 * - `list` (the default): who it is, its status, its last action and its permission card, for its page and lists;
 * - `glance`: the stocks it may trade as chips, which way it trades, then its numbers side by side, compact for a card
 *   in the conversation;
 * - `control`: pausing or resuming it (or every agent), asked in chat and done in place once you confirm.
 *
 * `state="loading"` draws a list or glance card's shape in shimmer.
 *
 * **Example** (An agent's limits at a glance)
 *
 * ```tsx
 * import { AgentCard } from "@bluechip/ui/bluechip/agent-card"
 *
 * <AgentCard layout="glance" stocks={["NVDA", "AAPL"]} direction="Buys only" stats={[{ label: "A day", value: "$250" }]} />
 * ```
 *
 * **Example** (Pausing an agent from chat)
 *
 * ```tsx
 * <AgentCard
 *   layout="control"
 *   action="pause"
 *   agentName="Tech picker"
 *   status="pending"
 *   busy={null}
 *   onConfirm={pause}
 *   onDismiss={dismiss}
 * />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function AgentCard(props: AgentCardProps) {
  if (props.state === "loading") return <AgentCardLoading {...props} />
  if (props.layout === "glance") return <AgentGlance {...props} />
  if (props.layout === "control") return <AgentControl {...props} />
  return <AgentListCard {...props} />
}

function AgentListCard(
  { layout: _layout, state: _state, agent, lastAction, onEditLimits, className, ...props }: AgentCardListProps
) {
  return (
    <div
      data-slot="agent-card"
      data-layout="list"
      className={cn("w-full overflow-hidden rounded-lg bg-white shadow-e2", className)}
      {...props}
    >
      <div className="flex items-center gap-3 px-[18px] py-4">
        <AgentAvatar agentId={agent.id} size="lg" removed={agent.state === "removed"} />
        <div className="grid min-w-0 flex-1">
          <h3 className="truncate text-[17px] font-semibold tracking-[-0.015em]">{agent.name}</h3>
          <span className="truncate text-label text-g-500">{agent.description}</span>
        </div>
        <AgentStatus state={agent.state} />
      </div>
      {lastAction && (
        <p className="mx-[18px] mb-3 flex items-center gap-2 rounded-sm bg-g-50 px-2.5 py-[7px] text-label-sm text-g-600 shadow-[inset_0_0_0_1px_var(--color-g-100)]">
          <Icon name="activity" size={14} className="text-g-400" />
          <span className="min-w-0 truncate">
            <span className="text-g-500">Last:</span> {lastAction}
          </span>
        </p>
      )}
      <PermissionCard
        limits={agent.limits}
        spentToday={agent.spentToday}
        lockedUntil={agent.lockedUntil}
        {...(onEditLimits ? { onEditLimits } : {})}
        className="rounded-none border-t border-g-100 shadow-none"
      />
    </div>
  )
}

function AgentGlance(
  { layout: _layout, state: _state, stocks, direction, stats, className, ...props }: AgentCardGlanceProps
) {
  return (
    <div
      data-slot="agent-card"
      data-layout="glance"
      className={cn("grid gap-2.5 rounded-[12px] px-3 py-2.5 surface-well", className)}
      {...props}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {stocks.length === 0 ?
          <span className="text-label-sm text-g-500">No stocks yet</span> :
          (
            <ul aria-label="Its stocks" className="flex flex-wrap gap-1">
              {stocks.map((symbol) => (
                <li key={symbol}>
                  <TickerChip symbol={symbol} size="sm" />
                </li>
              ))}
            </ul>
          )}
        {direction === undefined ? null : <span className="text-label-sm font-medium text-g-600">{direction}</span>}
      </div>
      {stats.length === 0 ? null : (
        <dl className="grid grid-cols-3 gap-3 border-t border-ink/6 pt-2">
          {stats.map((stat) => (
            <div key={stat.label} className="grid min-w-0 gap-0.5">
              <dt className="truncate text-caption text-g-500">{stat.label}</dt>
              <dd className="text-[13.5px] font-semibold tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

const ASK: Readonly<Record<AgentControlAction, (name: string) => readonly [string, string]>> = {
  pause: (name) => [`Pause ${name}`, "It stops trading right away. Nothing is sold."],
  resume: (name) => [`Resume ${name}`, "It trades again inside its rules."],
  pauseAll: () => ["Pause every agent", "They stop trading right away. Nothing is sold."]
}

const DONE: Readonly<Record<AgentControlAction, (name: string) => readonly [string, string]>> = {
  pause: (name) => [`${name} is paused`, "Resume it any time."],
  resume: (name) => [`${name} is trading again`, "It trades inside its rules."],
  pauseAll: () => ["Every agent is paused", "Resume each one any time."]
}

function AgentControl({ action, agentName, status, busy, problem, onConfirm, onDismiss }: AgentCardControlProps) {
  const name = agentName ?? "the agent"
  const [title, note] = ASK[action](name)
  const [doneTitle, doneNote] = DONE[action](agentName ?? "The agent")
  const resume = action === "resume"

  return (
    <ChatCard
      tag={resume ? "Resume" : "Pause"}
      icon={resume ? "play" : "pause"}
      state={status === "pending" ? "Waiting for you" : status === "applied" ? "Done" : "Dismissed"}
      tone={status === "pending" ? "waiting" : status === "applied" ? "done" : "quiet"}
      footer={status === "pending" ?
        <ChatCardAnswer busy={busy} confirmLabel={title} onConfirm={onConfirm} onDismiss={onDismiss} /> :
        undefined}
    >
      {status === "applied" ?
        <Outcome tone="success" title={doneTitle} description={doneNote} /> :
        <ChatCardHeadline title={title} detail={status === "dismissed" ? "You left it as it was." : note} />}
      <ChatCardProblem>{problem}</ChatCardProblem>
    </ChatCard>
  )
}

function AgentCardLoading({ layout = "list", className }: AgentCardLoadingProps) {
  if (layout === "glance") {
    return (
      <div
        data-slot="agent-card"
        data-layout="glance"
        aria-busy
        aria-label="Loading the agent"
        className={cn("grid gap-2.5 rounded-[12px] px-3 py-2.5 surface-well", className)}
      >
        <SkeletonBlock className="h-[22px] w-40 rounded-full" />
        <SkeletonBlock className="h-9 w-full" />
      </div>
    )
  }

  return (
    <div
      data-slot="agent-card"
      data-layout="list"
      aria-busy
      aria-label="Loading the agent"
      className={cn("grid w-full gap-4 overflow-hidden rounded-lg bg-white px-[18px] py-4 shadow-e2", className)}
    >
      <div className="flex items-center gap-3">
        <SkeletonBlock className="size-12 rounded-full" />
        <div className="grid flex-1 gap-1.5">
          <SkeletonBlock className="h-[18px] w-36" />
          <SkeletonBlock className="w-52" />
        </div>
      </div>
      <SkeletonBlock className="h-24 w-full rounded-md" />
    </div>
  )
}

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface AgentRowProps extends Omit<ComponentProps<"button">, "children"> {
  readonly agent: Agent
  /** Marks the row as the open one in a list (`aria-pressed`). */
  readonly selected?: boolean
}

/**
 * An agent's compact row for lists and the sidebar: avatar with status dot, name, line and today's use.
 *
 * **Example** (The open agent in the sidebar)
 *
 * ```tsx
 * import { AgentRow } from "@bluechip/ui/bluechip/agent-card"
 *
 * <AgentRow agent={agent} selected onClick={open} />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function AgentRow({ agent, selected, className, type = "button", ...props }: AgentRowProps) {
  const info = AGENT_STATES[agent.state]
  return (
    <button
      data-slot="agent-row"
      type={type}
      aria-pressed={selected}
      className={cn(
        "flex w-full cursor-pointer items-center gap-[11px] rounded-md px-2.5 py-2 text-left transition-[background,box-shadow] duration-fast ease-brand",
        "hover:bg-g-50 aria-pressed:bg-white aria-pressed:shadow-e2",
        className
      )}
      {...props}
    >
      <AgentAvatar agentId={agent.id} status={info.dot} removed={agent.state === "removed"} />
      <span className="grid min-w-0 flex-1">
        <b className="truncate text-[13.5px] font-semibold">{agent.name}</b>
        <span className="truncate text-label-sm text-g-500">
          <span className="sr-only">{info.label}.</span>
          {agent.description}
        </span>
      </span>
      {agent.limits.dailySpend > 0 ?
        (
          <span className="text-caption font-semibold whitespace-nowrap text-g-700 tabular-nums">
            {formatDollars(agent.spentToday)}
            <span className="font-medium text-g-400">/{formatDollars(agent.limits.dailySpend)}</span>
          </span>
        ) :
        <span className="text-caption font-semibold text-g-700">Waiting</span>}
    </button>
  )
}
