import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { checkOverride } from "../../../../../src/features/admin/model/overrideDraft.ts"

const today = "2026-11-30"

describe("checkOverride", () => {
  it("a count, until removed, with a reason: ready", () => {
    assert.deepStrictEqual(
      checkOverride({ key: "agents.max", value: " 10 ", until: "", reason: "  Beta tester  " }, today),
      { _tag: "Ready", change: { key: "agents.max", value: 10, until: null, reason: "Beta tester" } }
    )
  })

  it("until a day: the start of the day after, in the viewer's zone (UTC here)", () => {
    const checked = checkOverride({ key: "agents.max", value: "10", until: "2026-12-31", reason: "Beta" }, today)

    assert.deepStrictEqual(
      checked._tag === "Ready" && checked.change.until !== null && DateTime.formatIso(checked.change.until),
      "2027-01-01T00:00:00.000Z"
    )
  })

  it("until today: allowed", () => {
    assert.strictEqual(
      checkOverride({ key: "agents.max", value: "10", until: today, reason: "Beta" }, today)._tag,
      "Ready"
    )
  })

  it.each(
    [
      { key: "automations.minInterval", value: "5", expected: 300 },
      { key: "gas.sponsoredUsdPerMonth", value: "2.5", expected: 2.5 },
      { key: "channels.telegram", value: "off", expected: false },
      { key: "channels.telegram", value: "on", expected: true },
      { key: "gas.modes", value: "sponsored, , usdc", expected: ["sponsored", "usdc"] },
      { key: "rate.class", value: " high ", expected: "high" },
      { key: "agents.max", value: "0", expected: 0 }
    ] as const
  )("$key typed as “$value”", ({ expected, key, value }) => {
    const checked = checkOverride({ key, value, until: "", reason: "Beta" }, today)

    assert.deepStrictEqual(checked._tag === "Ready" && checked.change.value, expected)
  })

  it.each(
    [
      { key: "agents.max", value: "", expected: "Enter a number of agents." },
      { key: "agents.max", value: "ten", expected: "Enter a number of agents." },
      { key: "agents.max", value: "-1", expected: "Enter 0 or more." },
      { key: "agents.max", value: "2.5", expected: "Enter whole agents." },
      { key: "automations.minInterval", value: "1.5", expected: "Enter whole minutes." },
      { key: "channels.telegram", value: "maybe", expected: "Choose on or off." },
      { key: "gas.modes", value: " , ", expected: "Name at least one, separated by commas." },
      { key: "rate.class", value: "  ", expected: "Name it." }
    ] as const
  )("$key typed as “$value”: $expected", ({ expected, key, value }) => {
    assert.deepStrictEqual(checkOverride({ key, value, until: "", reason: "Beta" }, today), {
      _tag: "Invalid",
      problems: { value: expected }
    })
  })

  it("no reason: refused, a reason is required", () => {
    assert.deepStrictEqual(checkOverride({ key: "agents.max", value: "10", until: "", reason: " " }, today), {
      _tag: "Invalid",
      problems: { reason: "Say why you're making this change." }
    })
  })

  it("a day already past: refused", () => {
    assert.deepStrictEqual(
      checkOverride({ key: "agents.max", value: "10", until: "2026-11-29", reason: "Beta" }, today),
      { _tag: "Invalid", problems: { until: "Pick today or a later day." } }
    )
  })

  it("every field wrong: every problem at once", () => {
    assert.deepStrictEqual(checkOverride({ key: "agents.max", value: "", until: "2026-01-01", reason: "" }, today), {
      _tag: "Invalid",
      problems: {
        value: "Enter a number of agents.",
        until: "Pick today or a later day.",
        reason: "Say why you're making this change."
      }
    })
  })
})
