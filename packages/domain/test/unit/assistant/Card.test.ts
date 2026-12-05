import { type Card, cardAsOf, describeCard } from "@bluechip/domain/assistant/Card"
import { AgentId, CardId, IntentId } from "@bluechip/domain/Ids"
import { Intent } from "@bluechip/domain/intents/Intent"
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

describe("describeCard", () => {
  const agentTrade = (fields: Pick<Intent, "status" | "decision">): Card => ({
    _tag: "Trade",
    id: CardId.make("card_01m8wggc3ce6w91gr69fx524qz"),
    intent: new Intent({
      id: IntentId.make("intent_01kbz7m3qa7x48m2q5r9t1v3wz"),
      agentId: AgentId.make("agent_01m92bbn21er5vmd9mmgfqch7v"),
      source: "assistant",
      executor: "agent",
      lane: 1,
      leg: { symbol: "NVDA", side: "buy", amount: { usdc: 150_000_000n } } as Intent["leg"],
      reason: "Asked in chat.",
      batch: null,
      route: null,
      tradeId: null,
      expiresAt: null,
      createdAt: DateTime.makeUnsafe("2026-12-05T10:00:00Z"),
      updatedAt: DateTime.makeUnsafe("2026-12-05T10:00:00Z"),
      ...fields
    })
  })

  it.each(
    [
      {
        name: "filled after the user approved it over the agent's largest trade",
        decision: { _tag: "OverLargestTrade", maxPerTrade: 100_000_000n },
        expected: "The user approved it with Face ID, and it is filled (getActivity has the fill)."
      },
      {
        name: "filled within its rules",
        decision: { _tag: "Passes", callGasLimit: 400_000n },
        expected: "It is filled (getActivity has the fill)."
      }
    ] as const
  )("$name", ({ decision, expected }) => {
    const description = describeCard(agentTrade({ status: "filled", decision: decision as Intent["decision"] }))

    assert.isTrue(description.endsWith(expected), description)
  })
})
