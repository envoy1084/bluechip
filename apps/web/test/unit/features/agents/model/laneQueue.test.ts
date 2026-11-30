import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { laneTrades } from "../../../../../src/features/agents/model/laneQueue.ts"
import { intent } from "../../../../fixtures/intents.ts"
import { nameOf } from "../../../../fixtures/stockNames.ts"

const now = new Date("2026-11-30T10:05:00Z")

describe("laneTrades", () => {
  it("is empty with nothing in line", () => {
    assert.deepStrictEqual(
      laneTrades([intent({ status: "filled" }), intent({ status: "blocked" })], nameOf, now, "UTC"),
      []
    )
  })

  it("puts the one going out first, then the rest oldest first", () => {
    const trades = laneTrades(
      [
        intent({
          id: "intent_01kbz7m3qa7x48m2q5r9t1v3w1" as never,
          status: "proposed",
          createdAt: DateTime.makeUnsafe("2026-11-30T10:03:00Z")
        }),
        intent({
          id: "intent_01kbz7m3qa7x48m2q5r9t1v3w2" as never,
          status: "deciding",
          createdAt: DateTime.makeUnsafe("2026-11-30T10:01:00Z")
        }),
        intent({
          id: "intent_01kbz7m3qa7x48m2q5r9t1v3w3" as never,
          status: "sending",
          createdAt: DateTime.makeUnsafe("2026-11-30T10:02:00Z")
        })
      ],
      nameOf,
      now,
      "UTC"
    )

    assert.deepStrictEqual(trades.map((trade) => [trade.id, trade.status]), [
      ["intent_01kbz7m3qa7x48m2q5r9t1v3w3", "sending"],
      ["intent_01kbz7m3qa7x48m2q5r9t1v3w2", "queued"],
      ["intent_01kbz7m3qa7x48m2q5r9t1v3w1", "queued"]
    ])
  })

  it.each(
    [
      { name: "confirming", status: "confirming", expected: { status: "confirming" } },
      {
        name: "awaiting approval",
        status: "needsApproval",
        expected: { status: "waiting", detail: "Waiting for your approval." }
      },
      {
        name: "awaiting Face ID",
        status: "awaitingSignature",
        expected: { status: "waiting", detail: "Waiting for your Face ID." }
      }
    ] as const
  )("$name", ({ expected, status }) => {
    const [trade] = laneTrades([intent({ status })], nameOf, now, "UTC")

    assert.deepStrictEqual(trade, {
      id: "intent_01kbz7m3qa7x48m2q5r9t1v3wz",
      title: "Buy $50.00 of Nvidia",
      ...expected
    })
  })

  it("says why a waiting trade waits and when it tries again", () => {
    const [trade] = laneTrades(
      [intent({
        status: "waiting",
        decision: { _tag: "Wait", reason: "unavailable", until: DateTime.makeUnsafe("2026-11-30T10:30:00Z") }
      })],
      nameOf,
      now,
      "UTC"
    )

    assert.deepStrictEqual(trade?.detail, "Base isn't answering right now. Tries again at 10:30.")
  })
})
