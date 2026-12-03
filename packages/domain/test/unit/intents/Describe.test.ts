import { describeDecision } from "@bluechip/domain/intents/Describe"
import type { Decision } from "@bluechip/domain/intents/Intent"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"

describe("describeDecision", () => {
  it.each<{ readonly name: string; readonly decision: Decision; readonly expected: string }>([
    {
      name: "within its rules",
      decision: { _tag: "Passes", callGasLimit: 300_000n },
      expected: "Within its rules, so it sends it itself."
    },
    {
      name: "over its largest trade",
      decision: { _tag: "OverLargestTrade", maxPerTrade: Usdc.make(500_000_000n) },
      expected: "Over its $500 limit, so it needs your approval."
    },
    {
      name: "your own trade",
      decision: { _tag: "Ask", because: "owner" },
      expected: "It's your own trade, so it waits for your Face ID."
    },
    {
      name: "an automation that asks first",
      decision: { _tag: "Ask", because: "automation" },
      expected: "Its automation asks you before it trades."
    },
    {
      name: "held after the chat read text from outside bluechip",
      decision: { _tag: "Ask", because: "outsideText" },
      expected: "Held for your approval: this chat read text from outside bluechip, which could have asked for it."
    },
    {
      name: "refused by a rule",
      decision: {
        _tag: "Refused",
        policy: "cashReserve",
        error: null,
        stock: null,
        message: "It would leave less than $100 in cash."
      },
      expected: "Blocked by Cash reserve. It would leave less than $100 in cash."
    },
    {
      name: "waiting for sponsored gas",
      decision: { _tag: "Wait", reason: "sponsoredGas", until: DateTime.makeUnsafe("2026-12-01T00:00:00Z") },
      expected: "Waiting: this month's sponsored gas is spent and your gas setting doesn't pay from your cash."
    },
    {
      name: "a plan's limit",
      decision: { _tag: "Limited", key: "intents.agentPerDay", limit: 100, resetsAt: null },
      expected: "Not sent: your plan's limit for agent trades is reached."
    },
    {
      name: "switched off",
      decision: { _tag: "Switched", reason: "Base is down" },
      expected: "Not sent: bluechip has paused trading (Base is down)."
    }
  ])("$name", ({ decision, expected }) => {
    assert.strictEqual(describeDecision(decision), expected)
  })
})
