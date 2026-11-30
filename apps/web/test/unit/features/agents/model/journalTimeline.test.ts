import type { IntentId } from "@bluechip/domain/Ids"
import { assert, describe, it } from "@effect/vitest"
import { journalLines } from "../../../../../src/features/agents/model/journalTimeline.ts"
import { journalEntry } from "../../../../fixtures/journalEntries.ts"

describe("journalLines", () => {
  it("a trade written at two moments is one line, its newest", () => {
    const filled = journalEntry("3", 30, "Buy $50.00 of NVDA: filled.", {
      intentId: "intent_01kbz7m3qa7x48m2q5r9t1v3wa" as IntentId
    })
    const waiting = journalEntry("1", 10, "Buy $50.00 of NVDA. Waiting: Base isn't answering. Why: Dip.", {
      intentId: "intent_01kbz7m3qa7x48m2q5r9t1v3wa" as IntentId
    })

    const lines = journalLines([filled, waiting], [], { complete: true, nameOf: (symbol) => symbol })

    assert.deepStrictEqual(lines.map((line) => line.id), [filled.id])
  })

  it("two trades are two lines, newest first", () => {
    const later = journalEntry("2", 20, "Buy $50.00 of NVDA: filled.", {
      intentId: "intent_01kbz7m3qa7x48m2q5r9t1v3wb" as IntentId
    })
    const earlier = journalEntry("1", 10, "Buy $20.00 of AAPL: filled.", {
      intentId: "intent_01kbz7m3qa7x48m2q5r9t1v3wa" as IntentId
    })

    const lines = journalLines([later, earlier], [], { complete: true, nameOf: (symbol) => symbol })

    assert.deepStrictEqual(lines.map((line) => line.id), [later.id, earlier.id])
  })

  it("an automation's entry with no trade stays its own line", () => {
    const run = journalEntry("2", 20, "Automation \"Dip buyer\" skipped: You hold no NVDA.", {}, "automation")
    const trade = journalEntry("1", 10, "Buy $20.00 of AAPL: filled.", {
      intentId: "intent_01kbz7m3qa7x48m2q5r9t1v3wa" as IntentId
    })

    const lines = journalLines([run, trade], [], { complete: true, nameOf: (symbol) => symbol })

    assert.deepStrictEqual(lines.map((line) => line.id), [run.id, trade.id])
  })
})
