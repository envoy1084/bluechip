import { Usdc } from "@bluechip/domain/market/Units"
import type { EntitlementKey, EntitlementValue } from "@bluechip/domain/plans/Entitlements"
import type { PlanName } from "@bluechip/domain/plans/Plan"
import type { BillingPeriod } from "@bluechip/domain/plans/Prices"
import { assert, describe, it } from "@effect/vitest"
import {
  breakEvenOf,
  cheapestPlan,
  comparisonRows,
  dollarsText,
  feeRateText,
  monthCosts,
  monthlyPriceOf,
  offerValueText,
  planHighlights,
  planThatLifts,
  priceText,
  savedText
} from "../../../src/lib/planOffers.ts"

const dollars = (amount: number) => Usdc.make(BigInt(amount * 1_000_000))

describe("feeRateText", () => {
  it.each([[30, "0.30%"], [15, "0.15%"], [5, "0.05%"], [0, "0.00%"]] as const)("%s bps", (bps, expected) => {
    assert.strictEqual(feeRateText(bps), expected)
  })
})

describe("dollarsText", () => {
  it.each([[9, "$9"], [7.5, "$7.50"], [1_200, "$1,200"], [0, "$0"]] as const)("$%s", (amount, expected) => {
    assert.strictEqual(dollarsText(dollars(amount)), expected)
  })
})

describe("priceText", () => {
  it.each(
    [
      ["free", "month", "Free"],
      ["free", "year", "Free"],
      ["plus", "month", "$9 a month"],
      ["plus", "year", "$90 a year"],
      ["pro", "month", "$29 a month"],
      ["pro", "year", "$290 a year"]
    ] as const
  )("%s by the %s", (plan, period, expected) => {
    assert.strictEqual(priceText(plan, period), expected)
  })
})

describe("monthlyPriceOf", () => {
  it.each(
    [
      ["free", "month", 0n],
      ["plus", "month", 9_000_000n],
      ["plus", "year", 7_500_000n],
      ["pro", "year", 24_166_666n]
    ] as const
  )("%s by the %s", (plan, period, expected) => {
    assert.strictEqual<bigint>(monthlyPriceOf(plan, period), expected)
  })
})

describe("offerValueText", () => {
  it.each(
    [
      ["trading.feeBps", 30, "0.30%"],
      ["agents.max", 1_000, "1,000"],
      ["gas.sponsoredUsdPerMonth", 5, "$5.00"],
      ["automations.minInterval", 3_600, "Every hour"],
      ["automations.minInterval", 300, "Every 5 minutes"],
      ["automations.minInterval", 60, "Every minute"],
      ["history.chatRetentionDays", 30, "30 days"],
      ["history.chatRetentionDays", 365, "A year"],
      ["history.chatRetentionDays", 36_500, "As long as your account"],
      ["gas.modes", ["sponsored", "usdc"], "Sponsored or your cash"],
      ["assistant.model", "standard", "Standard"],
      ["channels.telegram", true, "Included"],
      ["channels.telegram", false, "Not included"],
      ["assistant.usdPerMonth", false, "By the day"]
    ] as ReadonlyArray<readonly [EntitlementKey, EntitlementValue, string]>
  )("%s at %j", (key, value, expected) => {
    assert.strictEqual(offerValueText(key, value), expected)
  })
})

describe("comparisonRows", () => {
  it("starts with bluechip's fee", () => {
    assert.deepStrictEqual(comparisonRows()[0], {
      key: "trading.feeBps",
      label: "bluechip fee",
      values: { free: "0.30%", plus: "0.15%", pro: "0.05%" }
    })
  })

  it("leaves out the request rate, which nobody feels", () => {
    assert.isFalse(comparisonRows().some((row) => row.key === "rate.class"))
  })
})

describe("planHighlights", () => {
  it("Plus, from the catalog", () => {
    assert.deepStrictEqual(planHighlights("plus"), [
      "5 agents",
      "25 active automations, every 5 minutes at most",
      "$5.00 of sponsored gas a month",
      "The assistant on its standard model, or its quick one when you pick it"
    ])
  })
})

describe("monthCosts", () => {
  it("$10,000 a month, paid by the month", () => {
    assert.deepStrictEqual<ReadonlyArray<object>>(monthCosts(dollars(10_000), "month"), [
      { plan: "free", fees: 30_000_000n, price: 0n, total: 30_000_000n },
      { plan: "plus", fees: 15_000_000n, price: 9_000_000n, total: 24_000_000n },
      { plan: "pro", fees: 5_000_000n, price: 29_000_000n, total: 34_000_000n }
    ])
  })

  it("$10,000 a month, paid by the year", () => {
    assert.deepStrictEqual(monthCosts(dollars(10_000), "year").map((cost) => cost.total), [
      30_000_000n,
      22_500_000n,
      29_166_666n
    ])
  })
})

describe("cheapestPlan", () => {
  it.each(
    [
      [0, "free"],
      [1_000, "free"],
      [6_000, "free"],
      [6_001, "plus"],
      [10_000, "plus"],
      [100_000, "pro"]
    ] as ReadonlyArray<readonly [number, PlanName]>
  )("$%s a month", (traded, expected) => {
    assert.strictEqual(cheapestPlan(monthCosts(dollars(traded), "month")), expected)
  })
})

describe("breakEvenOf", () => {
  it.each(
    [
      ["plus", "free", "month", 6_000_000_000n],
      ["plus", "free", "year", 5_000_000_000n],
      ["pro", "free", "month", 11_600_000_000n],
      ["pro", "plus", "month", 20_000_000_000n],
      ["plus", "plus", "month", null],
      ["plus", "pro", "month", null]
    ] as ReadonlyArray<readonly ["plus" | "pro", PlanName, BillingPeriod, bigint | null]>
  )("%s over %s by the %s", (plan, than, period, expected) => {
    assert.strictEqual<bigint | null>(breakEvenOf(plan, than, period), expected)
  })
})

describe("savedText", () => {
  it.each(
    [
      [10_000, "free", "At what you traded in the last 30 days, Plus would have saved you $6.00 a month."],
      [100_000, "free", "At what you traded in the last 30 days, Pro would have saved you $221.00 a month."],
      [100_000, "plus", "At what you traded in the last 30 days, Pro would have saved you $80.00 a month."],
      [1_000, "free", null],
      [0, "free", null],
      [100_000, "pro", null]
    ] as ReadonlyArray<readonly [number, PlanName, string | null]>
  )("$%s on %s", (traded, current, expected) => {
    assert.strictEqual(savedText(dollars(traded), current), expected)
  })
})

describe("planThatLifts", () => {
  it.each(
    [
      ["agents.max", 2, "plus"],
      ["agents.max", 5, "pro"],
      ["agents.max", 20, null],
      ["agents.max", 10, "pro"],
      ["automations.minInterval", 3_600, "plus"],
      ["automations.minInterval", 300, "pro"],
      ["automations.minInterval", 60, null],
      ["gas.sponsoredUsdPerMonth", 1, "plus"],
      ["channels.telegram", 1, null]
    ] as ReadonlyArray<readonly [EntitlementKey, number, string | null]>
  )("%s at %s", (key, limit, expected) => {
    assert.strictEqual(planThatLifts(key, limit), expected)
  })
})
