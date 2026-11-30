import { Conflict, LimitReached, NotFound } from "@bluechip/domain/Errors"
import { assert, describe, it } from "@effect/vitest"
import { cooldownChoices, saveProblem } from "../../../../../src/features/automations/model/automationText.ts"

describe("saveProblem", () => {
  it.each(
    [
      {
        name: "an ended automation",
        error: new Conflict({ reason: "automationEnded" }),
        expected: "This automation has ended, so it can't change. Set up a new one instead."
      },
      {
        name: "saved twice",
        error: new Conflict({ reason: "requestIdReused" }),
        expected: "This was already saved. Refresh the page to see it."
      },
      {
        name: "its agent gone",
        error: new NotFound({ resource: "agent", id: "agent_1" }),
        expected: "This automation or its agent is gone, so nothing was saved."
      },
      {
        name: "the plan's active automations",
        error: new LimitReached({ key: "automations.maxActive", limit: 10, used: 10, resetsAt: null }),
        expected: "You have 10 active automations, the most your plan allows."
      },
      {
        name: "anything else",
        error: new Error("offline"),
        expected: "We couldn't reach bluechip just now. Nothing changed, so try again."
      }
    ]
  )("$name", ({ error, expected }) => {
    assert.strictEqual(saveProblem(error), expected)
  })
})

describe("cooldownChoices", () => {
  it.each(
    [
      {
        name: "no minimum offers every wait",
        minimumSeconds: 0,
        chosen: 60,
        scheduled: false,
        expected: ["No wait", "15 min", "1 hour", "4 hours", "1 day", "1 week"]
      },
      {
        name: "a 15-minute minimum leaves out no wait",
        minimumSeconds: 15 * 60,
        chosen: 60,
        scheduled: false,
        expected: ["15 min", "1 hour", "4 hours", "1 day", "1 week"]
      },
      {
        name: "a minimum just over 15 minutes leaves out 15 min too",
        minimumSeconds: 15 * 60 + 1,
        chosen: 60,
        scheduled: false,
        expected: ["1 hour", "4 hours", "1 day", "1 week"]
      },
      {
        name: "a wait saved before the minimum stays shown",
        minimumSeconds: 15 * 60,
        chosen: 0,
        scheduled: false,
        expected: ["No wait", "15 min", "1 hour", "4 hours", "1 day", "1 week"]
      },
      {
        name: "a schedule fits every wait",
        minimumSeconds: 15 * 60,
        chosen: 60,
        scheduled: true,
        expected: ["No wait", "15 min", "1 hour", "4 hours", "1 day", "1 week"]
      },
      {
        name: "a wait not in the list is added",
        minimumSeconds: 0,
        chosen: 90,
        scheduled: false,
        expected: ["No wait", "15 min", "1 hour", "4 hours", "1 day", "1 week", "90 min"]
      }
    ]
  )("$name", ({ chosen, expected, minimumSeconds, scheduled }) => {
    assert.deepStrictEqual(cooldownChoices(minimumSeconds, chosen, scheduled).map((option) => option.label), expected)
  })
})
