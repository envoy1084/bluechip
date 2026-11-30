import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { monthsFrom } from "../../../../src/platform/eventlog/Partitions.ts"

describe("monthsFrom", () => {
  it.each([
    {
      name: "mid-month, two ahead",
      now: "2026-11-30T15:00:00Z",
      ahead: 2,
      expected: [
        { suffix: "2026_11", from: "2026-11-01T00:00:00.000Z", to: "2026-12-01T00:00:00.000Z" },
        { suffix: "2026_12", from: "2026-12-01T00:00:00.000Z", to: "2027-01-01T00:00:00.000Z" },
        { suffix: "2027_01", from: "2027-01-01T00:00:00.000Z", to: "2027-02-01T00:00:00.000Z" }
      ]
    },
    {
      name: "the month's first instant",
      now: "2027-02-01T00:00:00Z",
      ahead: 0,
      expected: [{ suffix: "2027_02", from: "2027-02-01T00:00:00.000Z", to: "2027-03-01T00:00:00.000Z" }]
    },
    {
      name: "the month's last instant",
      now: "2027-02-28T23:59:59.999Z",
      ahead: 0,
      expected: [{ suffix: "2027_02", from: "2027-02-01T00:00:00.000Z", to: "2027-03-01T00:00:00.000Z" }]
    }
  ])("$name", ({ ahead, expected, now }) => {
    assert.deepStrictEqual(monthsFrom(DateTime.makeUnsafe(now), ahead), expected)
  })
})
