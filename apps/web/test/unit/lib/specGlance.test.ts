import { draftSpec } from "@bluechip/domain/policies/Templates"
import { assert, describe, it } from "@effect/vitest"
import { specGlance } from "../../../src/lib/specGlance.ts"
import { nameOf } from "../../fixtures/stockNames.ts"

describe("specGlance", () => {
  it("a balanced Stock picker: its numbers above, then each other rule once, no gas and no venue twice", () => {
    const spec = draftSpec({ template: "stockPicker", preset: "balanced", stocks: ["NVDA", "TSLA"], targets: [] })

    assert.deepStrictEqual(specGlance(spec, nameOf), {
      stocks: ["NVDA", "TSLA"],
      direction: "Buys and sells",
      stats: [
        { label: "A day", value: "$500" },
        { label: "At once", value: "$100" },
        { label: "Trades a day", value: "No limit" }
      ],
      rules: [
        { kind: "can", text: "Trade through Aerodrome" },
        { kind: "never", text: "Never trade more than 1% away from Chainlink's price" },
        { kind: "never", text: "Never lose more than $35 to prices in a week" }
      ]
    })
  })

  it("an agent that only sells: no buys a day", () => {
    const spec = draftSpec({ template: "stopLossGuard", preset: "balanced", stocks: ["NVDA"], targets: [] })

    assert.deepStrictEqual(specGlance(spec, nameOf).stats[0], { label: "A day", value: "No buys" })
  })
})
