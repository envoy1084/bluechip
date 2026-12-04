import { AllocationSlice } from "@bluechip/domain/names/Profile"
import { assert, describe, it } from "@effect/vitest"
import { holdingParts } from "../../../../../src/features/accountProfile/model/profile.ts"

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
