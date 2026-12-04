import { assert, describe, it } from "@effect/vitest"
import {
  removalAsk,
  removalConflictText,
  removalRowText
} from "../../../../../src/features/settings/model/removalText.ts"

describe("removalAsk", () => {
  it.each(
    [
      { name: "one agent", agents: 1, foreign: 0, title: "Remove your agent?" },
      { name: "three agents", agents: 3, foreign: 0, title: "Remove all 3 agents?" },
      { name: "one foreign session alone", agents: 0, foreign: 1, title: "Remove the session bluechip didn't make?" },
      {
        name: "two foreign sessions alone",
        agents: 0,
        foreign: 2,
        title: "Remove the 2 sessions bluechip didn't make?"
      },
      { name: "agents and a foreign session", agents: 2, foreign: 1, title: "Remove all 2 agents and 1 other session?" }
    ] as const
  )("$name", ({ agents, foreign, title }) => {
    assert.strictEqual(removalAsk(agents, foreign).title, title)
  })
})

describe("removalRowText", () => {
  it.each(
    [
      {
        name: "no foreign session",
        foreign: 0,
        expected: "They can never trade again. Your stocks and cash stay in your account."
      },
      {
        name: "one foreign session",
        foreign: 1,
        expected: "Your account holds a session bluechip didn't make. If you didn't add it yourself, remove it here. " +
          "Your stocks and cash stay in your account."
      }
    ] as const
  )("$name", ({ expected, foreign }) => {
    assert.strictEqual(removalRowText(foreign), expected)
  })
})

describe("removalConflictText", () => {
  it.each([
    {
      name: "nothing left",
      reason: "nothingToRemove",
      expected: "There's nothing left to remove: your agents and other sessions are already gone."
    },
    {
      name: "an agent busy",
      reason: "agentBusy",
      expected: "An agent has another change on its way. Try again once it lands."
    }
  ])("$name", ({ expected, reason }) => {
    assert.strictEqual(removalConflictText(reason), expected)
  })
})
