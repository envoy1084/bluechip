import { agentRegistrationKey, erc7930Address, parseListingRef } from "@bluechip/domain/names/Erc8004"
import { assert, describe, it } from "@effect/vitest"

const REGISTRY = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432"

describe("erc7930Address", () => {
  it.each(
    [
      {
        name: "Ethereum: ENSIP-25's own example",
        chainId: 1,
        expected: "0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432"
      },
      {
        name: "Base: a two-byte chain id",
        chainId: 8453,
        expected: "0x00010000022105148004a169fb4a3325136eb29fa0ceb6d2e539a432"
      },
      {
        name: "Base Sepolia: an odd number of hex digits, padded",
        chainId: 84532,
        expected: "0x0001000003014a34148004a169fb4a3325136eb29fa0ceb6d2e539a432"
      }
    ] as const
  )("$name", ({ chainId, expected }) => {
    assert.strictEqual(erc7930Address(chainId, REGISTRY), expected)
  })
})

describe("agentRegistrationKey", () => {
  it("ENSIP-25's key for agent 167 on Ethereum", () => {
    assert.strictEqual(
      agentRegistrationKey(1, REGISTRY, "167"),
      "agent-registration[0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432][167]"
    )
  })
})

describe("parseListingRef", () => {
  it.each(
    [
      {
        name: "a listing on Base",
        ref: `eip155:8453:${REGISTRY}:42`,
        expected: { chainId: 8453, registry: REGISTRY, agentId: "42" }
      },
      { name: "not a reference", ref: "42", expected: null },
      { name: "an id that isn't a number", ref: `eip155:8453:${REGISTRY}:x`, expected: null }
    ] as const
  )("$name", ({ expected, ref }) => {
    assert.deepStrictEqual(parseListingRef(ref), expected)
  })
})
