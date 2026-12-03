// What the account has used of its plan, counted from the world's own records as the server counts its meters: the
// gas its trades paid (each trade's, decided once it filled, from the gas setting and the sponsored gas left), its
// agents' trades and automation runs today, its exports this month; with the plan slice's `extra` for the rest. And
// what trading reads from it: a limit reached, a switch that stops a trade, who pays a trade's gas.
import { LimitReached, Paused } from "@bluechip/domain/Errors"
import { GasMode, type Payer, payerFor } from "@bluechip/domain/gas/Gas"
import { GasSetting } from "@bluechip/domain/gas/GasSetting"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { type EntitlementKey, ENTITLEMENTS } from "@bluechip/domain/plans/Entitlements"
import { type Meter, METERS, MeterUsage } from "@bluechip/domain/plans/Meters"
import { PLANS, resetsAt, resolve } from "@bluechip/domain/plans/Plan"
import { stops, type Switch, type SwitchName } from "@bluechip/domain/plans/Switches"
import { PlanUsage } from "@bluechip/domain/plans/Usage"
import * as DateTime from "effect/DateTime"
import { planInForce } from "./billing.ts"
import { gasUsdOf, routeOfTrade } from "./market/routes.ts"
import type { World } from "./World.ts"

const startOf = (period: "day" | "month", now: number): number => {
  const date = new Date(now)
  return period === "day" ?
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) :
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
}

/** The plan in force now: the one paid for, else Free. */
export const planOf = (world: World, now: number) =>
  PLANS.find((plan) => plan.name === planInForce(world.plan.billing, now))!

/** The plan's entitlements with the overrides on top, now. */
export const entitlementsOf = (world: World, now: number) =>
  resolve(planOf(world, now), world.plan.overrides, DateTime.makeUnsafe(now))

/** bluechip's fee on a trade now, in basis points: the plan's rate. */
export const feeBpsOf = (world: World, now: number): number => limitOf(world, "trading.feeBps", now) ?? 0

/** A numeric limit of the plan now (`null`: none). */
export const limitOf = (world: World, key: EntitlementKey, now: number): number | null => {
  const value = entitlementsOf(world, now)[key]
  return typeof value === "number" ? value : null
}

/**
 * Settles the gas of every filled trade that hasn't paid yet, oldest first: what its route cost, sponsored while the
 * month's sponsored gas lasts (and the gas setting and sponsorship allow it), else from your cash.
 */
export const settleGas = (world: World, now: number) => {
  const { market } = world
  const unpaid = market.trades
    .filter((record) => record.gas === undefined && record.trade.status === "filled")
    .toSorted((a, b) => (a.trade.settledAt?.epochMilliseconds ?? 0) - (b.trade.settledAt?.epochMilliseconds ?? 0))
  const month = startOf("month", now)

  for (const record of unpaid) {
    const intent = market.intents.find((candidate) => candidate.intent.tradeId === record.trade.id)
    const leg = intent?.intent.leg ??
      (record.trade.side === "buy" ?
        { symbol: record.trade.symbol, side: "buy" as const, amount: { usdc: record.trade.usdc } } :
        { symbol: record.trade.symbol, side: "sell" as const, amount: { shares: record.trade.shares } })
    const plan = intent?.plan ?? routeOfTrade(market, record.trade, leg)
    const usd = plan === null ? 0.03 : Math.max(0.005, gasUsdOf(market, plan, now))
    const settled = record.trade.settledAt?.epochMilliseconds ?? now
    // Before this month, sponsored: what's left of an old month doesn't matter.
    const payer: Payer = settled < month ? "sponsored" : payerOf(world, now, usd) === "usdc" ? "usdc" : "sponsored"
    record.gas = { usd, payer }
  }
}

/** Who would pay an operation of `usd` in gas now: sponsored, your cash, or nobody yet (it waits). */
export const payerOf = (world: World, now: number, usd: number): Payer | "wait" => {
  const limit = limitOf(world, "gas.sponsoredUsdPerMonth", now) ?? 0
  const sponsoring = !stopsNow(world, "sponsorship", [])
  const offered = entitlementsOf(world, now)["gas.modes"]
  return payerFor("trade", world.plan.gasMode, {
    sponsoredLeft: sponsoring && meterUsed(world, "gas.sponsoredUsd", now, false) + usd <= limit,
    usdcAllowed: Array.isArray(offered) && offered.includes("usdc")
  })
}

/** What `meter` counted this period now. */
export const meterUsed = (world: World, meter: Meter, now: number, settle = true): number => {
  if (settle) settleGas(world, now)
  const key = METERS[meter].limit
  const since = startOf(key === null ? "month" : ENTITLEMENTS[key].period ?? "month", now)
  const extra = world.plan.extra[meter]

  switch (meter) {
    case "gas.sponsoredUsd":
    case "gas.usdcUsd": {
      const payer: Payer = meter === "gas.sponsoredUsd" ? "sponsored" : "usdc"
      return extra + world.market.trades.reduce(
        (sum, { gas, trade }) =>
          gas?.payer === payer && (trade.settledAt?.epochMilliseconds ?? 0) >= since ? sum + gas.usd : sum,
        0
      )
    }
    case "intents.agent":
      return extra +
        world.market.intents.filter(({ intent }) =>
          intent.agentId !== null && intent.createdAt.epochMilliseconds >= since
        ).length
    case "automations.runs":
      return extra + world.agents.automations.reduce(
        (sum, record) =>
          sum +
          record.runs.filter((run) =>
            run.outcome !== "skipped" && run.outcome !== "failed" && run.firedAt.epochMilliseconds >= since
          ).length,
        0
      )
    case "exports":
      return extra + world.plan.exports.filter((each) => each.createdAt.epochMilliseconds >= since).length
    default:
      return extra
  }
}

/** The tab's plan and usage now, as `GET /plan` and the admin console's user page read it. */
export const planUsageOf = (world: World, now: number): PlanUsage => {
  const at = DateTime.makeUnsafe(now)
  const entitlements = entitlementsOf(world, now)
  return new PlanUsage({
    plan: planOf(world, now).name,
    version: planOf(world, now).version,
    entitlements,
    overrides: world.plan.overrides,
    meters: (Object.keys(METERS) as ReadonlyArray<Meter>).map((meter) => {
      const key = METERS[meter].limit
      const limit = key === null ? null : entitlements[key]
      return new MeterUsage({
        meter,
        used: Math.round(meterUsed(world, meter, now) * 100) / 100,
        limit: typeof limit === "number" ? limit : null,
        resetsAt: resetsAt(key === null ? "month" : ENTITLEMENTS[key].period ?? "month", at)
      })
    })
  })
}

/** The gas setting now: the mode, the modes the plan offers, and the month's sponsored gas. */
export const gasSettingOf = (world: World, now: number): GasSetting => {
  const offered = entitlementsOf(world, now)["gas.modes"]
  return new GasSetting({
    mode: world.plan.gasMode,
    modes: Array.isArray(offered) && offered.includes("usdc") ? [...GasMode.literals] : ["sponsoredOnly"],
    sponsored: {
      usedUsd: Math.round(meterUsed(world, "gas.sponsoredUsd", now) * 100) / 100,
      limitUsd: limitOf(world, "gas.sponsoredUsdPerMonth", now) ?? 0,
      resetsAt: resetsAt("month", DateTime.makeUnsafe(now))
    }
  })
}

/** The refusal of one more of `meter` now, when its limit is reached. */
export const limitReached = (world: World, meter: Meter, now: number): LimitReached | null => {
  const key = METERS[meter].limit
  if (key === null) return null
  const limit = limitOf(world, key, now)
  const used = meterUsed(world, meter, now)
  if (limit === null || used < limit) return null
  return new LimitReached({
    key,
    limit,
    used,
    resetsAt: resetsAt(ENTITLEMENTS[key].period ?? "month", DateTime.makeUnsafe(now))
  })
}

const switchOf = (world: World, name: SwitchName): Switch => world.plan.switches.find((each) => each.name === name)!

/** Whether switch `name` stops something touching `stocks` now. */
export const stopsNow = (world: World, name: SwitchName, stocks: ReadonlyArray<StockSymbol>): boolean =>
  stops(switchOf(world, name), stocks)

/** The `Paused` refusal of switch `name` for `stocks`, when it stops them. */
export const pausedBy = (world: World, name: SwitchName, stocks: ReadonlyArray<StockSymbol>): Paused | null => {
  const current = switchOf(world, name)
  return stops(current, stocks) ?
    new Paused({ switch: name, stocks: current.stocks, reason: current.reason ?? "Paused by bluechip." }) :
    null
}
