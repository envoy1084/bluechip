import { LimitReached } from "@bluechip/domain/Errors"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import {
  liftText,
  LIMIT_TITLES,
  limitedReason,
  limitedText,
  limitNotice,
  limitProblem,
  limitResetText,
  limitText,
  refusalFor
} from "../../../src/lib/limitWords.ts"

describe("LIMIT_TITLES", () => {
  it("names every entitlement", () => {
    assert.deepStrictEqual(LIMIT_TITLES, {
      "trading.feeBps": "Your plan's fee",
      "assistant.model": "Your plan's assistant",
      "agents.max": "No more agents on your plan",
      "automations.maxActive": "No more active automations on your plan",
      "automations.runsPerDay": "No more automation runs today",
      "automations.minInterval": "That's sooner than your plan runs it",
      "intents.agentPerDay": "No more agent trades today",
      "gas.sponsoredUsdPerMonth": "No more sponsored gas this month",
      "gas.modes": "That gas setting isn't on your plan",
      "sessions.installsPerMonth": "No more agent locks this month",
      "assistant.usdPerDay": "The assistant is done for today",
      "assistant.turnsPerDay": "The assistant is done for today",
      "memory.maxItems": "No room for more memories",
      "channels.telegram": "Telegram isn't on your plan",
      "exports.perMonth": "No more exports this month",
      "history.chatRetentionDays": "Older chats aren't kept",
      "rate.class": "That's a lot of requests at once"
    })
  })
})

describe("limitText", () => {
  it.each(
    [
      {
        name: "a daily meter",
        limit: { key: "automations.runsPerDay", limit: 50, used: 50, resetsAt: null },
        expected: "You've used your 50 automation runs today."
      },
      {
        name: "a monthly meter in dollars",
        limit: { key: "gas.sponsoredUsdPerMonth", limit: 2, used: 2, resetsAt: null },
        expected: "You've used your $2.00 of sponsored gas this month."
      },
      {
        name: "a count",
        limit: { key: "agents.max", limit: 3, used: 3, resetsAt: null },
        expected: "You have 3 agents, the most your plan allows."
      },
      {
        name: "the time between runs",
        limit: { key: "automations.minInterval", limit: 900, used: 300, resetsAt: null },
        expected: "Your plan runs an automation at most every 15 min."
      },
      {
        name: "chat history's days",
        limit: { key: "history.chatRetentionDays", limit: 90, used: 120, resetsAt: null },
        expected: "Your plan keeps chat history for 90 days."
      },
      {
        name: "a flag",
        limit: { key: "channels.telegram", limit: 0, used: 0, resetsAt: null },
        expected: "Your plan doesn't include Telegram."
      },
      {
        name: "a gas setting",
        limit: { key: "gas.modes", limit: 0, used: 0, resetsAt: null },
        expected: "Your plan doesn't include that gas setting."
      },
      {
        name: "the request rate",
        limit: { key: "rate.class", limit: 0, used: 0, resetsAt: null },
        expected: "You're sending more requests than your plan allows at once. Try again in a moment."
      }
    ] as const
  )("$name", ({ expected, limit }) => {
    assert.strictEqual(limitText(limit), expected)
  })
})

describe("limitResetText", () => {
  const at = DateTime.makeUnsafe("2026-12-01T00:00:00Z")

  it.each(
    [
      { name: "a daily limit, by its time", key: "automations.runsPerDay", expected: "05:30 your time" },
      { name: "a monthly limit, with its day", key: "exports.perMonth", expected: "Tue 1 Dec, 05:30 your time" }
    ] as const
  )("$name", ({ expected, key }) => {
    assert.strictEqual(limitResetText({ key, resetsAt: at }, "Asia/Kolkata"), expected)
  })

  it("a limit that never resets", () => {
    assert.strictEqual(limitResetText({ key: "agents.max", resetsAt: null }, "UTC"), undefined)
  })
})

describe("limitNotice", () => {
  it("a meter with its reset", () => {
    const notice = limitNotice(
      {
        key: "assistant.turnsPerDay",
        limit: 100,
        used: 100,
        resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
      },
      "UTC"
    )

    assert.deepStrictEqual(notice, {
      title: "The assistant is done for today",
      text: "You've used your 100 assistant replies today.",
      resetsAt: "00:00 your time",
      lift: "Plus allows 150 assistant replies a day."
    })
  })

  it("a count, with no reset", () => {
    const notice = limitNotice({ key: "agents.max", limit: 3, used: 3, resetsAt: null }, "UTC")

    assert.deepStrictEqual(notice, {
      title: "No more agents on your plan",
      text: "You have 3 agents, the most your plan allows.",
      lift: "Plus allows 5 agents."
    })
  })

  it("a limit no plan lifts", () => {
    const notice = limitNotice({ key: "agents.max", limit: 20, used: 20, resetsAt: null }, "UTC")

    assert.deepStrictEqual(notice, {
      title: "No more agents on your plan",
      text: "You have 20 agents, the most your plan allows."
    })
  })
})

describe("liftText", () => {
  it.each(
    [
      ["agents.max", 2, "Plus allows 5 agents."],
      ["agents.max", 5, "Pro allows 20 agents."],
      ["gas.sponsoredUsdPerMonth", 1, "Plus allows $5.00 of sponsored gas a month."],
      ["automations.minInterval", 3_600, "Plus runs an automation every 5 minutes at most."],
      ["history.chatRetentionDays", 30, "Plus keeps chat history for a year."],
      ["exports.perMonth", 100, undefined]
    ] as const
  )("%s at %s", (key, limit, expected) => {
    assert.strictEqual(liftText({ key, limit }), expected)
  })
})

describe("limitedText", () => {
  it.each(
    [
      {
        name: "a daily meter, with its reset",
        decision: {
          _tag: "Limited",
          key: "intents.agentPerDay",
          limit: 100,
          resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
        },
        expected: "Not sent: your plan's limit of 100 agent trades a day is reached. It resets at 05:30 your time."
      },
      {
        name: "a monthly meter in dollars",
        decision: {
          _tag: "Limited",
          key: "gas.sponsoredUsdPerMonth",
          limit: 2,
          resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
        },
        expected: "Not sent: your plan's limit of $2.00 of sponsored gas a month is reached. " +
          "It resets at Tue 1 Dec, 05:30 your time."
      },
      {
        name: "a count, with no reset",
        decision: { _tag: "Limited", key: "agents.max", limit: 3, resetsAt: null },
        expected: "Not sent: your plan's limit of 3 agents is reached."
      }
    ] as const
  )("$name", ({ decision, expected }) => {
    assert.strictEqual(limitedText(decision, "Asia/Kolkata"), expected)
  })
})

describe("limitedReason", () => {
  it("a daily meter in dollars, with its reset", () => {
    const reason = limitedReason(
      {
        _tag: "Limited",
        key: "assistant.usdPerDay",
        limit: 1,
        resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
      },
      "UTC"
    )

    assert.strictEqual(
      reason,
      "Your plan's limit of $1.00 of assistant spending a day is reached. It resets at 00:00 your time."
    )
  })
})

describe("limitProblem", () => {
  it("a meter, with its reset", () => {
    const problem = limitProblem(
      { key: "exports.perMonth", limit: 5, used: 5, resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z") },
      "UTC"
    )

    assert.strictEqual(problem, "You've used your 5 exports this month. It resets at Tue 1 Dec, 00:00 your time.")
  })

  it("a count, with no reset", () => {
    const problem = limitProblem({ key: "agents.max", limit: 3, used: 3, resetsAt: null }, "UTC")

    assert.strictEqual(problem, "You have 3 agents, the most your plan allows.")
  })
})

describe("refusalFor", () => {
  const now = new Date("2026-11-30T10:00:00Z")
  const agents = new LimitReached({ key: "agents.max", limit: 3, used: 3, resetsAt: null })
  const installs = new LimitReached({
    key: "sessions.installsPerMonth",
    limit: 20,
    used: 20,
    resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
  })
  const runs = new LimitReached({
    key: "automations.runsPerDay",
    limit: 50,
    used: 50,
    resetsAt: DateTime.makeUnsafe("2026-11-30T00:00:00Z")
  })

  it("no refusals", () => {
    assert.strictEqual(refusalFor([], ["agents.max"], now), undefined)
  })

  it("a refusal of another form's limit", () => {
    assert.strictEqual(refusalFor([agents], ["exports.perMonth"], now), undefined)
  })

  it("a refusal of one of its limits", () => {
    assert.strictEqual(refusalFor([agents], ["agents.max", "sessions.installsPerMonth"], now), agents)
  })

  it("the latest of its limits", () => {
    assert.strictEqual(refusalFor([agents, installs], ["agents.max", "sessions.installsPerMonth"], now), installs)
  })

  it("a refusal that has reset since", () => {
    assert.strictEqual(refusalFor([runs], ["automations.runsPerDay"], now), undefined)
  })

  it("a refusal resetting at this very moment", () => {
    assert.strictEqual(
      refusalFor([installs], ["sessions.installsPerMonth"], new Date("2026-12-01T00:00:00Z")),
      undefined
    )
  })
})
