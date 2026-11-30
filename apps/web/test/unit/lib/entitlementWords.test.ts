import { assert, describe, it } from "@effect/vitest"
import { entitlementLabel, entitlementValueText } from "../../../src/lib/entitlementWords.ts"

describe("entitlementLabel", () => {
  it.each(
    [
      { key: "agents.max", expected: "Agents" },
      { key: "automations.runsPerDay", expected: "Automation runs a day" },
      { key: "gas.sponsoredUsdPerMonth", expected: "Sponsored gas a month" },
      { key: "channels.telegram", expected: "Telegram" }
    ] as const
  )("$key", ({ expected, key }) => {
    assert.strictEqual(entitlementLabel(key), expected)
  })
})

describe("entitlementValueText", () => {
  it.each(
    [
      { key: "channels.telegram", value: true, expected: "On" },
      { key: "channels.telegram", value: false, expected: "Off" },
      { key: "rate.class", value: "standard", expected: "standard" },
      { key: "gas.modes", value: ["sponsored", "usdc"], expected: "sponsored, your cash" },
      { key: "gas.sponsoredUsdPerMonth", value: 2, expected: "$2.00" },
      { key: "automations.minInterval", value: 900, expected: "15 minutes" },
      { key: "automations.minInterval", value: 90, expected: "90 seconds" },
      { key: "history.chatRetentionDays", value: 90, expected: "90 days" },
      { key: "agents.max", value: 3, expected: "3" }
    ] as const
  )("$key at $value", ({ expected, key, value }) => {
    assert.strictEqual(entitlementValueText(key, value), expected)
  })
})
