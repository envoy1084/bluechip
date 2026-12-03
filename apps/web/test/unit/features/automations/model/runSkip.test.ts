import { RunSkip } from "@bluechip/domain/automations/Run"
import { AgentId } from "@bluechip/domain/Ids"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { runSkipNote } from "../../../../../src/features/automations/model/runSkip.ts"

describe("runSkipNote", () => {
  it("the day's runs used, with when they reset", () => {
    const skip = RunSkip.cases.Limited.make({
      key: "automations.runsPerDay",
      limit: 50,
      used: 50,
      resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
    })

    assert.deepStrictEqual(runSkipNote({ skip }, "UTC"), {
      _tag: "Limited",
      title: "No more automation runs today",
      text: "You've used your 50 automation runs today.",
      resetsAt: "00:00 your time",
      lift: "Plus allows 200 automation runs a day."
    })
  })

  it("a limit that never resets", () => {
    const skip = RunSkip.cases.Limited.make({ key: "automations.runsPerDay", limit: 50, used: 50, resetsAt: null })

    assert.deepStrictEqual(runSkipNote({ skip }, "UTC"), {
      _tag: "Limited",
      title: "No more automation runs today",
      text: "You've used your 50 automation runs today.",
      lift: "Plus allows 200 automation runs a day."
    })
  })

  it("automations switched off, with bluechip's reason", () => {
    const skip = RunSkip.cases.Switched.make({ name: "automations", reason: "Prices are late from our data provider" })

    assert.deepStrictEqual(runSkipNote({ skip }, "UTC"), {
      _tag: "Switched",
      text: "bluechip had paused automations, so it didn't run. Prices are late from our data provider."
    })
  })

  it("automations switched off without a reason", () => {
    const skip = RunSkip.cases.Switched.make({ name: "automations", reason: null })

    assert.deepStrictEqual(runSkipNote({ skip }, "UTC"), {
      _tag: "Switched",
      text: "bluechip had paused automations, so it didn't run."
    })
  })

  it("its agent paused: its sentence says it", () => {
    const skip = RunSkip.cases.AgentPaused.make({ agentId: AgentId.make("agent_01kbz7m3qa7x48m2q5r9t1v3wz") })

    assert.deepStrictEqual(runSkipNote({ skip }, "UTC"), { _tag: "Sentence" })
  })

  it("no skip: its sentence says it", () => {
    assert.deepStrictEqual(runSkipNote({ skip: null }, "UTC"), { _tag: "Sentence" })
  })
})
