import { GasSetting } from "@bluechip/domain/gas/GasSetting"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { modeLine, paidLine, sponsoredLine } from "../../../../../src/features/agents/model/gasText.ts"

const setting = new GasSetting({
  mode: "sponsoredFirst",
  modes: ["sponsoredFirst", "usdcOnly"],
  sponsored: { usedUsd: 1.2, limitUsd: 5, resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z") }
})

describe("paidLine", () => {
  it("says what its trades paid", () => {
    assert.strictEqual(paidLine(400_000_000_000_000n), "0.0004 ETH over its trades.")
  })

  it("says less than it can show", () => {
    assert.strictEqual(paidLine(49_999_999_999_999n), "Under 0.0001 ETH over its trades.")
  })

  it("says the least it shows", () => {
    assert.strictEqual(paidLine(50_000_000_000_000n), "0.0001 ETH over its trades.")
  })

  it("says it paid none", () => {
    assert.strictEqual(paidLine(0n), "None paid yet.")
  })
})

describe("sponsoredLine", () => {
  it("says this month's used and when it resets", () => {
    assert.strictEqual(sponsoredLine(setting, "UTC"), "$1.20 of $5.00, resets Tue 1 Dec.")
  })
})

describe("modeLine", () => {
  it("says who pays", () => {
    assert.strictEqual(modeLine(setting), "Sponsored, then your cash")
  })
})
