import { Conflict, QuoteUnavailable } from "@bluechip/domain/Errors"
import type { Leg } from "@bluechip/domain/intents/Intent"
import { Shares, Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import { intentProblem, sentLeg, stillWaitingText } from "../../../../../src/features/intents/model/intentText.ts"
import { nameOf } from "../../../../fixtures/stockNames.ts"

describe("sentLeg", () => {
  it.each<{ name: string; leg: Leg; expected: { side: Leg["side"]; usdc: bigint | null; name: string } }>(
    [
      {
        name: "a buy of dollars",
        leg: { symbol: "AAPL", side: "buy", amount: { usdc: Usdc.make(BigInt(50_000_000)) } },
        expected: { side: "buy", usdc: Usdc.make(BigInt(50_000_000)), name: "Apple" }
      },
      {
        name: "a sell of shares",
        leg: { symbol: "AAPL", side: "sell", amount: { shares: Shares.make(BigInt(200_000_000)) } },
        expected: { side: "sell", usdc: null, name: "Apple" }
      },
      {
        name: "a switch, with both stocks",
        leg: { symbol: "AAPL", side: "switch", to: "NVDA", amount: { shares: Shares.make(BigInt(200_000_000)) } },
        expected: { side: "switch", usdc: null, name: "Apple to Nvidia" }
      }
    ]
  )("$name", ({ expected, leg }) => {
    assert.deepStrictEqual(sentLeg({ leg }, nameOf), expected)
  })
})

describe("intentProblem", () => {
  it.each(
    [
      {
        name: "the agent busy",
        error: new Conflict({ reason: "agentBusy" }),
        side: "buy",
        expected: "This agent can't trade right now: it's paused, its rules ran out, or it isn't locked or is changing."
      },
      {
        name: "a switch too small to trade",
        error: new QuoteUnavailable({ symbol: "AAPL", reason: "belowMinimum" }),
        side: "switch",
        expected: "The smallest trade is $1. Nothing was switched."
      }
    ] as const
  )("$name", ({ error, expected, side }) => {
    assert.strictEqual(intentProblem(error, side), expected)
  })
})

describe("stillWaitingText", () => {
  it.each<{ name: string; trades: ReadonlyArray<string>; expected: string }>(
    [
      {
        name: "one trade left waiting",
        trades: ["Buy $50.00 of Apple"],
        expected: "Buy $50.00 of Apple still waits for you: declining it didn't go through. Try again."
      },
      {
        name: "several trades left waiting",
        trades: ["Buy $50.00 of Apple", "Sell 2 shares of Nvidia"],
        expected:
          "2 trades still wait for you: Buy $50.00 of Apple, Sell 2 shares of Nvidia. Declining them didn't go through, so try again."
      }
    ]
  )("$name", ({ expected, trades }) => {
    assert.strictEqual(stillWaitingText(trades), expected)
  })
})
