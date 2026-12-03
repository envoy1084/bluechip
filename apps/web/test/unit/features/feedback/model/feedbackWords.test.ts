import { assert, describe, it } from "@effect/vitest"
import { askFor } from "../../../../../src/features/feedback/model/feedbackWords.ts"

describe("askFor", () => {
  it.each(
    [
      { name: "something broke", kind: "broken", rating: null, expected: "What were you doing, and what happened?" },
      { name: "an idea", kind: "idea", rating: null, expected: "What's your idea?" },
      {
        name: "a thumb down on an answer",
        kind: "wrong",
        rating: "down",
        expected: "What was wrong with this answer?"
      },
      {
        name: "praise, not offered as a choice",
        kind: "praise",
        rating: null,
        expected: "What would you like to tell us?"
      }
    ] as const
  )("$name", ({ expected, kind, rating }) => {
    assert.strictEqual(askFor(kind, rating), expected)
  })
})
