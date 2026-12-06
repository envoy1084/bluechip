import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { lastPrice } from "../../../../src/modules/market/LastPrice.ts"

// Anthropic around Friday 4 Dec 2026: closed at $126.00 after $121.05 the day before, then one IEX trade after hours.
const friday = { close: 126, at: "2026-12-04T05:00:00Z" }
const thursday = { close: 121.05, at: "2026-12-03T05:00:00Z" }
const afterHoursTrade = { price: 124.92, at: "2026-12-04T21:54:13Z" }

describe("lastPrice", () => {
  it.each([
    {
      name: "in the regular session: the last trade, against the day before's close",
      now: "2026-12-04T15:00:00Z",
      facts: { latestTrade: { price: 125.5, at: "2026-12-04T14:59:58Z" }, dailyBar: friday, prevDailyBar: thursday },
      expected: { price: 125.5, tradedAt: "2026-12-04T14:59:58Z", previousClose: 121.05 }
    },
    {
      name: "after hours the same day: the official close, not the after-hours trade",
      now: "2026-12-04T22:00:00Z",
      facts: { latestTrade: afterHoursTrade, dailyBar: friday, prevDailyBar: thursday },
      expected: { price: 126, tradedAt: "2026-12-04T21:00:00.000Z", previousClose: 121.05 }
    },
    {
      name: "the weekend: Friday's close",
      now: "2026-12-05T12:00:00Z",
      facts: { latestTrade: afterHoursTrade, dailyBar: friday, prevDailyBar: thursday },
      expected: { price: 126, tradedAt: "2026-12-04T21:00:00.000Z", previousClose: 121.05 }
    },
    {
      name: "before Monday's open, with Monday's bar already open: Friday's close, no change known",
      now: "2026-12-07T13:00:00Z",
      facts: {
        latestTrade: { price: 127, at: "2026-12-07T12:59:00Z" },
        dailyBar: { close: 127, at: "2026-12-07T05:00:00Z" },
        prevDailyBar: friday
      },
      expected: { price: 126, tradedAt: "2026-12-04T21:00:00.000Z", previousClose: null }
    },
    {
      name: "outside the session with no bars: the last trade",
      now: "2026-12-05T12:00:00Z",
      facts: { latestTrade: afterHoursTrade, dailyBar: null, prevDailyBar: null },
      expected: { price: 124.92, tradedAt: "2026-12-04T21:54:13Z", previousClose: null }
    },
    {
      name: "in the session with no trade: nothing",
      now: "2026-12-04T15:00:00Z",
      facts: { latestTrade: null, dailyBar: friday, prevDailyBar: thursday },
      expected: null
    }
  ])("$name", ({ expected, facts, now }) => {
    assert.deepStrictEqual(lastPrice(facts, DateTime.makeUnsafe(now)), expected)
  })
})
