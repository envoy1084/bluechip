import { Address } from "@bluechip/domain/Ids"
import { chooseRecipient, fullNameOf, Recipient } from "@bluechip/domain/names/Recipient"
import { assert, describe, it } from "@effect/vitest"

const BASE = Address.make("0x00000000000000000000000000000000000000b5")
const ANY = Address.make("0x00000000000000000000000000000000000000a1")
const ETH = Address.make("0x00000000000000000000000000000000000000e7")

describe("chooseRecipient", () => {
  it.each(
    [
      {
        name: "a Base address: sent there, whatever else it lists",
        input: { name: "vitalik.eth", base: BASE, anyChain: ANY, ethereum: ETH },
        expected: new Recipient({ name: "vitalik.eth", address: BASE, source: "base", bluechip: false })
      },
      {
        name: "a bluechip name with only Ethereum's: the account's, as on Base",
        input: { name: "bob.bchip.eth", base: null, anyChain: null, ethereum: ETH },
        expected: new Recipient({ name: "bob.bchip.eth", address: ETH, source: "base", bluechip: true })
      },
      {
        name: "the default address: any chain",
        input: { name: "nick.eth", base: null, anyChain: ANY, ethereum: ETH },
        expected: new Recipient({ name: "nick.eth", address: ANY, source: "anyChain", bluechip: false })
      },
      {
        name: "only Ethereum's, outside bluechip: flagged",
        input: { name: "nick.eth", base: null, anyChain: null, ethereum: ETH },
        expected: new Recipient({ name: "nick.eth", address: ETH, source: "ethereumOnly", bluechip: false })
      },
      {
        name: "no address at all",
        input: { name: "empty.eth", base: null, anyChain: null, ethereum: null },
        expected: null
      }
    ] as const
  )("$name", ({ expected, input }) => {
    const { name, ...listed } = input
    assert.deepStrictEqual(chooseRecipient(name, listed), expected)
  })
})

describe("fullNameOf", () => {
  it.each(
    [
      { name: "a bare handle: under bchip.eth", typed: "bob", expected: "bob.bchip.eth" },
      { name: "a full name: as typed", typed: "vitalik.eth", expected: "vitalik.eth" },
      { name: "an agent's name: as typed", typed: "momentum.bob.bchip.eth", expected: "momentum.bob.bchip.eth" }
    ] as const
  )("$name", ({ expected, typed }) => {
    assert.strictEqual(fullNameOf(typed), expected)
  })
})
