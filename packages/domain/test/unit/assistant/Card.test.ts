import { type Card, cardAsOf } from "@bluechip/domain/assistant/Card"
import { CardId } from "@bluechip/domain/Ids"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"

describe("cardAsOf", () => {
  const shownAt = DateTime.makeUnsafe("2026-11-01T12:00:00Z")
  const pause = (status: "pending" | "applied"): Extract<Card, { _tag: "AgentControl" }> => ({
    _tag: "AgentControl",
    id: CardId.make("card_01m8wggc3ce6w91gr69fx524qz"),
    action: "pauseAll",
    agentId: null,
    agentName: null,
    status,
    agents: []
  })

  it.each(
    [
      {
        name: "pending, a second short of 7 days: still pending",
        status: "pending",
        now: "2026-11-08T11:59:59Z",
        expected: "pending"
      },
      { name: "pending, 7 days on: run out", status: "pending", now: "2026-11-08T12:00:00Z", expected: "expired" },
      { name: "pending, 30 days on: run out", status: "pending", now: "2026-12-01T12:00:00Z", expected: "expired" },
      { name: "applied, 30 days on: applied", status: "applied", now: "2026-12-01T12:00:00Z", expected: "applied" }
    ] as const
  )("$name", ({ expected, now, status }) => {
    const card = cardAsOf(pause(status), shownAt, DateTime.makeUnsafe(now))

    assert.deepStrictEqual(card, { ...pause(status), status: expected })
  })

  it("a card that never waits (research): as it was", () => {
    const research: Card = {
      _tag: "Research",
      id: CardId.make("card_01m8wggc3ce6w91gr87vzd7gj7"),
      query: "Nvidia",
      citations: []
    }

    assert.strictEqual(cardAsOf(research, shownAt, DateTime.makeUnsafe("2027-01-01T00:00:00Z")), research)
  })
})
