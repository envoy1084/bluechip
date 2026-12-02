import { AutomationDraft } from "@bluechip/domain/automations/Automation"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Stream from "effect/Stream"
import { morningNote, nvdaDropNote } from "../fixtures/Automations.ts"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestModels } from "../utils/TestModels.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_limits", { models: TestModels }))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("limits", (it) => {
  describe("POST /api/agents", () => {
    it.effect("a fourth agent on free: the limit reached, with how many are allowed", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        for (const name of ["First", "Second", "Third"]) {
          yield* user.client.agents.create({
            payload: { requestId: crypto.randomUUID() as never, name: name as never, template: null, spec: nvdaAgent }
          })
        }

        const refused = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Fourth" as never, template: null, spec: nvdaAgent }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused._tag === "LimitReached" && [refused.key, refused.limit, refused.used], [
          "agents.max",
          3,
          3
        ])
      }))

    it.effect("two of the last allowed agent at once: one made, one refused", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        for (const name of ["First", "Second"]) {
          yield* user.client.agents.create({
            payload: { requestId: crypto.randomUUID() as never, name: name as never, template: null, spec: nvdaAgent }
          })
        }

        const both = yield* Effect.all(
          ["Third", "Also third"].map((name) =>
            user.client.agents.create({
              payload: { requestId: crypto.randomUUID() as never, name: name as never, template: null, spec: nvdaAgent }
            }).pipe(Effect.result)
          ),
          { concurrency: "unbounded" }
        )

        assert.deepStrictEqual(both.map((result) => result._tag).sort(), ["Failure", "Success"])
      }))
  })

  describe("POST /api/agents/:id/remove", () => {
    it.effect("three agents on free, one draft removed: a fourth is made", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const made = []
        for (const name of ["First", "Second", "Third"]) {
          made.push(
            yield* user.client.agents.create({
              payload: { requestId: crypto.randomUUID() as never, name: name as never, template: null, spec: nvdaAgent }
            })
          )
        }
        yield* user.client.agents.remove({
          params: { id: made[0]!.agent.id },
          payload: { requestId: crypto.randomUUID() as never }
        })

        const fourth = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Fourth" as never, template: null, spec: nvdaAgent }
        })

        assert.strictEqual(fourth.agent.status, "draft")
      }))
  })

  describe("POST /api/channels/:platform/link-code", () => {
    it.effect("a plan with Telegram switched off: refused, no code", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "channels.telegram",
            value: false,
            until: null,
            reason: "No chats for this account"
          }
        })

        const refused = yield* user.client.channels.linkCode({ params: { platform: "telegram" } }).pipe(Effect.flip)

        assert.deepStrictEqual(refused._tag === "LimitReached" && [refused.key, refused.limit], [
          "channels.telegram",
          0
        ])
      }))

    it.effect("on free: a code to send to the bot", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const code = yield* user.client.channels.linkCode({ params: { platform: "telegram" } })

        assert.match(code.code, /^[A-HJ-NP-Z2-9]{8}$/)
      }))
  })

  describe("POST /api/automations", () => {
    it.effect("a price alert with no wait, on free (every 15 minutes at most): refused, nothing saved", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const refused = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: nvdaDropNote(0) }
        }).pipe(Effect.flip)
        const saved = yield* user.client.automations.list({ query: {} })

        assert.deepStrictEqual(refused._tag === "LimitReached" && [refused.key, refused.limit, refused.used], [
          "automations.minInterval",
          900,
          0
        ])
        assert.deepStrictEqual(saved, [])
      }))

    it.effect("a price alert waiting 15 minutes, the plan's least: saved", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const saved = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: nvdaDropNote(15) }
        })

        assert.deepStrictEqual([saved.status, saved.settings.cooldownMinutes], ["active", 15])
      }))

    it.effect("a daily schedule with no wait: saved, a day apart", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const draft = morningNote(null)

        const saved = yield* user.client.automations.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            draft: new AutomationDraft({ ...draft, settings: { ...draft.settings, cooldownMinutes: 0 } })
          }
        })

        assert.deepStrictEqual([saved.status, saved.settings.cooldownMinutes], ["active", 0])
      }))
  })

  describe("PATCH /api/automations/:id", () => {
    it.effect("an edit to no wait: refused, the 15-minute wait kept", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const saved = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: nvdaDropNote(15) }
        })

        const refused = yield* user.client.automations.update({
          params: { id: saved.id },
          payload: { draft: nvdaDropNote(0) }
        }).pipe(Effect.flip)
        const kept = yield* user.client.automations.automation({ params: { id: saved.id } })

        assert.deepStrictEqual(refused._tag === "LimitReached" && refused.key, "automations.minInterval")
        assert.strictEqual(kept.automation.settings.cooldownMinutes, 15)
      }))
  })

  describe("POST /api/assistant/run", () => {
    it.effect("a second message past a plan of one turn a day: refused, not stored", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "assistant.turnsPerDay",
            value: 1,
            until: null,
            reason: "One reply a day"
          }
        })
        const conversation = yield* user.client.assistant.startConversation({ payload: { agentId: null } })
        const input = (runId: string, text: string) => ({
          threadId: conversation.id,
          runId,
          messages: [{ id: crypto.randomUUID(), role: "user" as const, content: text }],
          tools: [],
          context: []
        })
        const first = yield* user.client.assistant.run({ payload: input(crypto.randomUUID(), "Hello") })
        yield* Stream.runDrain(first.body)

        const refused = yield* user.client.assistant.run({ payload: input(crypto.randomUUID(), "Again") }).pipe(
          Effect.flip
        )
        const thread = yield* user.client.assistant.conversation({ params: { id: conversation.id } })
        const plan = yield* user.client.plans.mine()

        assert.deepStrictEqual(refused._tag === "LimitReached" && [refused.key, refused.limit, refused.used], [
          "assistant.turnsPerDay",
          1,
          1
        ])
        assert.deepStrictEqual(
          thread.messages.filter((message) => message.role === "user").length,
          1
        )
        assert.strictEqual(plan.meters.find((meter) => meter.meter === "assistant.turns")?.used, 1)
      }))

    it.effect("a run sent again with its id: each message counted", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const conversation = yield* user.client.assistant.startConversation({ payload: { agentId: null } })
        const input = {
          threadId: conversation.id,
          runId: crypto.randomUUID(),
          messages: [{ id: crypto.randomUUID(), role: "user" as const, content: "Hello" }],
          tools: [],
          context: []
        }

        yield* Stream.runDrain((yield* user.client.assistant.run({ payload: input })).body)
        yield* Stream.runDrain((yield* user.client.assistant.run({ payload: input })).body)
        const plan = yield* user.client.plans.mine()

        assert.strictEqual(plan.meters.find((meter) => meter.meter === "assistant.turns")?.used, 2)
      }))
  })
})
