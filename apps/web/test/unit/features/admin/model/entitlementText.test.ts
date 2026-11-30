import { assert, describe, it } from "@effect/vitest"
import {
  entitlementLabel,
  entitlementValueText,
  valueAsInput,
  valueInput
} from "../../../../../src/features/admin/model/entitlementText.ts"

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
      { key: "gas.modes", value: ["sponsored", "usdc"], expected: "sponsored, usdc" },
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

describe("valueInput", () => {
  it.each(
    [
      { key: "channels.telegram", expected: { _tag: "Flag" } },
      { key: "gas.modes", expected: { _tag: "List" } },
      { key: "rate.class", expected: { _tag: "Name" } },
      { key: "gas.sponsoredUsdPerMonth", expected: { _tag: "Number", unit: "dollars", decimals: true } },
      { key: "automations.minInterval", expected: { _tag: "Number", unit: "minutes", decimals: false } },
      { key: "history.chatRetentionDays", expected: { _tag: "Number", unit: "days", decimals: false } },
      { key: "agents.max", expected: { _tag: "Number", unit: "agents", decimals: false } }
    ] as const
  )("$key", ({ expected, key }) => {
    assert.deepStrictEqual(valueInput(key), expected)
  })
})

describe("valueAsInput", () => {
  it.each(
    [
      { key: "channels.telegram", value: true, expected: "on" },
      { key: "channels.telegram", value: false, expected: "off" },
      { key: "gas.modes", value: ["sponsored", "usdc"], expected: "sponsored, usdc" },
      { key: "automations.minInterval", value: 900, expected: "15" },
      { key: "agents.max", value: 3, expected: "3" }
    ] as const
  )("$key at $value", ({ expected, key, value }) => {
    assert.strictEqual(valueAsInput(key, value), expected)
  })
})
