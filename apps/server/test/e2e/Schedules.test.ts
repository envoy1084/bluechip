import { AutomationDraft } from "@bluechip/domain/automations/Automation"
import { DEFAULT_SETTINGS } from "@bluechip/domain/automations/Settings"
import { assert, describe, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { ScheduleWatcher } from "../../src/modules/automations/watchers/ScheduleWatcher.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_schedules"))), {
  excludeTestServices: true, // The fire runs as a workflow on the real clock.
  timeout: "60 seconds"
})("schedules", (it) => {
  describe("ScheduleWatcher.runDue", () => {
    it.effect("a daily notice due, claimed by two runners at once: fired once", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const automation = yield* user.client.automations.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            draft: new AutomationDraft({
              name: "Morning note",
              agentId: null,
              trigger: { type: "schedule", config: { days: [], time: "09:00" as never, timeZone: "UTC" as never } },
              conditions: [],
              action: { type: "notify", config: { message: "Good morning." } },
              settings: DEFAULT_SETTINGS
            } as never)
          }
        })
        const watcher = yield* ScheduleWatcher
        const tomorrow = DateTime.add(yield* DateTime.now, { days: 1, hours: 1 })

        yield* Effect.all([
          watcher.runDue(tomorrow, { userId: user.id }),
          watcher.runDue(tomorrow, { userId: user.id })
        ], {
          concurrency: "unbounded"
        })
        const fired = yield* user.client.automations.automation({ params: { id: automation.id } }).pipe(
          Effect.repeat({
            until: (detail) => detail.runs.length > 0,
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )

        assert.strictEqual(fired.runs.length, 1)
      }))
  })
})
