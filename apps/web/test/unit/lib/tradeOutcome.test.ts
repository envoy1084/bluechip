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
          description: "Base confirms it in a couple of seconds."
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
          description: "Base confirms it in a couple of seconds."
        }
      },
      {
        name: "a buy filled",
        stage: "filled",
        side: "buy",
        described: "Buy $50.00 of Apple",
        expected: { tone: "success", title: "Bought $50.00 of Apple", description: "It's in your portfolio." }
      },
      {
        name: "a sell filled",
        stage: "filled",
        side: "sell",
        described: "Sell 2 shares of Apple",
        expected: { tone: "success", title: "Sold 2 shares of Apple", description: "The cash is in your account." }
      },
      {
        name: "a sell failed",
        stage: "failed",
        side: "sell",
        described: "Sell 2 shares of Apple",
        expected: {
          tone: "failure",
          title: "Your sell didn't go through",
          description: "Base didn't take it. Nothing was sold. Your stocks are where they were."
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
          description: "Base confirms it in a couple of seconds."
        }
      },
      {
        name: "a switch filled",
        stage: "filled",
        side: "switch",
        described: "Switch 2 shares of Apple to Nvidia",
        expected: {
          tone: "success",
          title: "Switched 2 shares of Apple to Nvidia",
          description: "Your portfolio is up to date."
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
          description: "Base didn't take it. Nothing was switched. Your stocks are where they were."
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
        name: "one still on its way",
        trades: [
          { stage: "filled", leg: { side: "buy", usdc: BigInt(50_000_000), name: "Apple" } },
          { stage: "sending", leg: { side: "buy", usdc: BigInt(50_000_000), name: "Nvidia" } }
        ],
        expected: {
          tone: "pending",
          title: "Buying $100.00 of Apple and Nvidia",
          description: "Base confirms them in a couple of seconds."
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
          title: "Bought $100.00 of Apple and Nvidia",
          description: "They're in your portfolio."
        }
      },
      {
        name: "every sell filled",
        trades: [{ stage: "filled", leg: { side: "sell", usdc: null, name: "Apple" } }],
        expected: { tone: "success", title: "Sold Apple", description: "The cash is in your account." }
      },
      {
        name: "every switch filled",
        trades: [{ stage: "filled", leg: { side: "switch", usdc: null, name: "Apple to Nvidia" } }],
        expected: { tone: "success", title: "Switched Apple to Nvidia", description: "Your portfolio is up to date." }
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
          description: "Base didn't take them. Nothing moved."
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
