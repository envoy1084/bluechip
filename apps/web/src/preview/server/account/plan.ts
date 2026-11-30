// The mock API's plan, gas setting and exports, sized to the scenario: nothing used yet for someone new, some use on
// a typical account, and on a busy one limits near or at their end, an override from support, sponsored gas spent
// and exports in every state. What the tab does counts: an export asked for counts against the month's, builds for a
// few seconds, then is ready to download; a gas setting chosen stays. The admin console reads the same usage.
import { BluechipApi } from "@bluechip/domain/Api"
import { LimitReached, NotFound } from "@bluechip/domain/Errors"
import { Export } from "@bluechip/domain/exports/Export"
import type { GasMode } from "@bluechip/domain/gas/Gas"
import { GasSetting } from "@bluechip/domain/gas/GasSetting"
import type { AdminId, ExportId, OverrideId } from "@bluechip/domain/Ids"
import { ENTITLEMENTS } from "@bluechip/domain/plans/Entitlements"
import { type Meter, METERS, MeterUsage } from "@bluechip/domain/plans/Meters"
import { FREE_PLAN, Override, resetsAt, resolve } from "@bluechip/domain/plans/Plan"
import { PlanUsage } from "@bluechip/domain/plans/Usage"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"
import type { PreviewStore } from "../../store.ts"
import type { ScenarioId } from "../../world/cast.ts"
import { USER_ID } from "../../world/cast.ts"
import { previewId } from "../../world/ids.ts"
import { Preview } from "../Preview.ts"

const DAY_MS = 86_400_000

// What each scenario has used of every meter this period.
const USED: Readonly<Record<ScenarioId, Readonly<Record<Meter, number>>>> = {
  newPerson: {
    "gas.sponsoredUsd": 0,
    "gas.usdcUsd": 0,
    "automations.runs": 0,
    "intents.agent": 0,
    "sessions.installs": 0,
    "assistant.usd": 0,
    "assistant.turns": 0,
    exports: 0
  },
  starter: {
    "gas.sponsoredUsd": 0.08,
    "gas.usdcUsd": 0,
    "automations.runs": 2,
    "intents.agent": 3,
    "sessions.installs": 1,
    "assistant.usd": 0.04,
    "assistant.turns": 6,
    exports: 0
  },
  typical: {
    "gas.sponsoredUsd": 0.62,
    "gas.usdcUsd": 0,
    "automations.runs": 12,
    "intents.agent": 23,
    "sessions.installs": 3,
    "assistant.usd": 0.18,
    "assistant.turns": 14,
    exports: 1
  },
  heavy: {
    "gas.sponsoredUsd": 2,
    "gas.usdcUsd": 1.84,
    "automations.runs": 50,
    "intents.agent": 87,
    "sessions.installs": 6,
    "assistant.usd": 0.94,
    "assistant.turns": 61,
    exports: 4
  }
}

const GAS_MODES: Readonly<Record<ScenarioId, GasMode>> = {
  newPerson: "sponsoredFirst",
  starter: "sponsoredFirst",
  typical: "sponsoredFirst",
  heavy: "usdcOnly"
}

// A file to download, small and plainly a preview's.
const fileOf = (format: Export["format"]) =>
  format === "csv" ?
    "data:text/csv;charset=utf-8,preview%2Cnothing%20real%0A" :
    "data:application/json;charset=utf-8,%7B%22preview%22%3Atrue%7D"

// The exports a scenario starts with, newest first: how many it made this month is its meter's count.
const startingExports = (scenario: ScenarioId, now: number): Array<Export> => {
  const made = (
    n: number,
    daysAgo: number,
    fields: Pick<Export, "kind" | "format" | "taxYear" | "status">
  ) => {
    const createdAt = DateTime.makeUnsafe(now - daysAgo * DAY_MS)
    const expiresAt = fields.status === "ready" ? DateTime.add(createdAt, { days: 7 }) : null
    return new Export({
      ...fields,
      id: previewId("export", n) as ExportId,
      url: fields.status === "ready" ? fileOf(fields.format) : null,
      expiresAt,
      createdAt
    })
  }
  switch (scenario) {
    case "newPerson":
    case "starter":
      return []
    case "typical":
      return [made(1, 2, { kind: "trades", format: "csv", taxYear: null, status: "ready" })]
    case "heavy":
      return [
        made(4, 0, { kind: "trades", format: "json", taxYear: null, status: "building" }),
        made(3, 1, { kind: "realisedPnl", format: "csv", taxYear: 2025, status: "ready" }),
        made(2, 4, { kind: "transfers", format: "csv", taxYear: null, status: "failed" }),
        made(1, 9, { kind: "audit", format: "json", taxYear: null, status: "ready" })
      ]
  }
}

interface PlanState {
  readonly used: Record<Meter, number>
  readonly overrides: ReadonlyArray<Override>
  gasMode: GasMode
  exports: Array<Export>
}

// One state per tab, made from its scenario the first time an area asks.
const states = new WeakMap<PreviewStore, PlanState>()

const stateOf = (preview: PreviewStore): PlanState => {
  const known = states.get(preview)
  if (known !== undefined) return known
  const now = Date.now()
  const made: PlanState = {
    used: { ...USED[preview.scenario] },
    overrides: preview.scenario === "heavy" ?
      [
        new Override({
          id: previewId("override", 1) as OverrideId,
          userId: USER_ID,
          key: "agents.max",
          value: 5,
          reason: "Beta tester",
          setBy: previewId("admin", 1) as AdminId,
          until: DateTime.makeUnsafe(now + 60 * DAY_MS),
          createdAt: DateTime.makeUnsafe(now - 10 * DAY_MS)
        })
      ] :
      [],
    gasMode: GAS_MODES[preview.scenario],
    exports: startingExports(preview.scenario, now)
  }
  states.set(preview, made)
  return made
}

const usageOf = (state: PlanState, now: DateTime.Utc) => {
  const entitlements = resolve(FREE_PLAN, state.overrides, now)
  return new PlanUsage({
    plan: FREE_PLAN.name,
    version: FREE_PLAN.version,
    entitlements,
    overrides: state.overrides,
    meters: (Object.keys(METERS) as ReadonlyArray<Meter>).map((meter) => {
      const key = METERS[meter].limit
      const limit = key === null ? null : entitlements[key]
      return new MeterUsage({
        meter,
        used: state.used[meter],
        limit: typeof limit === "number" ? limit : null,
        resetsAt: resetsAt(key === null ? "month" : ENTITLEMENTS[key].period ?? "month", now)
      })
    })
  })
}

/** The tab's plan and usage now, as `GET /plan` and the admin console's user page read it. */
export const scenarioPlanUsage = (preview: Preview["Service"]) =>
  Effect.map(DateTime.now, (now) => usageOf(stateOf(preview), now))

const PlansHandlers = HttpApiBuilder.group(
  BluechipApi,
  "plans",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    return handlers.handleAll({ mine: () => scenarioPlanUsage(preview) })
  })
)

const GasHandlers = HttpApiBuilder.group(
  BluechipApi,
  "gas",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    const setting = Effect.map(DateTime.now, (now) => {
      const state = stateOf(preview)
      return new GasSetting({
        mode: state.gasMode,
        modes: ["sponsoredFirst", "usdcOnly", "sponsoredOnly"],
        sponsored: {
          usedUsd: state.used["gas.sponsoredUsd"],
          limitUsd: FREE_PLAN.entitlements["gas.sponsoredUsdPerMonth"] as number,
          resetsAt: resetsAt("month", now)
        }
      })
    })

    return handlers.handleAll({
      setting: () => setting,
      change: ({ payload }) =>
        Effect.suspend(() => {
          stateOf(preview).gasMode = payload.mode
          return setting
        })
    })
  })
)

// How long an export takes to build in preview.
const BUILD_MS = 4000

const ExportsHandlers = HttpApiBuilder.group(
  BluechipApi,
  "exports",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    // An export being built is ready once its few seconds have passed.
    const settled = (state: PlanState, now: number) => {
      state.exports = state.exports.map((each) =>
        each.status === "building" && now - DateTime.toEpochMillis(each.createdAt) >= BUILD_MS ?
          new Export({
            ...each,
            status: "ready",
            url: fileOf(each.format),
            expiresAt: DateTime.makeUnsafe(now + 7 * DAY_MS)
          }) :
          each
      )
      return state.exports
    }

    return handlers.handleAll({
      create: ({ payload }) =>
        Effect.gen(function*() {
          const now = yield* DateTime.now
          const state = stateOf(preview)
          const limit = resolve(FREE_PLAN, state.overrides, now)["exports.perMonth"] as number
          if (state.used.exports >= limit) {
            return yield* new LimitReached({
              key: "exports.perMonth",
              limit,
              used: state.used.exports,
              resetsAt: resetsAt("month", now)
            })
          }
          state.used.exports += 1
          const made = new Export({
            id: previewId("export", 100 + state.exports.length) as ExportId,
            kind: payload.kind,
            format: payload.format,
            taxYear: payload.taxYear,
            status: "building",
            url: null,
            expiresAt: null,
            createdAt: now
          })
          state.exports = [made, ...state.exports]
          return made
        }),
      list: () => Effect.map(DateTime.now, (now) => settled(stateOf(preview), DateTime.toEpochMillis(now))),
      export: ({ params }) =>
        Effect.flatMap(DateTime.now, (now) => {
          const found = settled(stateOf(preview), DateTime.toEpochMillis(now)).find((each) => each.id === params.id)
          return found === undefined
            ? Effect.fail(new NotFound({ resource: "export", id: params.id }))
            : Effect.succeed(found)
        })
    })
  })
)

export const PlanGroupsLive = Layer.mergeAll(PlansHandlers, GasHandlers, ExportsHandlers)
