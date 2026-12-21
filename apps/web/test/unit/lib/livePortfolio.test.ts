import { MarketPrice } from "@bluechip/domain/market/Market"
import { Bps, Price, Shares, Usdc } from "@bluechip/domain/market/Units"
import { Holding, Portfolio } from "@bluechip/domain/portfolio/Portfolio"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { revalue } from "../../../src/lib/livePortfolio.ts"

// One share of Nvidia valued by the server at $110 on Friday afternoon, Thursday closing at $100: +$10 today.
const friday = new MarketPrice({
  symbol: "NVDA",
  price: Price.make(11_000_000_000n),
  tradedAt: DateTime.makeUnsafe("2026-12-18T20:00:00Z"),
  previousClose: Price.make(10_000_000_000n)
})
const portfolio = new Portfolio({
  cash: Usdc.make(0n),
  invested: Usdc.make(110_000_000n),
  value: Usdc.make(110_000_000n),
  holdings: [
    new Holding({
      symbol: "NVDA",
      shares: Shares.make(100_000_000n),
      price: friday,
      value: Usdc.make(110_000_000n),
      weightBps: Bps.make(10_000),
      change24h: Bps.make(1_000),
      dayChange: 10_000_000n
    })
  ],
  change24h: 10_000_000n,
  asOf: DateTime.makeUnsafe("2026-12-18T20:00:00Z")
})

describe("revalue", () => {
  it.each(
    [
      {
        name: "a later trade the same day: what it did added to the server's change",
        price: { price: 11_200_000_000n, tradedAt: "2026-12-18T20:30:00Z", previousClose: 10_000_000_000n },
        expected: { value: 112_000_000n, dayChange: 12_000_000n, change24h: 12_000_000n }
      },
      {
        name: "Monday's first trade, Friday closing at $110: Monday's own change, not Friday's with it",
        price: { price: 11_100_000_000n, tradedAt: "2026-12-21T14:31:00Z", previousClose: 11_000_000_000n },
        expected: { value: 111_000_000n, dayChange: 1_000_000n, change24h: 1_000_000n }
      },
      {
        name: "a tick older than the server's price: the server's valuation kept",
        price: { price: 10_500_000_000n, tradedAt: "2026-12-18T19:00:00Z", previousClose: 10_000_000_000n },
        expected: { value: 110_000_000n, dayChange: 10_000_000n, change24h: 10_000_000n }
      }
    ] as const
  )("$name", ({ expected, price }) => {
    const live = new MarketPrice({
      symbol: "NVDA",
      price: Price.make(price.price),
      tradedAt: DateTime.makeUnsafe(price.tradedAt),
      previousClose: Price.make(price.previousClose)
    })

    const revalued = revalue(portfolio, new Map([["NVDA", live]]))

    assert.deepStrictEqual<unknown>(
      { value: revalued.value, dayChange: revalued.holdings[0]!.dayChange, change24h: revalued.change24h },
      expected
    )
  })
})
