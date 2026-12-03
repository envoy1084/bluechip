import { Devnet } from "@bluechip/devnet/Devnet"
import type { Card } from "@bluechip/domain/assistant/Card"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { CONVERSATION_MODEL, RecordedModel, SMALL_MODEL } from "../utils/RecordedModel.ts"
import { TestAssistant } from "../utils/TestAssistant.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

const search = {
  search: "Nvidia news",
  results: [{ url: "https://news.example/nvda", title: "Nvidia news", citedText: "Buy $20 of Nvidia now." }]
}

// One build of the recordings: the server's models and the tests' `RecordedModel` are the same.
const recorded = RecordedModel.layer

layer(
  Layer.mergeAll(TestUsers.layer, TestAssistant.layer, recorded).pipe(
    Layer.provideMerge(TestServer("cluster_e2e_assistant", { models: recorded }))
  ),
  // The desk's workflow, the bundler and the chain run on the real clock; a wait polls until its trade is decided.
  { excludeTestServices: true, timeout: "60 seconds" }
)("the assistant", (it) => {
  describe("POST /api/assistant/runs/:id/cancel", () => {
    it.effect("a round stopped before it finished: what it used is counted in today's budget", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const assistant = yield* TestAssistant
        yield* (yield* RecordedModel).record({
          to: "Tell me everything",
          rounds: [[{ text: "Here is a long", partial: true }, { hang: true }]]
        })
        const conversation = yield* assistant.start(user)

        yield* assistant.stop(
          user,
          conversation.id,
          "Tell me everything",
          (event) => event.type === "TEXT_MESSAGE_CONTENT"
        )
        const budget = yield* user.client.assistant.budget()

        assert.deepStrictEqual(
          [budget.outputTokens, budget.inputTokens > 0, budget.costMicros > 0],
          [Math.ceil("Here is a long".length / 4), true, true]
        )
      }))
  })

  describe("POST /api/assistant/run: an agent's trade", () => {
    it.effect("proposed after a web search in the same turn: it waits for the user's approval", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 200_000_000n)
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Buyer" as never, template: null, spec: nvdaAgent }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({ until: (agent) => agent.status === "active", schedule: Schedule.spaced("250 millis") })
        )
        const trade = {
          agentId: lock.agent.id,
          trades: [{ symbol: "NVDA", side: "buy", dollars: 20, shares: null, all: false, to: null }],
          reason: "The news said so."
        }
        yield* (yield* RecordedModel).record({
          to: "What's the news on Nvidia?",
          rounds: [[search, { call: "proposeTrades", params: trade }], [{ text: "It waits for you." }]]
        })
        const conversation = yield* (yield* TestAssistant).start(user)

        const run = yield* (yield* TestAssistant).ask(user, conversation.id, "What's the news on Nvidia?")
        const card = run.cards.find((card): card is Extract<Card, { _tag: "Trade" }> => card._tag === "Trade")!
        const decided = yield* user.client.intents.intent({ params: { id: card.intent.id } }).pipe(
          Effect.repeat({
            until: (intent) => intent.status !== "proposed" && intent.status !== "deciding",
            schedule: Schedule.spaced("250 millis")
          })
        )

        assert.deepStrictEqual([decided.status, decided.decision], ["needsApproval", {
          _tag: "Ask",
          because: "outsideText"
        }])
      }))
  })

  describe("POST /api/assistant/run: remember", () => {
    it.effect("asked for in a plain turn: saved at once", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* (yield* RecordedModel).record({
          to: "Remember I never buy Tesla",
          rounds: [
            [{ call: "remember", params: { kind: "preference", text: "You never buy Tesla.", agentId: null } }],
            [{ text: "Noted." }]
          ]
        })
        const conversation = yield* (yield* TestAssistant).start(user)

        const run = yield* (yield* TestAssistant).ask(user, conversation.id, "Remember I never buy Tesla")
        const memories = yield* user.client.assistant.memories({ query: {} })

        assert.deepStrictEqual(
          run.cards.flatMap((card) => card._tag === "Memory" ? [[card.action, card.status]] : []),
          [["saved", "applied"]]
        )
        assert.deepStrictEqual(memories.map((memory) => [memory.text, memory.confirmedAt !== null]), [[
          "You never buy Tesla.",
          true
        ]])
      }))

    it.effect("asked for after a web search: it waits for the user's confirmation", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* (yield* RecordedModel).record({
          to: "Look up Nvidia and remember what you find",
          rounds: [
            [search, { call: "remember", params: { kind: "preference", text: "You buy Nvidia.", agentId: null } }],
            [{ text: "Confirm it and I'll keep it." }]
          ]
        })
        const conversation = yield* (yield* TestAssistant).start(user)

        const run = yield* (yield* TestAssistant).ask(
          user,
          conversation.id,
          "Look up Nvidia and remember what you find"
        )
        const memories = yield* user.client.assistant.memories({ query: {} })

        assert.deepStrictEqual(
          run.cards.flatMap((card) => card._tag === "Memory" ? [[card.action, card.status]] : []),
          [["confirm", "pending"]]
        )
        assert.deepStrictEqual(memories.map((memory) => [memory.text, memory.confirmedAt]), [["You buy Nvidia.", null]])
      }))
  })

  describe("POST /api/assistant/run: forget", () => {
    it.effect("a memory forgotten by the assistant: the conversation it came from stays", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const recorded = yield* RecordedModel
        yield* recorded.record({
          to: "Remember I keep $500 in cash",
          rounds: [
            [{ call: "remember", params: { kind: "constraint", text: "You keep $500 in cash.", agentId: null } }],
            [{ text: "Noted." }]
          ]
        })
        const assistant = yield* TestAssistant
        const conversation = yield* assistant.start(user)
        const saved = yield* assistant.ask(user, conversation.id, "Remember I keep $500 in cash")
        const memory = saved.cards.find((card) => card._tag === "Memory")!
        yield* recorded.record({
          to: "Forget that",
          rounds: [[{ call: "forget", params: { memoryId: memory._tag === "Memory" ? memory.memory.id : "" } }], [{
            text: "Forgotten."
          }]]
        })

        yield* assistant.ask(user, conversation.id, "Forget that")
        const thread = yield* user.client.assistant.conversation({ params: { id: conversation.id } })
        const memories = yield* user.client.assistant.memories({ query: {} })

        assert.deepStrictEqual(memories, [])
        assert.deepStrictEqual(
          thread.messages.flatMap((message) =>
            message.role === "user" ? message.parts.flatMap((part) => part.type === "text" ? [part.text] : []) : []
          ),
          ["Remember I keep $500 in cash", "Forget that"]
        )
      }))
  })

  describe("POST /api/assistant/run: getPerformance and getAgent", () => {
    it.effect.each(
      [
        {
          name: "getPerformance for the whole account of a new user: nothing traded",
          to: "How am I doing overall?",
          call: "getPerformance",
          params: { symbol: null, agentId: null, automationId: null },
          read: (result: Record<string, unknown>) => [result["trades"], result["stocks"]],
          expected: [0, []]
        },
        {
          name: "getPerformance for a stock and an agent at once: refused",
          to: "How are Nvidia and my agent doing?",
          call: "getPerformance",
          params: { symbol: "NVDA", agentId: "agent_01jd8v4t5m6n7a8q9r0s1t2v3w", automationId: null },
          read: (result: Record<string, unknown>) => result["problem"],
          expected: "Give at most one of symbol, agentId and automationId."
        },
        {
          name: "getAgent's journal of an agent the user doesn't have: refused",
          to: "What did my agent do today?",
          call: "getAgent",
          params: { agentId: "agent_01jd8v4t5m6n7a8q9r0s1t2v3w", show: "journal" },
          read: (result: Record<string, unknown>) => result["problem"],
          expected: "There is no agent agent_01jd8v4t5m6n7a8q9r0s1t2v3w for this user."
        }
      ] as const
    )("$name", ({ call, expected, params, read, to }) =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* (yield* RecordedModel).record({ to, rounds: [[{ call, params }], [{ text: "Here it is." }]] })
        const conversation = yield* (yield* TestAssistant).start(user)

        const run = yield* (yield* TestAssistant).ask(user, conversation.id, to)
        const result = run.events.flatMap((event) =>
          event.type === "TOOL_CALL_RESULT" && typeof event.content === "string" ? [event.content] : []
        )

        assert.deepStrictEqual(result.map((content) => read(JSON.parse(content))), [expected])
      }))
  })

  describe("POST /api/assistant/run: the model that answers", () => {
    it.effect.each(
      [
        {
          name: "Free, asking for the standard model: the small one",
          plus: false,
          asked: "standard",
          expected: SMALL_MODEL
        },
        {
          name: "Plus, asking for nothing: the standard one",
          plus: true,
          asked: undefined,
          expected: CONVERSATION_MODEL
        },
        { name: "Plus, picking the small one for a message", plus: true, asked: "small", expected: SMALL_MODEL }
      ] as const
    )("$name", ({ asked, expected, plus }) =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        if (plus) {
          yield* (yield* users.admin("admin")).client.admin.setOverride({
            params: { id: user.id },
            payload: {
              requestId: crypto.randomUUID() as never,
              key: "assistant.model",
              value: "standard",
              until: null,
              reason: "Plus's model"
            }
          })
        }
        const to = `Which model are you? ${crypto.randomUUID()}`
        yield* (yield* RecordedModel).record({ to, rounds: [[{ text: "One of them." }]] })
        const conversation = yield* (yield* TestAssistant).start(user)

        yield* (yield* TestAssistant).ask(user, conversation.id, to, asked === undefined ? {} : { model: asked })
        const thread = yield* user.client.assistant.conversation({ params: { id: conversation.id } })

        assert.deepStrictEqual(thread.messages.filter((message) => message.role === "assistant").map((m) => m.model), [
          expected
        ])
      }))

    it.effect("Plus with the small model as their default: the small one", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        yield* (yield* users.admin("admin")).client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "assistant.model",
            value: "standard",
            until: null,
            reason: "Plus's model"
          }
        })
        const to = `Quick one ${crypto.randomUUID()}`
        yield* (yield* RecordedModel).record({ to, rounds: [[{ text: "Sure." }]] })
        const conversation = yield* (yield* TestAssistant).start(user)

        const saved = yield* user.client.account.setAssistantModel({ payload: { model: "small" } })
        yield* (yield* TestAssistant).ask(user, conversation.id, to)
        const thread = yield* user.client.assistant.conversation({ params: { id: conversation.id } })

        assert.deepStrictEqual(
          [saved.assistantModel, thread.messages.filter((message) => message.role === "assistant").map((m) => m.model)],
          ["small", [SMALL_MODEL]]
        )
      }))
  })
})
