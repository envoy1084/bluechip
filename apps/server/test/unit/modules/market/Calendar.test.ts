import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { previousRegularClose } from "../../../../src/modules/market/Calendar.ts"

describe("previousRegularClose", () => {
  it.each([
    { name: "Thursday's session: Wednesday's close", at: "2026-12-03T15:00:00Z", expected: "2026-12-02T21:00:00.000Z" },
    { name: "Thursday's own close: Wednesday's", at: "2026-12-03T21:00:00Z", expected: "2026-12-02T21:00:00.000Z" },
    { name: "Thursday night: Thursday's close", at: "2026-12-04T02:00:00Z", expected: "2026-12-03T21:00:00.000Z" },
    { name: "Monday's session: Friday's close", at: "2026-12-07T15:00:00Z", expected: "2026-12-04T21:00:00.000Z" },
    {
      name: "after Christmas: Christmas Eve's early close",
      at: "2026-12-28T15:00:00Z",
      expected: "2026-12-24T18:00:00.000Z"
    }
  ])("$name", ({ at, expected }) => {
    assert.strictEqual(DateTime.formatIso(previousRegularClose(DateTime.makeUnsafe(at))), expected)
  })
})
