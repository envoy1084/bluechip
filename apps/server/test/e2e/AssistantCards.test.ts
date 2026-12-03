import { Address } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as TestClock from "effect/testing/TestClock"
import { Cards } from "../../src/modules/assistant/Cards.ts"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { RecordedModel } from "../utils/RecordedModel.ts"
import { TestAssistant } from "../utils/TestAssistant.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// One build of the recordings: the server's models and the tests' `RecordedModel` are the same.
const recorded = RecordedModel.layer

layer(
  Layer.mergeAll(TestUsers.layer, TestAssistant.layer, recorded).pipe(
    Layer.provideMerge(TestServer("cluster_e2e_assistant_cards", { models: recorded }))
  ),
  { excludeTestServices: true, timeout: "60 seconds" }
)("the assistant's cards", (it) => {
  describe("POST /api/assistant/cards/:id/confirm", () => {
    it.effect("two confirms of one card at once: one applies it, the other is told it was answered", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* (yield* RecordedModel).record({
          to: "Read the news and remember I like Nvidia",
          rounds: [
            [
              { search: "Nvidia", results: [{ url: "https://news.example/nvda", title: "Nvidia" }] },
              { call: "remember", params: { kind: "preference", text: "You like Nvidia.", agentId: null } }
            ],
            [{ text: "Confirm it and I'll keep it." }]
          ]
        })
        const assistant = yield* TestAssistant
        const conversation = yield* assistant.start(user)
        const run = yield* assistant.ask(user, conversation.id, "Read the news and remember I like Nvidia")
        const card = run.cards.find((card) => card._tag === "Memory")!

        const both = yield* Effect.all(
          [1, 2].map(() => user.client.assistant.confirmCard({ params: { id: card.id } }).pipe(Effect.result)),
          { concurrency: "unbounded" }
        )

        assert.deepStrictEqual(
          both.map((result) => result._tag === "Success" ? "applied" : result.failure._tag).sort(),
          ["Conflict", "applied"]
        )
      }))
  })

  describe("Cards.confirm", () => {
    it.effect("a card answered 7 days after it was shown: it ran out, and nothing is applied", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const cards = yield* Cards
        const owner = { id: user.id, account: Address.make(user.account) }
        const shown = yield* cards.create(owner, null, {
          _tag: "AgentControl",
          action: "pauseAll",
          agentId: null,
          agentName: null,
          status: "pending",
          agents: []
        })

        yield* TestClock.adjust("7 days")
        const refused = yield* cards.confirm(owner, shown.id).pipe(Effect.flip)
        const now = yield* cards.find(owner, shown.id)

        assert.strictEqual(refused._tag, "Conflict")
        assert.deepStrictEqual(now, shown._tag === "AgentControl" ? { ...shown, status: "expired" } : shown)
      }).pipe(Effect.provide(TestClock.layer())))
  })

  describe("POST /api/assistant/run: removeAgent", () => {
    it.effect("a draft: nothing removed until the user confirms the card, then it is", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const draft = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Draft" as never, template: null, spec: nvdaAgent }
        })
        const to = `Remove ${draft.agent.id}`
        yield* (yield* RecordedModel).record({
          to,
          rounds: [[{ call: "removeAgent", params: { agentId: draft.agent.id } }], [{ text: "Confirm to remove it." }]]
        })
        const assistant = yield* TestAssistant
        const conversation = yield* assistant.start(user)

        const run = yield* assistant.ask(user, conversation.id, to)
        const card = run.cards.find((card) => card._tag === "AgentControl")!
        const before = yield* user.client.agents.agent({ params: { id: draft.agent.id } })
        yield* user.client.assistant.confirmCard({ params: { id: card.id } })
        const after = yield* user.client.agents.agent({ params: { id: draft.agent.id } }).pipe(
          Effect.map((agent) => agent.status)
        )

        assert.deepStrictEqual(
          [card._tag === "AgentControl" && [card.action, card.status], before.status],
          [["remove", "pending"], "draft"]
        )
        assert.strictEqual(after, "removed")
      }))
  })
})
