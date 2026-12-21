import { areaY, crosshair, defineChart, dot, lineY, ruleY } from "@tanstack/charts"
import { decorative } from "@tanstack/charts/mark/decorative"
import { Chart } from "@tanstack/charts/react/tooltip"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { tooltip } from "@tanstack/charts/tooltip"
import { type CSSProperties, type ReactNode, useMemo, useState } from "react"
import { Skeleton } from "../components/skeleton.tsx"
import { Tabs, TabsList, TabsPanel, TabsTab } from "../components/tabs.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { formatChange, formatMoney } from "../lib/format.ts"
import { signedColor, signedPaint } from "../lib/zero-split.ts"
import { NumberRoll } from "../motion/number-roll.tsx"
import { useReducedMotion } from "../motion/use-reduced-motion.ts"
import { PriceChange, priceDirection } from "./price-change.tsx"

export interface PortfolioPoint {
  readonly value: number
  /** When it was, as people read it: "Tue 24 Nov" or "14:30". */
  readonly label: string
  /** The time axis's shorter label, when `label` is too long for a tick: "24 Nov" for "Tue 24 Nov, 14:30". */
  readonly tick?: string
  /**
   * A value's cash put in by then, less what was taken out: a change between two points leaves out the money moved in
   * or out between them, so a deposit isn't read as a gain.
   */
  readonly deposited?: number
}

export interface PortfolioRange {
  /** The tab: "1D", "1W", "1M", "All". */
  readonly id: string
  /** What the headline says when nothing is hovered: "Past month". */
  readonly description: string
  readonly points: ReadonlyArray<PortfolioPoint>
  /**
   * The range's change, when a better source than its first point has it (a stock's day, from its price 24 hours ago):
   * the headline shows it while nothing is hovered, so it matches the rest of the page.
   */
  readonly change?: { readonly amount: number; readonly percent: number }
  /** What the headline's change means, under it: "Change in value, including deposits". */
  readonly changeNote?: string
}

export interface PortfolioChartProps {
  readonly ranges: ReadonlyArray<PortfolioRange>
  readonly defaultRange?: string
  readonly title?: ReactNode
  /** Shown after the title, such as a status tag. */
  readonly titleAddon?: ReactNode
  /** Shows a skeleton instead of the chart. */
  readonly loading?: boolean
  /**
   * What the points are: a value (`value`, the default: the headline's change since the range's start, in dollars and
   * percent) or a profit or loss (`profit`: signed amounts, no percent).
   */
  readonly measure?: "value" | "profit"
  /** The plot's height in pixels. Defaults to 210. */
  readonly height?: number
  /**
   * Keeps the range picker's room with a single range, for a card that switches between charts with and without one,
   * so the switch moves nothing below it.
   */
  readonly holdRangeRoom?: boolean
  readonly className?: string
}

interface PlotPoint extends PortfolioPoint {
  readonly index: number
}

const BLUE = "#2a5bff"
const INK = "#0a0b0d"
const LOSS = "#cc3519"
const PROFIT_COLORS = { above: BLUE, below: LOSS }

/**
 * The chart for one range: area and line in brand blue, the latest point marked. A value dashes its start for
 * reference; a profit dashes zero, fills to it, and turns loss red below it.
 */
const definitionFor = (
  rows: ReadonlyArray<PlotPoint>,
  measure: "value" | "profit",
  animate: boolean,
  format: (value: number) => string
) => {
  const profit = measure === "profit"
  const values = rows.map((row) => row.value)
  const lowest = Math.min(...values, ...(profit ? [0] : []))
  const highest = Math.max(...values, ...(profit ? [0] : []))
  const pad = (highest - lowest) * 0.12 || 1
  const low = lowest - pad
  const high = highest + pad
  const reference = profit ? 0 : rows[0]?.value ?? 0
  const last = rows.slice(-1)
  const lastColor = profit ? signedColor(last[0]?.value ?? 0, PROFIT_COLORS) : BLUE
  const paint = profit ?
    signedPaint("portfolio-profit", values, PROFIT_COLORS) :
    { line: BLUE, area: "url(#portfolio-fill)", gradients: [] }

  // First, a third, two thirds and last, as indexes; their labels are the points' own.
  const ticks = [...new Set([0, 1 / 3, 2 / 3, 1].map((share) => Math.round(share * (rows.length - 1))))]

  return defineChart({
    marks: [
      decorative(
        areaY(rows, {
          id: "area",
          x: "index",
          y1: profit ? 0 : low,
          y2: "value",
          fill: paint.area,
          fillOpacity: 1
        })
      ),
      decorative(
        ruleY([reference], {
          id: "start",
          y: (value) => value,
          stroke: INK,
          strokeOpacity: profit ? 0.4 : 0.28,
          strokeDasharray: "2 4"
        })
      ),
      lineY(rows, { id: "value", x: "index", y: "value", stroke: paint.line, strokeWidth: 2, key: "index" }),
      decorative(dot(last, { id: "end-halo", x: "index", y: "value", r: 9, fill: lastColor, fillOpacity: 0.14 })),
      decorative(
        dot(last, { id: "end", x: "index", y: "value", r: 4, fill: lastColor, stroke: "#fff", strokeWidth: 2 })
      ),
      // The line's gradient would paint the marker in two colors, so its stroke follows the point read instead.
      crosshair({
        x: { stroke: INK, strokeOpacity: 0.25 },
        y: false,
        marker: profit ? { stroke: "var(--portfolio-chart-marker)" } : true
      })
    ],
    scales: {
      x: {
        scale: scaleLinear().domain([0, Math.max(rows.length - 1, 1)]),
        axis: {
          line: false,
          ticks: {
            values: ticks,
            size: 0,
            padding: 8,
            format: (index) => rows[index]?.tick ?? rows[index]?.label ?? ""
          },
          tickLabels: { anchor: ({ index }) => (index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle") }
        }
      },
      y: {
        scale: scaleLinear().domain([low, high]),
        axis: false,
        grid: { stroke: INK, strokeOpacity: 0.06 }
      }
    },
    margin: { top: 14, right: 10, left: 0 },
    gradients: [...paint.gradients, {
      id: "portfolio-fill",
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 1,
      stops: [
        { offset: 0, color: BLUE, opacity: 0.16 },
        { offset: 0.7, color: BLUE, opacity: 0.03 },
        { offset: 1, color: BLUE, opacity: 0 }
      ]
    }],
    focus: "nearest-x",
    maxFocusDistance: Number.POSITIVE_INFINITY,
    tooltip: {
      use: tooltip,
      offset: 14,
      sticky: false,
      // What screen readers hear; the visible bubble is `TooltipBody`.
      format: (point) => `${format(point.datum.value)}, ${point.datum.label}`
    },
    svgAnimation: animate
  })
}

/** The dark bubble under the crosshair: the value and when. */
function TooltipBody(
  { format, point }: { readonly point: PlotPoint | undefined; readonly format: (value: number) => string }
): ReactNode {
  if (point === undefined) return null
  return (
    <div
      data-slot="portfolio-chart-tooltip"
      className="grid rounded-[9px] bg-ink px-2.5 py-1.5 whitespace-nowrap text-white shadow-e3"
    >
      <b className="text-label font-semibold tabular-nums">{format(point.value)}</b>
      <span className="text-[11.5px] text-white/70">{point.label}</span>
    </div>
  )
}

// A made-up rise for the placeholder to blur: drawn in a 400 by 100 box, stretched to the plot.
const GHOST_LINE = "M0 78 C30 74 48 62 78 66 S128 80 160 60 S214 30 246 42 S300 58 330 34 S376 18 400 14"

/**
 * A chart with nothing to draw yet: a blurred line in the chart's own colors and frame, the same height as the plot,
 * with what will fill it centered on top.
 */
export function ChartPlaceholder(
  { title, line, height = 210, className }: Readonly<{
    title: ReactNode
    line?: ReactNode
    /** The plot's height in pixels, so the chart that replaces it moves nothing. */
    height?: number
    className?: string
  }>
) {
  return (
    <div data-slot="chart-placeholder" className={cn("relative grid", className)} style={{ height }}>
      <svg
        aria-hidden
        viewBox="0 0 400 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full opacity-70 blur-[5px]"
      >
        <defs>
          <linearGradient id="chart-placeholder-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={BLUE} stopOpacity="0.2" />
            <stop offset="1" stopColor={BLUE} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[25, 50, 75].map((y) => (
          <line
            key={y}
            x1="0"
            x2="400"
            y1={y}
            y2={y}
            stroke={INK}
            strokeOpacity="0.06"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path d={`${GHOST_LINE} L400 100 L0 100 Z`} fill="url(#chart-placeholder-fill)" />
        <path d={GHOST_LINE} fill="none" stroke={BLUE} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="relative grid place-content-center justify-items-center gap-1 px-6 text-center">
        <Icon name="chart-line" size={18} className="mb-1 text-g-400" />
        <b className="text-[13.5px] font-semibold text-balance">{title}</b>
        {line !== undefined && <span className="text-label-sm text-pretty text-g-500">{line}</span>}
      </div>
    </div>
  )
}

/**
 * Your total value (or profit) over time in brand blue, with the starting value (or zero) dashed for reference; a profit
 * turns loss red below zero, and its headline takes the gain or loss color. Ranges are tabs. Hover, or
 * focus the chart and use ← →, to read any point; the headline follows.
 */
export function PortfolioChart(
  {
    ranges,
    defaultRange,
    title = "Total value",
    titleAddon,
    loading = false,
    measure = "value",
    height = 210,
    holdRangeRoom = false,
    className
  }: PortfolioChartProps
) {
  const format = measure === "profit" ? formatChange : formatMoney
  const [rangeId, setRangeId] = useState(defaultRange ?? ranges.at(-1)?.id ?? "")
  const [index, setIndex] = useState<number | null>(null)
  const reduced = useReducedMotion()

  const range = ranges.find((r) => r.id === rangeId) ?? ranges[0]
  const rows = useMemo(
    () => (range?.points ?? []).map((point, i): PlotPoint => ({ ...point, index: i })),
    [range]
  )
  const definition = useMemo(
    () => (rows.length < 2 ? undefined : definitionFor(rows, measure, !reduced, format)),
    [rows, measure, reduced, format]
  )

  const current = index === null ? rows.at(-1) : rows[index]
  const first = rows[0]
  // The change from the range's start, less the money moved in or out since, against what was in it: the start's value
  // with what was added since.
  const moved = (current?.deposited ?? 0) - (first?.deposited ?? 0)
  const change = (current?.value ?? 0) - (first?.value ?? 0) - moved
  const start = (first?.value ?? 0) + Math.max(0, moved)
  const direction = measure === "profit" && current ? priceDirection(current.value) : "flat"

  return (
    <div
      data-slot="portfolio-chart"
      // The plot's height follows the card's width (container units), 180 px on phones up to 230 px.
      style={{ containerType: "inline-size" }}
      className={cn("w-full rounded-lg bg-white px-5 pt-5 pb-3 shadow-e2", className)}
    >
      <Tabs
        variant="segmented"
        value={rangeId}
        onValueChange={(value) => {
          setRangeId(String(value))
          setIndex(null)
        }}
        className="gap-3.5"
      >
        {/* On a phone the range picker always sits under the headline, whatever the number's width. */}
        <div className="flex flex-wrap items-start justify-between gap-3 max-sm:flex-col">
          <div className="grid gap-1">
            <span className="flex items-center gap-1.5 text-label text-g-600">{title}{titleAddon}</span>
            {loading ?
              (
                <>
                  <Skeleton className="my-[3px] h-[30px] w-44" />
                  <Skeleton className="my-[3.5px] h-3.5 w-36" />
                </>
              ) :
              (
                <NumberRoll
                  value={current?.value ?? 0}
                  format={format}
                  className={cn(
                    "text-[32px] leading-[1.1] font-semibold tracking-[-0.035em]",
                    direction === "up" && "text-gain",
                    direction === "down" && "text-loss"
                  )}
                />
              )}
            {!loading && current && (
              // A profit's line has no change in it: the line keeps the change's height, so switching moves nothing.
              <span className="flex min-h-[21px] flex-wrap items-center gap-2">
                {measure === "value" && (
                  index === null && range?.change !== undefined ?
                    <PriceChange value={range.change.percent} amount={range.change.amount} /> :
                    (
                      <PriceChange
                        value={start === 0 ? 0 : (change / start) * 100}
                        amount={change}
                      />
                    )
                )}
                <span className="text-label-sm text-g-500">{index === null ? range?.description : current.label}</span>
                {index === null && range?.changeNote !== undefined ?
                  <span className="basis-full text-caption text-g-500">{range.changeNote}</span> :
                  null}
              </span>
            )}
          </div>
          <TabsList
            aria-label="Chart range"
            inert={ranges.length < 2}
            className={cn(ranges.length < 2 && (holdRangeRoom ? "invisible" : "hidden"))}
          >
            {ranges.map((r) => <TabsTab key={r.id} value={r.id}>{r.id}</TabsTab>)}
          </TabsList>
        </div>

        <TabsPanel value={rangeId} className="min-w-0 focus-visible:outline-none">
          {loading ?
            (
              // The chart's own frame while it loads: its height, gridlines and time axis, with the plot shimmering.
              <div aria-busy className="grid grid-rows-[1fr_auto] gap-3" style={{ height }}>
                <div className="relative">
                  {[0, 1, 2].map((line) => (
                    <i
                      key={line}
                      aria-hidden
                      className="absolute inset-x-0 h-px bg-g-100"
                      style={{ top: `${20 + line * 32}%` }}
                    />
                  ))}
                  <Skeleton className="absolute inset-x-0 bottom-0 h-3/5 rounded-sm opacity-70" />
                </div>
                <div aria-hidden className="flex justify-between">
                  {["a", "b", "c", "d"].map((tick) => <Skeleton key={tick} className="h-3 w-9" />)}
                </div>
              </div>
            ) :
            definition === undefined ?
            (
              measure === "profit" ?
                (
                  <ChartPlaceholder
                    title="Your results start with your first trade"
                    line="Each day's profit and loss lands here."
                    height={height}
                  />
                ) :
                rows.length === 1 && rows[0]!.value > 0 ?
                (
                  <ChartPlaceholder
                    title="Your chart starts building today"
                    line="A new point lands every few hours."
                    height={height}
                  />
                ) :
                (
                  <ChartPlaceholder
                    title="Your chart starts with your first deposit"
                    line="Add cash to see how your money moves."
                    height={height}
                  />
                )
            ) :
            (
              <Chart
                // A fresh chart per range, so focus doesn't carry over.
                key={rangeId}
                definition={definition}
                ariaLabel={title === "Total value" ? "Portfolio value" : String(title)}
                height={height}
                style={{ "--portfolio-chart-marker": signedColor(current?.value ?? 0, PROFIT_COLORS) } as CSSProperties}
                className="cursor-crosshair touch-pan-y text-caption-sm text-g-500"
                onFocusChange={(point) => setIndex(point === null ? null : (point.datum as PlotPoint).index)}
                renderTooltipBody={({ points }) => (
                  <TooltipBody format={format} point={points[0]?.datum as PlotPoint | undefined} />
                )}
              />
            )}
        </TabsPanel>
      </Tabs>
    </div>
  )
}
