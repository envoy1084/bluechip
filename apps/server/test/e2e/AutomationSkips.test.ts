import { Devnet } from "@bluechip/devnet/Devnet"
import { AutomationDraft } from "@bluechip/domain/automations/Automation"
import { assert, describe, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { AutomationRunner } from "../../src/modules/automations/AutomationRunner.ts"
import { AutomationRuns } from "../../src/modules/automations/AutomationRuns.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { morningNote, morningSale, scheduleFired } from "../fixtures/Automations.ts"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_automation_skips"))), {
  excludeTestServices: true, // The agent's lock lands on the real clock.
  timeout: "60 seconds"
})("a skipped automation run", (it) => {
  describe("AutomationRunner.fire, then GET /api/automations/:id", () => {
    it.effect("the day's runs used up: skipped, with the plan's limit and when it resets", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "automations.runsPerDay",
            value: 0,
            until: null,
            reason: "No runs for this test"
          }
        })
        const automation = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: morningNote(null) }
        })
        const tomorrow = DateTime.add(DateTime.startOf(yield* DateTime.now, "day"), { days: 1 })

        yield* (yield* AutomationRunner).fire(automation.id, "limit:1", scheduleFired)
        const detail = yield* user.client.automations.automation({ params: { id: automation.id } })
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["AutomationSkipped"], limit: 10 })

        assert.deepStrictEqual(detail.runs.map((run) => [run.outcome, run.skip]), [[
          "skipped",
          { _tag: "Limited", key: "automations.runsPerDay", limit: 0, used: 0, resetsAt: tomorrow }
        ]])
        assert.deepStrictEqual(told.map(({ event }) => event._tag === "AutomationSkipped" && event.reason), ["limit"])
      }))

    it.effect("the day's runs used up, an action that only sells: run all the same", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "automations.runsPerDay",
            value: 0,
            until: null,
            reason: "No runs for this test"
          }
        })
        yield* (yield* Devnet).fund(user.account, "NVDA", 10_000_000n)
        const automation = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: morningSale }
        })

        yield* (yield* AutomationRunner).fire(automation.id, "protective:1", scheduleFired)
        const detail = yield* user.client.automations.automation({ params: { id: automation.id } })

        // Your own sale waits for your Face ID: the run asked, nothing counted against the day.
        assert.deepStrictEqual(detail.runs.map((run) => [run.outcome, run.skip]), [["asked", null]])
      }))

    it.effect("an agent's sale with the day's agent trades used up: proposed, counting nothing", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "intents.agentPerDay",
            value: 0,
            until: null,
            reason: "No agent trades for this test"
          }
        })
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Guard" as never, template: null, spec: nvdaAgent }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (agent) => agent.status === "active",
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )
        yield* (yield* Devnet).fund(user.account, "NVDA", 10_000_000n)
        const automation = yield* user.client.automations.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            draft: new AutomationDraft({ ...morningSale, agentId: lock.agent.id })
          }
        })

        yield* (yield* AutomationRunner).fire(automation.id, "guard:1", scheduleFired)
        const detail = yield* user.client.automations.automation({ params: { id: automation.id } })
        const plan = yield* user.client.plans.mine()
        const intent = yield* user.client.intents.intent({ params: { id: detail.runs[0]!.intentIds[0]! } })

        assert.deepStrictEqual(detail.runs.map((run) => run.outcome), ["proposed"])
        assert.notStrictEqual(intent.decision?._tag, "Limited")
        assert.deepStrictEqual(plan.meters.find((meter) => meter.meter === "intents.agent")?.used ?? 0, 0)
      }))

    it.effect("its agent paused: skipped, naming the agent", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Napper" as never, template: null, spec: nvdaAgent }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (agent) => agent.status === "active",
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )
        const automation = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: morningNote(lock.agent.id) }
        })
        yield* user.client.agents.pause({ params: { id: lock.agent.id } })

        yield* (yield* AutomationRunner).fire(automation.id, "paused:1", scheduleFired)
        const detail = yield* user.client.automations.automation({ params: { id: automation.id } })
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["AutomationSkipped"], limit: 10 })

        assert.deepStrictEqual(detail.runs.map((run) => [run.outcome, run.skip]), [[
          "skipped",
          { _tag: "AgentPaused", agentId: lock.agent.id }
        ]])
        assert.deepStrictEqual(told.map(({ event }) => event._tag === "AutomationSkipped" && event.reason), [
          "agentPaused"
        ])
      }))

    it.effect("nothing held it back: it ran, with no skip", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const automation = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: morningNote(null) }
        })

        yield* (yield* AutomationRunner).fire(automation.id, "ran:1", scheduleFired)
        const detail = yield* user.client.automations.automation({ params: { id: automation.id } })

        assert.deepStrictEqual(detail.runs.map((run) => [run.outcome, run.skip]), [["notified", null]])
      }))
  })

  // Switches are global (only Switches.test.ts turns them), so the switch's skip is written as the runner writes it.
  describe("AutomationRuns.finish, then GET /api/automations/:id", () => {
    it.effect("automations switched off: skipped, with the switch and its reason", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const automation = yield* user.client.automations.create({
          payload: { requestId: crypto.randomUUID() as never, draft: morningNote(null) }
        })
        const runs = yield* AutomationRuns
        const started = yield* runs.start({
          automationId: automation.id,
          userId: user.id,
          windowKey: "switched:1",
          trigger: scheduleFired
        })

        yield* runs.finish(started.row.id, {
          outcome: "skipped",
          reason: "bluechip paused automations for now, so nothing was traded.",
          conditions: [],
          intentIds: [],
          skip: { _tag: "Switched", name: "automations", reason: "Back at 14:00 UTC." }
        })
        const detail = yield* user.client.automations.automation({ params: { id: automation.id } })
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["AutomationSkipped"], limit: 10 })

        assert.deepStrictEqual(detail.runs.map((run) => [run.outcome, run.skip]), [[
          "skipped",
          { _tag: "Switched", name: "automations", reason: "Back at 14:00 UTC." }
        ]])
        assert.deepStrictEqual(told.map(({ event }) => event._tag === "AutomationSkipped" && event.reason), ["switch"])
      }))
  })
})
