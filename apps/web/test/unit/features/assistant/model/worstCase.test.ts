import { assert, describe, it } from "@effect/vitest"
import { worstCaseLines } from "../../../../../src/features/assistant/model/worstCase.ts"

describe("worstCaseLines", () => {
  it.each(
    [
      {
        name: "a budget with trades capped, and a weekly slippage budget",
        worst: {
          daySpend: BigInt(250_000_000),
          trades: 5,
          perTrade: BigInt(100_000_000),
          dayMoved: BigInt(250_000_000),
          dayLoss: null,
          weeklyLoss: BigInt(15_000_000)
        },
        expected: [
          "On its worst day it could spend $250 in trades of up to $100, $1,750 in a week.",
          "It stops once it has lost $15 to prices in a week.",
          "It can never send money out of your account."
        ]
      },
      {
        name: "a seller with a fair price and no slippage budget",
        worst: {
          daySpend: BigInt(0),
          trades: 2,
          perTrade: BigInt(50_000_000),
          dayMoved: BigInt(100_000_000),
          dayLoss: BigInt(1_000_000),
          weeklyLoss: null
        },
        expected: [
          "It never spends your cash: it only sells, up to 2 trades of $50 a day.",
          "Each trade stays close to Chainlink's price, so prices could cost it at most $1 a day, $7 a week.",
          "It can never send money out of your account."
        ]
      },
      {
        name: "a slippage budget in cents",
        worst: {
          daySpend: BigInt(100_000_000),
          trades: null,
          perTrade: null,
          dayMoved: BigInt(100_000_000),
          dayLoss: null,
          weeklyLoss: BigInt(4_500_000)
        },
        expected: [
          "On its worst day it could spend $100, $700 in a week.",
          "It stops once it has lost $4.50 to prices in a week.",
          "It can never send money out of your account."
        ]
      }
    ] as const
  )("$name", ({ expected, worst }) => {
    assert.deepStrictEqual(worstCaseLines(worst), expected)
  })
})
