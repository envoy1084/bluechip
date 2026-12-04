import { AllocationSlice } from "@bluechip/domain/names/Profile"
import { assert, describe, it } from "@effect/vitest"
import { holdingParts, sinceText } from "../../../../../src/features/accountProfile/model/profile.ts"

describe("holdingParts", () => {
  it("each stock by its ticker, the rest together, then cash", () => {
    const parts = holdingParts([
      new AllocationSlice({ kind: "stock", symbol: "NVDA", percent: 61 }),
      new AllocationSlice({ kind: "other", symbol: null, percent: 2 }),
      new AllocationSlice({ kind: "cash", symbol: null, percent: 37 })
    ])

    assert.deepStrictEqual(parts, [
      { id: "NVDA", label: "NVDA", percent: 61 },
      { id: "others", label: "Other stocks", percent: 2 },
      { id: "cash", label: "Cash", percent: 37 }
    ])
  })
})

describe("sinceText", () => {
  it.each([
    {
      name: "a month in the viewer's zone",
      since: "2026-03-14T12:00:00Z",
      zone: "UTC",
      expected: "On bluechip since March 2026"
    },
    {
      name: "the last hour of a month, read a month later east of UTC",
      since: "2026-03-31T23:30:00Z",
      zone: "Asia/Kolkata",
      expected: "On bluechip since April 2026"
    }
  ])("$name", ({ expected, since, zone }) => {
    assert.strictEqual(sinceText(new Date(since), zone), expected)
  })
})
