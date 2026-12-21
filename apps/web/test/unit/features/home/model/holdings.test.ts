import { Bps, Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import { movers } from "../../../../../src/features/home/model/holdings.ts"

describe("movers", () => {
  it("Anthropic down 7.15% today, bought after the fall for $10: your cent, a tenth of a percent", () => {
    const holdings = [{
      symbol: "ANT" as const,
      value: Usdc.make(9_990_000n),
      change24h: Bps.make(-715),
      dayChange: -10_000n
    }]

    assert.deepStrictEqual(movers(holdings), [{ symbol: "ANT", value: 9.99, percent: -0.1, dollars: -0.01 }])
  })
})
