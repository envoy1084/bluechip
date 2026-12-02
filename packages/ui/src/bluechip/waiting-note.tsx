import type { ComponentProps, ReactNode } from "react"
import { Icon, type IconName } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"

/**
 * Why a trade waits: its cash or shares reserved for another trade in flight, Base not answering, a limit used up for
 * now, your approval, the month's sponsored gas spent, prices paused or out of date, gas over the agent's budget, or
 * the last minute of the UTC day.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type WaitingReason =
  | "cash"
  | "shares"
  | "chain"
  | "limit"
  | "approval"
  | "sponsoredGas"
  | "prices"
  | "gas"
  | "dayEnding"

const REASONS: Readonly<
  Record<WaitingReason, { readonly title: string; readonly line: string; readonly icon: IconName }>
> = {
  cash: {
    title: "Waiting for cash",
    line: "The cash it needs is reserved for another trade that's on its way.",
    icon: "cash"
  },
  shares: {
    title: "Waiting for shares",
    line: "The shares it sells are reserved for another trade that's on its way.",
    icon: "stocks"
  },
  chain: { title: "Waiting for Base", line: "Base isn't answering right now.", icon: "globe" },
  limit: { title: "Waiting for a limit to reset", line: "Its limit is used up for now.", icon: "hourglass" },
  approval: {
    title: "Waiting for your OK",
    line: "It's bigger than this agent's largest trade, so it needs your Face ID.",
    icon: "face-id"
  },
  sponsoredGas: {
    title: "Waiting for sponsored gas",
    line: "This month's sponsored gas is spent, and your gas setting doesn't pay from your cash.",
    icon: "zap"
  },
  prices: { title: "Waiting for prices", line: "Markets are closed, or prices are out of date.", icon: "chart-line" },
  gas: {
    title: "Waiting for gas",
    line: "Gas costs more right now than this agent's gas budget allows.",
    icon: "zap"
  },
  dayEnding: {
    title: "Waiting for the new day",
    line: "Trades don't go out in the last minute of the UTC day.",
    icon: "clock"
  }
}

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface WaitingNoteProps extends Omit<ComponentProps<"div">, "children"> {
  readonly reason: WaitingReason
  /** When it tries again, in the reader's time: "2:15 PM", "midnight UTC". */
  readonly retryAt?: string
  /** A sentence of its own in place of the reason's: "Your $50 buy of Tesla goes first." */
  readonly detail?: string
  /** What you can do about it: an Approve button, a link to your gas setting. */
  readonly action?: ReactNode
}

/**
 * Why a trade is waiting instead of going ahead, in words, and when it tries again. Nothing is lost while it waits;
 * a trade that needs your OK says so instead of a time.
 *
 * **Example** (Cash reserved for another trade)
 *
 * ```tsx
 * import { WaitingNote } from "@bluechip/ui/bluechip/waiting-note"
 *
 * <WaitingNote reason="cash" retryAt="2:15 PM" />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function WaitingNote({ reason, retryAt, detail, action, className, ...props }: WaitingNoteProps) {
  const { title, line, icon } = REASONS[reason]

  return (
    <div
      data-slot="waiting-note"
      data-reason={reason}
      // A note on a trade or a refusal, not the result of a form: <output> would misname it.
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role="status"
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2.5 gap-y-0.5 rounded-md bg-warn-wash px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--color-warn-line)]",
        className
      )}
      {...props}
    >
      <Icon name={icon} size={16} className="row-span-2 mt-0.5 text-warn" />
      <strong className="text-label font-semibold text-ink">{title}</strong>
      <p className="text-label-sm text-g-600">
        {detail ?? line}
        {retryAt === undefined || reason === "approval" ? null : ` It tries again at ${retryAt}.`}
      </p>
      {action === undefined ? null : <div className="col-start-2 mt-1.5">{action}</div>}
    </div>
  )
}
