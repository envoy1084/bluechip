import { MarketPrice } from "@bluechip/domain/market/Market"
import { Price } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { valueHoldings } from "../../../../src/modules/portfolio/Valuation.ts"

const asOf = DateTime.makeUnsafe("2026-12-03T15:00:00Z")
// Apple at $350.00, unchanged since the close.
const prices = new Map([[
  "AAPL" as const,
  new MarketPrice({
    symbol: "AAPL",
    price: Price.make(BigInt(35_000_000_000)),
    tradedAt: asOf,
    previousClose: Price.make(BigInt(35_000_000_000))
  })
]])

describe("valueHoldings", () => {
  it.each([
    { name: "what a sale left behind ($0.0032): not held", shares: BigInt(914), expected: [] },
    { name: "half a cent's worth: held", shares: BigInt(1_429), expected: [{ symbol: "AAPL", value: BigInt(5_001) }] },
    { name: "a share: held", shares: BigInt(100_000_000), expected: [{ symbol: "AAPL", value: BigInt(350_000_000) }] }
  ])("$name", ({ expected, shares }) => {
    const portfolio = valueHoldings(new Map([["USDC", BigInt(1_000_000)], ["AAPL", shares]]), prices, asOf)

    assert.deepStrictEqual(
      portfolio.holdings.map((holding) => ({ symbol: holding.symbol, value: holding.value })),
      expected
    )
  })

  it("a stock without a price stays held, at nothing", () => {
    const portfolio = valueHoldings(new Map([["NVDA", BigInt(914)]]), prices, asOf)

    assert.deepStrictEqual(
      portfolio.holdings.map((holding) => ({ symbol: holding.symbol, value: holding.value })),
      [{ symbol: "NVDA", value: BigInt(0) }]
    )
  })
})
