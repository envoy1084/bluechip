import type { ComponentProps } from "react"
import { Button } from "../components/button.tsx"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { StatusPill, type StatusTone } from "./status-pill.tsx"

/**
 * Where one trade of an agent's stands in its line: going out to Base, waiting for Base to confirm it, waiting on
 * something (cash, a limit, your OK), or next in line.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type LaneTradeStatus = "sending" | "confirming" | "waiting" | "queued"

/**
 * One trade in an agent's line.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface LaneTrade {
  readonly id: string
  /** The trade in words: "Buy $50 of Nvidia". */
  readonly title: string
  readonly status: LaneTradeStatus
  /** One more line: "Waiting for cash, tries again at 2:15 PM". */
  readonly detail?: string
}

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface LaneQueueProps extends Omit<ComponentProps<"section">, "children"> {
  /** Whose line it is, for its name: "Tech picker". */
  readonly agentName: string
  /** In the order they go out, the one in flight first. */
  readonly trades: ReadonlyArray<LaneTrade>
  /** `empty` (or no trades) says nothing is in flight. */
  readonly state?: "ready" | "loading" | "empty" | "error"
  /** The way to read it again, when it failed. */
  readonly onRetry?: () => void
}

const STATUS: Readonly<
  Record<LaneTradeStatus, { readonly label: string; readonly tone: StatusTone; readonly live: boolean }>
> = {
  sending: { label: "Sending", tone: "pending", live: true },
  confirming: { label: "Confirming", tone: "pending", live: true },
  waiting: { label: "Waiting", tone: "attention", live: false },
  queued: { label: "Next", tone: "neutral", live: false }
}

/**
 * An agent's trades in flight and waiting, in the order they go out: one at a time per account, so each waits for the
 * one before it. Each says where it stands in a pill, with a line on why it waits.
 *
 * **Example** (One trade going out, one behind it)
 *
 * ```tsx
 * import { LaneQueue } from "@bluechip/ui/bluechip/lane-queue"
 *
 * <LaneQueue
 *   agentName="Tech picker"
 *   trades={[
 *     { id: "1", title: "Buy $50 of Nvidia", status: "sending" },
 *     { id: "2", title: "Sell $20 of Tesla", status: "queued" }
 *   ]}
 * />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function LaneQueue(
  { agentName, trades, state = "ready", onRetry, className, ...props }: LaneQueueProps
) {
  const shown = state === "ready" && trades.length === 0 ? "empty" : state

  return (
    <section
      data-slot="lane-queue"
      data-state={shown}
      aria-label={`${agentName}'s trades in line`}
      aria-busy={shown === "loading" || undefined}
      className={cn("grid gap-2 rounded-lg bg-white p-4 shadow-e1", className)}
      {...props}
    >
      {shown === "loading" ?
        ["a", "b"].map((row) => <SkeletonBlock key={row} className="h-11 w-full rounded-md" />) :
        shown === "empty" ?
        <p className="text-label text-g-500">Nothing in line. New trades go out as soon as they're decided.</p> :
        shown === "error" ?
        (
          <div className="grid justify-items-start gap-2">
            <p className="flex items-center gap-1.5 text-label text-g-700">
              <Icon name="error" size={14} className="text-loss" />
              We couldn't load this agent's trades. They carry on without this page.
            </p>
            {onRetry === undefined ? null : <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
          </div>
        ) :
        (
          <ol className="grid">
            {trades.map((trade, index) => {
              const status = STATUS[trade.status]
              return (
                <li
                  key={trade.id}
                  className="grid grid-cols-[22px_minmax(0,1fr)_auto] items-start gap-x-2.5 border-b border-g-100 py-2.5 last:border-b-0"
                >
                  <span aria-hidden className="pt-px text-caption font-semibold text-g-400 tabular-nums">
                    {index + 1}
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="truncate text-label font-semibold">{trade.title}</span>
                    {trade.detail === undefined ?
                      null :
                      <span className="text-label-sm text-g-500">{trade.detail}</span>}
                  </span>
                  <StatusPill tone={status.tone} dot={status.live ? "live" : true}>{status.label}</StatusPill>
                </li>
              )
            })}
          </ol>
        )}
    </section>
  )
}
