import { assert, describe, it } from "@effect/vitest"
import { agentLabelState } from "../../../../../src/features/agents/model/agentNameLabel.ts"

describe("agentLabelState", () => {
  const taken = new Set(["momentum.alice"])

  it.each([
    { name: "nothing typed", typed: " ", expected: { _tag: "idle" } },
    { name: "a free label, normalised", typed: "Fast-Mover", expected: { _tag: "available", handle: "fast-mover" } },
    { name: "another agent's", typed: "momentum", expected: { _tag: "taken", handle: "momentum" } },
    { name: "too short", typed: "ab", expected: { _tag: "refused", handle: "ab", reason: "tooShort" } },
    { name: "a dot makes two labels", typed: "a.bcd", expected: { _tag: "refused", handle: "a.bcd", reason: "dots" } }
  ])("$name", ({ expected, typed }) => {
    assert.deepStrictEqual<unknown>(agentLabelState(typed, "alice", taken), expected)
  })
})
