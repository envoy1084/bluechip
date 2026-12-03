import type { Decision } from "@bluechip/domain/intents/Intent"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { type DecisionFacts, decisionFacts } from "../../../../../src/features/assistant/model/decisionText.ts"

describe("decisionFacts", () => {
  it.each<{ name: string; decision: Decision; expected: DecisionFacts }>(
    [
      {
        name: "passes",
        decision: { _tag: "Passes", callGasLimit: BigInt(300_000) },
        expected: { policy: null, limit: null, wouldPass: null }
      },
      {
        name: "over its most at once",
        decision: { _tag: "OverLargestTrade", maxPerTrade: Usdc.make(BigInt(100_000_000)) },
        expected: {
          policy: "Most at once",
          limit: "It trades up to $100 at once on its own.",
          wouldPass: "A trade of $100 or less goes without asking you."
        }
      },
      {
        name: "held after the chat read text from outside bluechip",
        decision: { _tag: "Ask", because: "outsideText" },
        expected: {
          policy: null,
          limit: "Held because this chat read text from outside bluechip, which could have asked for the trade.",
          wouldPass: "Asked for in a new chat, it goes by the agent's rules."
        }
      },
      {
        name: "an automation that asks first",
        decision: { _tag: "Ask", because: "automation" },
        expected: { policy: null, limit: "Its automation asks you before it trades.", wouldPass: null }
      },
      {
        name: "refused by a rule with a way through",
        decision: { _tag: "Refused", policy: "cashReserve", error: null, stock: null, message: "It keeps $50." },
        expected: {
          policy: "Cash reserve",
          limit: "It keeps $50.",
          wouldPass: "A smaller buy, keeping your cash reserve."
        }
      },
      {
        name: "refused by a rule with no way through",
        decision: { _tag: "Refused", policy: "venues", error: null, stock: null, message: "Not there." },
        expected: { policy: "Where it trades", limit: "Not there.", wouldPass: null }
      },
      {
        name: "waiting",
        decision: { _tag: "Wait", reason: "cash", until: DateTime.makeUnsafe("2026-11-30T14:30:00Z") },
        expected: { policy: null, limit: null, wouldPass: "The same trade, once the wait is over. Nothing to do." }
      },
      {
        name: "limited, with a reset",
        decision: {
          _tag: "Limited",
          key: "intents.agentPerDay",
          limit: 100,
          resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
        },
        expected: {
          policy: null,
          limit: "Your plan's limit of 100 agent trades a day is reached. It resets at 00:00 your time.",
          wouldPass: "The same trade, once the limit resets."
        }
      },
      {
        name: "limited, with no reset",
        decision: { _tag: "Limited", key: "agents.max", limit: 3, resetsAt: null },
        expected: {
          policy: null,
          limit: "Your plan's limit of 3 agents is reached.",
          wouldPass: "The same trade, once your plan has room for it."
        }
      },
      {
        name: "switched",
        decision: { _tag: "Switched", reason: "Base is upgrading." },
        expected: {
          policy: null,
          limit: "bluechip has paused trading for now. Base is upgrading.",
          wouldPass: "The same trade, once bluechip turns trading back on."
        }
      }
    ]
  )("$name", ({ decision, expected }) => {
    assert.deepStrictEqual(decisionFacts(decision, "UTC"), expected)
  })
})
