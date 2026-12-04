import { notificationOfPlanEnded, notificationOfPlanEnding } from "@bluechip/domain/notifications/Drafts"
import { notificationOfLimit, notificationOfSponsorship } from "@bluechip/domain/notifications/PlanDrafts"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"

describe("notificationOfLimit", () => {
  it.each(
    [
      {
        name: "agent trades a day",
        limit: { key: "intents.agentPerDay", limit: 100 },
        expected: {
          title: "You've reached your agent trades",
          body: "Your plan allows 100 agent trades today; more waits until it resets.",
          dedupeKey: "limit:intents.agentPerDay:2026-11-30"
        }
      },
      {
        name: "exports a month",
        limit: { key: "exports.perMonth", limit: 5 },
        expected: {
          title: "You've reached your exports",
          body: "Your plan allows 5 exports this month; more waits until it resets.",
          dedupeKey: "limit:exports.perMonth:2026-11-30"
        }
      },
      {
        name: "the assistant's dollars a day",
        limit: { key: "assistant.usdPerDay", limit: 1 },
        expected: {
          title: "You've reached your assistant spending",
          body: "Your plan allows $1.00 of assistant spending today; more waits until it resets.",
          dedupeKey: "limit:assistant.usdPerDay:2026-11-30"
        }
      },
      {
        name: "agents, a count",
        limit: { key: "agents.max", limit: 3 },
        expected: {
          title: "You've reached your agents",
          body: "Your plan allows 3 agents.",
          dedupeKey: "limit:agents.max:2026-11-30"
        }
      }
    ] as const
  )("$name", ({ expected, limit }) => {
    const draft = notificationOfLimit(limit, "2026-11-30")

    assert.deepStrictEqual({ title: draft.title, body: draft.body, dedupeKey: draft.dedupeKey }, expected)
  })
})

describe("notificationOfSponsorship", () => {
  it.each([
    { name: "79% used: nothing yet", gas: { usedUsd: 1.58, limitUsd: 2 }, expected: undefined },
    { name: "exactly 80%: told", gas: { usedUsd: 1.6, limitUsd: 2 }, expected: "sponsorship:2026-11" },
    { name: "all of it: told", gas: { usedUsd: 2, limitUsd: 2 }, expected: "sponsorship:2026-11" },
    { name: "no budget at all: nothing", gas: { usedUsd: 0, limitUsd: 0 }, expected: undefined }
  ])("$name", ({ expected, gas }) => {
    assert.strictEqual(notificationOfSponsorship(gas, "2026-11")?.dedupeKey, expected)
  })
})

describe("notificationOfPlanEnding", () => {
  it("a week before Plus ends: when, what Free slows, and what goes 30 days after", () => {
    const draft = notificationOfPlanEnding({
      paymentId: "payment_01",
      plan: "plus",
      until: DateTime.makeUnsafe("2026-12-22T10:00:00Z"),
      days: 7
    })

    assert.deepStrictEqual({ title: draft.title, body: draft.body }, {
      title: "Plus ends in a week",
      body: "It runs until 22 Dec, then you're back on Free, where automations run at most hourly. On 21 Jan, chats " +
        "older than 90 days and all but 100 memories are deleted unless you pay again."
    })
  })
})

describe("notificationOfPlanEnded", () => {
  it("Pro ended: agents keep trading, automations slow, and what goes 30 days after", () => {
    const draft = notificationOfPlanEnded({
      paymentId: "payment_01",
      plan: "pro",
      until: DateTime.makeUnsafe("2026-12-22T10:00:00Z")
    })

    assert.deepStrictEqual({ title: draft.title, body: draft.body }, {
      title: "Pro ended",
      body: "You're on Free now. Your agents keep trading, and automations run at most hourly. On 21 Jan, chats " +
        "older than 90 days and all but 100 memories are deleted unless you pay again."
    })
  })
})
