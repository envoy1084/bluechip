import type { ComponentProps } from "react"
import { Button } from "../components/button.tsx"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { UsageMeter } from "./usage-meter.tsx"

/**
 * One thing your plan counts: what it is, how much is used against its limit, and when it resets.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface UsageItem {
  readonly id: string
  /** What it counts: "Automation runs", "Sponsored gas". */
  readonly label: string
  readonly used: number
  /** `null` for no limit. */
  readonly limit: number | null
  /** The period it counts over. */
  readonly period: "day" | "month"
  /** When it resets, in the reader's time: "01:00", "1 December". */
  readonly resetsAt: string
  /** How a number reads: dollars for money, a plain count otherwise. */
  readonly format?: (value: number) => string
}

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface UsageListProps extends Omit<ComponentProps<"section">, "children"> {
  readonly items: ReadonlyArray<UsageItem>
  /** `empty` (or no items) says nothing is counted yet. */
  readonly state?: "ready" | "loading" | "empty" | "error"
  /** The way to read it again, when it failed. */
  readonly onRetry?: () => void
}

/**
 * Your plan's usage on the plan page: each thing it counts with its use against its limit, what's left this day or
 * month, and when it resets, on the usage meter's bar.
 *
 * **Example** (Two meters)
 *
 * ```tsx
 * import { UsageList } from "@bluechip/ui/bluechip/usage-list"
 *
 * <UsageList
 *   items={[
 *     { id: "runs", label: "Automation runs", used: 12, limit: 50, period: "day", resetsAt: "01:00" },
 *     { id: "exports", label: "Exports", used: 1, limit: 5, period: "month", resetsAt: "1 December" }
 *   ]}
 * />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function UsageList({ items, state = "ready", onRetry, className, ...props }: UsageListProps) {
  // When the meters start again, said once under them rather than on every row: a used-up meter still says its own.
  const daily = items.find((item) => item.period === "day")?.resetsAt
  const monthly = items.find((item) => item.period === "month")?.resetsAt
  const resets = state !== "ready" ?
    null :
    daily !== undefined && monthly !== undefined ?
    `Daily limits reset at ${daily}, monthly ones at ${monthly}.` :
    daily !== undefined ?
    `Limits reset at ${daily}.` :
    monthly !== undefined ?
    `Limits reset at ${monthly}.` :
    null

  const shown = state === "ready" && items.length === 0 ? "empty" : state

  return (
    <section
      data-slot="usage-list"
      data-state={shown}
      aria-label="Your usage"
      aria-busy={shown === "loading" || undefined}
      className={cn("grid gap-1 rounded-lg bg-white px-5 py-2 shadow-e2", className)}
      {...props}
    >
      {shown === "loading" ?
        ["a", "b", "c"].map((row) => <SkeletonBlock key={row} className="my-3 h-12 w-full rounded-md" />) :
        shown === "empty" ?
        <p className="py-3 text-label text-g-500">Nothing counted yet. Your use shows here as you go.</p> :
        shown === "error" ?
        (
          <div className="grid justify-items-start gap-2 py-3">
            <p className="flex items-center gap-1.5 text-label text-g-700">
              <Icon name="error" size={14} className="text-loss" />
              We couldn't load your usage. Your limits still apply as before.
            </p>
            {onRetry === undefined ? null : <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
          </div>
        ) :
        (
          <ul className="grid">
            {items.map((item) => (
              <li key={item.id} className="border-b border-g-100 py-3.5 last:border-b-0">
                <UsageMeter
                  label={item.label}
                  used={item.used}
                  limit={item.limit}
                  period={item.period === "day" ? "today" : "this month"}
                  resetsAt={item.resetsAt}
                  {...(item.format === undefined ? {} : { format: item.format })}
                />
              </li>
            ))}
          </ul>
        )}
      {resets === null ? null : <p className="pb-2 text-right text-caption text-g-400">{resets}</p>}
    </section>
  )
}
