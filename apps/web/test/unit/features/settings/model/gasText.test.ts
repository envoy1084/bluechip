import { Forbidden, Unavailable } from "@bluechip/domain/Errors"
import { GasSetting } from "@bluechip/domain/gas/GasSetting"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { gasChangeProblem, gasPicker, sponsoredLeftText } from "../../../../../src/features/settings/model/gasText.ts"

describe("gasPicker", () => {
  it("the plan's modes, the month's budget, and its reset day in the viewer's zone", () => {
    assert.deepStrictEqual(
      gasPicker(
        new GasSetting({
          mode: "sponsoredFirst",
          modes: ["sponsoredFirst", "usdcOnly"],
          sponsored: { usedUsd: 0.6, limitUsd: 2, resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z") }
        }),
        "America/New_York"
      ),
      { allowed: ["sponsoredFirst", "usdcOnly"], budget: { used: 0.6, limit: 2 }, resetsAt: "Mon 30 Nov" }
    )
  })
})

describe("sponsoredLeftText", () => {
  it.each(
    [
      { usedUsd: 0, limitUsd: 2, expected: "$2.00 of $2.00 sponsored left this month" },
      { usedUsd: 0.6, limitUsd: 2, expected: "$1.40 of $2.00 sponsored left this month" },
      { usedUsd: 2, limitUsd: 2, expected: "This month's sponsored gas is used up" },
      { usedUsd: 2.3, limitUsd: 2, expected: "This month's sponsored gas is used up" },
      { usedUsd: 0, limitUsd: 0, expected: "Your plan has no sponsored gas" }
    ]
  )("$usedUsd of $limitUsd", ({ expected, limitUsd, usedUsd }) => {
    assert.strictEqual(
      sponsoredLeftText(
        new GasSetting({
          mode: "sponsoredFirst",
          modes: ["sponsoredFirst"],
          sponsored: { usedUsd, limitUsd, resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z") }
        })
      ),
      expected
    )
  })
})

describe("gasChangeProblem", () => {
  it("a mode the plan doesn't offer", () => {
    assert.strictEqual(
      gasChangeProblem(new Forbidden()),
      "Your plan doesn't include that gas setting. Nothing changed."
    )
  })

  it("anything else", () => {
    assert.strictEqual(
      gasChangeProblem(new Unavailable({ dependency: "database", retryAfterSeconds: null })),
      "We couldn't change your gas setting. Nothing changed, so try again."
    )
  })
})
