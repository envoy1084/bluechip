// An account's public profile in the app's words: what it holds as the mix bar's parts.
import type { AllocationSlice } from "@bluechip/domain/names/Profile"

/** What it holds as the mix bar's parts: each stock by its ticker, the small ones together, then cash. */
export const holdingParts = (
  allocation: ReadonlyArray<AllocationSlice>
): ReadonlyArray<{ readonly id: string; readonly label: string; readonly percent: number }> =>
  allocation.map((slice) =>
    slice.kind === "stock" ?
      { id: slice.symbol ?? "others", label: slice.symbol ?? "Other stocks", percent: slice.percent } :
      slice.kind === "cash" ?
      { id: "cash", label: "Cash", percent: slice.percent } :
      { id: "others", label: "Other stocks", percent: slice.percent }
  )
