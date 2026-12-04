import { splitEnsName } from "@bluechip/ui/lib/ensName"
import { assert, describe, it } from "@effect/vitest"

describe("splitEnsName", () => {
  it.each([
    { name: "a bluechip name", input: "alice.bchip.eth", expected: { head: "alice", tail: ".bchip.eth" } },
    {
      name: "an agent's, under a person's",
      input: "momentum.alice.bchip.eth",
      expected: { head: "momentum.alice", tail: ".bchip.eth" }
    },
    { name: "a Base name", input: "jesse.base.eth", expected: { head: "jesse", tail: ".base.eth" } },
    { name: "an outside name", input: "averyverylongname.eth", expected: { head: "averyverylongname", tail: ".eth" } },
    { name: "the parent alone", input: "bchip.eth", expected: { head: "bchip", tail: ".eth" } },
    { name: "no dot", input: "alice", expected: { head: "alice", tail: "" } }
  ])("$name", ({ expected, input }) => {
    assert.deepStrictEqual(splitEnsName(input), expected)
  })
})
