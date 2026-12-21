import { assert, describe, it } from "@effect/vitest"
import { profitRanges, valueRanges } from "../../../../../src/features/portfolio/model/chartRanges.ts"
import { snapshots } from "../../../../fixtures/portfolioHistory.ts"

const TODAY = { amount: 4, percent: 4.12 }

describe("valueRanges", () => {
  it.each(
    [
      {
        name: "30 days with today's change offer today, the week and the month",
        count: 180,
        today: TODAY,
        expected: ["1D", "1W", "1M"]
      },
      { name: "without today's change, no today", count: 180, today: null, expected: ["1W", "1M"] },
      {
        name: "a day and a half offers today and the rest as the month",
        count: 10,
        today: TODAY,
        expected: ["1D", "1M"]
      },
      { name: "a single day is the month alone", count: 7, today: TODAY, expected: ["1M"] },
      { name: "one snapshot is the month alone", count: 1, today: TODAY, expected: ["1M"] }
    ]
  )("$name", ({ count, expected, today }) => {
    assert.deepStrictEqual(valueRanges(snapshots(count), today, "UTC").map((range) => range.id), expected)
  })

  it("today's range is the last 24 hours, its change today's, ticked by hour", () => {
    const today = valueRanges(snapshots(10), TODAY, "UTC")[0]!

    assert.deepStrictEqual(
      { description: today.description, change: today.change, ticks: today.points.map((point) => point.tick) },
      {
        description: "Today",
        change: { amount: 4, percent: 4.12 },
        ticks: ["20:00", "00:00", "04:00", "08:00", "12:00", "16:00", "20:00"]
      }
    )
  })

  it("the month is ticked by day", () => {
    const month = valueRanges(snapshots(10), TODAY, "UTC").at(-1)!

    assert.deepStrictEqual(month.points.map((point) => point.tick), [
      "29 Nov",
      "29 Nov",
      "29 Nov",
      "29 Nov",
      "30 Nov",
      "30 Nov",
      "30 Nov",
      "30 Nov",
      "30 Nov",
      "30 Nov"
    ])
  })
})

describe("profitRanges", () => {
  it.each(
    [
      { name: "40 days offer the past 30 and all", days: 40, expected: ["1M", "All"] },
      { name: "10 days are all", days: 10, expected: ["All"] }
    ]
  )("$name", ({ days, expected }) => {
    const series = Array.from({ length: days }, (_, index) => ({
      day: new Date(Date.UTC(2026, 10, 30) - (days - 1 - index) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      total: BigInt(index * 1_000_000)
    }))
    assert.deepStrictEqual(profitRanges(series).map((range) => range.id), expected)
  })

  it("the past 30 days count from the day before them: $9 made before, $30 in them", () => {
    const series = Array.from({ length: 40 }, (_, index) => ({
      day: new Date(Date.UTC(2026, 10, 30) - (39 - index) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      total: BigInt(index * 1_000_000)
    }))
    const [month] = profitRanges(series)

    assert.deepStrictEqual([month!.points[0]!.value, month!.points.at(-1)!.value], [1, 30])
  })
})
