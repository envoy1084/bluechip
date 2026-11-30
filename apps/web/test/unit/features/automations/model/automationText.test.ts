import { Conflict, LimitReached, NotFound } from "@bluechip/domain/Errors"
import { assert, describe, it } from "@effect/vitest"
import { saveProblem } from "../../../../../src/features/automations/model/automationText.ts"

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
