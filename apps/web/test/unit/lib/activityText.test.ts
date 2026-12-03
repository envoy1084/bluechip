import { ActivityItem } from "@bluechip/domain/activity/Activity"
import { Price, Shares, Usdc } from "@bluechip/domain/market/Units"
import { Trade } from "@bluechip/domain/trading/Trade"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { activityTitle } from "../../../src/lib/activityText.ts"

describe("activityTitle", () => {
  it.each(
    [
      {
        name: "a filled buy: what it spent, bluechip's fee included",
        side: "buy",
        status: "filled",
        usdc: 49_850_000n,
        fee: 150_000n,
        expected: "Bought $50.00 of Nvidia"
      },
      {
        name: "a filled sale: what it brought, less bluechip's fee",
        side: "sell",
        status: "filled",
        usdc: 100_000_000n,
        fee: 300_000n,
        expected: "Sold $99.70 of Nvidia"
      },
      {
        name: "a buy on its way",
        side: "buy",
        status: "confirming",
        usdc: 49_850_000n,
        fee: 150_000n,
        expected: "Buying $50.00 of Nvidia"
      }
    ] as const
  )("$name", ({ expected, fee, side, status, usdc }) => {
    const item = ActivityItem.cases.Trade.make({
      trade: new Trade({
        id: "trade_01jd8v4t5m6n7a8q9r0s1t2v3w" as Trade["id"],
        agentId: null,
        symbol: "NVDA",
        side,
        status,
        usdc: Usdc.make(usdc),
        bluechipFee: Usdc.make(fee),
        shares: Shares.make(32_000_000n),
        price: Price.make(15_000_000_000n),
        reference: Price.make(15_000_000_000n),
        referenceStatus: "live",
        gapBps: 0,
        txHash: null,
        createdAt: DateTime.makeUnsafe("2026-12-04T12:00:00Z"),
        settledAt: null
      }),
      intentId: null
    })

    assert.strictEqual(activityTitle(item, new Map([["NVDA", "Nvidia"]])), expected)
  })
})
