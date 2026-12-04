import { assert, describe, it } from "@effect/vitest"
import { emptyFeedbackText } from "../../../../../src/features/admin/model/feedbackText.ts"

describe("emptyFeedbackText", () => {
  it.each([
    { name: "no filters", status: "all" as const, source: "all" as const, expected: "No feedback yet" },
    { name: "a status", status: "new" as const, source: "all" as const, expected: "No new feedback" },
    {
      name: "a source",
      status: "all" as const,
      source: "assistant" as const,
      expected: "No feedback from the assistant"
    },
    { name: "both", status: "resolved" as const, source: "user" as const, expected: "No resolved feedback from users" }
  ])("$name", ({ expected, source, status }) => {
    assert.strictEqual(emptyFeedbackText(status, source).title, expected)
  })
})
