// An account's public profile in the app's words: what it holds as the mix bar's parts, and since when it's here.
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

/** "On bluechip since March 2026", in the viewer's zone. */
export const sinceText = (since: Date, timeZone: string): string =>
  `On bluechip since ${new Intl.DateTimeFormat("en-GB", { timeZone, month: "long", year: "numeric" }).format(since)}`
