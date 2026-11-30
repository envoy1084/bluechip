// The panel's plan actions: use a meter's limit up, choose the gas setting, flip bluechip's switches (trading for
// everyone or one stock, sponsored gas, automations, the assistant, Telegram) and make the bundler stop answering.
// The store's reconnect refetches the plan, the banners and every screen that reads them.
import type { GasMode } from "@bluechip/domain/gas/Gas"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { type Meter, METERS } from "@bluechip/domain/plans/Meters"
import { Switch, type SwitchName } from "@bluechip/domain/plans/Switches"
import * as DateTime from "effect/DateTime"
import { type ActionDef, defineAction } from "../../store.ts"
import { ADMIN_ID } from "../../world/plan.ts"
import { limitOf, meterUsed } from "../../world/usage.ts"

/** Uses `meter`'s limit up for this period: what it counted is topped up to the limit. */
export const spendLimit = defineAction("plan.useUp", (world, meter) => {
  const now = Date.now()
  const key = METERS[meter as Meter].limit
  const limit = key === null ? null : limitOf(world, key, now)
  if (limit === null) return
  world.plan.extra[meter as Meter] += Math.max(0, limit - meterUsed(world, meter as Meter, now))
})

/** Starts `meter`'s period afresh as far as the plan slice counts it (the world's own records still count). */
export const freshPeriod = defineAction("plan.fresh", (world, meter) => {
  world.plan.extra[meter as Meter] = 0
})

export const setGasMode = defineAction("plan.gasMode", (world, mode) => {
  world.plan.gasMode = mode as GasMode
})

/** Flips switch `name`: off with `reason`, for `stocks` (comma-separated, empty for everything), or back on. */
export const setSwitch = defineAction("plan.switch", (world, name, on, stocks, reason) => {
  const changed = new Switch({
    name: name as SwitchName,
    on: on === true,
    stocks: on === true || stocks === "" ? [] : String(stocks).split(",") as Array<StockSymbol>,
    reason: on === true ? null : String(reason),
    changedBy: ADMIN_ID,
    changedAt: DateTime.nowUnsafe()
  })
  world.plan.switches = world.plan.switches.map((each) => each.name === name ? changed : each)
})

export const setBundler = defineAction("plan.bundler", (world, healthy) => {
  world.plan.bundlerHealthy = healthy === true
})

export const PLAN_ACTIONS: ReadonlyArray<ActionDef> = [spendLimit, freshPeriod, setGasMode, setSwitch, setBundler].map((
  action
) => action.def)
