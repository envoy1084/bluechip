import { triggerSymbols } from "@bluechip/domain/automations/Automation"
import { assert, describe, it } from "@effect/vitest"

describe("triggerSymbols", () => {
  it.each([
    {
      name: "a price move: its stock",
      trigger: {
        type: "priceMove",
        config: { symbol: "AAPL", reference: "previousClose", bps: 300, direction: "down" }
      },
      expected: ["AAPL"]
    },
    {
      name: "a price cross: its stock",
      trigger: { type: "priceCross", config: { symbol: "NVDA", level: 15_000_000_000n, direction: "above" } },
      expected: ["NVDA"]
    },
    {
      name: "news on two stocks: both",
      trigger: { type: "news", config: { symbols: ["NVDA", "TSLA"], topics: [] } },
      expected: ["NVDA", "TSLA"]
    },
    {
      name: "news on topics only: none",
      trigger: { type: "news", config: { symbols: [], topics: ["earnings"] } },
      expected: []
    },
    { name: "a schedule: none", trigger: { type: "schedule", config: { every: "day" } }, expected: [] }
  ])("$name", ({ expected, trigger }) => {
    assert.deepStrictEqual(triggerSymbols(trigger as never), expected)
  })
})
