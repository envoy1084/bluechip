import { ActivityItem } from "@bluechip/domain/activity/Activity"
import type { Intent } from "@bluechip/domain/intents/Intent"
import { Price, Shares, Usdc } from "@bluechip/domain/market/Units"
import { Trade } from "@bluechip/domain/trading/Trade"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { activityEntries, entryId, unsentText } from "../../../../../src/features/activity/model/activityEntries.ts"
import { intent } from "../../../../fixtures/intents.ts"

const now = new Date("2026-11-30T12:00:00Z")
const nameOf = (symbol: string) => ({ NVDA: "Nvidia", AAPL: "Apple", MSFT: "Microsoft" })[symbol] ?? symbol

// A filled $50 buy of Nvidia at `at`.
const traded = (id: string, at: string) =>
  ActivityItem.cases.Trade.make({
    trade: new Trade({
      id: id as Trade["id"],
      agentId: null,
      symbol: "NVDA",
      side: "buy",
      status: "filled",
      usdc: Usdc.make(50_000_000n),
      shares: Shares.make(32_000_000n),
      price: Price.make(15_000_000_000n),
      reference: Price.make(15_000_000_000n),
      referenceStatus: "live",
      gapBps: 0,
      txHash: null,
      createdAt: DateTime.makeUnsafe(at),
      settledAt: DateTime.makeUnsafe(at)
    }),
    intentId: null
  })
const waiting = (id: string, at: string): Intent =>
  intent({ id: id as Intent["id"], status: "waiting", createdAt: DateTime.makeUnsafe(at) })

const items = [
  traded("trade_01kbz7m3qa7x48m2q5r9t1v3wa", "2026-11-30T11:00:00Z"),
  traded("trade_01kbz7m3qa7x48m2q5r9t1v3wb", "2026-11-29T09:00:00Z")
]

describe("activityEntries", () => {
  it("a waiting trade sits by time among the items", () => {
    const entries = activityEntries(items, [waiting("intent_01kbz7m3qa7x48m2q5r9t1v3wc", "2026-11-30T10:00:00Z")], {
      kind: "all",
      period: "7d",
      complete: true,
      now
    })

    assert.deepStrictEqual(entries.map(entryId), [
      "trade_01kbz7m3qa7x48m2q5r9t1v3wa",
      "intent_01kbz7m3qa7x48m2q5r9t1v3wc",
      "trade_01kbz7m3qa7x48m2q5r9t1v3wb"
    ])
  })

  it("older pages still to load: one older than the last item waits for them", () => {
    const entries = activityEntries(items, [waiting("intent_01kbz7m3qa7x48m2q5r9t1v3wd", "2026-11-28T10:00:00Z")], {
      kind: "all",
      period: "7d",
      complete: false,
      now
    })

    assert.deepStrictEqual(entries.map(entryId), [
      "trade_01kbz7m3qa7x48m2q5r9t1v3wa",
      "trade_01kbz7m3qa7x48m2q5r9t1v3wb"
    ])
  })

  it("every page loaded: one older than the last item joins", () => {
    const entries = activityEntries(items, [waiting("intent_01kbz7m3qa7x48m2q5r9t1v3wd", "2026-11-28T10:00:00Z")], {
      kind: "all",
      period: "7d",
      complete: true,
      now
    })

    assert.deepStrictEqual(entries.map(entryId), [
      "trade_01kbz7m3qa7x48m2q5r9t1v3wa",
      "trade_01kbz7m3qa7x48m2q5r9t1v3wb",
      "intent_01kbz7m3qa7x48m2q5r9t1v3wd"
    ])
  })

  it("outside the period: left out", () => {
    const entries = activityEntries([], [waiting("intent_01kbz7m3qa7x48m2q5r9t1v3we", "2026-11-20T10:00:00Z")], {
      kind: "trades",
      period: "7d",
      complete: true,
      now
    })

    assert.deepStrictEqual(entries.map(entryId), [])
  })

  it("cash only: no trades join", () => {
    const entries = activityEntries([], [waiting("intent_01kbz7m3qa7x48m2q5r9t1v3wc", "2026-11-30T10:00:00Z")], {
      kind: "cash",
      period: "all",
      complete: true,
      now
    })

    assert.deepStrictEqual(entries.map(entryId), [])
  })
})

describe("unsentText", () => {
  it.each<
    { readonly name: string; readonly intent: Pick<Intent, "leg" | "status" | "decision">; readonly expected: unknown }
  >([
    {
      name: "waiting: its note says why",
      intent: intent({ status: "waiting" }),
      expected: { title: "Buy $50.00 of Nvidia", detail: null }
    },
    {
      name: "blocked by a rule",
      intent: intent({
        status: "blocked",
        decision: { _tag: "Refused", policy: "cashReserve", error: null, stock: null, message: "Too little cash." }
      }),
      expected: {
        title: "Buy $50.00 of Nvidia",
        detail: "Blocked by Cash reserve. Too little cash. Nothing was bought."
      }
    },
    {
      name: "blocked by a plan's limit: its notice says it",
      intent: intent({
        status: "blocked",
        decision: { _tag: "Limited", key: "intents.agentPerDay", limit: 100, resetsAt: null }
      }),
      expected: { title: "Buy $50.00 of Nvidia", detail: "Nothing was bought." }
    },
    {
      name: "blocked by a switch",
      intent: intent({ status: "blocked", decision: { _tag: "Switched", reason: "Base is slow" } }),
      expected: {
        title: "Buy $50.00 of Nvidia",
        detail: "Not sent: bluechip has paused trading for now. Base is slow. Nothing was bought."
      }
    },
    {
      name: "a switch between stocks",
      intent: intent({
        status: "blocked",
        leg: {
          symbol: "AAPL",
          side: "switch",
          to: "NVDA",
          amount: { shares: Shares.make(50_000_000n) }
        } as Intent["leg"],
        decision: null
      }),
      expected: { title: "Switch 0.5 shares of Apple to Nvidia", detail: "Nothing was switched." }
    }
  ])("$name", ({ expected, intent }) => {
    assert.deepStrictEqual(unsentText(intent, nameOf as never), expected)
  })
})
