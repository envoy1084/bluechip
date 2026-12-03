import { Price } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import {
  amountOf,
  amountProblem,
  amountProblemText,
  maxText,
  textInUnit,
  tradeAmountSchema,
  type TradeFunds
} from "../../../src/lib/tradeAmount.ts"

// $150.00 a share; $1,000.00 of cash; 2 shares held.
const price = Price.make(BigInt(15_000_000_000))
const buy: TradeFunds = { side: "buy", cash: BigInt(1_000_000_000), held: BigInt(200_000_000), price }
const sell: TradeFunds = { ...buy, side: "sell" }

describe("amountOf", () => {
  it.each(
    [
      { name: "a buy in dollars", text: "150", unit: "usd", funds: buy, expected: BigInt(150_000_000) },
      { name: "a buy in shares", text: "0.5", unit: "shares", funds: buy, expected: BigInt(75_000_000) },
      { name: "a sale in shares", text: "0.5", unit: "shares", funds: sell, expected: BigInt(50_000_000) },
      { name: "a sale in dollars", text: "75", unit: "usd", funds: sell, expected: BigInt(50_000_000) },
      {
        name: "a sale in dollars leaving a cent at most: every share",
        text: "299.99",
        unit: "usd",
        funds: sell,
        expected: BigInt(200_000_000)
      },
      {
        name: "a sale in dollars leaving two cents: that much",
        text: "299.98",
        unit: "usd",
        funds: sell,
        expected: BigInt(199_986_666)
      },
      { name: "nothing typed", text: "", unit: "usd", funds: buy, expected: null },
      { name: "no price", text: "150", unit: "usd", funds: { ...buy, price: null }, expected: null }
    ] as const
  )("$name", ({ expected, funds, text, unit }) => {
    assert.strictEqual(amountOf(text, unit, funds), expected)
  })
})

describe("amountProblem", () => {
  it.each(
    [
      { name: "a buy within the cash", amount: BigInt(1_000_000_000), funds: buy, expected: null },
      { name: "a buy over the cash", amount: BigInt(1_000_000_001), funds: buy, expected: "overAvailable" },
      { name: "a buy of $1", amount: BigInt(1_000_000), funds: buy, expected: null },
      { name: "a buy under $1", amount: BigInt(999_999), funds: buy, expected: "belowMinimum" },
      { name: "a buy of nothing", amount: BigInt(0), funds: buy, expected: null },
      { name: "a sale of every share", amount: BigInt(200_000_000), funds: sell, expected: null },
      { name: "a sale over the shares", amount: BigInt(200_000_001), funds: sell, expected: "overAvailable" },
      { name: "a tiny sale", amount: BigInt(1), funds: sell, expected: null },
      { name: "no amount", amount: null, funds: buy, expected: null }
    ] as const
  )("$name", ({ amount, expected, funds }) => {
    assert.strictEqual(amountProblem(amount, funds), expected)
  })
})

describe("amountProblemText", () => {
  it.each(
    [
      { name: "a buy over the cash", problem: "overAvailable", side: "buy", expected: "That's more than your cash." },
      {
        name: "a sale over the shares",
        problem: "overAvailable",
        side: "sell",
        expected: "That's more than you have."
      },
      { name: "a buy under $1", problem: "belowMinimum", side: "buy", expected: "The smallest trade is $1." }
    ] as const
  )("$name", ({ expected, problem, side }) => {
    assert.strictEqual(amountProblemText(problem, side), expected)
  })
})

describe("tradeAmountSchema", () => {
  it("passes an amount within the cash", () => {
    assert.deepStrictEqual(tradeAmountSchema("usd", buy)["~standard"].validate("150"), { value: "150" })
  })

  it("says the problem as its message", () => {
    const result = tradeAmountSchema("usd", buy)["~standard"].validate("1000.01")
    assert.deepStrictEqual(
      "issues" in result ? result.issues?.map((issue) => issue.message) : result,
      ["overAvailable"]
    )
  })
})

describe("maxText", () => {
  it.each(
    [
      { name: "a buy in dollars: all the cash", unit: "usd", funds: buy, expected: "1000.00" },
      { name: "a buy in shares: what the cash buys", unit: "shares", funds: buy, expected: "6.66666666" },
      { name: "a sale in shares: every share", unit: "shares", funds: sell, expected: "2" },
      { name: "a sale in dollars: what the shares are worth", unit: "usd", funds: sell, expected: "300.00" },
      { name: "no price", unit: "usd", funds: { ...buy, price: null }, expected: "" }
    ] as const
  )("$name", ({ expected, funds, unit }) => {
    assert.strictEqual(maxText(unit, funds), expected)
  })
})

describe("textInUnit", () => {
  it.each(
    [
      { name: "dollars to shares", text: "75", from: "usd", next: "shares", funds: buy, expected: "0.5" },
      { name: "shares to dollars", text: "0.5", from: "shares", next: "usd", funds: buy, expected: "75.00" },
      {
        name: "a sale's dollars within a cent of everything held: every share",
        text: "299.99",
        from: "usd",
        next: "shares",
        funds: sell,
        expected: "2"
      },
      { name: "nothing typed", text: "", from: "usd", next: "shares", funds: buy, expected: "" },
      { name: "no price", text: "75", from: "usd", next: "shares", funds: { ...buy, price: null }, expected: "75" }
    ] as const
  )("$name", ({ expected, from, funds, next, text }) => {
    assert.strictEqual(textInUnit(text, from, next, funds), expected)
  })
})
