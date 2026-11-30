import type { UserId } from "@bluechip/domain/Ids"
import { assert, describe, it } from "@effect/vitest"
import { bucketOf } from "../../../../src/platform/eventlog/EventLog.ts"

describe("bucketOf", () => {
  it.each([
    { userId: "user_01jd0000000000000000000000", expected: 14 },
    { userId: "user_01jd0000000000000000000001", expected: 59 },
    { userId: null, expected: 0 }
  ])("$userId", ({ expected, userId }) => {
    assert.strictEqual(bucketOf(userId as UserId | null), expected)
  })
})
