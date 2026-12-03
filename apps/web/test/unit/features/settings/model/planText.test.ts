import { AdminId, OverrideId, UserId } from "@bluechip/domain/Ids"
import { FREE_PLAN, Override } from "@bluechip/domain/plans/Plan"
import { PlanUsage } from "@bluechip/domain/plans/Usage"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { overridesNote, planIncludes } from "../../../../../src/features/settings/model/planText.ts"

describe("planIncludes", () => {
  it("the free plan: everything it doesn't count, as people say it", () => {
    assert.deepStrictEqual(
      planIncludes(
        new PlanUsage({ plan: "free", version: 1, entitlements: FREE_PLAN.entitlements, overrides: [], meters: [] })
      ),
      [
        "A 0.30% bluechip fee on each trade",
        "2 agents",
        "5 active automations",
        "Automations as often as every hour",
        "Sponsored gas, or gas from your cash",
        "100 memories",
        "Telegram",
        "Chats kept for 90 days",
        "The assistant's quick model"
      ]
    )
  })

  it("one of each, every minute, cash only and no Telegram", () => {
    assert.deepStrictEqual(
      planIncludes(
        new PlanUsage({
          plan: "free",
          version: 1,
          entitlements: {
            ...FREE_PLAN.entitlements,
            "agents.max": 1,
            "automations.maxActive": 1,
            "automations.minInterval": 60,
            "gas.modes": ["usdc"],
            "memory.maxItems": 1,
            "channels.telegram": false
          },
          overrides: [],
          meters: []
        })
      ),
      [
        "A 0.30% bluechip fee on each trade",
        "1 agent",
        "1 active automation",
        "Automations as often as every minute",
        "Gas from your cash",
        "1 memory",
        "Chats kept for 90 days",
        "The assistant's quick model"
      ]
    )
  })
})

describe("overridesNote", () => {
  it("none", () => {
    assert.strictEqual(
      overridesNote(
        new PlanUsage({ plan: "free", version: 1, entitlements: FREE_PLAN.entitlements, overrides: [], meters: [] }),
        "UTC"
      ),
      undefined
    )
  })

  it("a count until a day, a monthly meter for good, and a flag turned off", () => {
    assert.strictEqual(
      overridesNote(
        new PlanUsage({
          plan: "free",
          version: 1,
          entitlements: FREE_PLAN.entitlements,
          overrides: ([
            { key: "agents.max", value: 5, until: DateTime.makeUnsafe("2027-03-02T00:00:00Z") },
            { key: "gas.sponsoredUsdPerMonth", value: 5, until: null },
            { key: "channels.telegram", value: false, until: null }
          ] as const).map((override) =>
            new Override({
              ...override,
              id: OverrideId.make("override_01kbz7m3qa7x48m2q5r9t1v3wz"),
              userId: UserId.make("user_01kbz7m3qa7x48m2q5r9t1v3wz"),
              reason: "Beta",
              setBy: AdminId.make("admin_01kbz7m3qa7x48m2q5r9t1v3wz"),
              createdAt: DateTime.makeUnsafe("2026-11-01T00:00:00Z")
            })
          ),
          meters: []
        }),
        "UTC"
      ),
      "bluechip set your agents to 5 until Tue 2 Mar. bluechip set your sponsored gas to $5.00 a month. " +
        "bluechip turned Telegram off for you."
    )
  })
})
