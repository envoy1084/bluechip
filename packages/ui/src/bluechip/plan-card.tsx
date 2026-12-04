import type { ComponentProps, ReactNode } from "react"
import { Button } from "../components/button.tsx"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface PlanCardProps extends Omit<ComponentProps<"section">, "children"> {
  /** `loading` while the plan is read, `error` when it couldn't be. */
  readonly state?: "ready" | "loading" | "error"
  /** Whose plan, above its name and as the card's label. Defaults to "Your plan". */
  readonly whose?: string
  /** The plan's name: "Free". */
  readonly name: string
  /** One line on it: "Everything you need to try agents with real limits." */
  readonly summary?: string
  /** What it includes, each as people say it: "3 agents", "50 automation runs a day", "Telegram". */
  readonly includes: ReadonlyArray<string>
  /** A line on what's changed for you only: "Support raised your agents to 5 until 1 March." */
  readonly note?: string
  /** What you can do: change plan, when there's more than one. */
  readonly action?: ReactNode
  /** The way to read it again, when it failed. */
  readonly onRetry?: () => void
}

/**
 * Your plan on the plan page: its name, a line on it, and what it includes, with anything changed for you alone.
 *
 * **Example** (The free plan)
 *
 * ```tsx
 * import { PlanCard } from "@bluechip/ui/bluechip/plan-card"
 *
 * <PlanCard name="Free" includes={["3 agents", "50 automation runs a day", "Telegram"]} />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function PlanCard(
  { state = "ready", whose = "Your plan", name, summary, includes, note, action, onRetry, className, ...props }:
    PlanCardProps
) {
  return (
    <section
      data-slot="plan-card"
      data-state={state}
      aria-label={whose}
      aria-busy={state === "loading" || undefined}
      className={cn("grid gap-4 rounded-lg bg-white p-5 shadow-e2", className)}
      {...props}
    >
      {state === "loading" ?
        (
          <>
            <SkeletonBlock className="h-6 w-28" />
            <SkeletonBlock className="w-3/5" />
            <div className="grid gap-2 sm:grid-cols-2">
              {["a", "b", "c", "d"].map((row) => <SkeletonBlock key={row} className="w-4/5" />)}
            </div>
          </>
        ) :
        state === "error" ?
        (
          <div className="grid justify-items-start gap-2">
            <p className="flex items-center gap-1.5 text-label text-g-700">
              <Icon name="error" size={14} className="text-loss" />
              We couldn't load your plan. Your limits still apply as before.
            </p>
            {onRetry === undefined ? null : <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
          </div>
        ) :
        (
          <>
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div className="grid min-w-0 flex-[1_1_260px] gap-0.5">
                <span className="text-label-sm text-g-500">{whose}</span>
                <h3 className="text-[22px] leading-tight font-semibold tracking-[-0.02em]">{name}</h3>
                {summary === undefined ? null : <p className="text-label text-g-600">{summary}</p>}
              </div>
              {action}
            </header>
            <ul aria-label="What it includes" className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
              {includes.map((line) => (
                <li key={line} className="flex items-center gap-2 text-label text-g-700">
                  <Icon name="check" size={14} className="shrink-0 text-gain" />
                  {line}
                </li>
              ))}
            </ul>
            {note === undefined ?
              null :
              (
                <p className="flex items-start gap-1.5 rounded-sm bg-blue-50 px-2.5 py-2 text-label-sm text-g-700">
                  <Icon name="info" size={14} className="mt-[3px] shrink-0 text-blue" />
                  {note}
                </p>
              )}
          </>
        )}
    </section>
  )
}
