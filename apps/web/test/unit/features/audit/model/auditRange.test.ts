import { assert, describe, it } from "@effect/vitest"
import { auditDays, localDay } from "../../../../../src/features/audit/model/auditRange.ts"

describe("localDay", () => {
  it.each(
    [
      { timeZone: "UTC", expected: "2026-11-26" },
      { timeZone: "Asia/Kolkata", expected: "2026-11-27" }
    ]
  )("in $timeZone", ({ expected, timeZone }) => {
    assert.strictEqual(localDay(new Date("2026-11-26T22:03:15Z"), timeZone), expected)
  })
})

describe("auditDays", () => {
  it.each(
    [
      { preset: "any", today: "2026-11-26", expected: { from: null, to: null } },
      { preset: "today", today: "2026-11-26", expected: { from: "2026-11-26", to: "2026-11-26" } },
      { preset: "7d", today: "2026-11-26", expected: { from: "2026-11-20", to: "2026-11-26" } },
      { preset: "30d", today: "2026-11-26", expected: { from: "2026-10-28", to: "2026-11-26" } },
      { preset: "7d", today: "2026-03-02", expected: { from: "2026-02-24", to: "2026-03-02" } },
      { preset: "custom", today: "2026-11-26", expected: { from: "2026-01-01", to: null } }
    ] as const
  )("$preset from $today", ({ expected, preset, today }) => {
    assert.deepStrictEqual(auditDays(preset, today, { from: "2026-01-01", to: null }), expected)
  })
})
