import { Shares } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import { withShareLimit } from "../../../../../src/features/agents/model/shareLimits.ts"

const TEN = Shares.make(1_000_000_000n)
const FIFTY = Shares.make(5_000_000_000n)

describe("withShareLimit", () => {
  it("a new limit typed at once only: it holds a day too", () => {
    assert.deepStrictEqual(withShareLimit([], ["NVDA", "AAPL"], "AAPL", { perOperation: TEN }), [
      { symbol: "AAPL", perOperation: TEN, perDay: TEN }
    ])
  })

  it("a day's limit raised: the one at once stays", () => {
    assert.deepStrictEqual(
      withShareLimit([{ symbol: "NVDA", perOperation: TEN, perDay: TEN }], ["NVDA"], "NVDA", { perDay: FIFTY }),
      [{ symbol: "NVDA", perOperation: TEN, perDay: FIFTY }]
    )
  })

  it("both cleared: the stock has no limit", () => {
    assert.deepStrictEqual(
      withShareLimit([{ symbol: "NVDA", perOperation: TEN, perDay: FIFTY }], ["NVDA"], "NVDA", {
        perOperation: null,
        perDay: null
      }),
      []
    )
  })

  it("kept in the order of the stocks it trades, dropping stocks it no longer trades", () => {
    assert.deepStrictEqual(
      withShareLimit(
        [{ symbol: "TSLA", perOperation: TEN, perDay: TEN }, { symbol: "AAPL", perOperation: TEN, perDay: TEN }],
        ["NVDA", "AAPL"],
        "NVDA",
        { perDay: FIFTY }
      ),
      [{ symbol: "NVDA", perOperation: FIFTY, perDay: FIFTY }, { symbol: "AAPL", perOperation: TEN, perDay: TEN }]
    )
  })
})
