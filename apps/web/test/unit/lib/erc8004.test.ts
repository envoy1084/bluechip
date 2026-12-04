import { assert, describe, it } from "@effect/vitest"
import { listingTokenUrl, registryOf, reputationText } from "../../../src/lib/erc8004.ts"

const REGISTRY = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432"

describe("registryOf", () => {
  it.each([
    { name: "Base", ref: `eip155:8453:${REGISTRY}`, expected: { chainId: 8453, address: REGISTRY } },
    { name: "not CAIP-10", ref: REGISTRY, expected: null }
  ])("$name", ({ expected, ref }) => {
    assert.deepStrictEqual(registryOf(ref), expected)
  })
})

describe("listingTokenUrl", () => {
  it.each([
    {
      name: "on Base",
      registry: `eip155:8453:${REGISTRY}`,
      expected: `https://basescan.org/nft/${REGISTRY}/42`
    },
    {
      name: "on Base Sepolia",
      registry: `eip155:84532:${REGISTRY}`,
      expected: `https://sepolia.basescan.org/nft/${REGISTRY}/42`
    },
    { name: "a registry that can't be read", registry: "nonsense", expected: null }
  ])("$name", ({ expected, registry }) => {
    assert.strictEqual(listingTokenUrl({ registry, agentId: "42" }), expected)
  })
})

describe("reputationText", () => {
  it.each([
    { name: "not listed", reputation: null, expected: "No feedback yet" },
    { name: "no ratings", reputation: { count: 0, average: null }, expected: "No feedback yet" },
    { name: "one rating", reputation: { count: 1, average: 4 }, expected: "1 rating, averaging 4" },
    { name: "several", reputation: { count: 7, average: 4.6123 }, expected: "7 ratings, averaging 4.6" }
  ])("$name", ({ expected, reputation }) => {
    assert.strictEqual(reputationText(reputation), expected)
  })
})
