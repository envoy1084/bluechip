import { assert, describe, it } from "@effect/vitest"
import { SCOPE_WORDS } from "../../../../../src/features/agents/model/scopeWords.ts"

describe("SCOPE_WORDS", () => {
  it("says each scope and what it costs", () => {
    assert.deepStrictEqual(SCOPE_WORDS, {
      traded: {
        title: "Checks only the stocks it trades",
        line: "Its rules judge each trade by what it moves, so its trades cost about half the gas."
      },
      portfolio: {
        title: "Checks your whole portfolio",
        line: "A rule about your mix or your cash values everything you hold on each trade, which costs more gas."
      }
    })
  })
})
