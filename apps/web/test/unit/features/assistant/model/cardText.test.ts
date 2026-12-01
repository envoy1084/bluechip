import { Shares, Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import { planTitle } from "../../../../../src/features/assistant/model/cardText.ts"

const NAMES: Readonly<Record<string, string>> = { MSTR: "Strategy", INTC: "Intel", NVDA: "Nvidia", AAPL: "Apple" }
const buy = (symbol: "MSTR" | "INTC" | "NVDA" | "AAPL") =>
  ({ symbol, side: "buy", amount: { usdc: Usdc.make(125_000_000n) } }) as const
const sell = (symbol: "MSTR" | "INTC" | "NVDA" | "AAPL") =>
  ({ symbol, side: "sell", amount: { shares: Shares.make(147_040_000n) } }) as const

describe("planTitle", () => {
  it.each(
    [
      {
        name: "several buys",
        legs: [buy("MSTR"), buy("INTC"), buy("NVDA")],
        expected: "Buy Strategy, Intel and Nvidia"
      },
      { name: "a sale then a buy", legs: [sell("MSTR"), buy("AAPL")], expected: "Sell Strategy, then buy Apple" },
      {
        name: "a buy listed before the sale",
        legs: [buy("AAPL"), sell("MSTR")],
        expected: "Sell Strategy, then buy Apple"
      },
      { name: "two sales", legs: [sell("MSTR"), sell("NVDA")], expected: "Sell Strategy and Nvidia" }
    ] as const
  )("$name", ({ expected, legs }) => {
    assert.strictEqual(planTitle(legs, (symbol) => NAMES[symbol] ?? symbol), expected)
  })
})
