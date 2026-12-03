import { FREE_PLAN } from "@bluechip/domain/plans/Plan"
import { PlanUsage } from "@bluechip/domain/plans/Usage"
import { assert, describe, it } from "@effect/vitest"
import { planIncludes } from "../../../../../src/features/admin/model/usageText.ts"

describe("planIncludes", () => {
  it("the free plan with an override: everything not counted by a meter, as resolved", () => {
    assert.deepStrictEqual(
      planIncludes(
        new PlanUsage({
          plan: "free",
          version: 1,
          entitlements: { ...FREE_PLAN.entitlements, "agents.max": 10 },
          overrides: [],
          meters: []
        })
      ),
      [
        "bluechip fee: 0.30%",
        "Agents: 10",
        "Active automations: 5",
        "Time between runs: 60 minutes",
        "Gas settings: sponsored, your cash",
        "Assistant model: small",
        "Memories: 100",
        "Telegram: On",
        "Chat history: 90 days",
        "Request rate: standard"
      ]
    )
  })
})
