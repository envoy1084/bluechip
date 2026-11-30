import { assert, describe, it } from "@effect/vitest"
import { switchScope } from "../../../../../src/features/admin/model/switchText.ts"

describe("switchScope", () => {
  it.each(
    [
      { name: "trading", on: true, stocks: [], expected: null },
      { name: "trading", on: false, stocks: [], expected: "Everything" },
      { name: "trading", on: false, stocks: ["NVDA", "TSLA"], expected: "Only NVDA, TSLA" },
      { name: "assistant", on: false, stocks: [], expected: "Everything" }
    ] as const
  )("$name, on: $on, stocks: $stocks", ({ expected, name, on, stocks }) => {
    assert.strictEqual(switchScope({ name, on, stocks: stocks as never }), expected)
  })
})
