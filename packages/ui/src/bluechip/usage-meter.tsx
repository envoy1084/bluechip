import { defineChart } from "@tanstack/charts"
import { pie, polar, radialArc } from "@tanstack/charts/polar"
import { Chart } from "@tanstack/charts/react"
import { type HTMLAttributes, type ReactNode, useMemo } from "react"
import { Skeleton } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { NumberRoll } from "../motion/number-roll.tsx"
import { useReducedMotion } from "../motion/use-reduced-motion.ts"

/**
 * How much of a limit is used: blue while there's room, amber from 80%, red when it's all used.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type UsageLevel = "normal" | "near" | "full"

/**
 * The meter's level for an amount used against a limit; no limit is always `normal`.
 *
 * **Example** (Four fifths used)
 *
 * ```ts
 * import { usageLevel } from "@bluechip/ui/bluechip/usage-meter"
 *
 * usageLevel(160, 200) // => "near"
 * ```
 *
 * @since 0.0.0
 * @category decisions
 * @stability unstable
 */
export const usageLevel = (used: number, limit: number | null): UsageLevel => {
  if (limit === null) return "normal"
  const fraction = limit > 0 ? used / limit : 1
  if (fraction >= 1) return "full"
  return fraction >= 0.8 ? "near" : "normal"
}

/**
 * How a usage meter is drawn: a `bar` with its words (or, `compact`, the bar alone), a `ring` with the amount in its
 * middle, or a `dial` that sets the limit against the clock.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type UsageMeterVariant = "bar" | "ring" | "dial"

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface UsageMeterProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** `bar` (the default), `ring` or `dial`. */
  readonly variant?: UsageMeterVariant
  /** The bar alone, for a list card or a limit's card: no words around it. */
  readonly compact?: boolean
  /** How much is used, in any unit. */
  readonly used: number
  /** The limit, in the same unit; `null` counts with no cap. */
  readonly limit: number | null
  /** What it counts: "Spent today", "Trades today". A compact bar without one is decoration beside words. */
  readonly label?: string
  /** How a number reads; a plain count by default. */
  readonly format?: (value: number) => string
  /** What the bar reads aloud instead of "3 of 5": "$140 of $200". */
  readonly valueText?: string
  /** How much of the period has gone, 0 to 1: a tick on the bar, the dial's outer ring. */
  readonly dayGone?: number
  /** The bar's period, after what's left: "today" (the default), "this month". */
  readonly period?: string
  /** When the limit resets, said by the bar once it's reached: "midnight UTC", "1 December". */
  readonly resetsAt?: string
  /** A bar's line under it only once it's near or at its limit, never what's left: for a list of many meters. */
  readonly quiet?: boolean
  /** The ring's line under its label: what's left, when it resets. */
  readonly detail?: ReactNode
  /** The ring's size: `sm` for a card in the conversation, a 64 px ring without its limit. */
  readonly size?: "md" | "sm"
  /** `loading` draws its shape in shimmer, measured from the meter itself. */
  readonly state?: "ready" | "loading"
}

const count = (value: number) => value.toLocaleString("en-US")

const percent = (share: number) => `${Math.round(share * 100)}%`

const shareOf = (used: number, limit: number | null) =>
  limit === null || limit === 0 ? (limit === 0 ? 1 : 0) : Math.min(1, used / limit)

/**
 * How much of a limit is used, the one usage visual everywhere: a bar with what's left and when it resets (or the bar
 * alone), a ring with the amount rolling in its middle, or a dial whose inner ring fills as the limit is used while
 * its outer ring fills as the day goes, so a glance says whether it's spending ahead of the day. Blue while there's
 * room, amber from 80%, red when it's used up. Fills move to each new value, and stay put under reduced motion.
 *
 * **Example** (Today's spending as a bar)
 *
 * ```tsx
 * import { UsageMeter } from "@bluechip/ui/bluechip/usage-meter"
 * import { formatDollars } from "@bluechip/ui/lib/agent-limits"
 *
 * <UsageMeter label="Spent today" used={140} limit={200} format={formatDollars} resetsAt="midnight UTC" />
 * ```
 *
 * **Example** (Trades today as a small ring)
 *
 * ```tsx
 * <UsageMeter variant="ring" size="sm" label="Trades today" used={3} limit={5} detail="of 5" />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function UsageMeter(
  {
    variant = "bar",
    compact = false,
    used,
    limit,
    label,
    format = count,
    valueText,
    dayGone,
    period = "today",
    resetsAt,
    detail,
    size = "md",
    state = "ready",
    quiet = false,
    ...attributes
  }: UsageMeterProps
) {
  const meter = { used, limit, label, format, valueText, dayGone, period, resetsAt, detail, size, quiet, attributes }
  const view = variant === "ring" ?
    <UsageRing {...meter} /> :
    variant === "dial" ?
    <UsageDial {...meter} /> :
    compact ?
    <UsageBar {...meter} /> :
    <UsageBarWithWords {...meter} />
  if (state === "ready") return view

  return (
    <Skeleton loading label={`Loading ${(label ?? "usage").toLowerCase()}`}>
      {view}
    </Skeleton>
  )
}

interface MeterView {
  readonly used: number
  readonly limit: number | null
  readonly label: string | undefined
  readonly format: (value: number) => string
  readonly valueText: string | undefined
  readonly dayGone: number | undefined
  readonly period: string
  readonly resetsAt: string | undefined
  readonly detail: ReactNode
  readonly size: "md" | "sm"
  readonly quiet: boolean
  readonly attributes: Omit<HTMLAttributes<HTMLElement>, "children">
}

const FILL: Readonly<Record<UsageLevel, string>> = {
  normal: "bg-[linear-gradient(180deg,var(--color-blue-hi),var(--color-blue))]",
  near: "bg-[linear-gradient(180deg,#ffd84d,#f5b800)]",
  full: "bg-[linear-gradient(180deg,#ef5a3a,var(--color-loss))]"
}

function UsageBar({ used, limit, label, format, valueText, dayGone, attributes }: MeterView) {
  const level = usageLevel(used, limit)
  const share = shareOf(used, limit)
  const meter = label === undefined || limit === null ?
    { "aria-hidden": true } :
    {
      role: "meter",
      "aria-label": label,
      "aria-valuemin": 0,
      "aria-valuemax": limit,
      "aria-valuenow": Math.min(used, limit),
      "aria-valuetext": valueText ?? `${format(used)} of ${format(limit)}`
    }

  return (
    <div
      {...attributes}
      data-slot="usage-bar"
      data-level={level}
      className={cn("relative h-2", attributes.className)}
    >
      <div
        {
          // A native <meter> can't take the kit's gradient fill in every browser, so a div carries the meter role.
          ...meter
        }
        className="h-full overflow-hidden rounded-full bg-g-100 shadow-[inset_0_1px_1px_rgba(10,11,13,.04)]"
      >
        <div
          className={cn(
            "h-full rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,.35)] transition-[width] duration-slow ease-brand motion-reduce:transition-none",
            FILL[level]
          )}
          style={{ width: `${share * 100}%` }}
        />
      </div>
      {dayGone === undefined ? null : (
        <i
          aria-hidden
          data-slot="usage-bar-day"
          className="absolute -top-1 h-[calc(100%+8px)] w-0.5 -translate-x-1/2 rounded-full bg-g-400"
          style={{ left: `${Math.min(1, Math.max(0, dayGone)) * 100}%` }}
        />
      )}
    </div>
  )
}

function UsageBarWithWords(view: MeterView) {
  const { used, limit, label = "Used", format, period, resetsAt, quiet, attributes } = view
  const level = usageLevel(used, limit)

  return (
    <div
      {...attributes}
      data-slot="usage-meter"
      data-level={level}
      className={cn("grid w-full gap-[7px]", attributes.className)}
    >
      <div className="flex justify-between gap-2.5 text-[13.5px] text-g-600">
        <span>{label}</span>
        <span className="tabular-nums">
          <NumberRoll value={used} format={format} className="font-semibold text-ink" />
          {limit === null ? ` ${period}` : ` of ${format(limit)}`}
        </span>
      </div>
      {limit === null ? null : <UsageBar {...view} label={label} attributes={{}} />}
      {quiet && level === "normal" ? null : (
        <span
          data-slot="usage-meter-note"
          className={cn(
            "inline-flex items-center gap-[5px] text-caption text-g-500",
            level === "near" && "text-warn",
            level === "full" && "font-[550] text-loss"
          )}
        >
          {level === "near" && <Icon name="warning" size={13} />}
          {level === "full" && <Icon name="stop-sign" size={13} />}
          {limit === null ?
            "No limit" :
            level === "full" ?
            (resetsAt === undefined ? "Limit reached." : `Limit reached. Resets at ${resetsAt}.`) :
            (
              <span>
                <NumberRoll value={limit - used} format={format} /> left {period}
              </span>
            )}
        </span>
      )}
    </div>
  )
}

const RINGS = {
  md: { size: 132, stroke: 11, amount: "text-[22px]" },
  sm: { size: 64, stroke: 7, amount: "text-[14px]" }
} as const

const RING_TONE: Readonly<Record<UsageLevel, string>> = { normal: "text-blue", near: "text-warn", full: "text-loss" }

function UsageRing({ label = "Used", used, limit, format, detail, size, attributes }: MeterView) {
  const ring = RINGS[size]
  const radius = (ring.size - ring.stroke) / 2
  const circumference = 2 * Math.PI * radius
  // An empty limit draws an empty ring, as the dial does.
  const share = limit === 0 ? 0 : shareOf(used, limit)
  const level = usageLevel(used, limit)

  return (
    <figure
      {...attributes}
      data-slot="usage-ring"
      data-level={level}
      className={cn("grid justify-items-center gap-2.5 text-center", attributes.className)}
    >
      <div className="relative" style={{ width: ring.size, height: ring.size }}>
        <svg
          viewBox={`0 0 ${ring.size} ${ring.size}`}
          width={ring.size}
          height={ring.size}
          role="img"
          aria-label={limit === null ? `${label}: ${format(used)}` : `${label}: ${format(used)} of ${format(limit)}`}
          className="-rotate-90"
        >
          <circle
            cx={ring.size / 2}
            cy={ring.size / 2}
            r={radius}
            fill="none"
            strokeWidth={ring.stroke}
            className="stroke-g-100"
          />
          <circle
            cx={ring.size / 2}
            cy={ring.size / 2}
            r={radius}
            fill="none"
            strokeWidth={ring.stroke}
            strokeLinecap="round"
            stroke="currentColor"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - share)}
            className={cn(
              RING_TONE[level],
              "transition-[stroke-dashoffset] duration-700 ease-brand motion-reduce:transition-none",
              share === 0 && "opacity-0"
            )}
          />
        </svg>
        <div aria-hidden className="absolute inset-0 grid place-content-center gap-0.5">
          <NumberRoll
            value={used}
            format={format}
            className={cn(ring.amount, "leading-none font-semibold tracking-[-0.03em]")}
          />
          {limit === null || size === "sm" ?
            null :
            <span className="text-caption text-g-500 tabular-nums">of {format(limit)}</span>}
        </div>
      </div>
      <figcaption className="grid gap-0.5">
        <b className={cn(size === "sm" ? "text-label-sm" : "text-[13.5px]", "font-semibold")}>{label}</b>
        {detail === undefined ? null : <span className="text-label-sm text-g-500">{detail}</span>}
      </figcaption>
    </figure>
  )
}

const DIAL = 196
const DAY = { inner: 90, outer: 95 }
const USED = { inner: 68, outer: 84 }
const TAU = Math.PI * 2

// Written out in full: Tailwind only emits the theme variables it finds in the source.
const DIAL_TONE: Readonly<Record<UsageLevel, string>> = {
  normal: "var(--color-blue)",
  near: "#f5b400",
  full: "var(--color-loss)"
}
const TRACK = "var(--color-g-100)"
const CLOCK = "var(--color-g-400)"

const arc = (id: string, share: number, radii: { readonly inner: number; readonly outer: number }, fill: string) =>
  radialArc(pie([{ id, value: 1 }], { value: "value", endAngle: Math.max(0.0001, share) * TAU }), {
    id,
    key: "id",
    innerRadius: radii.inner,
    outerRadius: radii.outer,
    cornerRadius: (radii.outer - radii.inner) / 2,
    fill
  })

function UsageDial({ label = "Used", used, limit, dayGone = 0, format, attributes }: MeterView) {
  const reduced = useReducedMotion()
  const share = limit === 0 ? 0 : shareOf(used, limit)
  const level = usageLevel(used, limit)
  const day = Math.min(1, Math.max(0, dayGone))

  const definition = useMemo(
    () =>
      defineChart({
        marks: [
          polar({
            inset: 0,
            marks: [
              arc("day-track", 1, DAY, TRACK),
              arc("day", day, DAY, CLOCK),
              arc("used-track", 1, USED, TRACK),
              ...(share > 0 ? [arc("used", share, USED, DIAL_TONE[level])] : [])
            ],
            scales: { angle: null, radius: null }
          })
        ],
        scales: { x: null, y: null },
        margin: 0,
        keyboard: false,
        svgAnimation: !reduced
      }),
    [day, share, level, reduced]
  )

  return (
    <figure
      {...attributes}
      data-slot="usage-dial"
      data-level={level}
      className={cn("grid justify-items-center gap-3", attributes.className)}
    >
      {/* The caption carries these numbers for assistive tech, so the rings themselves are hidden from it. */}
      <div aria-hidden className="relative" style={{ width: DIAL, height: DIAL }}>
        <Chart definition={definition} width={DIAL} height={DIAL} tabIndex={-1} ariaLabel={label} />
        <div className="pointer-events-none absolute inset-0 grid place-content-center justify-items-center gap-1 text-center">
          <NumberRoll
            value={limit === null ? used : Math.max(0, limit - used)}
            format={format}
            className="text-[30px] leading-none font-semibold tracking-[-0.035em]"
          />
          <span className="max-w-[112px] text-caption text-g-500 tabular-nums">
            {limit === null ? "used today" : `left of ${format(limit)}`}
          </span>
        </div>
      </div>
      <figcaption className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-label-sm text-g-600">
        <span className="sr-only">
          {limit === null ? `${label}: ${format(used)} used.` : `${label}: ${format(used)} of ${format(limit)} used.`}
        </span>
        {limit === null ? null : (
          <span className="inline-flex items-center gap-1.5">
            <i aria-hidden className="size-2 rounded-full" style={{ background: DIAL_TONE[level] }} />
            Used <b className="font-semibold text-ink tabular-nums">{percent(share)}</b>
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden className="size-2 rounded-full" style={{ background: CLOCK }} />
          Day gone <b className="font-semibold text-ink tabular-nums">{percent(day)}</b>
        </span>
      </figcaption>
    </figure>
  )
}
