import { assert, describe, it } from "@effect/vitest"
import { nameOnBaseStatus } from "../../../../../src/features/settings/model/nameOnBase.ts"

describe("nameOnBaseStatus", () => {
  it.each(
    [
      ["not offered on this network: no row", "notOffered", false, null],
      ["not offered, even just sent: no row", "notOffered", true, null],
      ["shown", "shown", false, "shown"],
      ["shown once it lands after being sent", "shown", true, "shown"],
      ["not shown", "notShown", false, "notShown"],
      ["sent, not shown yet: showing", "notShown", true, "showing"],
      ["couldn't check", "unknown", false, "unknown"],
      ["couldn't check after sending: showing", "unknown", true, "showing"],
      ["still reading", null, false, "checking"]
    ] as const
  )("%s", (_, read, sent, expected) => {
    assert.strictEqual(nameOnBaseStatus(read, sent), expected)
  })
})
