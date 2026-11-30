// The mock API's plan, gas setting and exports: the free plan with nothing used, gas sponsored first, and no exports.
// Minimal on purpose: phase 19 previews these screens. The admin console's are in `admin/AdminHandlers.ts`.
import { BluechipApi } from "@bluechip/domain/Api"
import { NotFound } from "@bluechip/domain/Errors"
import { Export } from "@bluechip/domain/exports/Export"
import { DEFAULT_GAS_MODE } from "@bluechip/domain/gas/Gas"
import { GasSetting } from "@bluechip/domain/gas/GasSetting"
import type { ExportId } from "@bluechip/domain/Ids"
import { ENTITLEMENTS } from "@bluechip/domain/plans/Entitlements"
import { METERS, MeterUsage } from "@bluechip/domain/plans/Meters"
import { FREE_PLAN, resetsAt } from "@bluechip/domain/plans/Plan"
import { PlanUsage } from "@bluechip/domain/plans/Usage"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"
import { previewId } from "../../world/ids.ts"

/** The free plan with nothing used yet. */
export const freePlanUsage = Effect.map(DateTime.now, (now) =>
  new PlanUsage({
    plan: FREE_PLAN.name,
    version: FREE_PLAN.version,
    entitlements: FREE_PLAN.entitlements,
    overrides: [],
    meters: Object.entries(METERS).map(([meter, { limit }]) => {
      const entitlement = limit === null ? null : ENTITLEMENTS[limit]
      const value = limit === null ? null : FREE_PLAN.entitlements[limit]
      return new MeterUsage({
        meter: meter as MeterUsage["meter"],
        used: 0,
        limit: typeof value === "number" ? value : null,
        resetsAt: resetsAt(entitlement?.period ?? "month", now)
      })
    })
  }))

const PlansHandlers = HttpApiBuilder.group(
  BluechipApi,
  "plans",
  Effect.fn(function*(handlers) {
    return handlers.handleAll({ mine: () => freePlanUsage })
  })
)

const GasHandlers = HttpApiBuilder.group(
  BluechipApi,
  "gas",
  Effect.fn(function*(handlers) {
    const setting = (mode: GasSetting["mode"]) =>
      Effect.map(
        DateTime.now,
        (now) =>
          new GasSetting({
            mode,
            modes: ["sponsoredFirst", "usdcOnly", "sponsoredOnly"],
            sponsored: { usedUsd: 0, limitUsd: 2, resetsAt: resetsAt("month", now) }
          })
      )

    return handlers.handleAll({
      setting: () => setting(DEFAULT_GAS_MODE),
      change: ({ payload }) => setting(payload.mode)
    })
  })
)

const ExportsHandlers = HttpApiBuilder.group(
  BluechipApi,
  "exports",
  Effect.fn(function*(handlers) {
    return handlers.handleAll({
      create: ({ payload }) =>
        Effect.map(
          DateTime.now,
          (createdAt) =>
            new Export({
              id: previewId("export", 1) as ExportId,
              kind: payload.kind,
              format: payload.format,
              taxYear: payload.taxYear,
              status: "building",
              url: null,
              expiresAt: null,
              createdAt
            })
        ),
      list: () => Effect.succeed([]),
      export: ({ params }) => Effect.fail(new NotFound({ resource: "export", id: params.id }))
    })
  })
)

export const PlanGroupsLive = Layer.mergeAll(
  PlansHandlers,
  GasHandlers,
  ExportsHandlers
)
