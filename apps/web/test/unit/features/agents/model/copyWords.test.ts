import { assert, describe, it } from "@effect/vitest"
import { copyChangeText, copyName } from "../../../../../src/features/agents/model/copyWords.ts"

describe("copyChangeText", () => {
  it("0x isn't offered here", () => {
    assert.strictEqual(
      copyChangeText({ why: "venueNotOffered" }, { kept: ["pools", "kyber"], notOffered: ["zeroEx"] }),
      "0x isn't offered here, so it trades on Aerodrome and KyberSwap only"
    )
  })

  it("neither aggregator is offered (paper money)", () => {
    assert.strictEqual(
      copyChangeText({ why: "venueNotOffered" }, { kept: ["pools"], notOffered: ["kyber", "zeroEx"] }),
      "KyberSwap and 0x aren't offered here, so it trades on Aerodrome only"
    )
  })

  it("a newer rules engine", () => {
    assert.strictEqual(
      copyChangeText({ why: "newerRulesEngine" }, { kept: [], notOffered: [] }),
      "Same rules, on the latest rules engine"
    )
  })
})

describe("copyName", () => {
  it.each([
    { name: "a short name: capitalised", input: "momentum", max: 40, expected: "Momentum (copy)" },
    { name: "hyphens: words", input: "big-tech", max: 40, expected: "Big tech (copy)" },
    { name: "a name cut to fit", input: "a-long-agent-name", max: 12, expected: "A lon (copy)" }
  ])("$name", ({ expected, input, max }) => {
    assert.strictEqual(copyName(input, max), expected)
  })
})
