import { isExpired } from "@bluechip/domain/recovery/Recovery"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"

describe("isExpired", () => {
  const due = DateTime.makeUnsafe("2026-11-01T10:00:00Z")

  it.each(
    [
      { name: "a second short of 14 days after it was due", now: "2026-11-15T09:59:59Z", expected: false },
      { name: "exactly 14 days after it was due", now: "2026-11-15T10:00:00Z", expected: false },
      { name: "a second past 14 days after it was due", now: "2026-11-15T10:00:01Z", expected: true }
    ] as const
  )("$name", ({ expected, now }) => {
    assert.strictEqual(isExpired({ status: "waiting", executableAt: due }, DateTime.makeUnsafe(now)), expected)
  })

  it("a recovery not yet onchain has no due time", () => {
    assert.isFalse(isExpired({ status: "waiting", executableAt: null }, DateTime.makeUnsafe("2027-01-01T00:00:00Z")))
  })

  it("a cancelled recovery", () => {
    assert.isFalse(isExpired({ status: "cancelled", executableAt: due }, DateTime.makeUnsafe("2027-01-01T00:00:00Z")))
  })
})
