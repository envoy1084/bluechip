import { stops, Switch } from "@bluechip/domain/plans/Switches"
import { assert, describe, it } from "@effect/vitest"

describe("stops", () => {
  it.each(
    [
      { name: "a switch that's on stops nothing", on: true, off: [], work: ["NVDA"], expected: false },
      { name: "trading off everywhere stops any trade", on: false, off: [], work: ["NVDA"], expected: true },
      { name: "trading off everywhere stops work naming no stock", on: false, off: [], work: [], expected: true },
      { name: "trading off for NVDA stops a trade of NVDA", on: false, off: ["NVDA"], work: ["NVDA"], expected: true },
      { name: "trading off for NVDA lets AAPL trade", on: false, off: ["NVDA"], work: ["AAPL"], expected: false },
      {
        name: "a switch of AAPL and NVDA stops a trade touching one",
        on: false,
        off: ["NVDA"],
        work: ["AAPL", "NVDA"],
        expected: true
      },
      { name: "trading off for NVDA stops work naming no stock", on: false, off: ["NVDA"], work: [], expected: true }
    ] as const
  )("$name", ({ expected, off, on, work }) => {
    const current = new Switch({
      name: "trading",
      on,
      stocks: off,
      reason: on ? null : "Halted",
      changedBy: null,
      changedAt: null
    })

    assert.strictEqual(stops(current, work), expected)
  })
})
