import { checkHandle } from "@bluechip/chain/ens/Handle"
import { assert, describe, it } from "@effect/vitest"

describe("checkHandle", () => {
  it.each(
    [
      { name: "capitals and spaces: normalised", input: "  Alice ", expected: { handle: "alice", problem: null } },
      { name: "an emoji handle", input: "🔵🔵🔵", expected: { handle: "🔵🔵🔵", problem: null } },
      { name: "a space inside: not a valid name", input: "a b", expected: { handle: "a b", problem: "invalid" } },
      {
        name: "an underscore after the start: invalid",
        input: "al_ice",
        expected: { handle: "al_ice", problem: "invalid" }
      },
      { name: "two labels", input: "alice.eth", expected: { handle: "alice.eth", problem: "dots" } },
      { name: "empty", input: "   ", expected: { handle: "", problem: "tooShort" } },
      { name: "reserved once normalised", input: "UniSwap", expected: { handle: "uniswap", problem: "reserved" } }
    ] as const
  )("$name", ({ expected, input }) => {
    assert.deepStrictEqual(checkHandle(input), expected)
  })
})
