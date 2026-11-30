import { AgentGas } from "@bluechip/domain/agents/Agent"
import { GasSetting } from "@bluechip/domain/gas/GasSetting"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { modeLine, monthLine, paidLine, sponsoredLine } from "../../../../../src/features/agents/model/gasText.ts"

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

describe("monthLine", () => {
  it.each([
    { name: "none paid", sponsoredUsd: 0, usdcUsd: 0, expected: "None yet this month." },
    { name: "all sponsored", sponsoredUsd: 0.42, usdcUsd: 0, expected: "$0.42, all sponsored." },
    { name: "all from your cash", sponsoredUsd: 0, usdcUsd: 1.5, expected: "$1.50, all from your cash." },
    {
      name: "some of each",
      sponsoredUsd: 0.3,
      usdcUsd: 0.12,
      expected: "$0.42: $0.30 sponsored, $0.12 from your cash."
    },
    { name: "under a cent in all", sponsoredUsd: 0.004, usdcUsd: 0, expected: "Under $0.01, all sponsored." },
    {
      name: "a part under a cent",
      sponsoredUsd: 0.5,
      usdcUsd: 0.003,
      expected: "$0.50: $0.50 sponsored, under $0.01 from your cash."
    },
    { name: "exactly a cent", sponsoredUsd: 0.01, usdcUsd: 0, expected: "$0.01, all sponsored." }
  ])("$name", ({ expected, sponsoredUsd, usdcUsd }) => {
    assert.strictEqual(monthLine(new AgentGas({ sponsoredUsd, usdcUsd })), expected)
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
