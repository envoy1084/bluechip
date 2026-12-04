import { assert, describe, it } from "@effect/vitest"
import { withdrawalSearch } from "../../../src/lib/withdrawalSearch.ts"

describe("withdrawalSearch", () => {
  it.each([
    {
      name: "a name and an amount",
      search: { withdrawTo: "bob.bchip.eth", withdrawAmount: "20000000" },
      expected: { withdrawTo: "bob.bchip.eth", withdrawAmount: "20000000" }
    },
    {
      name: "the amount read as a number",
      search: { withdrawTo: "bob", withdrawAmount: 20_000_000 },
      expected: { withdrawTo: "bob", withdrawAmount: "20000000" }
    },
    { name: "no amount: who it goes to alone", search: { withdrawTo: "bob" }, expected: { withdrawTo: "bob" } },
    { name: "no one to send to", search: { withdrawTo: " ", withdrawAmount: "1" }, expected: {} },
    { name: "a zero amount", search: { withdrawTo: "bob", withdrawAmount: "0" }, expected: {} },
    { name: "a fractional amount", search: { withdrawTo: "bob", withdrawAmount: "1.5" }, expected: {} },
    { name: "a negative amount", search: { withdrawTo: "bob", withdrawAmount: -5 }, expected: {} },
    { name: "nothing", search: {}, expected: {} }
  ])("$name", ({ expected, search }) => {
    assert.deepStrictEqual(withdrawalSearch(search), expected)
  })
})
