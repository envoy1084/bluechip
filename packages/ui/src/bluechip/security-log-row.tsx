import type { ComponentProps } from "react"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon, type IconName } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { StatusPill } from "./status-pill.tsx"

/**
 * How an action ended: done, refused (a limit, a policy, a missing Face ID), or tried and failed.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type SecurityLogOutcome = "allowed" | "refused" | "failed"

/**
 * One entry of your security log.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface SecurityLogRowReadyProps extends Omit<ComponentProps<"div">, "children"> {
  readonly state?: "ready"
  /** What happened, as a sentence: "Added a recovery key". */
  readonly summary: string
  /** Who did it: "You", "Tech picker", "bluechip support". */
  readonly actor: string
  /** Where from: "on the web", "in Telegram", "from an automation". */
  readonly via?: string
  /** The browser it came from: "Safari on Mac". Never an address. */
  readonly device?: string
  /** When, in the reader's time: "Today at 9:41". */
  readonly at: string
  readonly outcome: SecurityLogOutcome
  /** Why, when it was refused or someone gave a reason: "Over its daily budget". */
  readonly reason?: string
  /** The kind of action, as its icon; a shield by default. */
  readonly icon?: IconName
}

/**
 * An entry's shape while the log loads.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface SecurityLogRowLoadingProps {
  readonly state: "loading"
  readonly className?: string
}

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type SecurityLogRowProps = SecurityLogRowReadyProps | SecurityLogRowLoadingProps

/**
 * One entry of your security log: what happened, who did it, from where and when, and how it ended. Every action on
 * your account is written there, by you, an agent, an automation or bluechip's support.
 *
 * **Example** (A recovery key added from the web)
 *
 * ```tsx
 * import { SecurityLogRow } from "@bluechip/ui/bluechip/security-log-row"
 *
 * <SecurityLogRow
 *   summary="Added a recovery key"
 *   actor="You"
 *   via="on the web"
 *   device="Safari on Mac"
 *   at="Today at 9:41"
 *   outcome="allowed"
 *   icon="key"
 * />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function SecurityLogRow(props: SecurityLogRowProps) {
  if (props.state === "loading") {
    return (
      <div
        data-slot="security-log-row"
        aria-busy
        aria-label="Loading an entry"
        className={cn("flex items-center gap-3 py-3", props.className)}
      >
        <SkeletonBlock className="size-8 rounded-full" />
        <div className="grid flex-1 gap-1.5">
          <SkeletonBlock className="w-2/5" />
          <SkeletonBlock className="h-3 w-3/5" />
        </div>
      </div>
    )
  }

  const { state: _state, summary, actor, via, device, at, outcome, reason, icon = "shield", className, ...rest } = props
  const who = [via === undefined ? actor : `${actor} ${via}`, device, at].filter((part) => part !== undefined)

  return (
    <div
      data-slot="security-log-row"
      data-outcome={outcome}
      className={cn("grid grid-cols-[32px_minmax(0,1fr)_auto] items-start gap-x-3 py-3", className)}
      {...rest}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-8 place-items-center rounded-full",
          outcome === "allowed" ? "bg-g-50 text-g-500" : "bg-loss-wash text-loss"
        )}
      >
        <Icon name={icon} size={15} />
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="text-label font-semibold">{summary}</span>
        <span className="text-label-sm text-g-500">{who.join(", ")}</span>
        {reason === undefined ? null : <span className="text-label-sm text-g-600">{reason}</span>}
      </span>
      {outcome === "allowed" ? null : (
        <StatusPill tone="negative" icon={outcome === "refused" ? "stop-sign" : "error"}>
          {outcome === "refused" ? "Refused" : "Didn't go through"}
        </StatusPill>
      )}
    </div>
  )
}
