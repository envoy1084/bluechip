import { waves } from "@bluechip/domain/intents/Batch"
import type { Leg } from "@bluechip/domain/intents/Intent"
import { Shares, Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"

const buy = (symbol: Leg["symbol"], usdc: bigint): Leg => ({ symbol, side: "buy", amount: { usdc: Usdc.make(usdc) } })
const sell = (symbol: Leg["symbol"]): Leg => ({ symbol, side: "sell", amount: { shares: Shares.make(1n) } })
const sizes = (grouped: ReadonlyArray<ReadonlyArray<Leg>>) => grouped.map((wave) => wave.map((leg) => leg.symbol))

describe("waves", () => {
  it("puts one leg per stock in a wave", () => {
    assert.deepStrictEqual(sizes(waves([buy("NVDA", 1n), buy("NVDA", 1n)])), [["NVDA"], ["NVDA"]])
  })

  it("puts eight trades in one wave", () => {
    const legs = (["AAPL", "AMZN", "META", "MSFT", "NVDA", "GOOGL", "TSLA", "INTC"] as const).map((symbol) =>
      sell(symbol)
    )

    assert.deepStrictEqual(sizes(waves(legs)), [["AAPL", "AMZN", "META", "MSFT", "NVDA", "GOOGL", "TSLA", "INTC"]])
  })

  it("puts a ninth trade in a wave of its own", () => {
    const legs = (["AAPL", "AMZN", "META", "MSFT", "NVDA", "GOOGL", "TSLA", "INTC", "CRCL"] as const).map((symbol) =>
      sell(symbol)
    )

    assert.deepStrictEqual(sizes(waves(legs)), [
      ["AAPL", "AMZN", "META", "MSFT", "NVDA", "GOOGL", "TSLA", "INTC"],
      ["CRCL"]
    ])
  })

  it("keeps a wave's buys within the cash one operation may spend", () => {
    const grouped = waves([buy("AAPL", 60n), buy("NVDA", 50n), buy("META", 40n)], { maxBuyCash: 100n })

    assert.deepStrictEqual(sizes(grouped), [["AAPL", "META"], ["NVDA"]])
  })

  it("lists a wave's sells, then its switches, then its buys", () => {
    const legs: ReadonlyArray<Leg> = [
      buy("AAPL", 1n),
      { symbol: "MSFT", side: "switch", to: "META", amount: { shares: Shares.make(1n) } },
      sell("NVDA")
    ]

    assert.deepStrictEqual(sizes(waves(legs)), [["NVDA", "MSFT", "AAPL"]])
  })
})
