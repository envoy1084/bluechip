// The plans bluechip sells, in words and figures, for the pricing page, the landing and your plan page: each plan's
// price and fee, what it includes from the catalog, what a month's trading costs on each, and when a paid plan pays
// for itself. Every figure is the domain's (`ENTITLEMENTS`, `PRICES`, `feeOn`, `savingsOf`, `breakEven`).
import type { PaidPlan } from "@bluechip/domain/billing/Billing"
import { Usdc } from "@bluechip/domain/market/Units"
import { type EntitlementKey, ENTITLEMENTS, type EntitlementValue } from "@bluechip/domain/plans/Entitlements"
import type { PlanName } from "@bluechip/domain/plans/Plan"
import { type BillingPeriod, PRICES } from "@bluechip/domain/plans/Prices"
import { breakEven, feeOn, savingsOf } from "@bluechip/domain/trading/Fees"
import { formatMoney } from "@bluechip/ui/lib/format"
import { usdcDollars } from "./amounts.ts"
import { entitlementLabel } from "./entitlementWords.ts"

/** Every plan, smallest first. */
export const PLAN_NAMES: ReadonlyArray<PlanName> = ["free", "plus", "pro"]

/** A plan's name as people read it: "Plus". */
export const planTitle = (plan: PlanName): string => plan[0]!.toUpperCase() + plan.slice(1)

/** What each plan is for, in a line. */
export const PLAN_PITCHES: Readonly<Record<PlanName, string>> = {
  free: "Try agents and automations with real money, at bluechip's standard fee.",
  plus: "For a few agents trading every week, at half the fee.",
  pro: "For running many agents and automations, at the lowest fee."
}

/** A plan's fee on each trade, in basis points. */
export const feeBpsOf = (plan: PlanName): number => ENTITLEMENTS["trading.feeBps"][plan]

/** A fee rate as people read it: "0.30%". */
export const feeRateText = (bps: number): string => `${(bps / 100).toFixed(2)}%`

/** Dollars without cents when there are none: "$9", "$7.50", "$1,200". */
export const dollarsText = (usdc: bigint): string => {
  const dollars = usdcDollars(usdc)
  return Number.isInteger(dollars) ? formatMoney(dollars).slice(0, -3) : formatMoney(dollars)
}

/** What a paid plan costs for `period`; `null` for Free. */
export const priceOf = (plan: PlanName, period: BillingPeriod): Usdc | null =>
  plan === "free" ? null : PRICES[plan][period]

/** What a paid plan costs a month, a year's price spread over its twelve: Plus by the year is $7.50 a month. */
export const monthlyPriceOf = (plan: PlanName, period: BillingPeriod): Usdc => {
  if (plan === "free") return Usdc.make(BigInt(0))
  const price = PRICES[plan][period]
  return period === "month" ? price : Usdc.make(price / BigInt(12))
}

/** A plan's price in a line: "Free", "$9 a month", "$90 a year". */
export const priceText = (plan: PlanName, period: BillingPeriod): string => {
  const price = priceOf(plan, period)
  return price === null ? "Free" : `${dollarsText(price)} a ${period}`
}

// Each figure of the comparison as people read it, where the catalog's own words aren't enough.
const MODELS: Readonly<Record<string, string>> = { small: "Quick", standard: "Standard", best: "Best" }
const GAS: Readonly<Record<string, string>> = { sponsored: "sponsored", usdc: "your cash" }

/** One entitlement's value on a plan, as the comparison says it: "0.30%", "Every 5 minutes", "As long as your account". */
export const offerValueText = (key: EntitlementKey, value: EntitlementValue): string => {
  if (typeof value === "boolean") return value ? "Included" : "Not included"
  if (typeof value === "string") return MODELS[value] ?? planTitle(value as PlanName)
  if (typeof value !== "number") {
    const payers = value.map((member) => GAS[member] ?? member).join(" or ")
    return payers[0]!.toUpperCase() + payers.slice(1)
  }
  const entitlement = ENTITLEMENTS[key]
  switch (entitlement.unit) {
    case "bps":
      return feeRateText(value)
    case "usd":
      return formatMoney(value)
    case "seconds": {
      const minutes = Math.round(value / 60)
      return minutes === 60 ? "Every hour" : minutes === 1 ? "Every minute" : `Every ${minutes} minutes`
    }
    case "days":
      return value >= 36_500 ? "As long as your account" : value === 365 ? "A year" : `${value} days`
    default:
      return value.toLocaleString("en-US")
  }
}

// What the comparison leaves out: the request rate is the same everywhere and nobody feels it.
const UNCOMPARED: ReadonlySet<EntitlementKey> = new Set(["rate.class"])

/** One line of the comparison: what it is, and its value on each plan. */
export interface ComparisonRow {
  readonly key: EntitlementKey
  readonly label: string
  readonly values: Readonly<Record<PlanName, string>>
}

/** Every entitlement in the catalog's order, as the comparison table shows it. */
export const comparisonRows = (): ReadonlyArray<ComparisonRow> =>
  (Object.keys(ENTITLEMENTS) as ReadonlyArray<EntitlementKey>).filter((key) => !UNCOMPARED.has(key)).map((key) => ({
    key,
    label: key === "automations.minInterval" ? "How often an automation may run" : entitlementLabel(key),
    values: {
      free: offerValueText(key, ENTITLEMENTS[key].free),
      plus: offerValueText(key, ENTITLEMENTS[key].plus),
      pro: offerValueText(key, ENTITLEMENTS[key].pro)
    }
  }))

const count = (value: number, one: string, many: string) =>
  `${value.toLocaleString("en-US")} ${value === 1 ? one : many}`

/** A plan's card in a few lines, from the catalog: its agents, automations, trades, gas and assistant. */
export const planHighlights = (plan: PlanName): ReadonlyArray<string> => {
  const of = <K extends EntitlementKey>(key: K) => ENTITLEMENTS[key][plan] as number
  return [
    count(of("agents.max"), "agent", "agents"),
    `${count(of("automations.maxActive"), "active automation", "active automations")}, ${
      offerValueText("automations.minInterval", of("automations.minInterval")).toLowerCase()
    } at most`,
    `${count(of("intents.agentPerDay"), "agent trade", "agent trades")} a day`,
    `${formatMoney(of("gas.sponsoredUsdPerMonth"))} of sponsored gas a month`,
    `${count(of("assistant.turnsPerDay"), "assistant reply", "assistant replies")} a day, its ${
      MODELS[ENTITLEMENTS["assistant.model"][plan]]!.toLowerCase()
    } model`
  ]
}

/** What a month's trading of `traded` costs on `plan`: its fees, its price a month, and the two together. */
export interface MonthCost {
  readonly plan: PlanName
  readonly fees: Usdc
  readonly price: Usdc
  readonly total: bigint
}

/**
 * What a month of trading `traded` costs on each plan, paid by `period`: Free's fees, and each paid plan's as Free's
 * less what it saves (`savingsOf`, which takes off its price).
 */
export const monthCosts = (traded: Usdc, period: BillingPeriod): ReadonlyArray<MonthCost> => {
  const free = feeOn(traded, feeBpsOf("free"))
  return PLAN_NAMES.map((plan) => {
    const price = monthlyPriceOf(plan, period)
    const saved = plan === "free" ?
      BigInt(0) :
      savingsOf(traded, { fromBps: feeBpsOf("free"), toBps: feeBpsOf(plan), monthly: price })
    return { plan, fees: feeOn(traded, feeBpsOf(plan)), price, total: free - saved }
  })
}

/** The plan that costs least for a month's `traded`; the smaller one on a tie. */
export const cheapestPlan = (costs: ReadonlyArray<MonthCost>): PlanName =>
  costs.reduce((best, cost) => cost.total < best.total ? cost : best).plan

/** From how much traded a month `plan` costs less than `than`, paid by `period`; `null` when it never does. */
export const breakEvenOf = (plan: PaidPlan, than: PlanName, period: BillingPeriod): Usdc | null =>
  feeBpsOf(plan) >= feeBpsOf(than) ? null : breakEven({
    fromBps: feeBpsOf(than),
    toBps: feeBpsOf(plan),
    monthly: Usdc.make(monthlyPriceOf(plan, period) - monthlyPriceOf(than, period))
  })

/**
 * What the plan that would have saved most at `traded` (a month's) would have saved you on `current`, in a sentence:
 * "At what you traded in the last 30 days, Plus would have saved you $6.00." `null` when no larger plan saves.
 */
export const savedText = (traded: Usdc, current: PlanName): string | null => {
  const best = PLAN_NAMES.filter((plan): plan is PaidPlan => plan !== "free" && feeBpsOf(plan) < feeBpsOf(current))
    .map((plan) => ({
      plan,
      saved: savingsOf(traded, {
        fromBps: feeBpsOf(current),
        toBps: feeBpsOf(plan),
        monthly: Usdc.make(monthlyPriceOf(plan, "month") - monthlyPriceOf(current, "month"))
      })
    }))
    .reduce<{ plan: PaidPlan; saved: bigint } | null>(
      (most, each) => each.saved > (most?.saved ?? BigInt(0)) ? each : most,
      null
    )
  if (best === null) return null
  return `At what you traded in the last 30 days, ${planTitle(best.plan)} would have saved you ${
    formatMoney(usdcDollars(best.saved))
  } a month.`
}

/**
 * The plan that lifts a limit reached at `limit`: the smallest whose value for `key` is higher, so a notice can name
 * it. `null` when no plan allows more.
 */
export const planThatLifts = (key: EntitlementKey, limit: number): PaidPlan | null => {
  const entitlement = ENTITLEMENTS[key]
  // Time between runs is the one limit that a larger plan makes smaller.
  const sooner = key === "automations.minInterval"
  const lifts = (["plus", "pro"] as const).find((plan) => {
    const value = entitlement[plan]
    return typeof value === "number" && (sooner ? value < limit : value > limit)
  })
  return lifts ?? null
}
