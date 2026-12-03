import type { ComponentProps } from "react"
import { Button } from "../components/button.tsx"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { AerodromeLogo, KyberSwapLogo, ZeroExLogo } from "../logos/venues.tsx"

/**
 * One venue of a route: where part of the trade went, its share of what went in, and the tokens along its path.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface RouteVenue {
  /** The venue in words: "Aerodrome pool", "KyberSwap", "0x". */
  readonly name: string
  /** Whose mark it shows: Aerodrome's pools and paths, or an aggregator. */
  readonly mark: "aerodrome" | "kyberSwap" | "zeroEx"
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
  /** What arrived, formatted: "0.2391 shares", "$49.87". */
  readonly arrived: string
  /** What its gas cost, formatted: "$0.02"; left out (with `gasPaidBy`) while its receipt isn't counted. */
  readonly gas?: string
  /**
   * Who paid the gas: bluechip, from the month's sponsored budget, the account's cash (USDC), or the account's own ETH
   * (where nothing sponsors, as on the local chain).
   */
  readonly gasPaidBy?: "sponsored" | "usdc" | "account"
  /** What bluechip's fee took, its rate and its amount: "0.30%, $0.15". Left out when the trade paid none. */
  readonly fee?: string
}

const GAS_PAID_BY = {
  sponsored: "paid by bluechip",
  usdc: "paid from your cash",
  account: "paid from your account"
} as const

const MARKS = { aerodrome: AerodromeLogo, kyberSwap: KyberSwapLogo, zeroEx: ZeroExLogo } as const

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
 * How a filled trade went to market: each venue with its mark and share (and its path when it hopped), then what
 * arrived, the gas with who paid it, and bluechip's fee. A split shows each venue's share as a bar.
 *
 * **Example** (A trade split across two venues)
 *
 * ```tsx
 * import { RouteBreakdown } from "@bluechip/ui/bluechip/route-breakdown"
 *
 * <RouteBreakdown
 *   venues={[
 *     { name: "Aerodrome pool", mark: "aerodrome", share: 70 },
 *     { name: "KyberSwap", mark: "kyberSwap", share: 30, path: ["USDC", "WETH", "NVDA"] }
 *   ]}
 *   arrived="0.2391 shares"
 *   gas="$0.02"
 *   gasPaidBy="sponsored"
 *   fee="0.30%, $0.15"
 * />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function RouteBreakdown(props: RouteBreakdownProps) {
  if (isPending(props)) return <RoutePending {...props} />

  const { state: _state, venues, arrived, gas, gasPaidBy, fee, className, ...rest } = props
  const split = venues.length > 1

  return (
    <section
      data-slot="route-breakdown"
      aria-label="How it was routed"
      className={cn("grid gap-3.5 rounded-lg bg-white p-4 shadow-e1", className)}
      {...rest}
    >
      <ul aria-label="Venues" className="grid gap-3">
        {venues.map((venue) => {
          const Mark = MARKS[venue.mark]
          return (
            <li key={venue.name} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2">
              <span
                aria-hidden
                className="grid size-9 place-items-center rounded-[10px] bg-white shadow-[inset_0_0_0_1px_var(--color-g-100)] [&_svg]:max-h-[18px] [&_svg]:max-w-[20px]"
              >
                <Mark />
              </span>
              <span className="grid min-w-0">
                <span className="truncate text-label font-semibold">{venue.name}</span>
                {venue.path === undefined || venue.path.length <= 2 ?
                  null :
                  <span className="text-caption text-g-500">Through {venue.path.slice(1, -1).join(" and ")}</span>}
              </span>
              <span className="text-label text-g-600 tabular-nums">{percent(venue.share)}</span>
              {split && (
                <span aria-hidden className="col-span-full h-1 overflow-hidden rounded-full bg-g-100">
                  <span
                    className="block h-full rounded-full bg-blue"
                    style={{ width: `${Math.min(100, Math.max(0, venue.share))}%` }}
                  />
                </span>
              )}
            </li>
          )
        })}
      </ul>

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-g-100 pt-3.5 text-label">
        <dt className="text-g-500">Arrived</dt>
        <dd className="text-right font-semibold tabular-nums">{arrived}</dd>
        {gas === undefined || gasPaidBy === undefined ? null : (
          <>
            <dt className="text-g-500">Gas</dt>
            <dd className="text-right text-g-700 tabular-nums">{`${gas}, ${GAS_PAID_BY[gasPaidBy]}`}</dd>
          </>
        )}
        {fee === undefined ? null : (
          <>
            <dt className="text-g-500">bluechip fee</dt>
            <dd className="text-right text-g-700 tabular-nums">{fee}</dd>
          </>
        )}
      </dl>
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
