import { ENTITLEMENTS } from "@bluechip/domain/plans/Entitlements"
import { METERS } from "@bluechip/domain/plans/Meters"
import { FREE_PLAN, keptUntil, periodOf, resetsAt, resolve } from "@bluechip/domain/plans/Plan"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"

const now = DateTime.makeUnsafe("2026-11-30T12:00:00Z")
const at = (iso: string) => DateTime.makeUnsafe(iso)

describe("the entitlement catalog", () => {
  it.each(Object.entries(METERS).filter(([, meter]) => meter.limit !== null))(
    "%s is limited by a meter of the catalog",
    (_, meter) => {
      assert.strictEqual(ENTITLEMENTS[meter.limit!].kind, "meter")
    }
  )
})

describe("resolve", () => {
  it("is the plan's values with no override", () => {
    assert.deepStrictEqual(resolve(FREE_PLAN, [], now), FREE_PLAN.entitlements)
  })

  it("takes an override in force", () => {
    const resolved = resolve(FREE_PLAN, [{ key: "agents.max", value: 10, until: null, createdAt: now }], now)

    assert.strictEqual(resolved["agents.max"], 10)
  })

  it("ignores an override that ended", () => {
    const ended = {
      key: "agents.max",
      value: 10,
      until: at("2026-11-30T11:59:59Z"),
      createdAt: at("2026-11-01T00:00:00Z")
    } as const

    assert.strictEqual(resolve(FREE_PLAN, [ended], now)["agents.max"], 2)
  })

  it("takes the latest of two overrides of one key, whatever their order", () => {
    const overrides = [
      { key: "agents.max", value: 20, until: null, createdAt: at("2026-11-20T00:00:00Z") },
      { key: "agents.max", value: 5, until: null, createdAt: at("2026-11-10T00:00:00Z") }
    ] as const

    assert.strictEqual(resolve(FREE_PLAN, overrides, now)["agents.max"], 20)
  })
})

describe("resetsAt", () => {
  it.each(
    [
      { period: "day", now: "2026-11-30T12:00:00Z", expected: "2026-12-01T00:00:00.000Z" },
      { period: "day", now: "2026-11-30T00:00:00Z", expected: "2026-12-01T00:00:00.000Z" },
      { period: "month", now: "2026-11-30T12:00:00Z", expected: "2026-12-01T00:00:00.000Z" },
      { period: "month", now: "2026-12-15T12:00:00Z", expected: "2027-01-01T00:00:00.000Z" }
    ] as const
  )("$period from $now", ({ expected, now, period }) => {
    assert.strictEqual(DateTime.formatIso(resetsAt(period, at(now))), expected)
  })
})

describe("periodOf", () => {
  it("is the UTC day or month", () => {
    assert.deepStrictEqual([periodOf("day", now), periodOf("month", now)], ["2026-11-30", "2026-11"])
  })
})

describe("keptUntil", () => {
  it("is 30 days after the plan ends", () => {
    assert.strictEqual(
      DateTime.formatIso(keptUntil(DateTime.makeUnsafe("2026-12-22T10:00:00Z"))),
      "2027-01-21T10:00:00.000Z"
    )
  })
})
