import { assert, describe, it } from "@effect/vitest"
import { passkeyProblem } from "../../../src/lib/passkeyProblem.ts"

const named = (name: string) => Object.assign(new Error("prompt"), { name })

describe("passkeyProblem", () => {
  it.each([
    { name: "closed", error: named("NotAllowedError"), expected: { cancelled: true, known: true } },
    {
      name: "aborted, along the cause chain",
      error: { cause: named("AbortError") },
      expected: { cancelled: true, known: true }
    },
    {
      name: "no passkeys in this browser",
      error: named("NotSupportedError"),
      expected: { cancelled: false, known: true }
    },
    { name: "the wrong address", error: named("SecurityError"), expected: { cancelled: false, known: true } },
    { name: "an unusable passkey", error: named("InvalidStateError"), expected: { cancelled: false, known: true } },
    { name: "anything else", error: new Error("network"), expected: { cancelled: false, known: false } }
  ])("$name", ({ error, expected }) => {
    const { cancelled, known } = passkeyProblem(error)
    assert.deepStrictEqual({ cancelled, known }, expected)
  })

  it("says what was left as it was", () => {
    assert.strictEqual(
      passkeyProblem(named("NotAllowedError"), "Nothing was saved.").text,
      "You cancelled Face ID. Nothing was saved."
    )
  })
})
