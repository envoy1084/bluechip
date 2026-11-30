import type { ComponentProps } from "react"
import { Button } from "../components/button.tsx"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"

/**
 * One venue of a route: where part of the trade went, its share of what went in, and the tokens along its path.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface RouteVenue {
  /** The venue in words: "Aerodrome pool", "Kyber", "0x". */
  readonly name: string
  /** Its share of what went in, 0 to 100. */
  readonly share: number
  /** The tokens along its path when it hops: ["USDC", "WETH", "NVDA"]. Two or fewer aren't shown. */
  readonly path?: ReadonlyArray<string>
}

/**
 * A filled trade's route.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface RouteBreakdownReadyProps extends Omit<ComponentProps<"section">, "children"> {
  readonly state?: "ready"
  readonly venues: ReadonlyArray<RouteVenue>
  /** What arrived, formatted: "0.2391 NVDA", "$49.87". */
  readonly arrived: string
  /** The least it would have accepted, formatted: "0.2379 NVDA". */
  readonly minimum?: string
  /** What its gas cost, formatted: "$0.02"; left out (with `gasPaidBy`) while its receipt isn't counted. */
  readonly gas?: string
  /** Who paid the gas: bluechip, from the month's sponsored budget, or the account, in cash (USDC). */
  readonly gasPaidBy?: "sponsored" | "usdc"
  /** Why this route, as a sentence: "It brought the most after gas." */
  readonly reason: string
}

/**
 * The route while it's read, or when it couldn't be.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface RouteBreakdownPendingProps extends Omit<ComponentProps<"section">, "children"> {
  readonly state: "loading" | "error"
  /** The way to read it again, when it failed. */
  readonly onRetry?: () => void
}

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type RouteBreakdownProps = RouteBreakdownReadyProps | RouteBreakdownPendingProps

const isPending = (props: RouteBreakdownProps): props is RouteBreakdownPendingProps =>
  props.state === "loading" || props.state === "error"

const percent = (share: number) => `${Math.round(share)}%`

/**
 * How a filled trade went to market: each venue with its share (and its path when it hopped), what arrived against
 * the least it would take, the gas and who paid it, and why this route won, in a sentence.
 *
 * **Example** (A trade split across two venues)
 *
 * ```tsx
 * import { RouteBreakdown } from "@bluechip/ui/bluechip/route-breakdown"
 *
 * <RouteBreakdown
 *   venues={[{ name: "Aerodrome pool", share: 70 }, { name: "Kyber", share: 30, path: ["USDC", "WETH", "NVDA"] }]}
 *   arrived="0.2391 NVDA"
 *   minimum="0.2379 NVDA"
 *   gas="$0.02"
 *   gasPaidBy="sponsored"
 *   reason="It brought the most after gas."
 * />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function RouteBreakdown(props: RouteBreakdownProps) {
  if (isPending(props)) return <RoutePending {...props} />

  const { state: _state, venues, arrived, minimum, gas, gasPaidBy, reason, className, ...rest } = props
  return (
    <section
      data-slot="route-breakdown"
      aria-label="How it was routed"
      className={cn("grid gap-3 rounded-lg bg-white p-4 shadow-e1", className)}
      {...rest}
    >
      <ul aria-label="Venues" className="grid gap-2">
        {venues.map((venue) => (
          <li key={venue.name} className="grid gap-1">
            <span className="flex items-baseline justify-between gap-3 text-label">
              <span className="font-semibold">{venue.name}</span>
              <span className="text-g-600 tabular-nums">{percent(venue.share)}</span>
            </span>
            <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-g-100">
              <span
                className="block h-full rounded-full bg-[linear-gradient(180deg,var(--color-blue-hi),var(--color-blue))]"
                style={{ width: `${Math.min(100, Math.max(0, venue.share))}%` }}
              />
            </span>
            {venue.path === undefined || venue.path.length <= 2 ?
              null :
              <span className="text-caption text-g-500">Through {venue.path.slice(1, -1).join(" and ")}</span>}
          </li>
        ))}
      </ul>

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 border-t border-g-100 pt-3 text-label">
        <dt className="text-g-500">Arrived</dt>
        <dd className="text-right font-semibold tabular-nums">
          {arrived}
          {minimum === undefined ?
            null :
            <span className="block text-caption font-normal text-g-500">At least {minimum} was accepted</span>}
        </dd>
        {gas === undefined || gasPaidBy === undefined ? null : (
          <>
            <dt className="text-g-500">Gas</dt>
            <dd className="text-right tabular-nums">
              {gasPaidBy === "sponsored" ? `${gas}, paid by bluechip` : `${gas}, paid from your cash`}
            </dd>
          </>
        )}
      </dl>

      <p className="flex items-start gap-1.5 rounded-sm bg-g-50 px-2.5 py-2 text-label-sm text-g-600">
        <Icon name="info" size={14} className="mt-[3px] shrink-0 text-g-400" />
        <span>
          <span className="font-semibold text-g-700">Why this route:</span> {reason}
        </span>
      </p>
    </section>
  )
}

function RoutePending({ state, onRetry, className, ...rest }: RouteBreakdownPendingProps) {
  return (
    <section
      data-slot="route-breakdown"
      data-state={state}
      aria-label="How it was routed"
      aria-busy={state === "loading" || undefined}
      className={cn("grid gap-3 rounded-lg bg-white p-4 shadow-e1", className)}
      {...rest}
    >
      {state === "loading" ?
        (
          <>
            <SkeletonBlock className="h-4 w-3/5" />
            <SkeletonBlock className="h-1.5 w-full rounded-full" />
            <SkeletonBlock className="h-4 w-2/5" />
          </>
        ) :
        (
          <div className="grid justify-items-start gap-2">
            <p className="flex items-center gap-1.5 text-label text-g-700">
              <Icon name="error" size={14} className="text-loss" />
              We couldn't load how this trade was routed. The trade itself is done.
            </p>
            {onRetry === undefined ? null : <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
          </div>
        )}
    </section>
  )
}
