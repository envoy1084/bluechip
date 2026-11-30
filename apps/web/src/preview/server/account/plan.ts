// The mock API's plan, gas setting, exports and admin console: the free plan with nothing used, gas sponsored first,
// no exports, and an admin console nobody is signed in to. Minimal on purpose: phase 19 previews these screens.
import { BluechipApi } from "@bluechip/domain/Api"
import { AdminUser } from "@bluechip/domain/api/AdminApi"
import { Admin } from "@bluechip/domain/api/AdminAuthApi"
import { Forbidden, NotFound, SignatureRejected } from "@bluechip/domain/Errors"
import { Export } from "@bluechip/domain/exports/Export"
import { DEFAULT_GAS_MODE } from "@bluechip/domain/gas/Gas"
import { GasSetting } from "@bluechip/domain/gas/GasSetting"
import type { Address, AdminId, ExportId } from "@bluechip/domain/Ids"
import { ENTITLEMENTS } from "@bluechip/domain/plans/Entitlements"
import { METERS, MeterUsage } from "@bluechip/domain/plans/Meters"
import { FREE_PLAN, resetsAt } from "@bluechip/domain/plans/Plan"
import { Switch, SwitchName } from "@bluechip/domain/plans/Switches"
import { PlanUsage } from "@bluechip/domain/plans/Usage"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"
import { ACCOUNT_ADDRESS, USER_ID } from "../../world/cast.ts"
import { previewId } from "../../world/ids.ts"
import { Preview } from "../Preview.ts"
import { pageOf } from "./pages.ts"

const freePlanUsage = Effect.map(DateTime.now, (now) =>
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

const switchesOn = SwitchName.literals.map((name) =>
  new Switch({ name, on: true, stocks: [], reason: null, changedBy: null, changedAt: null })
)

const AdminHandlers = HttpApiBuilder.group(
  BluechipApi,
  "admin",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      users: ({ query }) =>
        Effect.map(
          DateTime.now,
          (createdAt) =>
            pageOf(
              [
                new AdminUser({
                  id: USER_ID,
                  displayName: preview.world.cast.displayName,
                  address: ACCOUNT_ADDRESS as Address,
                  createdAt
                })
              ],
              { pageSize: query.pageSize ?? 25, pageToken: query.pageToken }
            )
        ),
      usage: () => freePlanUsage,
      setOverride: () => Effect.fail(new Forbidden()),
      removeOverride: () => Effect.fail(new Forbidden()),
      assignPlan: () => Effect.fail(new Forbidden()),
      switches: () => Effect.succeed(switchesOn),
      setSwitch: () => Effect.fail(new Forbidden()),
      audit: ({ params }) => Effect.fail(new NotFound({ resource: "user", id: params.id }))
    })
  })
)

const AdminAuthHandlers = HttpApiBuilder.group(
  BluechipApi,
  "adminAuth",
  Effect.fn(function*(handlers) {
    const rejected = () => Effect.fail(new SignatureRejected({ reason: "unknownPasskey" }))

    return handlers.handleAll({
      enrollOptions: rejected,
      enroll: rejected,
      signInOptions: () => Effect.die("Preview mode has no admin console"),
      signIn: rejected,
      me: () => Effect.succeed(new Admin({ id: previewId("admin", 1) as AdminId, name: "Preview", role: "support" })),
      signOut: () => Effect.void
    })
  })
)

export const PlanGroupsLive = Layer.mergeAll(
  PlansHandlers,
  GasHandlers,
  ExportsHandlers,
  AdminHandlers,
  AdminAuthHandlers
)
