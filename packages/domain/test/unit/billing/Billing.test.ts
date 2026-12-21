import { termOf } from "@bluechip/domain/billing/Billing"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"

const at = (iso: string) => DateTime.makeUnsafe(iso)
const now = at("2026-12-16T00:00:00Z")
const plusThisMonth = {
  plan: "plus",
  price: Usdc.make(9_000_000n),
  from: at("2026-12-01T00:00:00Z"),
  until: at("2026-12-31T00:00:00Z")
} as const

describe("termOf", () => {
  it.each(
    [
      {
        name: "Plus for a month on free: from now, a month",
        plan: "plus",
        period: "month",
        paid: null,
        expected: { price: 9_000_000n, credit: 0n, amount: 9_000_000n, from: now, until: at("2027-01-16T00:00:00Z") }
      },
      {
        name: "Pro for a year on free: from now, a year",
        plan: "pro",
        period: "year",
        paid: null,
        expected: {
          price: 290_000_000n,
          credit: 0n,
          amount: 290_000_000n,
          from: now,
          until: at("2027-12-16T00:00:00Z")
        }
      },
      {
        name: "Plus again during Plus: from when it ends, nothing credited",
        plan: "plus",
        period: "month",
        paid: plusThisMonth,
        expected: {
          price: 9_000_000n,
          credit: 0n,
          amount: 9_000_000n,
          from: at("2026-12-31T00:00:00Z"),
          until: at("2027-01-31T00:00:00Z")
        }
      },
      {
        name: "Pro halfway through Plus: from now, half of Plus credited",
        plan: "pro",
        period: "month",
        paid: plusThisMonth,
        expected: {
          price: 29_000_000n,
          credit: 4_500_000n,
          amount: 24_500_000n,
          from: now,
          until: at("2027-01-16T00:00:00Z")
        }
      },
      {
        name: "Plus during Pro: from when Pro ends",
        plan: "plus",
        period: "month",
        paid: { ...plusThisMonth, plan: "pro", price: Usdc.make(29_000_000n) },
        expected: {
          price: 9_000_000n,
          credit: 0n,
          amount: 9_000_000n,
          from: at("2026-12-31T00:00:00Z"),
          until: at("2027-01-31T00:00:00Z")
        }
      },
      {
        name: "Pro after Plus has ended: from now, nothing credited",
        plan: "pro",
        period: "month",
        paid: { ...plusThisMonth, until: at("2026-12-10T00:00:00Z") },
        expected: {
          price: 29_000_000n,
          credit: 0n,
          amount: 29_000_000n,
          from: now,
          until: at("2027-01-16T00:00:00Z")
        }
      },
      {
        name: "a month of Pro on a year of Plus just begun: the credit never past the price",
        plan: "pro",
        period: "month",
        paid: { plan: "plus", price: Usdc.make(90_000_000n), from: now, until: at("2027-12-16T00:00:00Z") },
        expected: {
          price: 29_000_000n,
          credit: 29_000_000n,
          amount: 0n,
          from: now,
          until: at("2027-01-16T00:00:00Z")
        }
      },
      {
        name: "Pro halfway through Plus whose credit an upgrade already took: nothing credited",
        plan: "pro",
        period: "month",
        paid: { ...plusThisMonth, credited: Usdc.make(4_500_000n) },
        expected: {
          price: 29_000_000n,
          credit: 0n,
          amount: 29_000_000n,
          from: now,
          until: at("2027-01-16T00:00:00Z")
        }
      },
      {
        name: "Pro on a month of Plus that hasn't begun: credited at most what it cost",
        plan: "pro",
        period: "month",
        paid: { ...plusThisMonth, from: at("2026-12-20T00:00:00Z"), until: at("2027-01-19T00:00:00Z") },
        expected: {
          price: 29_000_000n,
          credit: 9_000_000n,
          amount: 20_000_000n,
          from: now,
          until: at("2027-01-16T00:00:00Z")
        }
      }
    ] as const
  )("$name", ({ expected, paid, period, plan }) => {
    assert.deepStrictEqual<unknown>(termOf({ plan, period, now, paid }), expected)
  })
})
