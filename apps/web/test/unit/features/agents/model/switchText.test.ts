import { assert, describe, it } from "@effect/vitest"
import { switchLine } from "../../../../../src/features/agents/model/switchText.ts"

describe("switchLine", () => {
  it.each(
    [
      { direction: "both", expected: "It can also switch one of its stocks for another in one trade, through cash." },
      { direction: "buy", expected: "Only an agent that buys and sells can switch one stock for another." },
      { direction: "sell", expected: "Only an agent that buys and sells can switch one stock for another." },
      { direction: "rebalance", expected: null }
    ] as const
  )("$direction", ({ direction, expected }) => {
    assert.strictEqual(switchLine(direction), expected)
  })
})
