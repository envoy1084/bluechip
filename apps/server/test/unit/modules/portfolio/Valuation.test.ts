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

describe("valueHoldings: the day's change", () => {
  // Apple at $325.00 on Thursday morning, down from Wednesday's $350.00 close (21:00 UTC).
  const fallen = new Map([[
    "AAPL" as const,
    new MarketPrice({
      symbol: "AAPL",
      price: Price.make(BigInt(32_500_000_000)),
      tradedAt: asOf,
      previousClose: Price.make(BigInt(35_000_000_000))
    })
  ]])
  const today = DateTime.makeUnsafe("2026-12-03T14:45:00Z")
  const yesterday = DateTime.makeUnsafe("2026-12-02T20:00:00Z")

  it.each(
    [
      { name: "a share held since the close: the whole fall", shares: 1, fills: [], expected: -25_000_000 },
      {
        name: "a share bought today for $325.03, fee included: only what it lost since",
        shares: 1,
        fills: [{ symbol: "AAPL", side: "buy", shares: 100_000_000, cash: 325_030_000, at: today }],
        expected: -30_000
      },
      {
        name: "a share bought before the close: held at the close",
        shares: 1,
        fills: [{ symbol: "AAPL", side: "buy", shares: 100_000_000, cash: 340_000_000, at: yesterday }],
        expected: -25_000_000
      },
      {
        name: "two held, one sold today for $330: the sale's fall and the share left's",
        shares: 1,
        fills: [{ symbol: "AAPL", side: "sell", shares: 100_000_000, cash: 330_000_000, at: today }],
        expected: -45_000_000
      },
      {
        name: "sold out today for $330: the sale still counts",
        shares: 0,
        fills: [{ symbol: "AAPL", side: "sell", shares: 100_000_000, cash: 330_000_000, at: today }],
        expected: -20_000_000
      }
    ] as const
  )("$name", ({ expected, fills, shares }) => {
    const portfolio = valueHoldings(
      new Map([["AAPL", BigInt(shares) * BigInt(100_000_000)]]),
      fallen,
      asOf,
      fills.map((fill) => ({ ...fill, shares: BigInt(fill.shares), cash: BigInt(fill.cash) }))
    )

    assert.strictEqual(portfolio.change24h, BigInt(expected))
  })
})
