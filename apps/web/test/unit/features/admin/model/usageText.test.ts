import { MeterUsage } from "@bluechip/domain/plans/Meters"
import { FREE_PLAN } from "@bluechip/domain/plans/Plan"
import { PlanUsage } from "@bluechip/domain/plans/Usage"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { planIncludes, planLabel, usageItems } from "../../../../../src/features/admin/model/usageText.ts"

const resetsAt = DateTime.makeUnsafe("2026-12-01T00:00:00Z")

describe("planLabel", () => {
  it("free", () => {
    assert.strictEqual(planLabel("free"), "Free")
  })
})

describe("usageItems", () => {
  it("a counted meter, a dollar meter and one with no limit, reset in the viewer's zone", () => {
    const items = usageItems(
      new PlanUsage({
        plan: "free",
        version: 1,
        entitlements: FREE_PLAN.entitlements,
        overrides: [],
        meters: [
          new MeterUsage({ meter: "automations.runs", used: 12, limit: 50, resetsAt }),
          new MeterUsage({ meter: "gas.sponsoredUsd", used: 0.5, limit: 2, resetsAt }),
          new MeterUsage({ meter: "gas.usdcUsd", used: 1.25, limit: null, resetsAt })
        ]
      }),
      "Asia/Kolkata"
    )

    assert.deepStrictEqual(
      items.map(({ format, ...item }) => ({ ...item, formatted: format?.(item.used) ?? null })),
      [
        {
          id: "automations.runs",
          label: "Automation runs",
          used: 12,
          limit: 50,
          period: "day",
          resetsAt: "Tue 1 Dec, 05:30",
          formatted: null
        },
        {
          id: "gas.sponsoredUsd",
          label: "Sponsored gas",
          used: 0.5,
          limit: 2,
          period: "month",
          resetsAt: "Tue 1 Dec, 05:30",
          formatted: "$0.50"
        },
        {
          id: "gas.usdcUsd",
          label: "Gas paid in USDC",
          used: 1.25,
          limit: null,
          period: "month",
          resetsAt: "Tue 1 Dec, 05:30",
          formatted: "$1.25"
        }
      ]
    )
  })
})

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
        "Agents: 10",
        "Active automations: 10",
        "Time between runs: 15 minutes",
        "Gas settings: sponsored, usdc",
        "Memories: 500",
        "Telegram: On",
        "Chat history: 90 days",
        "Request rate: standard"
      ]
    )
  })
})
