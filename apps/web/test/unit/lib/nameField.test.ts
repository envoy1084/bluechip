import { assert, describe, it } from "@effect/vitest"
import { nameFieldState } from "../../../src/lib/nameField.ts"

const free = { handle: "alice", problem: null }
const nothing = { current: null, taken: [] }

describe("nameFieldState", () => {
  it("nothing typed: idle", () => {
    assert.deepStrictEqual(
      nameFieldState({
        local: { handle: "", problem: "tooShort" },
        server: { handle: "", answer: "waiting" },
        ...nothing
      }),
      { _tag: "idle" }
    )
  })

  it("a rule broken in the browser: refused before the server is asked", () => {
    assert.deepStrictEqual(
      nameFieldState({
        local: { handle: "al", problem: "tooShort" },
        server: { handle: "", answer: "waiting" },
        ...nothing
      }),
      { _tag: "refused", handle: "al", reason: "tooShort" }
    )
  })

  it("your own handle: yours", () => {
    assert.deepStrictEqual(
      nameFieldState({ local: free, server: { handle: "", answer: "waiting" }, current: "alice", taken: [] }),
      { _tag: "yours", handle: "alice" }
    )
  })

  it("a claim found it taken: taken, whatever the last check said", () => {
    assert.deepStrictEqual(
      nameFieldState({
        local: free,
        server: { handle: "alice", answer: "available" },
        current: null,
        taken: ["alice"]
      }),
      { _tag: "taken", handle: "alice" }
    )
  })

  it("the server's answer is for an earlier handle: checking", () => {
    assert.deepStrictEqual(
      nameFieldState({ local: free, server: { handle: "alic", answer: "available" }, ...nothing }),
      { _tag: "checking", handle: "alice" }
    )
  })

  it("the server still asking: checking", () => {
    assert.deepStrictEqual(
      nameFieldState({ local: free, server: { handle: "alice", answer: "waiting" }, ...nothing }),
      { _tag: "checking", handle: "alice" }
    )
  })

  it("free", () => {
    assert.deepStrictEqual(
      nameFieldState({ local: free, server: { handle: "alice", answer: "available" }, ...nothing }),
      { _tag: "available", handle: "alice" }
    )
  })

  it("taken", () => {
    assert.deepStrictEqual(
      nameFieldState({ local: free, server: { handle: "alice", answer: "taken" }, ...nothing }),
      { _tag: "taken", handle: "alice" }
    )
  })

  it("a rule only the server knows (reserved)", () => {
    assert.deepStrictEqual(
      nameFieldState({
        local: { handle: "nvidia", problem: null },
        server: { handle: "nvidia", answer: "reserved" },
        ...nothing
      }),
      { _tag: "refused", handle: "nvidia", reason: "reserved" }
    )
  })

  it("names can't be reached", () => {
    assert.deepStrictEqual(
      nameFieldState({ local: free, server: { handle: "alice", answer: "unavailable" }, ...nothing }),
      { _tag: "unavailable", handle: "alice" }
    )
  })
})
