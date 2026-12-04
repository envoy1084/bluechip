import type { Address } from "@bluechip/domain/Ids"
import { Recipient } from "@bluechip/domain/names/Recipient"
import { assert, describe, it } from "@effect/vitest"
import {
  type NameLookup,
  type RecipientInput,
  recipientInput,
  type RecipientView,
  recipientView
} from "../../../../../src/features/funding/model/recipient.ts"

const ADDRESS = "0x91c4000000000000000000000000000000c077aE" as Address

describe("recipientInput", () => {
  it.each<{ readonly name: string; readonly text: string; readonly expected: RecipientInput }>([
    { name: "nothing typed", text: "  ", expected: { _tag: "empty" } },
    { name: "an address", text: ` ${ADDRESS} `, expected: { _tag: "address", address: ADDRESS } },
    {
      name: "an address cut short",
      text: "0x91c4",
      expected: { _tag: "invalid", problem: "That isn't a Base address: 0x and 40 letters or digits." }
    },
    { name: "a bare handle is under bchip.eth", text: "Bob", expected: { _tag: "name", name: "bob.bchip.eth" } },
    { name: "a name elsewhere", text: "Nick.ETH", expected: { _tag: "name", name: "nick.eth" } },
    {
      name: "a name ending in a dot",
      text: "bob.",
      expected: { _tag: "invalid", problem: "That isn't an address or a name. Try 0x… or a name like bob.bchip.eth." }
    },
    {
      name: "spaces inside",
      text: "bob smith",
      expected: { _tag: "invalid", problem: "That isn't an address or a name. Try 0x… or a name like bob.bchip.eth." }
    }
  ])("$name", ({ expected, text }) => {
    assert.deepStrictEqual(recipientInput(text), expected)
  })
})

describe("recipientView", () => {
  const name = { _tag: "name", name: "bob.bchip.eth" } as const
  const resolved = (source: Recipient["source"], bluechip: boolean) =>
    new Recipient({ name: "bob.bchip.eth", address: ADDRESS, source, bluechip })

  it.each<{
    readonly name: string
    readonly input: RecipientInput
    readonly answer: NameLookup["answer"]
    readonly ack: boolean
    readonly expected: RecipientView
  }>([
    {
      name: "empty",
      input: { _tag: "empty" },
      answer: "waiting",
      ack: false,
      expected: { status: "empty", sendable: false }
    },
    {
      name: "an address: sendable at once",
      input: { _tag: "address", address: ADDRESS },
      answer: "waiting",
      ack: false,
      expected: { status: "address", address: ADDRESS, sendable: true }
    },
    {
      name: "a name being looked up",
      input: name,
      answer: "waiting",
      ack: false,
      expected: { status: "resolving", name: "bob.bchip.eth", sendable: false }
    },
    {
      name: "a name with no address",
      input: name,
      answer: "notFound",
      ack: false,
      expected: { status: "noAddress", name: "bob.bchip.eth", sendable: false }
    },
    {
      name: "names couldn't be looked up",
      input: name,
      answer: "unavailable",
      ack: false,
      expected: { status: "unavailable", name: "bob.bchip.eth", sendable: false }
    },
    {
      name: "a bluechip account",
      input: name,
      answer: resolved("base", true),
      ack: false,
      expected: { status: "bluechip", name: "bob.bchip.eth", address: ADDRESS, sendable: true }
    },
    {
      name: "one address for every network",
      input: name,
      answer: resolved("anyChain", false),
      ack: false,
      expected: { status: "anyChain", name: "bob.bchip.eth", address: ADDRESS, sendable: true }
    },
    {
      name: "only an Ethereum address, not yet acknowledged",
      input: name,
      answer: resolved("ethereumOnly", false),
      ack: false,
      expected: { status: "ethereumOnly", name: "bob.bchip.eth", address: ADDRESS, sendable: false }
    },
    {
      name: "only an Ethereum address, acknowledged",
      input: name,
      answer: resolved("ethereumOnly", false),
      ack: true,
      expected: { status: "ethereumOnly", name: "bob.bchip.eth", address: ADDRESS, sendable: true }
    }
  ])("$name", ({ ack, answer, expected, input }) => {
    assert.deepStrictEqual(recipientView(input, { name: "bob.bchip.eth", answer }, ack), expected)
  })

  it("a lookup for an earlier name: still looking", () => {
    assert.deepStrictEqual(
      recipientView(name, { name: "bo.bchip.eth", answer: resolved("base", true) }, false),
      { status: "resolving", name: "bob.bchip.eth", sendable: false }
    )
  })
})
