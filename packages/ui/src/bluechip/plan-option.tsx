import type { ComponentProps, ReactNode } from "react"
import { Badge } from "../components/badge.tsx"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { NumberRoll } from "../motion/number-roll.tsx"

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface PlanOptionProps extends Omit<ComponentProps<"article">, "children"> {
  /** `loading` while the plans are read (your plan page); the pricing page is always `ready`. */
  readonly state?: "ready" | "loading"
  /** The plan's name: "Plus". */
  readonly name: string
  /** What it is for, in a line. */
  readonly pitch?: string
  /** Its price in dollars for the period shown, rolling when the period changes; `null` for a free plan. */
  readonly price: number | null
  /** What the price buys: "a month", "a year". */
  readonly per?: string
  /** A line under the price: "$7.50 a month, paid for the year". */
  readonly priceNote?: string
  /** bluechip's fee on each trade, the plan's headline figure: "0.30%". */
  readonly feeRate: string
  /** What it includes, each as people say it: "5 agents", "$5 of sponsored gas a month". */
  readonly includes: ReadonlyArray<string>
  /** A tag beside its name: "Your plan", "Next". */
  readonly badge?: string
  /** Drawn forward, in the brand's blue: the plan a page suggests. */
  readonly featured?: boolean
  /** What you can do: choose it, upgrade, renew. */
  readonly action?: ReactNode
  /** A line under the action: "Starts when Pro ends, on Tue 4 Feb." */
  readonly note?: string
}

const dollars = (value: number) =>
  `$${
    value.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 })
  }`

/**
 * One plan to choose, side by side with the others: its name and what it's for, its price (the digits roll when the
 * period changes), bluechip's fee on each trade as its headline figure, what it includes, and the way to choose it.
 *
 * **Example** (Plus by the month)
 *
 * ```tsx
 * import { PlanOption } from "@bluechip/ui/bluechip/plan-option"
 *
 * <PlanOption
 *   name="Plus"
 *   pitch="For a few agents trading every week, at half the fee."
 *   price={9}
 *   per="a month"
 *   feeRate="0.15%"
 *   includes={["5 agents", "$5 of sponsored gas a month"]}
 *   featured
 * />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function PlanOption(
  {
    state = "ready",
    name,
    pitch,
    price,
    per,
    priceNote,
    feeRate,
    includes,
    badge,
    featured = false,
    action,
    note,
    className,
    ...props
  }: PlanOptionProps
) {
  return (
    <article
      data-slot="plan-option"
      data-state={state}
      data-featured={featured || undefined}
      aria-label={name}
      aria-busy={state === "loading" || undefined}
      className={cn(
        "relative grid content-start gap-5 rounded-xl bg-white p-6 shadow-e2",
        featured &&
          "shadow-[0_0_0_1.5px_var(--color-blue),0_2px_4px_rgba(10,11,13,.03),0_16px_32px_-16px_rgba(42,91,255,.28)]",
        className
      )}
      {...props}
    >
      {state === "loading" ?
        (
          <>
            <SkeletonBlock className="h-6 w-20" />
            <SkeletonBlock className="h-10 w-28" />
            <SkeletonBlock className="h-14 w-full" />
            <div className="grid gap-2.5">
              {["a", "b", "c", "d"].map((row) => <SkeletonBlock key={row} className="w-4/5" />)}
            </div>
          </>
        ) :
        (
          <>
            <header className="grid gap-1">
              <div className="flex items-center gap-2">
                <h3 className="text-title-3 font-semibold">{name}</h3>
                {badge === undefined ? null : <Badge variant={featured ? "default" : "secondary"}>{badge}</Badge>}
              </div>
              {pitch === undefined ? null : <p className="text-label text-pretty text-g-600">{pitch}</p>}
            </header>

            <div className="grid gap-0.5">
              <p className="flex items-baseline gap-1.5">
                {price === null ?
                  <b className="text-display-3 font-semibold">Free</b> :
                  <NumberRoll value={price} format={dollars} className="text-display-3 font-semibold" />}
                {price === null || per === undefined ? null : <span className="text-label text-g-500">{per}</span>}
              </p>
              <p className="min-h-[1.4em] text-label-sm text-g-500">{priceNote}</p>
            </div>

            <p className="flex items-baseline justify-between gap-3 rounded-md bg-blue-50 px-3.5 py-3">
              <span className="text-label text-g-700">bluechip fee</span>
              <span className="text-label text-g-600">
                <b className="text-title-2 font-semibold text-blue tabular-nums">{feeRate}</b> per trade
              </span>
            </p>

            <ul aria-label={`What ${name} includes`} className="grid gap-2.5">
              {includes.map((line) => (
                <li key={line} className="flex items-start gap-2 text-label text-g-700">
                  <Icon name="check" size={14} className="mt-[3px] shrink-0 text-gain" />
                  {line}
                </li>
              ))}
            </ul>

            {action === undefined && note === undefined ? null : (
              <footer className="mt-auto grid gap-2">
                {action}
                {note === undefined ? null : <p className="text-label-sm text-g-500">{note}</p>}
              </footer>
            )}
          </>
        )}
    </article>
  )
}
