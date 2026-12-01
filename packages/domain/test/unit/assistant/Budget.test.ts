import { costMicros } from "@bluechip/domain/assistant/Budget"
import { assert, describe, it } from "@effect/vitest"

describe("costMicros", () => {
  it.each([
    {
      name: "Sonnet 5.5, a million of each kind",
      model: "claude-sonnet-5-5",
      expected: 2_000_000 + 10_000_000 + 100_000 + 2_500_000
    },
    {
      name: "Haiku 5.5, a million of each kind",
      model: "claude-haiku-5-5",
      expected: 100_000 + 500_000 + 10_000 + 125_000
    },
    {
      name: "a model it doesn't know, charged as Sonnet 5.5",
      model: "claude-unknown",
      expected: 2_000_000 + 10_000_000 + 100_000 + 2_500_000
    }
  ])("$name", ({ expected, model }) => {
    const usage = {
      inputTokens: 1_000_000,
      outputTokens: 1_000_000,
      cacheReadTokens: 1_000_000,
      cacheWriteTokens: 1_000_000
    }

    assert.strictEqual(costMicros(model, usage), expected)
  })

  it("a part of a micro-dollar rounds up", () => {
    const usage = { inputTokens: 1, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }

    assert.strictEqual(costMicros("claude-haiku-5-5", usage), 1)
  })
})
