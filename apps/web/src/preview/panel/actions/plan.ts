// The panel's plan actions: use a meter's limit up, choose the gas setting, flip bluechip's switches (trading for
// everyone or one stock, sponsored gas, automations, the assistant, Telegram), make the bundler stop answering, and
// put exports in any state.
// The store's reconnect refetches the plan, the banners and every screen that reads them.
import { Export, EXPORT_DAYS } from "@bluechip/domain/exports/Export"
import type { GasMode } from "@bluechip/domain/gas/Gas"
import type { ExportId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { type Meter, METERS } from "@bluechip/domain/plans/Meters"
import { Switch, type SwitchName } from "@bluechip/domain/plans/Switches"
import * as DateTime from "effect/DateTime"
import { type ActionDef, defineAction } from "../../store.ts"
import { previewId } from "../../world/ids.ts"
import { ADMIN_ID, exportFileOf } from "../../world/plan.ts"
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

const EXPORT_STATES = ["building", "ready", "failed", "expired"] as const

/** An export of your trades, as a CSV, in the state the panel picks. */
export type ExportState = typeof EXPORT_STATES[number]

/**
 * An export asked for now (`building`, ready a few seconds later), ready to download, failed, or asked for 9 days ago
 * with its link run out (`expired`).
 */
export const addExport = defineAction("plan.export", (world, value) => {
  const state = EXPORT_STATES.find((each) => each === value) ?? "ready"
  const createdAt = DateTime.subtract(DateTime.nowUnsafe(), { days: state === "expired" ? 9 : 0 })
  const ready = state === "ready" || state === "expired"
  const made = new Export({
    id: previewId("export", 500 + world.plan.exports.length) as ExportId,
    kind: "trades",
    format: "csv",
    taxYear: null,
    status: ready ? "ready" : state,
    url: ready ? exportFileOf("csv") : null,
    expiresAt: ready ? DateTime.add(createdAt, { days: EXPORT_DAYS }) : null,
    createdAt
  })
  world.plan.exports = [made, ...world.plan.exports]
})

export const clearExports = defineAction("plan.clearExports", (world) => {
  world.plan.exports = []
})

export const PLAN_ACTIONS: ReadonlyArray<ActionDef> = [
  spendLimit,
  freshPeriod,
  setGasMode,
  setSwitch,
  setBundler,
  addExport,
  clearExports
].map((action) => action.def)
