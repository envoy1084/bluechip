import { assert, describe, it } from "@effect/vitest"
import { isAgentLabel } from "../../../src/lib/agentLabel.ts"

describe("isAgentLabel", () => {
  it.each([
    { name: "an agent's label", text: "momentum.alice", expected: true },
    { name: "a numbered one", text: "momentum-2.alice", expected: true },
    { name: "a handle with emoji", text: "momentum.🦋alice", expected: true },
    { name: "one label alone", text: "alice", expected: false },
    { name: "a space", text: "mo mentum.alice", expected: false },
    { name: "a slash", text: "momentum/alice", expected: false },
    { name: "an empty label", text: "momentum..alice", expected: false }
  ])("$name", ({ expected, text }) => {
    assert.strictEqual(isAgentLabel(text), expected)
  })
})
