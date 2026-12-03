import type { Decision } from "@bluechip/domain/intents/Intent"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { decisionText } from "../../../../../src/features/intents/model/decisionText.ts"

const now = new Date("2026-11-30T10:00:00Z")

describe("decisionText", () => {
  it.each<{ name: string; decision: Decision; besideStatus: boolean; expected: string }>(
    [
      {
        name: "passes",
        decision: { _tag: "Passes", callGasLimit: BigInt(300_000) },
        besideStatus: false,
        expected: "Within its rules, so it sends it itself."
      },
      {
        name: "over its most at once",
        decision: { _tag: "OverLargestTrade", maxPerTrade: Usdc.make(BigInt(100_000_000)) },
        besideStatus: false,
        expected: "Over its $100 limit, so it needs your approval."
      },
      {
        name: "an automation that asks first",
        decision: { _tag: "Ask", because: "automation" },
        besideStatus: false,
        expected: "Its automation asks you before it trades."
      },
      {
        name: "refused",
        decision: {
          _tag: "Refused",
          policy: "tradeSize",
          error: null,
          stock: null,
          message: "More at once than it trades on its own."
        },
        besideStatus: false,
        expected: "Blocked by Most at once. More at once than it trades on its own."
      },
      {
        name: "refused, beside a Blocked status",
        decision: {
          _tag: "Refused",
          policy: "tradeSize",
          error: null,
          stock: null,
          message: "More at once than it trades on its own."
        },
        besideStatus: true,
        expected: "Most at once: More at once than it trades on its own."
      },
      {
        name: "waiting",
        decision: { _tag: "Wait", reason: "unavailable", until: DateTime.makeUnsafe("2026-11-30T14:30:00Z") },
        besideStatus: false,
        expected: "Waiting: Base isn't answering right now. It tries again at 20:00."
      },
      {
        name: "limited",
        decision: {
          _tag: "Limited",
          key: "intents.agentPerDay",
          limit: 100,
          resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
        },
        besideStatus: false,
        expected: "Not sent: your plan's limit of 100 agent trades a day is reached. It resets at 05:30 your time."
      },
      {
        name: "switched",
        decision: { _tag: "Switched", reason: "Base is upgrading." },
        besideStatus: false,
        expected: "Not sent: bluechip has paused trading for now. Base is upgrading."
      }
    ]
  )("$name", ({ besideStatus, decision, expected }) => {
    assert.strictEqual(decisionText(decision, { besideStatus, now, timeZone: "Asia/Kolkata" }), expected)
  })
})
