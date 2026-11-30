import { Usdc } from "@bluechip/domain/market/Units"
import { configOf } from "@bluechip/domain/policies/Policy"
import { slippageBudget } from "@bluechip/domain/policies/SlippageBudget"
import { addPolicy, removePolicy, scratchSpec, withConfig } from "@bluechip/domain/policies/SpecEdits"
import { assert, describe, it } from "@effect/vitest"
import {
  budgetDollars,
  budgetSetByHand,
  proposalLine,
  withProposedBudget
} from "../../../../../src/features/agents/model/slippageText.ts"

const slippage = { proposed: Usdc.make(17_500_000n), most: Usdc.make(1_750_000_000n) }
const spec = withConfig(addPolicy(scratchSpec(), "slippageBudget"), "slippageBudget", {
  budgetUsdc: Usdc.make(15_000_000n)
})

describe("budgetDollars", () => {
  it.each(
    [
      { name: "cents", units: 17_500_000n, expected: "$17.50" },
      { name: "whole dollars", units: 15_000_000n, expected: "$15" },
      { name: "thousands", units: 1_250_000_000n, expected: "$1,250" }
    ] as const
  )("$name", ({ expected, units }) => {
    assert.strictEqual(budgetDollars(units), expected)
  })
})

describe("proposalLine", () => {
  it("says the proposal when the budget differs", () => {
    assert.strictEqual(proposalLine(15_000_000n, slippage), "bluechip proposes $17.50, 1% of a week of its trading.")
  })

  it("says the budget is the proposal", () => {
    assert.strictEqual(proposalLine(17_500_000n, slippage), "What bluechip proposes: 1% of a week of its trading.")
  })
})

describe("withProposedBudget", () => {
  it("sets the budget to the proposal", () => {
    assert.deepStrictEqual(configOf(withProposedBudget(spec, slippage)?.policies ?? [], slippageBudget), {
      budgetUsdc: 17_500_000n
    })
  })

  it("is null when it already holds it", () => {
    assert.isNull(withProposedBudget(withConfig(spec, "slippageBudget", { budgetUsdc: slippage.proposed }), slippage))
  })

  it("is null without a budget", () => {
    assert.isNull(withProposedBudget(removePolicy(spec, "slippageBudget"), slippage))
  })
})

describe("budgetSetByHand", () => {
  it("is true for a new amount", () => {
    assert.isTrue(budgetSetByHand(spec, withConfig(spec, "slippageBudget", { budgetUsdc: Usdc.make(20_000_000n) })))
  })

  it("is false for a budget switched off", () => {
    assert.isFalse(budgetSetByHand(spec, removePolicy(spec, "slippageBudget")))
  })

  it("is false for a budget switched on", () => {
    assert.isFalse(budgetSetByHand(removePolicy(spec, "slippageBudget"), spec))
  })

  it("is false when another rule changes", () => {
    assert.isFalse(budgetSetByHand(spec, removePolicy(spec, "tradesPerDay")))
  })
})
