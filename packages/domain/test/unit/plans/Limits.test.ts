import { limitSentence } from "@bluechip/domain/plans/Limits"
import { assert, describe, it } from "@effect/vitest"

describe("limitSentence", () => {
  it.each(
    [
      {
        name: "a daily meter",
        limit: { key: "automations.runsPerDay", limit: 50, used: 50, resetsAt: null },
        reset: "01:00",
        expected: "You've used your 50 automation runs today; they reset at 01:00."
      },
      {
        name: "a monthly meter in dollars",
        limit: { key: "gas.sponsoredUsdPerMonth", limit: 2, used: 2.01, resetsAt: null },
        reset: "1 December",
        expected: "You've used your $2.00 of sponsored gas this month; it resets at 1 December."
      },
      {
        name: "a meter without a reset time",
        limit: { key: "exports.perMonth", limit: 5, used: 5, resetsAt: null },
        reset: null,
        expected: "You've used your 5 exports this month."
      },
      {
        name: "a count",
        limit: { key: "agents.max", limit: 3, used: 3, resetsAt: null },
        reset: null,
        expected: "You have 3 agents, the most your plan allows."
      },
      {
        name: "the least time between an automation's runs",
        limit: { key: "automations.minInterval", limit: 900, used: 0, resetsAt: null },
        reset: null,
        expected: "Your plan runs an automation at most every 15 minutes."
      }
    ] as const
  )("$name", ({ expected, limit, reset }) => {
    assert.strictEqual(limitSentence(limit, reset), expected)
  })
})
