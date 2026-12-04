import { AutomationDraft } from "@bluechip/domain/automations/Automation"
import { DEFAULT_SETTINGS } from "@bluechip/domain/automations/Settings"
import { EMPTY_STATE } from "@bluechip/domain/automations/Trigger"
import { MarketPrice } from "@bluechip/domain/market/Market"
import { assert, describe, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { AutomationRunner } from "../../src/modules/automations/AutomationRunner.ts"
import { AutomationRuns } from "../../src/modules/automations/AutomationRuns.ts"
import { Automations } from "../../src/modules/automations/Automations.ts"
import { PriceWatcher } from "../../src/modules/automations/watchers/PriceWatcher.ts"
import { Entitlements } from "../../src/modules/plans/Entitlements.ts"
import { morningNote, nvdaDropNote, scheduleFired } from "../fixtures/Automations.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_automation_runs"))), {
  excludeTestServices: true, // Fires start workflows on the real clock.
  timeout: "60 seconds"
})("automation runs", (it) => {
  describe("AutomationRunner.fire", () => {
    it.effect("two windows at once, an hour's cooldown: one runs, the other waits out the cooldown", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const automation = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: morningNote(null) }
        })
        const runner = yield* AutomationRunner

        yield* Effect.all([
          runner.fire(automation.id, "together:1", scheduleFired),
          runner.fire(automation.id, "together:2", scheduleFired)
        ], { concurrency: "unbounded" })
        const detail = yield* user.client.automations.automation({ params: { id: automation.id } })

        assert.deepStrictEqual(detail.runs.map((run) => run.outcome).sort(), ["notified", "skipped"])
        assert.strictEqual(
          detail.runs.find((run) => run.outcome === "skipped")?.reason,
          "It fired less than its cooldown ago."
        )
        assert.strictEqual(detail.automation.fires, 1)
      }))

    it.effect("no cooldown of its own, run again at once: skipped for the plan's hour", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const automation = yield* user.client.automations.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            draft: new AutomationDraft({ ...morningNote(null), settings: { ...DEFAULT_SETTINGS, cooldownMinutes: 0 } })
          }
        })
        const runner = yield* AutomationRunner

        yield* runner.fire(automation.id, "floor:1", scheduleFired)
        yield* runner.fire(automation.id, "floor:2", scheduleFired)
        const detail = yield* user.client.automations.automation({ params: { id: automation.id } })

        assert.deepStrictEqual(detail.runs.map((run) => [run.outcome, run.reason]), [
          ["skipped", "Your plan runs an automation at most hourly."],
          ["notified", "Good morning."]
        ])
      }))

    it.effect("a run skipped for its cooldown: not counted against the day's runs", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "automations.runsPerDay",
            value: 1,
            until: null,
            reason: "One run for this test"
          }
        })
        const automation = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: morningNote(null) }
        })
        const runner = yield* AutomationRunner

        yield* runner.fire(automation.id, "counted:1", scheduleFired)
        yield* runner.fire(automation.id, "counted:2", scheduleFired)
        const detail = yield* user.client.automations.automation({ params: { id: automation.id } })
        const used = yield* (yield* Entitlements).used(user.id, "automations.runs")

        assert.deepStrictEqual(detail.runs.map((run) => [run.outcome, run.skip]), [["skipped", null], [
          "notified",
          null
        ]])
        assert.strictEqual(used, 1)
      }))

    it.effect("a run that ended before its fire was counted, fired again: counted once", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const automation = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: morningNote(null) }
        })
        const runs = yield* AutomationRuns
        const started = yield* runs.start({
          automationId: automation.id,
          userId: user.id,
          windowKey: "cut:1",
          trigger: scheduleFired
        })
        yield* runs.finish(started.row.id, {
          outcome: "notified",
          reason: "Good morning.",
          conditions: [],
          intentIds: []
        })
        const runner = yield* AutomationRunner

        yield* runner.fire(automation.id, "cut:1", scheduleFired)
        yield* runner.fire(automation.id, "cut:1", scheduleFired)
        const detail = yield* user.client.automations.automation({ params: { id: automation.id } })

        assert.deepStrictEqual(
          [detail.automation.fires, detail.automation.lastFiredAt && DateTime.formatIso(detail.automation.lastFiredAt)],
          [1, DateTime.formatIso(started.row.firedAt)]
        )
      }))
  })

  describe("POST /api/automations", () => {
    it.effect("two at once with one place left: one saved, the other refused", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "automations.maxActive",
            value: 1,
            until: null,
            reason: "One automation for this test"
          }
        })
        const create = user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: morningNote(null) }
        }).pipe(Effect.map(() => "saved"), Effect.catchTag("LimitReached", (refused) => Effect.succeed(refused.key)))

        const outcomes = yield* Effect.all([create, create], { concurrency: "unbounded" })
        const saved = yield* user.client.automations.list({ query: {} })

        assert.deepStrictEqual([...outcomes].sort(), ["automations.maxActive", "saved"])
        assert.strictEqual(saved.length, 1)
      }))
  })

  describe("PriceWatcher.observe", () => {
    const tick = (tradedAt: string) =>
      new MarketPrice({
        symbol: "NVDA" as never,
        price: 9_000_000_000n as never,
        tradedAt: DateTime.makeUnsafe(tradedAt),
        previousClose: 10_000_000_000n as never
      })

    it.effect("Nvidia 10% under its close on a Saturday: left as it was, for the open", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const automation = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: nvdaDropNote(60) }
        })

        yield* (yield* PriceWatcher).observe([tick("2026-11-28T15:00:00Z")], { userId: user.id })
        const state = yield* (yield* Automations).state(automation.id)

        assert.deepStrictEqual(state, EMPTY_STATE)
      }))

    it.effect("the same on a Monday morning in New York: fired for the day", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const automation = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: nvdaDropNote(60) }
        })

        yield* (yield* PriceWatcher).observe([tick("2026-11-30T15:00:00Z")], { userId: user.id })
        const state = yield* (yield* Automations).state(automation.id)

        assert.strictEqual(state.lastWindow, "close:2026-11-30")
      }))
  })
})
