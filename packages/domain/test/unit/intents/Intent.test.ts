import { Leg, transition } from "@bluechip/domain/intents/Intent"
import { assert, describe, it } from "@effect/vitest"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"

describe("transition", () => {
  it.each(
    [
      { decision: { _tag: "Limited", key: "intents.agentPerDay", limit: 100, resetsAt: null } },
      { decision: { _tag: "Switched", reason: "Base is down" } }
    ] as const
  )("a $decision._tag decision blocks the intent", ({ decision }) => {
    assert.deepStrictEqual(transition("deciding", { _tag: "Decided", decision }), Result.succeed("blocked"))
  })

  it.each(["sending", "confirming"] as const)("an operation dropped while %s: proposed again", (status) => {
    assert.deepStrictEqual(transition(status, { _tag: "Dropped" }), Result.succeed("proposed"))
  })

  it("a filled intent dropped: refused, it ended", () => {
    assert.deepStrictEqual(
      transition("filled", { _tag: "Dropped" }),
      Result.fail("a filled intent can't be sent again")
    )
  })
})

describe("Leg", () => {
  const decode = Schema.decodeUnknownResult(Schema.toCodecJson(Leg))

  it("decodes a switch of shares to another stock", () => {
    const leg = decode({ symbol: "AAPL", side: "switch", to: "NVDA", amount: { shares: "100000000" } })

    assert.deepStrictEqual<unknown>(
      leg,
      Result.succeed({ symbol: "AAPL", side: "switch", to: "NVDA", amount: { shares: 100_000_000n } })
    )
  })

  it("refuses a switch of dollars", () => {
    assert.isTrue(Result.isFailure(decode({ symbol: "AAPL", side: "switch", to: "NVDA", amount: { usdc: "1" } })))
  })

  it("refuses a switch without the stock it goes to", () => {
    assert.isTrue(Result.isFailure(decode({ symbol: "AAPL", side: "switch", amount: { shares: "1" } })))
  })
})
