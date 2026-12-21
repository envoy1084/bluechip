// The portfolio chart's ranges: what its Value and Profit views can show of the data the server keeps.
import type { PortfolioRange } from "@bluechip/ui/bluechip/portfolio-chart"
import { formatDate } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import { usdcDollars } from "../../../lib/amounts.ts"
import { localTimeZone } from "../../../lib/localTime.ts"

const DAY = 24 * 60 * 60 * 1000

// A tick has room for a day, not a time: "26 Nov"; today's ticks are its hours instead: "14:00".
const dayMonth = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short" }).format(at)

const hourMinute = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at)

/**
 * The value history (a snapshot every 4 hours over 30 days) as ranges: today, the past week, then the past 30 days, in
 * the viewer's time, ticked by day. Today's change is `today` (from the price 24 hours ago, more exact than its first
 * snapshot) and is offered when the last day has a line of its own; the week when it has one and is shorter than the
 * month. Each point carries the cash put in by then, so the chart's changes leave deposits and withdrawals out.
 */
export const valueRanges = (
  points: ReadonlyArray<{ readonly at: DateTime.Utc; readonly value: bigint; readonly deposited: bigint }>,
  today: { readonly amount: number; readonly percent: number } | null,
  timeZone = localTimeZone()
): ReadonlyArray<PortfolioRange> => {
  const plotted = points.map((point) => ({
    value: usdcDollars(point.value),
    deposited: usdcDollars(point.deposited),
    label: formatDate(DateTime.toDateUtc(point.at), { timeZone }),
    tick: dayMonth(DateTime.toDateUtc(point.at), timeZone),
    at: DateTime.toEpochMillis(point.at)
  }))
  const last = plotted.at(-1)?.at ?? 0
  const day = plotted.filter((point) => point.at >= last - DAY)
  const week = plotted.filter((point) => point.at >= last - 7 * DAY)
  const month: PortfolioRange = {
    id: "1M",
    description: "Past 30 days",
    points: plotted.map(withoutTime)
  }

  const ranges: Array<PortfolioRange> = []
  if (today !== null && day.length >= 2 && day.length < plotted.length) {
    const hours = day.map((point) => ({ ...withoutTime(point), tick: hourMinute(new Date(point.at), timeZone) }))
    ranges.push({ id: "1D", description: "Today", points: hours, change: today })
  }
  if (week.length >= 2 && week.length < plotted.length) {
    ranges.push({ id: "1W", description: "Past week", points: week.map(withoutTime) })
  }
  return [...ranges, month]
}

/**
 * Each day's profit and loss since the first trade as ranges: the past 30 days, then all of it. The 30 days are offered
 * only once there is more than that, counted from the day before they start, so their headline is the 30 days' own.
 */
export const profitRanges = (
  series: ReadonlyArray<{ readonly day: string; readonly total: bigint }>
): ReadonlyArray<PortfolioRange> => {
  const plotted = series.map((point) => {
    const at = new Date(`${point.day}T12:00:00Z`)
    return { value: usdcDollars(point.total), label: formatDate(at, { time: false }), at: at.getTime() }
  })
  const since = (plotted.at(-1)?.at ?? 0) - 29 * DAY
  const month = plotted.filter((point) => point.at >= since)
  const all: PortfolioRange = { id: "All", description: "Since your first trade", points: plotted.map(withoutTime) }

  if (month.length < 2 || month.length === plotted.length) return [all]
  const before = plotted[plotted.length - month.length - 1]!.value
  const points = month.map((point) => withoutTime({ ...point, value: point.value - before }))
  return [{ id: "1M", description: "Past 30 days", points }, all]
}

const withoutTime = (
  { label, tick, value }: { readonly value: number; readonly label: string; readonly tick?: string }
) => (tick === undefined ? { value, label } : { value, label, tick })
