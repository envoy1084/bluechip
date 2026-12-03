import { costMicros, estimatedUsage, spentFor } from "@bluechip/domain/assistant/Budget"
import { assert, describe, it } from "@effect/vitest"

describe("estimatedUsage", () => {
  it.each([
    {
      name: "nothing sent or received",
      call: { sentCharacters: 0, receivedCharacters: 0 },
      expected: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
    },
    {
      name: "whole tokens each way",
      call: { sentCharacters: 4000, receivedCharacters: 400 },
      expected: { inputTokens: 1000, outputTokens: 100, cacheReadTokens: 0, cacheWriteTokens: 0 }
    },
    {
      name: "a part of a token rounds up",
      call: { sentCharacters: 1, receivedCharacters: 5 },
      expected: { inputTokens: 1, outputTokens: 2, cacheReadTokens: 0, cacheWriteTokens: 0 }
    }
  ])("$name", ({ call, expected }) => {
    assert.deepStrictEqual(estimatedUsage(call), expected)
  })
})

describe("costMicros", () => {
  it.each([
    {
      name: "Opus 5.5, a million of each kind",
      model: "claude-opus-5-5",
      expected: 4_000_000 + 20_000_000 + 200_000 + 8_000_000
    },
    {
      name: "Sonnet 5.5, a million of each kind",
      model: "claude-sonnet-5-5",
      expected: 2_000_000 + 10_000_000 + 100_000 + 4_000_000
    },
    {
      name: "Haiku 5.5, a million of each kind",
      model: "claude-haiku-5-5",
      expected: 100_000 + 500_000 + 10_000 + 200_000
    },
    {
      name: "a model it doesn't know, charged as Opus 5.5",
      model: "claude-unknown",
      expected: 4_000_000 + 20_000_000 + 200_000 + 8_000_000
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

describe("spentFor", () => {
  it.each(
    [
      { name: "neither spent", day: 400_000, month: 4_000_000, monthLimit: 10_000_000, expected: null },
      { name: "the day spent", day: 1_000_000, month: 4_000_000, monthLimit: 10_000_000, expected: "day" },
      {
        name: "the month spent, the day too",
        day: 1_000_000,
        month: 10_000_000,
        monthLimit: 10_000_000,
        expected: "month"
      },
      { name: "no month (Free): only the day", day: 1_000_000, month: 99_000_000, monthLimit: null, expected: "day" },
      { name: "no month, the day not spent", day: 400_000, month: 99_000_000, monthLimit: null, expected: null }
    ] as const
  )("$name", ({ day, expected, month, monthLimit }) => {
    assert.strictEqual(
      spentFor({ costMicros: day, limitMicros: 1_000_000, monthCostMicros: month, monthLimitMicros: monthLimit }),
      expected
    )
  })
})
