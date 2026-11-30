import { Field } from "@bluechip/domain/policies/Policy"
import { assert, describe, it } from "@effect/vitest"
import { fieldValueText } from "../../../src/lib/ruleChanges.ts"
import { nameOf } from "../../fixtures/stockNames.ts"

describe("fieldValueText", () => {
  it.each(
    [
      { unit: "usd", value: BigInt(250_000_000), expected: "$250" },
      { unit: "bps", value: 250, expected: "2.5%" },
      { unit: "count", value: 5, expected: "5" },
      { unit: "toggle", value: true, expected: "On" },
      { unit: "toggle", value: false, expected: "Off" },
      { unit: "stocks", value: ["NVDA", "AAPL"], expected: "Nvidia and Apple" },
      { unit: "direction", value: "sell", expected: "Sell only" },
      {
        unit: "mix",
        value: [{ asset: "NVDA", weight: 6000 }, { asset: "USDC", weight: 4000 }],
        expected: "Nvidia 60% and cash 40%"
      },
      { unit: "floors", value: [{ symbol: "NVDA", price: BigInt(15_000_000_000) }], expected: "Nvidia at $150" },
      { unit: "wei", value: BigInt(37_500_000_000_000_000), expected: "0.0375 ETH" },
      { unit: "venues", value: ["single", "kyber"], expected: "Aerodrome pool and KyberSwap" }
    ] as const
  )("$unit: $expected", ({ expected, unit, value }) => {
    assert.strictEqual(fieldValueText(new Field({ label: "Value", unit }), value, nameOf), expected)
  })
})
