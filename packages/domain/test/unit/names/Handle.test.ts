import { handleProblem, isReserved, suggestHandles } from "@bluechip/domain/names/Handle"
import { assert, describe, it } from "@effect/vitest"

describe("handleProblem", () => {
  it.each(
    [
      { name: "an ordinary handle", label: "alice", expected: null },
      { name: "two characters", label: "al", expected: "tooShort" },
      { name: "three characters", label: "ali", expected: null },
      { name: "twenty characters", label: "a".repeat(20), expected: null },
      { name: "twenty-one characters", label: "a".repeat(21), expected: "tooLong" },
      { name: "three emoji count as three", label: "🔵🔵🔵", expected: null },
      { name: "a dot: two labels", label: "alice.eth", expected: "dots" },
      { name: "a listed stock", label: "nvda", expected: "reserved" },
      { name: "bluechip's own", label: "bluechip", expected: "reserved" }
    ] as const
  )("$name", ({ expected, label }) => {
    assert.strictEqual(handleProblem(label), expected)
  })
})

describe("isReserved", () => {
  it.each(
    [
      { name: "a protocol", label: "uniswap", expected: true },
      { name: "a protocol with a hyphen", label: "uni-swap", expected: true },
      { name: "a protocol with digits", label: "uniswap2", expected: true },
      { name: "a brand with an affix after", label: "coinbasehq", expected: true },
      { name: "a brand with an affix before", label: "getcoinbase", expected: true },
      { name: "a staff word anywhere", label: "alice-support", expected: true },
      { name: "a company", label: "nvidia", expected: true },
      { name: "a public figure", label: "vitalik", expected: true },
      { name: "a person's name", label: "alice", expected: false },
      { name: "a word around a short brand", label: "ethanol", expected: false }
    ] as const
  )("$name", ({ expected, label }) => {
    assert.strictEqual(isReserved(label), expected)
  })
})

describe("suggestHandles", () => {
  it.each(
    [
      { name: "two words", displayName: "Vedant C", count: 4, expected: ["vedant", "vedantc", "vedant-c", "vedant1"] },
      { name: "accents folded", displayName: "José", count: 1, expected: ["jose"] },
      { name: "one short word", displayName: "Al", count: 2, expected: ["al1", "al2"] },
      { name: "no display name", displayName: null, count: 3, expected: [] },
      { name: "only symbols", displayName: "!!!", count: 3, expected: [] }
    ] as const
  )("$name", ({ count, displayName, expected }) => {
    assert.deepStrictEqual(suggestHandles(displayName, count), expected)
  })
})
