import type { StockSymbol } from "@bluechip/domain/market/Market"
import { assert, describe, it } from "@effect/vitest"
import { storyOf } from "../../../../../src/features/agents/model/journalStory.ts"

const nameOf = (symbol: StockSymbol) => ({ AAPL: "Apple", NVDA: "Nvidia" } as Record<string, string>)[symbol] ?? symbol

describe("storyOf", () => {
  it.each(
    [
      { name: "sent within its rules", entry: "Buy $500.00 of Apple, sent within its rules. Why: Apple dipped 3%." },
      {
        name: "sent, written before the journal said rules",
        entry: "Buy $500.00 of Apple, sent within its policies. Why: Apple dipped 3%."
      }
    ]
  )("a trade $name", ({ entry }) => {
    assert.deepStrictEqual(storyOf({ kind: "intent", entry }, nameOf), {
      _tag: "Trade",
      trade: "Buy $500.00 of Apple",
      side: "buy",
      symbol: "AAPL" as StockSymbol,
      moment: "sent",
      policy: null,
      decision: null,
      why: "Apple dipped 3%."
    })
  })

  it("a trade that filled", () => {
    assert.deepStrictEqual(
      storyOf({ kind: "intent", entry: "Sell 2 shares of Nvidia: filled." }, nameOf),
      {
        _tag: "Trade",
        trade: "Sell 2 shares of Nvidia",
        side: "sell",
        symbol: "NVDA" as StockSymbol,
        moment: "filled",
        policy: null,
        decision: null,
        why: null
      }
    )
  })

  it.each(
    [
      {
        name: "blocked by a rule",
        entry:
          "Buy $500.00 of Apple, blocked by Cash reserve. It would leave less than $100 in cash. Why: Apple dipped 3%."
      },
      {
        name: "blocked, written before with a colon",
        entry:
          "Buy $500.00 of Apple, blocked by Cash reserve: It would leave less than $100 in cash. Why: Apple dipped 3%."
      }
    ]
  )("a trade $name", ({ entry }) => {
    assert.deepStrictEqual(storyOf({ kind: "intent", entry }, nameOf), {
      _tag: "Trade",
      trade: "Buy $500.00 of Apple",
      side: "buy",
      symbol: "AAPL" as StockSymbol,
      moment: "blocked",
      policy: "Cash reserve",
      decision: "It would leave less than $100 in cash.",
      why: "Apple dipped 3%."
    })
  })

  it("a sentence that doesn't read as a trade stays a note", () => {
    assert.deepStrictEqual(storyOf({ kind: "intent", entry: "Something else happened." }, nameOf), {
      _tag: "Note",
      text: "Something else happened."
    })
  })
})
