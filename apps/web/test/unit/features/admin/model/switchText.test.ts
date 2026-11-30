import { assert, describe, it } from "@effect/vitest"
import { switchScope, typedStocks } from "../../../../../src/features/admin/model/switchText.ts"

describe("switchScope", () => {
  it.each(
    [
      { name: "trading", on: true, stocks: [], expected: null },
      { name: "trading", on: false, stocks: [], expected: "Everything" },
      { name: "trading", on: false, stocks: ["NVDA", "TSLA"], expected: "Only NVDA, TSLA" },
      { name: "assistant", on: false, stocks: [], expected: "Everything" }
    ] as const
  )("$name, on: $on, stocks: $stocks", ({ expected, name, on, stocks }) => {
    assert.strictEqual(switchScope({ name, on, stocks: stocks as never }), expected)
  })
})

describe("typedStocks", () => {
  it.each(
    [
      { typed: "", expected: { _tag: "Stocks", stocks: [] } },
      { typed: "NVDA", expected: { _tag: "Stocks", stocks: ["NVDA"] } },
      { typed: " nvda , tsla,", expected: { _tag: "Stocks", stocks: ["NVDA", "TSLA"] } },
      {
        typed: "NVDA, FOO",
        expected: { _tag: "Problem", problem: "bluechip doesn't trade FOO. Use symbols like NVDA, TSLA." }
      }
    ] as const
  )("“$typed”", ({ expected, typed }) => {
    assert.deepStrictEqual(typedStocks(typed), expected)
  })
})
