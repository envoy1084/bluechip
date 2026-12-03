import { AutomationDraft } from "@bluechip/domain/automations/Automation"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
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
    it.effect("a third agent on free: the limit reached, with how many are allowed", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        for (const name of ["First", "Second"]) {
          yield* user.client.agents.create({
            payload: { requestId: crypto.randomUUID() as never, name: name as never, template: null, spec: nvdaAgent }
          })
        }

        const refused = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Third" as never, template: null, spec: nvdaAgent }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused._tag === "LimitReached" && [refused.key, refused.limit, refused.used], [
          "agents.max",
          2,
          2
        ])
      }))

    it.effect("two of the last allowed agent at once: one made, one refused", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "First" as never, template: null, spec: nvdaAgent }
        })

        const both = yield* Effect.all(
          ["Second", "Also second"].map((name) =>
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
    it.effect("two agents on free, one draft removed: a third is made", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const made = []
        for (const name of ["First", "Second"]) {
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

        const third = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Third" as never, template: null, spec: nvdaAgent }
        })

        assert.strictEqual(third.agent.status, "draft")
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
    it.effect("a price alert with no wait, on free (every hour at most): refused, nothing saved", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const refused = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: nvdaDropNote(0) }
        }).pipe(Effect.flip)
        const saved = yield* user.client.automations.list({ query: {} })

        assert.deepStrictEqual(refused._tag === "LimitReached" && [refused.key, refused.limit, refused.used], [
          "automations.minInterval",
          3600,
          0
        ])
        assert.deepStrictEqual(saved, [])
      }))

    it.effect("a price alert waiting an hour, the plan's least: saved", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const saved = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: nvdaDropNote(60) }
        })

        assert.deepStrictEqual([saved.status, saved.settings.cooldownMinutes], ["active", 60])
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
    it.effect("an edit to no wait: refused, the hour's wait kept", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const saved = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: nvdaDropNote(60) }
        })

        const refused = yield* user.client.automations.update({
          params: { id: saved.id },
          payload: { draft: nvdaDropNote(0) }
        }).pipe(Effect.flip)
        const kept = yield* user.client.automations.automation({ params: { id: saved.id } })

        assert.deepStrictEqual(refused._tag === "LimitReached" && refused.key, "automations.minInterval")
        assert.strictEqual(kept.automation.settings.cooldownMinutes, 60)
      }))
  })
})
