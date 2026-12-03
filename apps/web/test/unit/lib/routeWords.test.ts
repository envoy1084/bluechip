import { RouteLeg } from "@bluechip/domain/trading/Route"
import { assert, describe, it } from "@effect/vitest"
import { REJECTION_WORDS, routeVenues } from "../../../src/lib/routeWords.ts"

describe("REJECTION_WORDS", () => {
  it("says every rejection", () => {
    assert.deepStrictEqual(REJECTION_WORDS, {
      noSlippageTerms: "0x didn't say the least it would deliver, so its route couldn't be checked.",
      otherSettler: "0x routed through a contract this agent doesn't list.",
      quoteFailed: "It didn't give a price.",
      timedOut: "It took too long to give a price.",
      notAllowed: "This agent doesn't trade there."
    })
  })
})

describe("routeVenues", () => {
  it.each(
    [
      {
        name: "one pool, all of it",
        amountIn: BigInt(100),
        legs: [{ venue: "single", path: ["USDC", "NVDA"], amountIn: BigInt(100), quotedOut: BigInt(1) }],
        expected: [{ name: "Aerodrome pool", mark: "aerodrome", share: 100, path: ["USDC", "NVDA"] }]
      },
      {
        name: "split two ways",
        amountIn: BigInt(300),
        legs: [
          { venue: "single", path: ["USDC", "NVDA"], amountIn: BigInt(200), quotedOut: BigInt(1) },
          { venue: "kyber", path: ["USDC", "WETH", "NVDA"], amountIn: BigInt(100), quotedOut: BigInt(1) }
        ],
        expected: [
          { name: "Aerodrome pool", mark: "aerodrome", share: 66.66, path: ["USDC", "NVDA"] },
          { name: "KyberSwap", mark: "kyberSwap", share: 33.33, path: ["USDC", "WETH", "NVDA"] }
        ]
      },
      {
        name: "two legs through one venue add up, with no path",
        amountIn: BigInt(100),
        legs: [
          { venue: "kyber", path: ["USDC", "NVDA"], amountIn: BigInt(60), quotedOut: BigInt(1) },
          { venue: "kyber", path: ["USDC", "WETH", "NVDA"], amountIn: BigInt(40), quotedOut: BigInt(1) }
        ],
        expected: [{ name: "KyberSwap", mark: "kyberSwap", share: 100 }]
      },
      {
        name: "nothing in",
        amountIn: BigInt(0),
        legs: [{ venue: "single", path: ["USDC", "NVDA"], amountIn: BigInt(0), quotedOut: BigInt(0) }],
        expected: [{ name: "Aerodrome pool", mark: "aerodrome", share: 0, path: ["USDC", "NVDA"] }]
      }
    ] as const
  )("$name", ({ amountIn, expected, legs }) => {
    const route = { amountIn, legs: legs.map((leg) => new RouteLeg(leg)) }

    assert.deepStrictEqual(routeVenues(route), expected)
  })
})
