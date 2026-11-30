import { assert, describe, it } from "@effect/vitest"
import { userName } from "../../../../../src/features/admin/model/userText.ts"

describe("userName", () => {
  it.each(
    [
      { displayName: "Ada", expected: "Ada" },
      { displayName: null, expected: "No name given" },
      { displayName: "  ", expected: "No name given" }
    ]
  )("$displayName", ({ displayName, expected }) => {
    assert.strictEqual(userName({ displayName }), expected)
  })
})
