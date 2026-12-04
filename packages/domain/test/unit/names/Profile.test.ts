import { allocationOf, bioProblem, normalizeBio } from "@bluechip/domain/names/Profile"
import { assert, describe, it } from "@effect/vitest"

describe("normalizeBio", () => {
  it.each(
    [
      {
        name: "spaces collapsed and trimmed",
        bio: "  Long term,\n mostly   chips ",
        expected: "Long term, mostly chips"
      },
      { name: "only spaces: none", bio: "   ", expected: null },
      { name: "none", bio: null, expected: null }
    ] as const
  )("$name", ({ bio, expected }) => {
    assert.strictEqual(normalizeBio(bio), expected)
  })
})

describe("bioProblem", () => {
  it.each(
    [
      { name: "a plain bio", bio: "Long-term, mostly chips.", expected: null },
      { name: "160 characters", bio: "a".repeat(160), expected: null },
      { name: "161 characters", bio: "a".repeat(161), expected: "tooLong" },
      { name: "reads as staff", bio: "Official account", expected: "staffWords" },
      { name: "staff words split by spaces", bio: "Customer Support here", expected: "staffWords" },
      { name: "bluechip's own name", bio: "I love Blue Chip", expected: "staffWords" },
      { name: "a link", bio: "More at https://example.org", expected: "links" },
      { name: "a bare domain", bio: "DM me at claim.xyz", expected: "links" },
      { name: "an ENS name", bio: "Also nick.eth", expected: "links" },
      { name: "a sentence with a full stop", bio: "Patient. Boring. Diversified.", expected: null }
    ] as const
  )("$name", ({ bio, expected }) => {
    assert.strictEqual(bioProblem(bio), expected)
  })
})

describe("allocationOf", () => {
  it.each(
    [
      { name: "nothing held", value: 0n, cash: 0n, holdings: [], expected: [] },
      { name: "all cash", value: 500n, cash: 500n, holdings: [], expected: [["cash", null, 100]] },
      {
        name: "rounding goes to the largest remainders, adding up to 100",
        value: 1000n,
        cash: 334n,
        holdings: [{ symbol: "NVDA", value: 333n }, { symbol: "AAPL", value: 333n }],
        expected: [["stock", "NVDA", 33], ["stock", "AAPL", 33], ["cash", null, 34]]
      },
      {
        name: "stocks under 1% together as other",
        value: 10_000n,
        cash: 1_000n,
        holdings: [{ symbol: "NVDA", value: 8_860n }, { symbol: "AAPL", value: 80n }, { symbol: "TSLA", value: 60n }],
        expected: [["stock", "NVDA", 89], ["other", null, 1], ["cash", null, 10]]
      },
      {
        name: "no cash: no cash slice",
        value: 1000n,
        cash: 0n,
        holdings: [{ symbol: "NVDA", value: 1000n }],
        expected: [["stock", "NVDA", 100]]
      }
    ] as const
  )("$name", ({ cash, expected, holdings, value }) => {
    const slices = allocationOf({ value, cash, holdings })
    assert.deepStrictEqual<unknown>(slices.map((slice) => [slice.kind, slice.symbol, slice.percent]), expected)
  })
})
