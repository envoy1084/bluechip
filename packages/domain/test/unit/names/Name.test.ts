import { nextChangeAt } from "@bluechip/domain/names/Name"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"

describe("nextChangeAt", () => {
  const claimed = DateTime.makeUnsafe("2026-12-01T00:00:00Z")

  it.each(
    [
      { name: "the day after: in 29 days", now: "2026-12-02T00:00:00Z", expected: "2026-12-31T00:00:00.000Z" },
      { name: "a second before 30 days", now: "2026-12-30T23:59:59Z", expected: "2026-12-31T00:00:00.000Z" },
      { name: "30 days on: now", now: "2026-12-31T00:00:00Z", expected: null },
      { name: "long after: now", now: "2027-06-01T00:00:00Z", expected: null }
    ] as const
  )("$name", ({ expected, now }) => {
    const next = nextChangeAt(claimed, DateTime.makeUnsafe(now))
    assert.strictEqual(next === null ? null : DateTime.formatIso(next), expected)
  })
})
