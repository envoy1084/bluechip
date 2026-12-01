import { refusalKind } from "@bluechip/domain/intents/RefusalKind"
import { assert, describe, it } from "@effect/vitest"

describe("refusalKind", () => {
  it.each(
    [
      { name: "over its most at once", policy: "tradeSize", error: "OverMaxCash", expected: "limits" },
      { name: "over its most a day", policy: "trade", error: "OverDailyCash", expected: "limits" },
      { name: "over its share limit", policy: "unitLimits", error: "OverDailyUnits", expected: "limits" },
      { name: "its trades a day, refused in validation", policy: "tradesPerDay", error: null, expected: "limits" },
      { name: "too far from Chainlink", policy: "fairPrice", error: "UnfairPrice", expected: "price" },
      { name: "over the weekly loss limit", policy: "slippageBudget", error: "OverSlippageBudget", expected: "price" },
      { name: "a price too old", policy: "trade", error: "PricesStale", expected: "markets" },
      { name: "markets closed", policy: "trade", error: "PausedTradingOff", expected: "markets" },
      { name: "a stock it may not trade", policy: "trade", error: "NotTradable", expected: "not_allowed" },
      { name: "the guard in validation, no error", policy: "trade", error: null, expected: "not_allowed" },
      { name: "a rebalance the wrong way", policy: "rebalance", error: "WrongWay", expected: "not_allowed" },
      { name: "an allowance left over", policy: "trade", error: "AllowanceLeft", expected: "route" },
      { name: "a leg it couldn't read", policy: "trade", error: "UnreadableLeg", expected: "route" }
    ] as const
  )("$name", ({ error, expected, policy }) => {
    assert.strictEqual(refusalKind(policy, error), expected)
  })
})
