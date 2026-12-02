import type { Card } from "@bluechip/domain/assistant/Card"
import type { CardId } from "@bluechip/domain/Ids"
import type { Intent } from "@bluechip/domain/intents/Intent"
import { assert, describe, it } from "@effect/vitest"
import { type BluechipTurn, shownCards } from "../../../../../src/features/assistant/model/thread.ts"
import { intent } from "../../../../fixtures/intents.ts"

describe("shownCards", () => {
  it.each(
    [
      {
        name: "an agent's trades in one step: one card, the others with it",
        legs: [["a", { id: "plan", wave: 0 }, false], ["b", { id: "plan", wave: 0 }, false]],
        expected: [{ id: "card-a", wave: ["intent_01kbz7m3qa7x48m2q5r9t1v3wb"] }]
      },
      {
        name: "two steps of one plan: a card each",
        legs: [["a", { id: "plan", wave: 0 }, false], ["b", { id: "plan", wave: 1 }, false]],
        expected: [{ id: "card-a", wave: [] }, { id: "card-b", wave: [] }]
      },
      {
        name: "trades of no plan: a card each",
        legs: [["a", null, false], ["b", null, false]],
        expected: [{ id: "card-a", wave: [] }, { id: "card-b", wave: [] }]
      },
      {
        name: "your own trades of one plan: a card each, as Face ID sent them",
        legs: [["a", { id: "plan", wave: 0 }, true], ["b", { id: "plan", wave: 0 }, true]],
        expected: [{ id: "card-a", wave: [] }, { id: "card-b", wave: [] }]
      }
    ] as const
  )("$name", ({ expected, legs }) => {
    const cards = legs.map(([key, batch, yours]): { toolCallId: null; card: Card } => ({
      toolCallId: null,
      card: {
        _tag: "Trade",
        id: `card-${key}` as CardId,
        intent: intent({
          id: `intent_01kbz7m3qa7x48m2q5r9t1v3w${key}` as Intent["id"],
          batch,
          ...(yours ? { agentId: null } : {})
        })
      } as Card
    }))
    const turn: BluechipTurn = { _tag: "Bluechip", id: "turn", tools: [], text: "", cards, status: "done", error: null }

    assert.deepStrictEqual(
      shownCards(turn).map(({ card, wave }): { id: string; wave: ReadonlyArray<string> } => ({
        id: card.id,
        wave: wave.map((leg) => leg.id)
      })),
      expected as ReadonlyArray<{ id: string; wave: ReadonlyArray<string> }>
    )
  })
})
