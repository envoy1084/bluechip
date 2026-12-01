import { checkSpec } from "@bluechip/domain/policies/Catalog"
import { scopeOf } from "@bluechip/domain/policies/Scope"
import { draftSpec, Preset, TemplateId, templateInfos } from "@bluechip/domain/policies/Templates"
import { assert, describe, it } from "@effect/vitest"

const mix = ["AAPL", "MSFT", "NVDA", "AMZN"] as const
const targets = [...mix, "USDC" as const].map((asset) => ({ asset, weight: 2000 }))

describe("draftSpec", () => {
  it.each(TemplateId.literals.flatMap((template) => Preset.literals.map((preset) => ({ template, preset }))))(
    "$template, $preset: can be locked",
    ({ preset, template }) => {
      const rebalancer = template === "rebalancer"
      const spec = draftSpec({
        template,
        preset,
        stocks: rebalancer ? mix : ["NVDA"],
        targets: rebalancer ? targets : []
      })

      assert.deepStrictEqual(checkSpec(spec), [])
    }
  )

  it("gives a balanced Weekly buyer the proposed weekly loss limit: 1% of a week of $500", () => {
    const spec = draftSpec({ template: "weeklyBuyer", preset: "balanced", stocks: ["NVDA"], targets: [] })

    assert.deepStrictEqual(spec.policies.find((entry) => entry.id === "slippageBudget")?.config, {
      budgetUsdc: 35_000_000n
    })
  })

  it("runs a Stop-loss guard in the traded scope", () => {
    const spec = draftSpec({ template: "stopLossGuard", preset: "balanced", stocks: ["NVDA"], targets: [] })

    assert.strictEqual(scopeOf(spec.policies), "traded")
  })
})

describe("templateInfos", () => {
  it("says each template's venues and scope", () => {
    const infos = templateInfos().map(({ id, scope, venues }) => ({ id, scope, venues }))

    assert.deepStrictEqual(infos, [
      { id: "stockPicker", scope: "portfolio", venues: ["pools", "kyber", "zeroEx"] },
      { id: "weeklyBuyer", scope: "portfolio", venues: ["pools", "kyber", "zeroEx"] },
      { id: "stopLossGuard", scope: "traded", venues: ["pools", "kyber", "zeroEx"] },
      { id: "rebalancer", scope: "portfolio", venues: ["pools", "kyber", "zeroEx"] }
    ])
  })
})
