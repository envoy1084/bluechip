import { MeterUsage } from "@bluechip/domain/plans/Meters"
import { FREE_PLAN } from "@bluechip/domain/plans/Plan"
import { PlanUsage } from "@bluechip/domain/plans/Usage"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { planLabel, usageItems } from "../../../src/lib/usageWords.ts"

describe("planLabel", () => {
  it("free", () => {
    assert.strictEqual(planLabel("free"), "Free")
  })
})

describe("usageItems", () => {
  it.each(
    [
      {
        name: "a daily meter resets at a time in the viewer's zone",
        meter: new MeterUsage({
          meter: "automations.runs",
          used: 12,
          limit: 50,
          resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
        }),
        expected: {
          id: "automations.runs",
          label: "Automation runs",
          used: 12,
          limit: 50,
          period: "day",
          resetsAt: "05:30 your time",
          formatted: null
        }
      },
      {
        name: "a monthly dollar meter resets on a day, in dollars",
        meter: new MeterUsage({
          meter: "gas.sponsoredUsd",
          used: 0.5,
          limit: 2,
          resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
        }),
        expected: {
          id: "gas.sponsoredUsd",
          label: "Sponsored gas",
          used: 0.5,
          limit: 2,
          period: "month",
          resetsAt: "Tue 1 Dec, 05:30 your time",
          formatted: "$0.50"
        }
      },
      {
        name: "a meter with no limit counts by the month",
        meter: new MeterUsage({
          meter: "gas.usdcUsd",
          used: 1.25,
          limit: null,
          resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
        }),
        expected: {
          id: "gas.usdcUsd",
          label: "Gas paid from your cash",
          used: 1.25,
          limit: null,
          period: "month",
          resetsAt: "Tue 1 Dec, 05:30 your time",
          formatted: "$1.25"
        }
      }
    ]
  )("$name", ({ expected, meter }) => {
    const [item] = usageItems(
      new PlanUsage({ plan: "free", version: 1, entitlements: FREE_PLAN.entitlements, overrides: [], meters: [meter] }),
      "Asia/Kolkata"
    )
    const { format, ...shown } = item!

    assert.deepStrictEqual<unknown>({ ...shown, formatted: format?.(shown.used) ?? null }, expected)
  })

  it("no meters", () => {
    assert.deepStrictEqual(
      usageItems(
        new PlanUsage({ plan: "free", version: 1, entitlements: FREE_PLAN.entitlements, overrides: [], meters: [] }),
        "UTC"
      ),
      []
    )
  })

  it("your own page: a guard's meter left out", () => {
    const meters = [
      new MeterUsage({
        meter: "intents.agent",
        used: 3,
        limit: 500,
        resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
      }),
      new MeterUsage({ meter: "exports", used: 1, limit: 2, resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z") })
    ]

    const items = usageItems(
      new PlanUsage({ plan: "free", version: 1, entitlements: FREE_PLAN.entitlements, overrides: [], meters }),
      "UTC",
      { guards: false }
    )

    assert.deepStrictEqual(items.map((item) => item.id), ["exports"])
  })

  it("a meter the plan sets no limit for (Free's month of assistant): left out", () => {
    const meters = [
      new MeterUsage({
        meter: "assistant.usdMonth",
        used: 0.4,
        limit: null,
        resetsAt: DateTime.makeUnsafe("2027-01-01T00:00:00Z")
      }),
      new MeterUsage({
        meter: "gas.usdcUsd",
        used: 1.25,
        limit: null,
        resetsAt: DateTime.makeUnsafe("2027-01-01T00:00:00Z")
      })
    ]

    const items = usageItems(
      new PlanUsage({ plan: "free", version: 1, entitlements: FREE_PLAN.entitlements, overrides: [], meters }),
      "UTC"
    )

    assert.deepStrictEqual(items.map((item) => item.id), ["gas.usdcUsd"])
  })
})
