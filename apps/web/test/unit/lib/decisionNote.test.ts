import type { Decision } from "@bluechip/domain/intents/Intent"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { decisionNote } from "../../../src/lib/decisionNote.ts"

const now = new Date("2026-11-30T10:00:00Z")

describe("decisionNote", () => {
  it.each<{ readonly name: string; readonly decision: Decision; readonly expected: unknown }>([
    {
      name: "waiting for Base: the note's own line, and when it tries again",
      decision: { _tag: "Wait", reason: "unavailable", until: DateTime.makeUnsafe("2026-11-30T14:30:00Z") },
      expected: { _tag: "Waiting", reason: "chain", retryAt: "14:30", fix: null }
    },
    {
      name: "waiting on stale prices: a line of its own",
      decision: { _tag: "Wait", reason: "pricesStale", until: DateTime.makeUnsafe("2026-11-30T10:15:00Z") },
      expected: {
        _tag: "Waiting",
        reason: "prices",
        detail: "Chainlink's price is too old to trade on.",
        retryAt: "10:15",
        fix: null
      }
    },
    {
      name: "waiting for sponsored gas: the gas setting fixes it",
      decision: { _tag: "Wait", reason: "sponsoredGas", until: DateTime.makeUnsafe("2026-12-01T00:00:00Z") },
      expected: { _tag: "Waiting", reason: "sponsoredGas", retryAt: "Tue 1 Dec, 00:00", fix: "gasSetting" }
    },
    {
      name: "a daily limit: the limit, and when it resets",
      decision: {
        _tag: "Limited",
        key: "intents.agentPerDay",
        limit: 100,
        resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
      },
      expected: {
        _tag: "Limited",
        title: "No more agent trades today",
        text: "Your plan's limit of 100 agent trades a day is reached.",
        resetsAt: "00:00 your time",
        lift: "Plus allows 200 agent trades a day."
      }
    },
    {
      name: "a limit that never resets",
      decision: { _tag: "Limited", key: "agents.max", limit: 3, resetsAt: null },
      expected: {
        _tag: "Limited",
        title: "No more agents on your plan",
        text: "Your plan's limit of 3 agents is reached.",
        lift: "Plus allows 5 agents."
      }
    },
    {
      name: "refused by a rule: its line",
      decision: { _tag: "Refused", policy: "cashReserve", error: null, stock: null, message: "too little cash." },
      expected: { _tag: "Line" }
    },
    {
      name: "within its rules: its line",
      decision: { _tag: "Passes", callGasLimit: BigInt(1) },
      expected: { _tag: "Line" }
    }
  ])("$name", ({ decision, expected }) => {
    assert.deepStrictEqual(decisionNote(decision, now, "UTC"), expected)
  })
})
