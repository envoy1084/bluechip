import { assert, describe, it } from "@effect/vitest"
import {
  describeTrades,
  nothingDone,
  nothingMoved,
  tradeOutcome,
  tradesOutcome
} from "../../../src/lib/tradeOutcome.ts"

describe("nothingMoved", () => {
  it.each(
    [
      { side: "buy", expected: "Nothing was bought. Your cash is where it was." },
      { side: "sell", expected: "Nothing was sold. Your stocks are where they were." },
      { side: "switch", expected: "Nothing was switched. Your stocks are where they were." }
    ] as const
  )("a $side", ({ expected, side }) => {
    assert.strictEqual(nothingMoved(side), expected)
  })
})

describe("nothingDone", () => {
  it.each(
    [
      { side: "buy", expected: "Nothing was bought." },
      { side: "sell", expected: "Nothing was sold." },
      { side: "switch", expected: "Nothing was switched." }
    ] as const
  )("a $side", ({ expected, side }) => {
    assert.strictEqual(nothingDone(side), expected)
  })
})

describe("tradeOutcome", () => {
  it.each(
    [
      {
        name: "a buy on its way",
        stage: "sending",
        side: "buy",
        described: "Buy $50.00 of Apple",
        expected: {
          tone: "pending",
          title: "Buying $50.00 of Apple",
          description: "Confirming on Base, usually a few seconds."
        }
      },
      {
        name: "an agent's buy checked against its rules",
        stage: "checking",
        side: "buy",
        described: "Buy $50.00 of Apple",
        expected: {
          tone: "pending",
          title: "Buying $50.00 of Apple",
          description: "Checking it against the agent's rules."
        }
      },
      {
        name: "a buy confirming",
        stage: "confirming",
        side: "buy",
        described: "Buy $50.00 of Apple",
        expected: {
          tone: "pending",
          title: "Buying $50.00 of Apple",
          description: "Confirming on Base, usually a few seconds."
        }
      },
      {
        name: "a buy filled",
        stage: "filled",
        side: "buy",
        described: "Buy $50.00 of Apple",
        expected: { tone: "success", title: "Bought $50.00 of Apple" }
      },
      {
        name: "a sell filled",
        stage: "filled",
        side: "sell",
        described: "Sell 2 shares of Apple",
        expected: { tone: "success", title: "Sold 2 shares of Apple" }
      },
      {
        name: "a sell failed",
        stage: "failed",
        side: "sell",
        described: "Sell 2 shares of Apple",
        expected: {
          tone: "failure",
          title: "Your sell didn't go through",
          description: "Base turned it down. You can try again in a moment."
        }
      },
      {
        name: "a switch on its way",
        stage: "sending",
        side: "switch",
        described: "Switch 2 shares of Apple to Nvidia",
        expected: {
          tone: "pending",
          title: "Switching 2 shares of Apple to Nvidia",
          description: "Confirming on Base, usually a few seconds."
        }
      },
      {
        name: "a switch filled",
        stage: "filled",
        side: "switch",
        described: "Switch 2 shares of Apple to Nvidia",
        expected: {
          tone: "success",
          title: "Switched 2 shares of Apple to Nvidia"
        }
      },
      {
        name: "a switch failed",
        stage: "failed",
        side: "switch",
        described: "Switch 2 shares of Apple to Nvidia",
        expected: {
          tone: "failure",
          title: "Your switch didn't go through",
          description: "Base turned it down. You can try again in a moment."
        }
      }
    ] as const
  )("$name", ({ described, expected, side, stage }) => {
    assert.deepStrictEqual(tradeOutcome(stage, side, described), expected)
  })
})

describe("describeTrades", () => {
  it.each(
    [
      {
        name: "buys of dollars add up",
        legs: [
          { side: "buy", usdc: BigInt(50_000_000), name: "Apple" },
          { side: "buy", usdc: BigInt(25_500_000), name: "Nvidia" }
        ],
        expected: "Buy $75.50 of Apple and Nvidia"
      },
      {
        name: "sells name only the stocks",
        legs: [{ side: "sell", usdc: null, name: "Apple" }, { side: "sell", usdc: null, name: "Apple" }],
        expected: "Sell Apple"
      },
      {
        name: "a switch names both stocks",
        legs: [{ side: "switch", usdc: null, name: "Apple to Nvidia" }],
        expected: "Switch Apple to Nvidia"
      },
      {
        name: "a switch and a buy are trades",
        legs: [
          { side: "switch", usdc: null, name: "Apple to Nvidia" },
          { side: "buy", usdc: BigInt(10_000_000), name: "Tesla" }
        ],
        expected: "Trade Apple to Nvidia and Tesla"
      }
    ] as const
  )("$name", ({ expected, legs }) => {
    assert.strictEqual(describeTrades(legs), expected)
  })
})

describe("tradesOutcome", () => {
  it.each(
    [
      {
        name: "one still checked against the agent's rules",
        trades: [
          { stage: "checking", leg: { side: "buy", usdc: BigInt(50_000_000), name: "Apple" } },
          { stage: "sending", leg: { side: "buy", usdc: BigInt(50_000_000), name: "Nvidia" } }
        ],
        expected: {
          tone: "pending",
          title: "Buying $100.00 of Apple and Nvidia",
          description: "Checking them against the agent's rules."
        }
      },
      {
        name: "one still on its way",
        trades: [
          { stage: "filled", leg: { side: "buy", usdc: BigInt(50_000_000), name: "Apple" } },
          { stage: "sending", leg: { side: "buy", usdc: BigInt(50_000_000), name: "Nvidia" } }
        ],
        expected: {
          tone: "pending",
          title: "Buying $100.00 of Apple and Nvidia",
          description: "Confirming them on Base, usually a few seconds."
        }
      },
      {
        name: "every buy filled",
        trades: [
          { stage: "filled", leg: { side: "buy", usdc: BigInt(50_000_000), name: "Apple" } },
          { stage: "filled", leg: { side: "buy", usdc: BigInt(50_000_000), name: "Nvidia" } }
        ],
        expected: {
          tone: "success",
          title: "Bought $100.00 of Apple and Nvidia"
        }
      },
      {
        name: "every sell filled",
        trades: [{ stage: "filled", leg: { side: "sell", usdc: null, name: "Apple" } }],
        expected: { tone: "success", title: "Sold Apple" }
      },
      {
        name: "every switch filled",
        trades: [{ stage: "filled", leg: { side: "switch", usdc: null, name: "Apple to Nvidia" } }],
        expected: { tone: "success", title: "Switched Apple to Nvidia" }
      },
      {
        name: "every trade failed",
        trades: [
          { stage: "failed", leg: { side: "buy", usdc: BigInt(50_000_000), name: "Apple" } },
          { stage: "failed", leg: { side: "sell", usdc: null, name: "Nvidia" } }
        ],
        expected: {
          tone: "failure",
          title: "Your trades didn't go through",
          description: "Base turned them down. You can try again in a moment."
        }
      },
      {
        name: "some failed",
        trades: [
          { stage: "filled", leg: { side: "buy", usdc: BigInt(50_000_000), name: "Apple" } },
          { stage: "failed", leg: { side: "buy", usdc: BigInt(20_000_000), name: "Nvidia" } }
        ],
        expected: {
          tone: "failure",
          title: "Only some went through",
          description: "Bought $50.00 of Apple. Nvidia didn't go through."
        }
      }
    ] as const
  )("$name", ({ expected, trades }) => {
    assert.deepStrictEqual(tradesOutcome(trades), expected)
  })
})
