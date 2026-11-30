import { runInterval } from "@bluechip/domain/automations/Automation"
import { assert, describe, it } from "@effect/vitest"

describe("runInterval", () => {
  it.each([
    { name: "a price move with no wait: none", type: "priceMove", cooldownMinutes: 0, expected: 0 },
    { name: "a price move with a 15-minute wait: 900 seconds", type: "priceMove", cooldownMinutes: 15, expected: 900 },
    { name: "a schedule with no wait: a day", type: "schedule", cooldownMinutes: 0, expected: 86_400 },
    { name: "a schedule with a week's wait: the week", type: "schedule", cooldownMinutes: 10_080, expected: 604_800 }
  ])("$name", ({ cooldownMinutes, expected, type }) => {
    assert.strictEqual(runInterval({ trigger: { type }, settings: { cooldownMinutes } } as never), expected)
  })
})
