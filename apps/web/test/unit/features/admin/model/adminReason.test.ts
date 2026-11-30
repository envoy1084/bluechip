import { assert, describe, it } from "@effect/vitest"
import { reasonProblem } from "../../../../../src/features/admin/model/adminReason.ts"

describe("reasonProblem", () => {
  it.each(
    [
      { reason: "", what: "change", expected: "Say why you're making this change." },
      { reason: "   ", what: "change", expected: "Say why you're making this change." },
      { reason: "", what: "look", expected: "Say why you're looking." },
      { reason: " ab ", what: "change", expected: "Say a little more: at least 3 characters." },
      { reason: "abc", what: "change", expected: null },
      { reason: "a".repeat(500), what: "change", expected: null },
      { reason: "a".repeat(501), what: "change", expected: "Keep it under 500 characters." }
    ] as const
  )("“$reason” for a $what", ({ expected, reason, what }) => {
    assert.strictEqual(reasonProblem(reason, what), expected)
  })
})
