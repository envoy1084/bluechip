import { choose, minOutOf } from "@bluechip/domain/trading/Route"
import { assert, describe, it } from "@effect/vitest"
import * as Result from "effect/Result"

const single = { legs: [{ venue: "single", path: ["USDC", "NVDA"] }], gasCost: 0n, rejected: null } as const
const path = { legs: [{ venue: "paths", path: ["USDC", "WETH", "NVDA"] }], gasCost: 0n, rejected: null } as const
const kyber = { legs: [{ venue: "kyber", path: ["USDC", "NVDA"] }], gasCost: 0n, rejected: null } as const

describe("choose", () => {
  it.each(
    [
      {
        name: "the most after gas",
        candidates: [{ ...single, quotedOut: 1_000_000n }, { ...kyber, quotedOut: 1_010_000n }],
        expected: Result.succeed({ index: 1, choice: "mostAfterGas" })
      },
      {
        name: "gas deciding against the bigger quote",
        candidates: [
          { ...single, quotedOut: 1_000_000n, gasCost: 1_000n },
          { ...path, quotedOut: 1_005_000n, gasCost: 9_000n }
        ],
        expected: Result.succeed({ index: 0, choice: "mostAfterGas" })
      },
      {
        name: "the single pool, beaten by less than a basis point",
        candidates: [{ ...single, quotedOut: 1_000_000n }, { ...kyber, quotedOut: 1_000_099n }],
        expected: Result.succeed({ index: 0, choice: "singlePoolWithinBp" })
      },
      {
        name: "another route, beating the single pool by a basis point",
        candidates: [{ ...single, quotedOut: 1_000_000n }, { ...kyber, quotedOut: 1_000_101n }],
        expected: Result.succeed({ index: 1, choice: "mostAfterGas" })
      },
      {
        name: "a rejected candidate never chosen, however much it quoted",
        candidates: [
          { ...single, quotedOut: 1_000_000n },
          { ...kyber, venue: "zeroEx", quotedOut: 2_000_000n, rejected: "noSlippageTerms" },
          { ...path, quotedOut: 900_000n }
        ],
        expected: Result.succeed({ index: 0, choice: "mostAfterGas" })
      },
      {
        name: "the only candidate quoted",
        candidates: [{ ...single, quotedOut: 0n, rejected: "timedOut" }, { ...kyber, quotedOut: 1n }],
        expected: Result.succeed({ index: 1, choice: "onlyCandidate" })
      },
      {
        name: "none quoted",
        candidates: [{ ...kyber, quotedOut: 0n, rejected: "quoteFailed" }],
        expected: Result.fail("No venue quoted this trade.")
      }
    ] as const
  )("$name", ({ candidates, expected }) => {
    assert.deepStrictEqual<unknown>(choose(candidates as never), expected)
  })
})

describe("minOutOf", () => {
  it.each([
    { name: "the default tolerance under a wider collar", quoted: 1_000_000n, collarBps: 100, expected: 995_000n },
    { name: "the collar when it's tighter", quoted: 1_000_000n, collarBps: 20, expected: 998_000n },
    { name: "rounded up", quoted: 1_001n, collarBps: 100, expected: 996n }
  ])("$name", ({ collarBps, expected, quoted }) => {
    assert.strictEqual(minOutOf(quoted, { collarBps }), expected)
  })

  it("takes a tolerance given", () => {
    assert.strictEqual(minOutOf(1_000_000n, { collarBps: 300, toleranceBps: 200 }), 980_000n)
  })
})
