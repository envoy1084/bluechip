import type { ComponentProps, ReactNode } from "react"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface LimitNoticeProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  /** What was stopped, short: "No more automation runs today". Defaults to "You've reached your plan's limit". */
  readonly title?: string
  /** The limit as a sentence, from the domain's `limitSentence`: "You've used your 50 automation runs today." */
  readonly children: ReactNode
  /** When it frees up, in the reader's time: "01:00", "1 December". A count that never resets leaves it out. */
  readonly resetsAt?: string
  /** The plan that allows more, in a sentence: "Plus allows 5 agents." Left out when no plan does. */
  readonly lift?: string
  /** What you can do now: see your plan, remove an agent. */
  readonly action?: ReactNode
}

/**
 * Something your plan's limit stopped, in words: what was used, of what, when it resets, the plan that allows more,
 * and what you can do. It's a plain fact, not an error: nothing broke, and nothing was spent.
 *
 * **Example** (A daily meter)
 *
 * ```tsx
 * import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
 *
 * <LimitNotice resetsAt="01:00" action={<ButtonLink href="/settings/plan">See your plan</ButtonLink>}>
 *   You've used your 50 automation runs today.
 * </LimitNotice>
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function LimitNotice(
  { title = "You've reached your plan's limit", children, resetsAt, lift, action, className, ...props }:
    LimitNoticeProps
) {
  return (
    <div
      data-slot="limit-notice"
      // A note on a trade or a refusal, not the result of a form: <output> would misname it.
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role="status"
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 rounded-lg bg-white px-4 py-3.5 shadow-e1",
        className
      )}
      {...props}
    >
      <Icon name="hourglass" size={18} className="row-span-4 mt-px text-blue" />
      <strong className="text-body-sm font-semibold tracking-[-0.01em]">{title}</strong>
      <p className="text-[13.5px] text-g-600">{children}</p>
      {resetsAt === undefined ? null : (
        <p className="inline-flex items-center gap-1.5 text-label-sm text-g-500">
          <Icon name="clock" size={13} />
          Resets at {resetsAt}
        </p>
      )}
      {lift === undefined ? null : (
        <p className="inline-flex items-center gap-1.5 text-label-sm text-g-600">
          <Icon name="arrow-up-right" size={13} className="text-blue" />
          {lift}
        </p>
      )}
      {action === undefined ? null : <div className="col-start-2 mt-1.5">{action}</div>}
    </div>
  )
}
