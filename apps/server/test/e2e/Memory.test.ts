import type { Address, ConversationId, MessageId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { AgentJournal } from "../../src/modules/journal/AgentJournal.ts"
import { Memories } from "../../src/modules/memory/Memories.ts"
import { Recall } from "../../src/modules/memory/Recall.ts"
import { userPlans } from "../../src/modules/plans/tables.ts"
import { Database } from "../../src/platform/db/Database.ts"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_memory"))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("memory", (it) => {
  describe("Memories.remember", () => {
    it.effect("a third memory past a plan of two: the oldest goes to make room", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "memory.maxItems",
            value: 2,
            until: null,
            reason: "A small memory"
          }
        })
        const memories = yield* Memories
        const owner = { id: user.id, account: user.account as Address }
        for (const text of ["Likes chips", "Holds for years", "Never sells at a loss"]) {
          yield* memories.remember(owner, { kind: "preference", text, agentId: null, messageId: null })
        }

        const kept = yield* user.client.assistant.memories({ query: {} })

        assert.deepStrictEqual(kept.map((memory) => memory.text), ["Never sells at a loss", "Holds for years"])
      }))
  })

  describe("Memories.remember, after a paid plan", () => {
    it.effect("Pro ended 5 days ago, Free's count now two: a third memory drops none, within the grace", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        const now = yield* DateTime.now
        // A plan that ended can't be bought through the front door in the past: its assignment is written here.
        yield* (yield* Database).insert(userPlans).values({
          id: crypto.randomUUID(),
          userId: user.id as `user_${string}`,
          plan: "pro",
          version: 1,
          source: "billing",
          reason: null,
          from: DateTime.subtract(now, { days: 35 }),
          until: DateTime.subtract(now, { days: 5 })
        })
        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "memory.maxItems",
            value: 2,
            until: null,
            reason: "A small memory"
          }
        })
        const memories = yield* Memories
        const owner = { id: user.id, account: user.account as Address }
        for (const text of ["Likes chips", "Holds for years", "Never sells at a loss"]) {
          yield* memories.remember(owner, { kind: "preference", text, agentId: null, messageId: null })
        }

        const kept = yield* user.client.assistant.memories({ query: {} })

        assert.strictEqual(kept.length, 3)
      }))
  })

  describe("Memories.forPrompt", () => {
    it.effect("an agent's journal entry matching the message: found by a search, never recalled into a turn", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const owner = { id: user.id, account: user.account as Address }
        const draft = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Picker" as never, template: null, spec: nvdaAgent }
        })
        yield* (yield* AgentJournal).write({
          userId: user.id,
          agentId: draft.agent.id,
          kind: "intent",
          entry: "Bought $50 of Apple within its rules.",
          refs: {}
        })
        const searched = yield* (yield* Recall).search(owner, { text: "buy Apple", limit: 10 }).pipe(
          Effect.repeat({
            until: (hits) => hits.some((hit) => hit.kind === "journal"),
            schedule: Schedule.spaced("100 millis"),
            times: 50
          })
        )

        const turn = yield* (yield* Memories).forPrompt(owner, {
          text: "buy Apple",
          agentId: draft.agent.id,
          conversationId: "conversation_01jd8v4t5m6n7a8q9r0s1t2v3w" as ConversationId,
          messageId: "message_01jd8v4t5m6n7a8q9r0s1t2v3w" as MessageId
        })

        assert.deepStrictEqual(
          [searched.some((hit) => hit.kind === "journal"), turn.recalled.some((hit) => hit.kind === "journal")],
          [true, false]
        )
      }))
  })
})
