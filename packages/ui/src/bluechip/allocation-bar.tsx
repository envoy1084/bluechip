import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps, CSSProperties } from "react"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { cn } from "../lib/cn.ts"
import { tickerColors } from "../lib/tickers.ts"

/**
 * Where a weight sits against its max: under it, at it (within 1 point), or over it.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type CapState = "under" | "at" | "over"

/**
 * Over once it passes the max by more than rounding; at within 1 point below it.
 *
 * **Example** (Half a point under a 25% max)
 *
 * ```ts
 * import { capState } from "@bluechip/ui/bluechip/allocation-bar"
 *
 * capState(24.5, 25) // => "at"
 * ```
 *
 * @since 0.0.0
 * @category decisions
 * @stability unstable
 */
export const capState = (weight: number, cap: number): CapState =>
  weight > cap + 0.05 ? "over" : weight >= cap - 1 ? "at" : "under"

const pct = (value: number) => `${value.toFixed(1)}%`
const clamp = (value: number) => Math.max(0, Math.min(100, value))

/**
 * What a holding's bar says to screen readers: the weight against the max, the would-be weight of a trade, or the
 * cash kept.
 *
 * **Example** (Over the max)
 *
 * ```ts
 * import { allocationText } from "@bluechip/ui/bluechip/allocation-bar"
 *
 * allocationText({ weight: 30, cap: 25, projected: undefined, cash: false })
 * // => "30.0% of your money, 5.0% over your 25% max"
 * ```
 *
 * @since 0.0.0
 * @category formatting
 * @stability unstable
 */
export const allocationText = (
  { weight, cap, projected, cash }: {
    readonly weight: number
    readonly cap: number
    readonly projected: number | undefined
    readonly cash: boolean
  }
): string => {
  const state = capState(projected ?? weight, cap)
  return cash ?
    `${pct(weight)} in cash, keep at least ${cap}%` :
    projected !== undefined ?
    `${pct(weight)} of your money now, would be ${pct(projected)}, your max is ${cap}%` :
    state === "over" ?
    `${pct(weight)} of your money, ${pct(weight - cap)} over your ${cap}% max` :
    state === "at" ?
    `${pct(weight)} of your money, at your ${cap}% max` :
    `${pct(weight)} of your money, max ${cap}%`
}

/**
 * The bar's track: `sm` (6 px, a holding's row), `md` (8 px, a mix on a card) or `lg` (12 px, a holding's page).
 *
 * @since 0.0.0
 * @category variants
 * @stability unstable
 */
export const allocationBarVariants = cva(
  "relative block w-full rounded-full bg-g-100 shadow-[inset_0_1px_1px_rgba(10,11,13,.04)]",
  {
    variants: {
      size: {
        sm: "h-1.5",
        md: "h-2",
        lg: "h-3 [&_[data-slot=allocation-bar-cap]]:-inset-y-1.5 [&_[data-slot=allocation-bar-cap]]:w-[3px]"
      }
    },
    defaultVariants: { size: "sm" }
  }
)

const FILL: Readonly<Record<CapState | "cash", string>> = {
  under: "bg-[linear-gradient(180deg,#4c76ff,#2a5bff)] shadow-[inset_0_1px_0_rgba(255,255,255,.3)]",
  at: "bg-[linear-gradient(180deg,#ffd84d,#f5b800)] shadow-[inset_0_1px_0_rgba(255,255,255,.45)]",
  // Blue up to the max, red past it: the overflow is the part that matters.
  over:
    "bg-[linear-gradient(90deg,#4c76ff_0,#2a5bff_var(--split),var(--color-loss)_var(--split),#ef5a3a_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,.3)]",
  cash: "bg-[linear-gradient(180deg,#d3d7de,#b1b7c3)]"
}

/**
 * One part of a mix: a stock by its symbol, `cash`, or `others` (the rest folded together), with its share.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface AllocationPart {
  readonly id: string
  readonly label: string
  /** Its share of the whole, 0 to 100. */
  readonly percent: number
}

/**
 * A part's color: the stock's own, as on its ticker chip, cash in grey, the rest folded together in dark grey.
 *
 * @since 0.0.0
 * @category formatting
 * @stability unstable
 */
export const allocationColor = (id: string): string =>
  id === "cash" ? "var(--color-series-cash)" : id === "others" ? "var(--color-series-8)" : tickerColors(id).bottom

const rounded = (percent: number) => `${Math.round(percent)}%`

/**
 * What a mix says to screen readers: each part and its share, parts at 0% left out.
 *
 * **Example** (Apple and cash)
 *
 * ```ts
 * import { partsText } from "@bluechip/ui/bluechip/allocation-bar"
 *
 * partsText([{ id: "AAPL", label: "Apple", percent: 41.6 }, { id: "cash", label: "Cash", percent: 58.4 }])
 * // => "Apple 42%, Cash 58%"
 * ```
 *
 * @since 0.0.0
 * @category formatting
 * @stability unstable
 */
export const partsText = (parts: ReadonlyArray<AllocationPart>): string =>
  parts.filter((part) => part.percent > 0).map((part) => `${part.label} ${rounded(part.percent)}`).join(", ")

interface AllocationBarShared
  extends Omit<ComponentProps<"span">, "children">, VariantProps<typeof allocationBarVariants>
{
  /** `loading` draws the track in shimmer. */
  readonly state?: "ready" | "loading"
}

/**
 * One holding against your max.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface AllocationBarWeightProps extends AllocationBarShared {
  /** Share of your money in this holding, 0 to 100. */
  readonly weight: number
  /** Your max in one stock (or, for cash, your minimum), 0 to 100. Drawn as a black tick. */
  readonly cap: number
  /** What a trade would make the weight: a hatched red segment from `weight` to here. */
  readonly projected?: number
  /** Cash: grey fill, and `cap` is the reserve you keep. */
  readonly cash?: boolean
  /** What the bar measures, for screen readers: "Nvidia". Defaults to "Share of your money". */
  readonly label?: string
  readonly parts?: never
}

/**
 * How all your money is split.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface AllocationBarMixProps extends AllocationBarShared {
  /** The parts, in order; those at 0% are left out. */
  readonly parts: ReadonlyArray<AllocationPart>
  /** Said before the shares, for screen readers: "Now", "After", "Your mix". */
  readonly label?: string
  readonly weight?: never
}

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type AllocationBarProps = AllocationBarWeightProps | AllocationBarMixProps

/**
 * How your money is allocated, as one bar on a 0–100% scale. With `weight` and `cap`, one holding against your max
 * (the black tick): under is blue, at the max amber, over it red past the tick; prices can push a stock over, and
 * nothing is sold for you. With `parts`, the whole mix as one strip of the stocks' own colors, cash in grey.
 *
 * **Example** (A holding at its max)
 *
 * ```tsx
 * import { AllocationBar } from "@bluechip/ui/bluechip/allocation-bar"
 *
 * <AllocationBar weight={24.6} cap={25} label="Nvidia" />
 * ```
 *
 * **Example** (Your mix)
 *
 * ```tsx
 * <AllocationBar label="Your mix" parts={[{ id: "NVDA", label: "Nvidia", percent: 30 }, { id: "cash", label: "Cash", percent: 70 }]} />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function AllocationBar(props: AllocationBarProps) {
  if (props.state === "loading") {
    return (
      <SkeletonBlock
        data-slot="allocation-bar"
        className={cn(
          allocationBarVariants({ size: props.size ?? (props.parts === undefined ? "sm" : "md") }),
          "rounded-full",
          props.className
        )}
      />
    )
  }
  return props.parts === undefined ? <HoldingBar {...props} /> : <MixBar {...props} />
}

function MixBar({ parts, label, size = "md", state: _state, className, ...props }: AllocationBarMixProps) {
  const shown = parts.filter((part) => part.percent > 0)
  return (
    <span
      data-slot="allocation-bar"
      data-state="mix"
      // The strip is drawn from spans, so it takes the img role and says its shares as its name.
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role="img"
      aria-label={label === undefined ? partsText(shown) : `${label}: ${partsText(shown)}`}
      className={cn(allocationBarVariants({ size }), "flex gap-0.5 overflow-hidden", className)}
      {...props}
    >
      {shown.map((part) => (
        <span
          key={part.id}
          className="h-full min-w-1 transition-[width] duration-slow ease-brand first:rounded-l-full last:rounded-r-full"
          style={{ width: `${part.percent}%`, background: allocationColor(part.id) }}
        />
      ))}
    </span>
  )
}

function HoldingBar(
  { weight, cap, projected, cash = false, label, size, state: _state, className, style, ...props }:
    AllocationBarWeightProps
) {
  const state = capState(projected ?? weight, cap)
  const text = allocationText({ weight, cap, projected, cash })
  const fill = clamp(weight)
  return (
    <span
      data-slot="allocation-bar"
      data-state={cash ? "cash" : state}
      // The bar draws a cap tick and a projected segment, which a native <meter> can't hold.
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role="meter"
      aria-label={label ?? "Share of your money"}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Number(weight.toFixed(1))}
      aria-valuetext={text}
      className={cn(allocationBarVariants({ size }), className)}
      style={{ ...style, "--split": `${(cap / Math.max(fill, 0.01)) * 100}%` } as CSSProperties}
      {...props}
    >
      <span
        className={cn(
          "absolute inset-y-0 left-0 rounded-[inherit] transition-[width,background] duration-slow ease-brand",
          FILL[cash ? "cash" : projected === undefined ? state : "under"]
        )}
        style={{ width: `${Math.max(0.5, fill)}%` }}
      />
      {projected !== undefined && projected > weight && (
        <span
          data-slot="allocation-bar-projected"
          className="absolute inset-y-0 rounded-r-full bg-[repeating-linear-gradient(135deg,rgba(217,58,28,.55)_0_3px,rgba(217,58,28,.18)_3px_6px)]"
          style={{ left: `${fill}%`, width: `${clamp(projected) - fill}%` }}
        />
      )}
      <span
        data-slot="allocation-bar-cap"
        aria-hidden
        className={cn(
          "absolute -inset-y-1 -ml-px w-0.5 rounded-[1px] shadow-[0_0_0_1.5px_#fff]",
          cash ? "bg-g-500" : "bg-ink"
        )}
        style={{ left: `${clamp(cap)}%` }}
      />
    </span>
  )
}

/**
 * One part's share before and after, for `AllocationCompare`.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface AllocationChange {
  readonly id: string
  readonly label: string
  readonly before: number
  readonly after: number
}

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface AllocationCompareProps extends Omit<ComponentProps<"div">, "children"> {
  readonly changes: ReadonlyArray<AllocationChange>
  readonly beforeLabel?: string
  readonly afterLabel?: string
}

/**
 * A mix now and after a plan, as two strips, then each part's share going from one to the other.
 *
 * **Example** (A rebalance)
 *
 * ```tsx
 * import { AllocationCompare } from "@bluechip/ui/bluechip/allocation-bar"
 *
 * <AllocationCompare changes={[{ id: "NVDA", label: "Nvidia", before: 40, after: 30 }, { id: "cash", label: "Cash", before: 60, after: 70 }]} />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function AllocationCompare(
  { changes, beforeLabel = "Now", afterLabel = "After", className, ...props }: AllocationCompareProps
) {
  const parts = (field: "before" | "after") =>
    changes.map((change) => ({ id: change.id, label: change.label, percent: change[field] }))

  return (
    <div data-slot="allocation-compare" className={cn("grid gap-2.5", className)} {...props}>
      <div className="grid grid-cols-[44px_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1.5 text-caption text-g-500">
        <span>{beforeLabel}</span>
        <AllocationBar parts={parts("before")} label={beforeLabel} />
        <span>{afterLabel}</span>
        <AllocationBar parts={parts("after")} label={afterLabel} />
      </div>
      <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {changes.map((change) => (
          <li key={change.id} className="flex items-center gap-2 text-label-sm">
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full"
              style={{ background: allocationColor(change.id) }}
            />
            <span className="min-w-0 flex-1 truncate text-g-700">{change.label}</span>
            <span className="text-g-500 tabular-nums">{rounded(change.before)}</span>
            <span aria-hidden className="text-g-400">→</span>
            <span className="sr-only">to</span>
            <span className="w-9 text-right font-semibold tabular-nums">{rounded(change.after)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
